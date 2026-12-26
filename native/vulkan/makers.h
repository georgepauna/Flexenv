// Threads that make things of a land while frames are drawn. The land is there once for all of them; what is built or taken away meanwhile each of them
// follows with its own before it makes anything more. What is to be made is a function that a thread runs, and gives back another that the thread runs which records frames.
#pragma once
#include "flexenv.h"
#include <algorithm>
#include <condition_variable>
#include <deque>
#include <functional>
#include <mutex>
#include <optional>
#include <thread>
#include <unordered_set>
#include <vulkan/vulkan.h>
#ifdef __linux__
#include <sys/resource.h>
#endif

namespace flexenv {

class Makers {
 public:
  /** What came of a thing, to be sent to the card, and how many bytes that is. */
  struct Made { std::function<void(VkCommandBuffer)> put; size_t bytes = 0; std::string why; };
  struct Job { uint64_t key = 0; double near = 0; std::function<Made(double land)> make; };
  struct Done { uint64_t key = 0, version = 0; Made made; };
  struct Change { std::optional<std::vector<AskedGone>> gone; std::string works; };

  Makers(const std::string& model, const MadePtr& has, int many) : model_(model), land_(has) {
    alive_ = std::max(1, many), followed_.assign((size_t)alive_, ~0ull);
    for (int i = 0; i < alive_; i++) threads_.emplace_back([this, i] { run((size_t)i); });
  }
  ~Makers() {
    { std::lock_guard<std::mutex> l(lock_); over_ = true, queue_.clear(); }
    wakes_.notify_all();
    for (auto& t : threads_) t.join();
  }
  void ask(Job j) {
    asked.insert(j.key);
    { std::lock_guard<std::mutex> l(lock_); queue_.push_back(std::move(j)); }
    wakes_.notify_one();
  }
  /** Looks through what nobody has begun yet: `stay` may give a job another place in the row, or says that nobody wants it any more. */
  template <class Stay> void sort(Stay stay) {
    std::lock_guard<std::mutex> l(lock_);
    std::erase_if(queue_, [&](Job& j) { if (stay(j)) return false; asked.erase(j.key); return true; });
  }
  /** What is made by now; the land once it is there; and whether nothing more will come, and why. */
  void collect(std::deque<Done>& to, MadePtr& land, std::string& why, bool& stopped) {
    std::lock_guard<std::mutex> l(lock_);
    land = land_;
    for (Done& d : done_) to.push_back(std::move(d));
    done_.clear();
    if (!alive_) why = wrong_, stopped = true;
  }
  /** Does to a land what was done to the view's; and has the makers do it to theirs. */
  static Answer<Dirty> follow(double place, const Change& c) { return c.gone ? flexenv::setGone(place, *c.gone) : flexenv::setWorks(place, c.works); }
  void change(const MadePtr& now, Change c) {
    { std::lock_guard<std::mutex> l(lock_); land_ = now, version_++, changes_.push_back(std::make_shared<const Change>(std::move(c))); }
    wakes_.notify_all();
  }
  uint64_t version() const { return version_; }
  /** What was asked for and has not been taken in yet. */
  std::unordered_set<uint64_t> asked;

 private:
  std::string model_, wrong_;
  std::vector<std::thread> threads_;
  std::mutex lock_;
  std::condition_variable wakes_;
  std::vector<Job> queue_;
  std::vector<Done> done_;
  MadePtr land_;
  bool over_ = false, making_ = false;
  int alive_ = 0;
  std::deque<std::shared_ptr<const Change>> changes_;
  uint64_t version_ = 0;
  std::vector<uint64_t> followed_;

  /** The land for a maker: whoever comes first makes it, and the others wait for that. */
  Answer<double> held(size_t maker) {
    std::unique_lock<std::mutex> l(lock_);
    if (!land_ && !making_) {
      making_ = true, l.unlock();
      const auto p = hold(model_, true);
      const auto m = p ? flexenv::made(*p, true) : Answer<MadePtr>{{}, p.why};
      l.lock();
      if (m) land_ = *m, followed_[maker] = version_;
      else wrong_ = m.why;
      making_ = !m, wakes_.notify_all();
      return m ? p : Answer<double>{{}, m.why};
    }
    wakes_.wait(l, [&] { return over_ || land_ || !wrong_.empty(); });
    if (!land_) return {{}, wrong_};
    const MadePtr m = land_;
    followed_[maker] = version_;
    l.unlock();
    return hold(m);
  }
  void run(size_t maker) {
#ifdef __linux__
    // (a smaller share for this thread alone: it does not push aside whoever draws)
    setpriority(PRIO_PROCESS, 0, 5);
#endif
    const auto place = held(maker);
    for (;;) {
      Done d;
      Job j;
      {
        std::unique_lock<std::mutex> l(lock_);
        if (!place) { alive_--; break; }
        uint64_t& at = followed_[maker];
        wakes_.wait(l, [&] { return over_ || !queue_.empty() || at < version_; });
        if (over_) break;
        if (at < version_) {
          const auto next = changes_[changes_.size() - (version_ - at)];
          l.unlock();
          const bool same = (bool)follow(*place, *next);
          l.lock();
          if (same) at++;
          else bring(*place, land_), at = version_;
          while (!changes_.empty() && *std::min_element(followed_.begin(), followed_.end()) > version_ - changes_.size()) changes_.pop_front();
          continue;
        }
        d.version = at;
        const auto next = std::min_element(queue_.begin(), queue_.end(), [](const Job& a, const Job& b) { return a.near < b.near; });
        j = std::move(*next), queue_.erase(next), d.key = j.key;
      }
      try { d.made = j.make(*place); } catch (const std::exception& e) { d.made.why = e.what(); }
      std::lock_guard<std::mutex> l(lock_);
      done_.push_back(std::move(d));
    }
    leave();
  }
};

}  // namespace flexenv
