#include "flexenv_view.h"
#include "flexenv_shaders.h"
#include <algorithm>
#include <atomic>
#include <condition_variable>
#include <cstring>
#include <deque>
#include <exception>
#include <map>
#include <mutex>
#include <thread>
#include <unordered_map>
#include <unordered_set>
#ifdef _WIN32
#define WIN32_LEAN_AND_MEAN
#ifndef NOMINMAX
#define NOMINMAX
#endif
#include <windows.h>
#undef near
#undef far
#elif defined(__linux__)
#include <sys/resource.h>
#endif

namespace flexenv {
using namespace flex;
namespace {

V3 v3(const std::array<double, 3>& a) { return {(float)a[0], (float)a[1], (float)a[2]}; }
template <size_t N, class T> void put(float (&o)[N], const T& v) { for (size_t i = 0; i < N && i < v.size(); i++) o[i] = (float)v[i]; }
template <size_t N, size_t K> void rows(float (&o)[N][4], const std::vector<std::array<double, K>>& v) { for (size_t i = 0; i < N && i < v.size(); i++) put(o[i], v[i]); }

/** The nearest number of sixteen bits, and never one without end. */
uint16_t half(float v) {
  uint32_t b;
  std::memcpy(&b, &v, 4);
  const uint32_t sign = b >> 16 & 0x8000, e = b >> 23 & 255, m = b & 0x7fffff;
  if (e >= 143) return (uint16_t)(sign | 0x7bff);
  if (e < 102) return (uint16_t)sign;
  if (e < 113) { const uint32_t k = 126 - e, w = m | 0x800000; return (uint16_t)(sign | ((w >> k) + (w >> (k - 1) & 1))); }
  return (uint16_t)(sign | std::min(0x7bffu, ((e - 112) << 10 | m >> 13) + (m >> 12 & 1)));
}
std::vector<uint16_t> halves(const std::vector<float>& v) {
  std::vector<uint16_t> o(v.size());
  for (size_t i = 0; i < v.size(); i++) o[i] = half(v[i]);
  return o;
}

uint32_t levelsOf(uint32_t side) { uint32_t n = 1; while (side >>= 1) n++; return n; }
/** The light a byte of a picture's colour stands for. */
float lightOf(uint8_t c) { const float s = (float)c / 255; return s <= 0.04045f ? s / 12.92f : std::pow((s + 0.055f) / 1.055f, 2.4f); }
/** A square picture of four bytes a point with the smaller ones of itself after it, each half as wide. `screen`: its colour is told by the screen's curve, and mixed as the light it stands for. */
std::vector<uint8_t> shrunk(std::vector<uint8_t> o, uint32_t side, bool screen) {
  static const auto light = [] { std::array<float, 256> t{}; for (int i = 0; i < 256; i++) t[(size_t)i] = lightOf((uint8_t)i); return t; }();
  o.reserve(o.size() + o.size() / 3 + 16);
  for (size_t from = 0; side > 1; from += (size_t)side * side * 4, side >>= 1) {
    const size_t n = side / 2, to = from + (size_t)side * side * 4;
    o.resize(to + n * n * 4);
    for (size_t y = 0; y < n; y++) for (size_t x = 0; x < n; x++) for (size_t c = 0; c < 4; c++) {
      const uint8_t *a = &o[from + (y * 2 * side + x * 2) * 4 + c], *b = a + (size_t)side * 4;
      uint8_t& s = o[to + (y * n + x) * 4 + c];
      if (!screen || c == 3) { s = (uint8_t)((a[0] + a[4] + b[0] + b[4] + 2) >> 2); continue; }
      const float l = (light[a[0]] + light[a[4]] + light[b[0]] + light[b[4]]) / 4;
      s = (uint8_t)std::lround(255 * (l <= 0.0031308f ? l * 12.92f : 1.055f * std::pow(l, 1 / 2.4f) - 0.055f));
    }
  }
  return o;
}

/** A corner of the ground and one of water, as the card has them. */
struct Corner { float at[3]; int16_t normal[4], above[2]; float morph; uint8_t share[8], over[8], lies[4], lands[4], wood[4]; };
struct Drop { float at[3], depth, flow[2], of[3]; };
static_assert(sizeof(Corner) == 56 && sizeof(Drop) == 36);

// ---- what the makers are asked for, and what they give
struct Soil {
  std::vector<Corner> corners;
  std::vector<uint16_t> index;
  /** Nothing cuts it: its triangles are those of every such tile. */
  bool usual = false, wood = false;
  std::vector<std::string> palette;
  std::array<double, 4> box{};
  float step = 1, side = 64, low = 0, high = 0;
  /** How far it reaches up to the snow, whose line is thrown about: on what stays 45 m under the line none lies. */
  float snow = -1e30f;
};
struct Pool {
  bool open = false;
  std::vector<Drop> corners;
  std::vector<uint32_t> index;
  std::vector<std::vector<uint32_t>> rims;
  V3 mid;
  float radius = 0;
};
/** Two numbers a point, and how a place in plan is made one of its points. */
struct Grid { uint32_t wide = 0, high = 0; std::vector<uint16_t> data; std::array<double, 4> by{}; };
/** What is made once. */
struct Beginning { Facts facts; std::vector<uint8_t> blots, crowns, foam, clouds; Grid shore, country; std::vector<float> trains[2]; };
enum class What : uint8_t { begin, choose, hills, woods, shore, surface, ground, water };
struct Job {
  What what = What::begin;
  uint64_t key = 0;
  /** The least of these is made first. */
  double near = 0;
  Seen seen;
  Tile tile;
  std::string id;
  double year = 0;
  /** Where the eye is, or the way to the sun. */
  std::array<double, 3> at{};
  State state;
  /** What the quality had when it was asked for: metres, a level, and points along the side of a picture. */
  double fine = 0, reach = 0, wet = 0, least = 0;
  uint32_t size = 0;
};
struct Done {
  Job job;
  /** Which of the changes of the land it already knew. */
  uint64_t version = 0;
  std::string why;
  std::unique_ptr<Beginning> begun;
  Chosen chosen;
  HillShade hills;
  Grid shore;
  Facts facts;
  std::vector<float> woods;
  std::vector<uint8_t> color, detail;
  double deep = 0;
  std::optional<Soil> soil;
  std::vector<Pool> pools;
  size_t bytes = 0;
};

constexpr uint64_t CHOOSE = 1, HILLS = 2, WOODS = 3, BEGIN = 4, SHORE = 5, SURFACE = 1ull << 60, WATER = 1ull << 61, COUNTRY = 1ull << 59;
/** A tile by one number: its level may be a few under nothing, and it may lie on either side of the middle. */
uint64_t keyOf(int level, int i, int j, uint64_t of) { return of | 1ull << 58 | (uint64_t)(level + 8) << 48 | (uint64_t)(uint32_t)(i + (1 << 23)) << 24 | (uint64_t)(uint32_t)(j + (1 << 23)); }
uint64_t keyOf(const Tile& t, uint64_t of) { return keyOf((int)t.level, (int)t.i, (int)t.j, of); }

/** Of a surface: five rows as `kind` tells them, but with its other colour ready to be multiplied with; and what makes the colour of its whole picture white. */
constexpr uint32_t COLUMNS = 64, ROWS = 5, OVER = 5, NONE = ~0u, DOME = 72 * 43 * 6;
constexpr float PI = 3.14159265f;
/** How far the snow's line is thrown up and down (`src/mesh/tile.ts`). */
constexpr float RAGGED = 80;
constexpr VkImageLayout READ = VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL, TAKES = VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL, GIVES = VK_IMAGE_LAYOUT_TRANSFER_SRC_OPTIMAL, NEW = VK_IMAGE_LAYOUT_UNDEFINED;
constexpr VkPipelineStageFlags LOOKS = VK_PIPELINE_STAGE_VERTEX_SHADER_BIT | VK_PIPELINE_STAGE_FRAGMENT_SHADER_BIT, SENDS = VK_PIPELINE_STAGE_TRANSFER_BIT;

}  // namespace

struct View::Inside {
  Gpu& gpu;
  Stage& stage;
  Target to;
  ViewOptions options;
  std::string model;
  double place = 0;
  Drawing told;

  // ---- the makers
  std::vector<std::thread> threads;
  std::mutex lock;
  std::condition_variable wakes;
  std::vector<Job> queue;
  std::vector<Done> done;
  std::map<size_t, std::vector<uint16_t>> usual;
  bool over = false;
  int alive = 0;
  std::string wrong;
  /** The land: `land` as the makers have it, and `mine` once this thread has taken it over. */
  MadePtr land, mine;
  bool making = false;
  /** What was built or taken away meanwhile. Each maker does the same with its own land before it makes anything more, so that it keeps all that it has worked out; what they have all followed is let go. */
  struct Change { std::optional<std::vector<AskedGone>> gone; std::string works; };
  std::deque<std::shared_ptr<const Change>> changes;
  /** How many there have been, and how many of them each maker has followed: none, if it has no land yet. */
  uint64_t version = 0;
  std::vector<uint64_t> followed;

  // ---- what they gave
  std::unordered_set<uint64_t> asked, failed;
  std::deque<Done> arrived;
  Facts facts;
  bool begun = false;
  /** Where the ground or the water may be other than it was, and since which change: for what is still on its way from before it. */
  struct Dirt { uint64_t since; Dirty boxes; };
  std::vector<Dirt> dirt;
  bool shoreWanted = false;
  std::vector<float> trains[2];
  std::array<double, 4> shoreBy{}, countryBy{};

  // ---- the ground
  struct Plot {
    uint64_t key = 0;
    Seen seen;
    bool wood = false, usual = false, shown = false, rock = false;
    /** The land under it is another by now: it is seen until it is made anew. */
    bool stale = false;
    uint32_t first = NONE, corners = 0, index = 0, count = 0, place = NONE;
    shaders::Tile says{};
    V3 mid, half;
    float snow = -1e30f;
    uint64_t used = 0;
  };
  std::unordered_map<uint64_t, std::unique_ptr<Plot>> plots;
  std::vector<Seen> want;
  std::vector<const Plot*> drawn;
  std::map<size_t, uint32_t> usualAt;
  Store corners, places, triangles, drops, waves;
  V3 eye, way, chosenAt{1e30f, 0, 0};
  double chosenTide = 0, chosenFlood = 0;
  std::optional<Over> water;
  bool dirty = false;
  uint32_t left = 1;
  uint64_t frame = 0;

  // ---- the water
  struct Lay { bool open = false; uint32_t first = NONE, corners = 0, index = 0; std::vector<uint32_t> order; std::vector<std::vector<uint32_t>> rims; int seams = 0; V3 mid; float radius = 0; };
  struct Pond { Tile tile; std::vector<Lay> parts; uint64_t last = 0; bool shown = false, stale = false; };
  std::unordered_map<uint64_t, Pond> ponds;
  std::vector<Wet> goal, next;
  std::vector<std::pair<float, const Lay*>> lays;
  bool goalShown = false, anyShown = false;
  uint32_t dry = 1;

  // ---- pictures
  std::vector<std::string> layers;
  std::vector<float> kinds = std::vector<float>(COLUMNS * (ROWS + 1) * 4), woods = std::vector<float>(COLUMNS * 4);
  bool woodsNew = true, fresh = true;
  double year = -1;
  Image none, colors, details, woodMap, blots, crowns, foam, clouds, shore, country, hills;
  float hillsAt[2] = {0, 0}, hillsSize = 0;
  bool hillsWanted = false;
  std::array<double, 3> hillsTo{};
  struct Painted { Image image; VkImageView top = VK_NULL_HANDLE; VkFramebuffer into = VK_NULL_HANDLE; bool there = false; };
  Painted ripples, chop, sky;
  VkRenderPass paints = VK_NULL_HANDLE;
  double painted = -1, mirrored = -1e9;
  bool mirrorDue = true;
  Buffer dome;

  // ---- the moment, and what goes with each slot
  std::optional<Moment> now;
  VkSampler round = VK_NULL_HANDLE, fine = VK_NULL_HANDLE, plain = VK_NULL_HANDLE, edge = VK_NULL_HANDLE, points = VK_NULL_HANDLE;
  VkDescriptorSetLayout groundSet = VK_NULL_HANDLE, waterSet = VK_NULL_HANDLE, trainSet = VK_NULL_HANDLE;
  VkPipelineLayout groundPipes = VK_NULL_HANDLE, waterPipes = VK_NULL_HANDLE, airPipes = VK_NULL_HANDLE, trainPipes = VK_NULL_HANDLE;
  std::vector<VkDescriptorPool> pools;
  std::vector<VkDescriptorSet> groundSets, waterSets, trainSets;
  std::vector<Buffer> groundTold, waterTold, trainTold;
  std::vector<std::array<VkImageView, 8>> groundWas, waterWas;
  /** Each eight times: 1 for ground with snow or puddles on it, 2 for ground with rock in it, which is drawn from its sides as well, 4 for ground that a lamp reaches. What a tile has not is not asked for at every point. */
  std::array<VkPipeline, 8> soil{}, wooded{};
  /** (and water that a lamp reaches) */
  std::array<VkPipeline, 2> nearWater{}, openWater{};
  VkPipeline air = VK_NULL_HANDLE, mirrorPipe = VK_NULL_HANDLE, ripplePipe = VK_NULL_HANDLE;

  Inside(Gpu& g, Stage& s, const Target& t, const std::string& m, const MadePtr& has, const ViewOptions& o) : gpu(g), stage(s), to(t), options(o), model(m), land(has), mine(has), corners(g, VK_BUFFER_USAGE_VERTEX_BUFFER_BIT, {sizeof(Corner)}), places(g, VK_BUFFER_USAGE_VERTEX_BUFFER_BIT, {sizeof(shaders::Placed)}), triangles(g, VK_BUFFER_USAGE_INDEX_BUFFER_BIT, {2}), drops(g, VK_BUFFER_USAGE_VERTEX_BUFFER_BIT, {sizeof(Drop)}), waves(g, VK_BUFFER_USAGE_INDEX_BUFFER_BIT, {4}) {
    const auto p = land ? hold(land) : hold(model, false);
    if (!p) throw Refused(p.why);
    place = *p;
    // (what the first question about a land takes is worked out here and not in a frame)
    if (land) (void)groundAt(place, 0, 0), (void)waterAt(place, 0, 0);
    // (what cannot be drawn is said here, and not by a picture that is wrong)
    if (const auto f = finishing(place, options.look); !f) throw Refused(f.why);
    ask(job(What::begin, BEGIN, -2));
    alive = std::max(1, options.makers), followed.assign((size_t)alive, ~0ull);
    for (int i = 0; i < alive; i++) threads.emplace_back([this, i] { run((size_t)i); });
    // (pipelines take a second and more on a small card, and the land is made meanwhile)
    try { makeSets(), makePictures(), makePipes(); } catch (...) { stop(); throw; }
  }
  void stop() {
    { std::lock_guard<std::mutex> l(lock); over = true, queue.clear(); }
    wakes.notify_all();
    for (auto& t : threads) t.join();
    letGo(place);
  }
  ~Inside() {
    stop();
    dropPipes();
    for (Image* i : {&none, &colors, &details, &woodMap, &blots, &crowns, &foam, &clouds, &shore, &country, &hills}) gpu.dropLater(*i);
    for (Painted* p : {&ripples, &chop, &sky}) gpu.later([g = &gpu, v = p->top, f = p->into] { g->vk.DestroyFramebuffer(g->host.device, f, nullptr), g->vk.DestroyImageView(g->host.device, v, nullptr); }), gpu.dropLater(p->image);
    for (auto* v : {&groundTold, &waterTold, &trainTold}) for (Buffer& b : *v) gpu.dropLater(b);
    gpu.dropLater(dome);
    gpu.later([g = &gpu, samplers = std::vector{round, fine, plain, edge, points}, ps = pools, ls = std::vector{groundSet, waterSet, trainSet}, os = std::vector{groundPipes, waterPipes, airPipes, trainPipes}, pass = paints] {
      const VkDevice d = g->host.device;
      for (auto x : samplers) g->vk.DestroySampler(d, x, nullptr);
      for (auto x : ps) g->vk.DestroyDescriptorPool(d, x, nullptr);
      for (auto x : ls) g->vk.DestroyDescriptorSetLayout(d, x, nullptr);
      for (auto x : os) g->vk.DestroyPipelineLayout(d, x, nullptr);
      g->vk.DestroyRenderPass(d, pass, nullptr);
    });
  }

  float fineTo() const { return options.fine > 0 ? options.fine : std::round(96 * std::pow(stage.quality().reach / 1600, 0.6f)); }
  float wetTo() const { return fineTo() * (facts.open ? 0.6f : 1.0f); }

  // ---- making -----------------------------------------------------------------------------------------------------------
  /** A maker that has just been woken does not push aside whoever draws. */
  static void behind() {
#ifdef _WIN32
    // (Windows lifts a thread that wakes over the others for a while: not this one. A lower priority would be too much, for where all cores are busy such a thread gets nothing at all)
    SetThreadPriorityBoost(GetCurrentThread(), TRUE);
#elif defined(__linux__)
    // (a smaller share, for this thread alone)
    setpriority(PRIO_PROCESS, 0, 5);
#endif
  }
  /** The land for a maker: whoever comes first makes it, and the others wait for that. */
  Answer<double> held(size_t maker) {
    std::unique_lock<std::mutex> l(lock);
    if (!land && !making) {
      making = true, l.unlock();
      const auto p = hold(model, true);
      const auto m = p ? flexenv::made(*p, true) : Answer<MadePtr>{{}, p.why};
      l.lock();
      if (m) land = *m, followed[maker] = version;
      else wrong = m.why;
      making = !m, wakes.notify_all();
      return m ? p : Answer<double>{{}, m.why};
    }
    wakes.wait(l, [&] { return over || land || !wrong.empty(); });
    if (!land) return {{}, wrong};
    const MadePtr m = land;
    followed[maker] = version;
    l.unlock();
    return hold(m);
  }
  static Answer<Dirty> follow(double place, const Change& c) { return c.gone ? flexenv::setGone(place, *c.gone) : flexenv::setWorks(place, c.works); }
  void run(size_t maker) {
    behind();
    const auto place = held(maker);
    for (;;) {
      Done d;
      {
        std::unique_lock<std::mutex> l(lock);
        if (!place) { alive--; break; }
        uint64_t& at = followed[maker];
        wakes.wait(l, [&] { return over || !queue.empty() || at < version; });
        if (over) break;
        if (at < version) {
          const auto next = changes[changes.size() - (version - at)];
          l.unlock();
          const bool same = (bool)follow(*place, *next);
          l.lock();
          // (what the view could do with its land a maker can do with the same one, or there is no memory left: then it begins anew with the land as it is now)
          if (same) at++;
          else bring(*place, land), at = version;
          while (!changes.empty() && *std::min_element(followed.begin(), followed.end()) > version - changes.size()) changes.pop_front();
          continue;
        }
        d.version = at;
        const auto j = std::min_element(queue.begin(), queue.end(), [](const Job& a, const Job& b) { return a.near < b.near; });
        d.job = std::move(*j), queue.erase(j);
      }
      try { make(*place, d); } catch (const std::exception& e) { d.why = e.what(); }
      std::lock_guard<std::mutex> l(lock);
      done.push_back(std::move(d));
    }
    leave();
  }
  void make(double land, Done& d) {
    const Job& j = d.job;
    const auto had = [&](const auto& a) { if (!a) d.why = a.why; return (bool)a; };
    switch (j.what) {
      case What::begin: {
        const auto f = flexenv::facts(land);
        auto p = pictures(land);
        if (!had(f) || !had(p)) return;
        const auto field = [](const Field& f) { return Grid{(uint32_t)f.wide, (uint32_t)f.high, halves(f.data), f.by}; };
        d.begun = std::make_unique<Beginning>();
        Beginning& b = *d.begun;
        b.facts = *f, b.blots = shrunk(std::move(p->blots), 256, false), b.crowns = shrunk(std::move(p->crowns), 256, false), b.foam = shrunk(std::move(p->foam), 256, false), b.clouds = shrunk(std::move(p->clouds), 256, false);
        b.shore = field(p->shore), b.trains[0] = std::move(p->ripples), b.trains[1] = std::move(p->chop);
        if (p->country) b.country = field(*p->country);
        break;
      }
      case What::choose: if (auto a = flexenv::chosen(land, j.state, j.at, j.fine, j.reach, j.wet, j.least); had(a)) d.chosen = std::move(*a); break;
      case What::hills: if (auto a = hillShade(land, j.at); had(a)) d.hills = std::move(*a); break;
      case What::shore: if (auto a = shoreOf(land); had(a)) if (const auto f = flexenv::facts(land); had(f)) d.facts = *f, d.shore = {(uint32_t)a->wide, (uint32_t)a->high, halves(a->data), a->by}; break;
      case What::woods: if (auto a = flexenv::woods(land, j.year, options.look); had(a)) d.woods = std::move(*a); break;
      case What::surface: if (auto a = surface(land, j.id, j.size, options.look); had(a)) d.deep = a->deep, d.color = shrunk(std::move(a->color), j.size, true), d.detail = shrunk(std::move(a->detail), j.size, false), d.bytes = d.color.size() * 2; break;
      case What::ground: if (auto a = flexenv::ground(land, j.seen); had(a) && *a) d.soil = soilOf(**a), d.bytes = d.soil->corners.size() * sizeof(Corner) + (d.soil->usual ? 0 : d.soil->index.size() * 2); break;
      case What::water: if (auto a = flexenv::water(land, j.tile); had(a)) {
        if (a->here) d.pools.push_back(poolOf(*a->here, false));
        if (a->open) d.pools.push_back(poolOf(*a->open, true));
        for (const Pool& p : d.pools) d.bytes += p.corners.size() * sizeof(Drop) + p.index.size() * 4;
      }
    }
  }
  Soil soilOf(Ground& g) {
    Soil s;
    const size_t n = g.position.size() / 3;
    s.corners.resize(n);
    for (size_t i = 0; i < n; i++) {
      Corner& c = s.corners[i];
      std::memcpy(c.at, &g.position[i * 3], 12), std::memcpy(c.normal, &g.normal[i * 4], 8), std::memcpy(c.above, &g.above[i * 2], 4), c.morph = g.morph[i];
      std::memcpy(c.share, &g.share[i * 8], 8), std::memcpy(c.over, &g.over[i * 8], 8), std::memcpy(c.lies, &g.lies[i * 4], 4), std::memcpy(c.lands, &g.lands[i * 4], 4);
      if (!g.wood.empty()) std::memcpy(c.wood, &g.wood[i * 4], 4);
      else std::memset(c.wood, 0, 4);
      s.snow = std::max(s.snow, std::max(c.at[1], c.morph) + ((float)c.lies[0] / 255 - 0.5f) * 2 * RAGGED + (float)c.wood[1] / 255 * 46);
    }
    s.index.assign(g.index.begin(), g.index.end());
    s.wood = !g.wood.empty(), s.palette = std::move(g.palette), s.box = g.box, s.step = (float)g.step, s.side = (float)g.side, s.low = (float)g.low, s.high = (float)g.high;
    // (what nothing cuts has the same triangles everywhere, and they are sent once)
    if (const size_t side = (size_t)g.side; s.index.size() == (side * side + 4 * side) * 6) {
      std::lock_guard<std::mutex> l(lock);
      auto& u = usual[s.index.size()];
      if (u.empty()) u = s.index;
      s.usual = u == s.index;
    }
    return s;
  }
  static Pool poolOf(Sheet& s, bool open) {
    Pool p;
    const size_t n = s.position.size() / 3;
    V3 lo{1e30f, 1e30f, 1e30f}, hi{-1e30f, -1e30f, -1e30f};
    p.open = open, p.corners.resize(n);
    for (size_t i = 0; i < n; i++) {
      Drop& c = p.corners[i];
      std::memcpy(c.at, &s.position[i * 3], 12), c.depth = s.depth[i], std::memcpy(c.flow, &s.flow[i * 2], 8), std::memcpy(c.of, &s.of[i * 3], 12);
      lo = {std::min(lo.x, c.at[0]), std::min(lo.y, c.at[1]), std::min(lo.z, c.at[2])}, hi = {std::max(hi.x, c.at[0]), std::max(hi.y, c.at[1]), std::max(hi.z, c.at[2])};
    }
    // (waves, tide and flood move it from where it lies)
    p.mid = (lo + hi) * 0.5f, p.radius = length(hi - lo) / 2 + 9, p.index = std::move(s.index), p.rims = std::move(s.rims);
    return p;
  }

  void ask(Job j) {
    asked.insert(j.key);
    { std::lock_guard<std::mutex> l(lock); queue.push_back(std::move(j)); }
    wakes.notify_one();
  }
  static Job job(What what, uint64_t key, double near) { Job j; j.what = what, j.key = key, j.near = near; return j; }

  // ---- what was built and taken away --------------------------------------------------------------------------------------
  bool touched(const Dirty& boxes, const Tile& t, double more) const {
    const double s = facts.side * std::pow(2, t.level), by = facts.step * std::pow(2, t.level) * more, x0 = t.i * s - by, z0 = t.j * s - by, x1 = (t.i + 1) * s + by, z1 = (t.j + 1) * s + by;
    return std::any_of(boxes.begin(), boxes.end(), [&](const std::array<double, 4>& b) { return b[0] <= x1 && b[2] >= x0 && b[1] <= z1 && b[3] >= z0; });
  }
  /** (a tile's edge faces by what lies just past it) */
  bool touched(const Dirty& boxes, const Seen& s) const { return touched(boxes, s.tile, s.country ? 6 : 3); }
  /** Whether something made when the land had had so many changes is out of date by now. */
  template <class T> bool old(uint64_t version, const T& of) const { return std::any_of(dirt.begin(), dirt.end(), [&](const Dirt& d) { return d.since > version && touched(d.boxes, of); }); }
  bool touched(const Dirty& boxes, const Tile& t) const { return touched(boxes, t, 0); }
  Answer<Dirty> change(Change c) {
    if (!mine) return {{}, "the land of this view is not made yet: it can be changed once the view is `ready`"};
    const bool works = !c.gone;
    Answer<Dirty> d = follow(place, c);
    if (!d) return d;
    const auto m = flexenv::made(place);
    if (!m) return {{}, m.why};
    {
      std::lock_guard<std::mutex> l(lock);
      mine = land = *m, version++, changes.push_back(std::make_shared<const Change>(std::move(c)));
    }
    wakes.notify_all();
    // (neither ground nor water goes by what grows)
    if (!works || d->empty()) return d;
    dirt.push_back({version, *d});
    for (auto& [k, p] : plots) if (touched(*d, p->seen)) p->stale = true;
    for (auto& [k, p] : ponds) if (touched(*d, p.tile)) p.stale = true;
    // (there may be water where none was, and none where some was; and an eye may be under it that was not)
    failed.clear(), dirty = true, chosenAt = {1e30f, 0, 0}, shoreWanted = true, hillsWanted |= now.has_value();
    return d;
  }

  // ---- things of the card's ---------------------------------------------------------------------------------------------
  void makeSets() {
    const VkShaderStageFlags both = VK_SHADER_STAGE_VERTEX_BIT | VK_SHADER_STAGE_FRAGMENT_BIT;
    const uint32_t slots = std::max(1u, gpu.host.slots);
    const auto told_ = [&](uint32_t many) { std::vector<Gpu::Bound> b{{0, VK_DESCRIPTOR_TYPE_UNIFORM_BUFFER, both}}; for (uint32_t i = 1; i <= many; i++) b.push_back({i, VK_DESCRIPTOR_TYPE_COMBINED_IMAGE_SAMPLER, both}); return b; };
    const auto made = [&](const std::vector<Gpu::Bound>& b, uint32_t n, size_t bytes, VkDescriptorSetLayout& layout, std::vector<VkDescriptorSet>& sets, std::vector<Buffer>& told) {
      layout = gpu.layout(b), sets.resize(n), pools.push_back(gpu.sets(layout, b, n, sets.data()));
      for (uint32_t i = 0; i < n; i++) told.push_back(gpu.buffer(bytes, VK_BUFFER_USAGE_UNIFORM_BUFFER_BIT, Where::sent)), gpu.bind(sets[i], 0, VK_DESCRIPTOR_TYPE_UNIFORM_BUFFER, told[i].buffer);
    };
    made(told_(7), slots, sizeof(shaders::Ground), groundSet, groundSets, groundTold), made(told_(7), slots, sizeof(shaders::Water), waterSet, waterSets, waterTold), made(told_(0), slots * 2, sizeof(shaders::Trains), trainSet, trainSets, trainTold);
    groundWas.resize(slots), waterWas.resize(slots);
    groundPipes = gpu.pipes({stage.layout, groundSet}, sizeof(shaders::Tile), VK_SHADER_STAGE_FRAGMENT_BIT), waterPipes = gpu.pipes({stage.layout, waterSet}, sizeof(shaders::Sheet), VK_SHADER_STAGE_FRAGMENT_BIT), airPipes = gpu.pipes({stage.layout, waterSet}), trainPipes = gpu.pipes({stage.layout, trainSet});
    const float aniso = (float)stage.quality().aniso;
    fine = gpu.sampler(VK_FILTER_LINEAR, VK_SAMPLER_ADDRESS_MODE_REPEAT, aniso), round = gpu.sampler(VK_FILTER_LINEAR, VK_SAMPLER_ADDRESS_MODE_REPEAT, std::min(aniso, 4.0f)), plain = gpu.sampler(VK_FILTER_LINEAR, VK_SAMPLER_ADDRESS_MODE_REPEAT);
    edge = gpu.sampler(VK_FILTER_LINEAR, VK_SAMPLER_ADDRESS_MODE_CLAMP_TO_EDGE), points = gpu.sampler(VK_FILTER_NEAREST, VK_SAMPLER_ADDRESS_MODE_CLAMP_TO_EDGE);
  }
  Image picture(VkFormat format, uint32_t wide, uint32_t high, uint32_t levels = 1, uint32_t deep = 0, VkImageUsageFlags more = 0) {
    if (std::max(wide, high) > gpu.card.limits.maxImageDimension2D) throw Refused("the card has no picture " + std::to_string(std::max(wide, high)) + " points wide, which this place's shore takes");
    ImageWish w;
    w.format = format, w.width = wide, w.height = high, w.levels = levels, w.layers = std::max(1u, deep), w.usage |= more, w.view = deep ? VK_IMAGE_VIEW_TYPE_2D_ARRAY : VK_IMAGE_VIEW_TYPE_2D;
    return gpu.image(w);
  }
  Image sheets(VkFormat format, uint32_t deep) { const uint32_t n = (uint32_t)stage.quality().texture; return picture(format, n, n, levelsOf(n), deep, VK_IMAGE_USAGE_TRANSFER_SRC_BIT); }
  void makePictures() {
    none = picture(VK_FORMAT_R8G8B8A8_UNORM, 1, 1), woodMap = picture(VK_FORMAT_R32G32B32A32_SFLOAT, COLUMNS, 1);
    colors = sheets(VK_FORMAT_R8G8B8A8_SRGB, 16), details = sheets(VK_FORMAT_R8G8B8A8_UNORM, 16);
    // the pictures that are painted here: the ripples under the eye, the sea from afar, and the sky as water mirrors it
    VkAttachmentDescription a{};
    a.format = VK_FORMAT_R16G16B16A16_SFLOAT, a.samples = VK_SAMPLE_COUNT_1_BIT, a.loadOp = a.stencilLoadOp = VK_ATTACHMENT_LOAD_OP_DONT_CARE, a.storeOp = VK_ATTACHMENT_STORE_OP_STORE, a.stencilStoreOp = VK_ATTACHMENT_STORE_OP_DONT_CARE, a.finalLayout = GIVES;
    const VkAttachmentReference c{0, VK_IMAGE_LAYOUT_COLOR_ATTACHMENT_OPTIMAL};
    VkSubpassDescription s{};
    s.pipelineBindPoint = VK_PIPELINE_BIND_POINT_GRAPHICS, s.colorAttachmentCount = 1, s.pColorAttachments = &c;
    const VkSubpassDependency d[2] = {{VK_SUBPASS_EXTERNAL, 0, LOOKS | SENDS, VK_PIPELINE_STAGE_COLOR_ATTACHMENT_OUTPUT_BIT, 0, VK_ACCESS_COLOR_ATTACHMENT_WRITE_BIT, 0}, {0, VK_SUBPASS_EXTERNAL, VK_PIPELINE_STAGE_COLOR_ATTACHMENT_OUTPUT_BIT, SENDS, VK_ACCESS_COLOR_ATTACHMENT_WRITE_BIT, VK_ACCESS_TRANSFER_READ_BIT, 0}};
    VkRenderPassCreateInfo i{VK_STRUCTURE_TYPE_RENDER_PASS_CREATE_INFO};
    i.attachmentCount = 1, i.pAttachments = &a, i.subpassCount = 1, i.pSubpasses = &s, i.dependencyCount = 2, i.pDependencies = d;
    check(gpu.vk.CreateRenderPass(gpu.host.device, &i, nullptr, &paints), "a pass for pictures");
    for (auto [p, w, h] : {std::tuple{&ripples, 256u, 256u}, {&chop, 128u, 128u}, {&sky, 512u, 128u}}) {
      p->image = picture(a.format, w, h, levelsOf(std::max(w, h)), 0, VK_IMAGE_USAGE_TRANSFER_SRC_BIT | VK_IMAGE_USAGE_COLOR_ATTACHMENT_BIT), p->top = gpu.view(p->image, VK_IMAGE_VIEW_TYPE_2D, VK_IMAGE_ASPECT_COLOR_BIT, 0, 1, 0, 1);
      VkFramebufferCreateInfo f{VK_STRUCTURE_TYPE_FRAMEBUFFER_CREATE_INFO};
      f.renderPass = paints, f.attachmentCount = 1, f.pAttachments = &p->top, f.width = w, f.height = h, f.layers = 1;
      check(gpu.vk.CreateFramebuffer(gpu.host.device, &f, nullptr, &p->into), "a picture to paint");
    }
    dome = gpu.buffer(DOME * 2, VK_BUFFER_USAGE_INDEX_BUFFER_BIT | VK_BUFFER_USAGE_TRANSFER_DST_BIT);
  }
  void makePipes() {
    const Quality& q = stage.quality();
    // (the ground of a small machine, as in src/three/ground.ts: two surfaces mixed at a place and not three, and no grain of its own close by. Steep rock it draws from its sides too, for here only the tiles with rock in them pay for that)
    const auto f = finishing(place, options.look);
    struct Says { VkBool32 maps, straight; int32_t taps; float stretch; int32_t mixes; VkBool32 sides, close, fallen, mixed, drawn, lamps; } says{stage.maps() > 0, to.straight, q.taps, (float)std::min(q.aniso, 8), q.closer > 0.5f ? 3 : 2, true, q.closer > 0.75f, true, !f || f->mixed, !f || f->drawn, false};
    const VkSpecializationMapEntry in[11] = {{0, 0, 4}, {1, 4, 4}, {2, 8, 4}, {16, 12, 4}, {17, 16, 4}, {18, 20, 4}, {19, 24, 4}, {20, 28, 4}, {21, 32, 4}, {22, 36, 4}, {23, 40, 4}};
    const VkSpecializationInfo info{11, in, sizeof says, &says};
    // (a driver takes half a second and more for one: they are written down first, and made side by side)
    struct Wish { Pipe pipe; Says says; VkPipeline* to; };
    std::vector<Wish> wishes;
    std::vector<VkShaderModule> made;
    const auto shader = [&](const uint32_t* code, size_t bytes) { return made.emplace_back(gpu.shader(code, bytes)); };
    Pipe p;
    p.pass = to.pass, p.subpass = to.subpass, p.samples = to.samples, p.vertexSays = p.fragmentSays = &info, p.blends.assign(to.ink ? 2 : 1, Pipe::solid());
    p.layout = groundPipes, p.runs = {{0, sizeof(Corner), VK_VERTEX_INPUT_RATE_VERTEX}, {1, sizeof(shaders::Placed), VK_VERTEX_INPUT_RATE_INSTANCE}};
    const auto small = VK_FORMAT_R8G8B8A8_UNORM;
    p.inputs = {{0, 0, VK_FORMAT_R32G32B32_SFLOAT, offsetof(Corner, at)}, {1, 0, VK_FORMAT_R16G16B16A16_SNORM, offsetof(Corner, normal)}, {2, 0, VK_FORMAT_R16G16_SNORM, offsetof(Corner, above)}, {3, 0, VK_FORMAT_R32_SFLOAT, offsetof(Corner, morph)}, {4, 0, small, offsetof(Corner, share)}, {5, 0, small, offsetof(Corner, share) + 4}, {6, 0, small, offsetof(Corner, over)}, {7, 0, small, offsetof(Corner, over) + 4}, {8, 0, small, offsetof(Corner, lies)}, {9, 0, small, offsetof(Corner, lands)}, {11, 1, VK_FORMAT_R32G32B32A32_SFLOAT, offsetof(shaders::Placed, tile)}};
    p.vertex = shader(SPV(shaders::ground_vert)), p.fragment = to.ink ? shader(SPV(shaders::ground_ink_frag)) : shader(SPV(shaders::ground_frag));
    const auto wish = [&](VkPipeline& into) { wishes.push_back({p, says, &into}); };
    const auto each = [&](std::array<VkPipeline, 8>& of) { for (uint32_t k = 0; k < 8; k++) says.fallen = k & 1, says.sides = k >> 1 & 1, says.lamps = k >> 2, wish(of[k]); };
    each(soil);
    p.inputs.insert(p.inputs.end(), {{10, 0, small, offsetof(Corner, wood)}, {12, 1, VK_FORMAT_R32G32B32A32_SFLOAT, offsetof(shaders::Placed, facet)}, {13, 1, VK_FORMAT_R32_SINT, offsetof(shaders::Placed, first)}});
    p.vertex = shader(SPV(shaders::wooded_vert)), p.fragment = to.ink ? shader(SPV(shaders::wooded_ink_frag)) : shader(SPV(shaders::wooded_frag));
    each(wooded);
    p.layout = waterPipes, p.cull = VK_CULL_MODE_NONE, p.blends.assign(to.ink ? 2 : 1, Pipe::over());
    p.runs = {{0, sizeof(Drop), VK_VERTEX_INPUT_RATE_VERTEX}}, p.inputs = {{0, 0, VK_FORMAT_R32G32B32_SFLOAT, offsetof(Drop, at)}, {1, 0, VK_FORMAT_R32_SFLOAT, offsetof(Drop, depth)}, {2, 0, VK_FORMAT_R32G32_SFLOAT, offsetof(Drop, flow)}, {3, 0, VK_FORMAT_R32G32B32_SFLOAT, offsetof(Drop, of)}};
    const auto dark = to.ink ? shader(SPV(shaders::water_ink_frag)) : shader(SPV(shaders::water_frag)), lit = to.ink ? shader(SPV(shaders::lit_ink_frag)) : shader(SPV(shaders::lit_frag));
    const auto both = [&](std::array<VkPipeline, 2>& of) { p.fragment = dark, wish(of[0]), p.fragment = lit, wish(of[1]); };
    p.vertex = shader(SPV(shaders::water_vert)), both(nearWater);
    // (the sea past the edge lies in the place's own where the two meet, and a little nearer)
    p.vertex = shader(SPV(shaders::open_vert)), p.biased = true, both(openWater), p.biased = false;
    p.layout = airPipes, p.runs.clear(), p.inputs.clear(), p.writes = false, p.blends.assign(to.ink ? 2 : 1, Pipe::solid());
    p.vertex = shader(SPV(shaders::sky_vert)), p.fragment = to.ink ? shader(SPV(shaders::sky_ink_frag)) : shader(SPV(shaders::sky_frag)), wish(air);
    p.pass = paints, p.subpass = 0, p.samples = VK_SAMPLE_COUNT_1_BIT, p.depth = false, p.blends.assign(1, Pipe::solid()), p.vertexSays = nullptr;
    p.vertex = shader(SPV(shaders::whole_vert)), p.fragment = shader(SPV(shaders::mirror_frag)), wish(mirrorPipe);
    p.layout = trainPipes, p.fragmentSays = nullptr, p.fragment = shader(SPV(shaders::ripples_frag)), wish(ripplePipe);
    std::atomic<size_t> next{0};
    std::mutex one;
    std::exception_ptr broke;
    const auto work = [&] {
      for (size_t i; (i = next++) < wishes.size();) try {
        Wish& w = wishes[i];
        const VkSpecializationInfo is{11, in, sizeof w.says, &w.says};
        if (w.pipe.vertexSays) w.pipe.vertexSays = &is;
        if (w.pipe.fragmentSays) w.pipe.fragmentSays = &is;
        *w.to = w.pipe.make(gpu);
      } catch (...) { const std::lock_guard<std::mutex> l(one); broke = std::current_exception(); }
    };
    std::vector<std::thread> hands(std::clamp<size_t>(std::thread::hardware_concurrency() / 2, 1, 8) - 1);
    for (auto& h : hands) h = std::thread(work);
    work();
    for (auto& h : hands) h.join();
    for (auto m : made) gpu.vk.DestroyShaderModule(gpu.host.device, m, nullptr);
    if (broke) std::rethrow_exception(broke);
  }
  void dropPipes() {
    std::vector<VkPipeline> all{air, mirrorPipe, ripplePipe};
    for (const auto& of : {soil, wooded}) all.insert(all.end(), of.begin(), of.end());
    for (const auto& of : {nearWater, openWater}) all.insert(all.end(), of.begin(), of.end());
    gpu.later([g = &gpu, ps = std::move(all)] { for (auto p : ps) g->vk.DestroyPipeline(g->host.device, p, nullptr); });
  }

  /** Sends a layer of a picture, all its levels one after the other. `was`: how it lies now; one that is read is waited for. */
  void send(VkCommandBuffer cmd, const Image& i, const void* from, size_t bytes, uint32_t texel, VkImageLayout was, uint32_t layer = 0, uint32_t levels = ~0u) {
    const uint32_t n = std::min(levels, i.levels);
    const Gpu::Sent s = gpu.sent((const uint8_t*)from, bytes);
    std::vector<VkBufferImageCopy> parts;
    VkDeviceSize at = s.offset;
    for (uint32_t l = 0; l < n; l++) {
      const uint32_t w = std::max(1u, i.width >> l), h = std::max(1u, i.height >> l);
      parts.push_back({at, 0, 0, {VK_IMAGE_ASPECT_COLOR_BIT, l, layer, 1}, {}, {w, h, 1}}), at += (VkDeviceSize)w * h * texel;
    }
    if (at - s.offset != bytes) throw Refused("a picture that is not as large as it says");
    gpu.turn(cmd, i.image, was, TAKES, LOOKS, 0, SENDS, VK_ACCESS_TRANSFER_WRITE_BIT, VK_IMAGE_ASPECT_COLOR_BIT, 0, n, layer, 1);
    gpu.vk.CmdCopyBufferToImage(cmd, s.buffer, i.image, TAKES, (uint32_t)parts.size(), parts.data());
    gpu.turn(cmd, i.image, TAKES, READ, SENDS, VK_ACCESS_TRANSFER_WRITE_BIT, LOOKS, VK_ACCESS_SHADER_READ_BIT, VK_IMAGE_ASPECT_COLOR_BIT, 0, n, layer, 1);
  }
  Image sent(VkCommandBuffer cmd, VkFormat format, uint32_t wide, uint32_t high, const std::vector<uint8_t>& data) { const Image i = picture(format, wide, high, levelsOf(std::max(wide, high))); send(cmd, i, data.data(), data.size(), 4, NEW); return i; }
  Image sent(VkCommandBuffer cmd, const Grid& g) { const Image i = picture(VK_FORMAT_R16G16_SFLOAT, g.wide, g.high); send(cmd, i, g.data.data(), g.data.size() * 2, 4, NEW); return i; }
  /** Room for more surfaces: all of them once over, which is seldom. */
  void deepen(VkCommandBuffer cmd, uint32_t deep) {
    for (auto* o : {&colors, &details}) {
      const Image was = *o, is = sheets(was.format, deep);
      gpu.turn(cmd, was.image, READ, GIVES, LOOKS | SENDS, VK_ACCESS_TRANSFER_WRITE_BIT, SENDS, VK_ACCESS_TRANSFER_READ_BIT), gpu.turn(cmd, is.image, NEW, TAKES, VK_PIPELINE_STAGE_TOP_OF_PIPE_BIT, 0, SENDS, VK_ACCESS_TRANSFER_WRITE_BIT);
      std::vector<VkImageCopy> parts;
      for (uint32_t l = 0; l < was.levels; l++) parts.push_back({{VK_IMAGE_ASPECT_COLOR_BIT, l, 0, was.layers}, {}, {VK_IMAGE_ASPECT_COLOR_BIT, l, 0, was.layers}, {}, {std::max(1u, was.width >> l), std::max(1u, was.height >> l), 1}});
      gpu.vk.CmdCopyImage(cmd, was.image, GIVES, is.image, TAKES, (uint32_t)parts.size(), parts.data());
      gpu.turn(cmd, is.image, TAKES, READ, SENDS, VK_ACCESS_TRANSFER_WRITE_BIT, LOOKS, VK_ACCESS_SHADER_READ_BIT);
      gpu.dropLater(*o), *o = is;
    }
  }

  // ---- surfaces ---------------------------------------------------------------------------------------------------------
  uint32_t layer(const std::string& id, double near) {
    const auto at = std::find(layers.begin(), layers.end(), id);
    if (at != layers.end()) return (uint32_t)(at - layers.begin());
    // (more than there is room for: the last one stands for the rest)
    if (layers.size() == COLUMNS) return COLUMNS - 1;
    layers.push_back(id);
    tell((uint32_t)layers.size() - 1, 0, 0);
    Job j = job(What::surface, SURFACE | layers.size(), near);
    j.id = id, j.size = (uint32_t)stage.quality().texture, ask(std::move(j));
    return (uint32_t)layers.size() - 1;
  }
  /** Writes down what a surface is; `there`: whether its pictures are. */
  void tell(uint32_t l, float deep, float there) {
    const auto k = kind(place, layers[l], std::max(0.0, year));
    if (!k) { told.why = k.why; return; }
    for (uint32_t row = 0; row < ROWS; row++) for (uint32_t c = 0; c < 4; c++) kinds[(row * COLUMNS + l) * 4 + c] = row * 4 + c < k->size() ? (float)(*k)[row * 4 + c] : 0;
    for (uint32_t c = 0; c < 3; c++) { const auto at = [&](uint32_t row) -> float& { return kinds[(row * COLUMNS + l) * 4 + c]; }; at(3) *= at(4) / std::max(at(2), 0.01f); }
    kinds[l * 4 + 1] = deep, kinds[l * 4 + 3] = there;
  }

  // ---- the ground -------------------------------------------------------------------------------------------------------
  void build(VkCommandBuffer cmd, Done& d) {
    auto p = std::make_unique<Plot>();
    p->key = d.job.key, p->seen = d.job.seen, p->used = frame, p->stale = old(d.version, d.job.seen);
    if (d.soil) {
      const Soil& s = *d.soil;
      p->corners = (uint32_t)s.corners.size(), p->count = (uint32_t)s.index.size(), p->wood = s.wood, p->usual = s.usual, p->snow = s.snow;
      p->first = corners.take(cmd, p->corners), corners.put(cmd, p->first, s.corners.data(), p->corners);
      const auto had = usualAt.find(s.index.size());
      if (s.usual && had != usualAt.end()) p->index = had->second;
      else {
        p->index = triangles.take(cmd, p->count), triangles.put(cmd, p->index, s.index.data(), p->count);
        if (s.usual) usualAt[s.index.size()] = p->index;
      }
      const float x0 = (float)s.box[0], z0 = (float)s.box[1], x1 = (float)s.box[2], z1 = (float)s.box[3];
      p->mid = {(x0 + x1) / 2, (s.low + s.high) / 2, (z0 + z1) / 2}, p->half = {(x1 - x0) / 2, (s.high - s.low) / 2, (z1 - z0) / 2};
      if (s.palette.size() <= 4) p->says.layers[1] = ~0u;
      for (size_t q = 0; q < s.palette.size() && q < 8; q++) {
        const uint32_t l = layer(s.palette[q], 20 + p->half.x * 0.05), shift = (uint32_t)(q & 3) * 8;
        p->says.layers[q >> 2] |= l << shift, p->says.layers[2 + (q >> 2)] |= numberOf(l) << shift, p->rock |= kinds[(COLUMNS + l) * 4] > 0;
      }
      const shaders::Placed at{{(float)std::pow(2, d.job.seen.tile.level), d.job.seen.country ? 2.0f : s.wood ? 1.0f : 0.0f, std::max(1.0f, std::min(s.side, std::round(4 / s.step))), s.side}, {x0, z0, s.step, 0}, (int32_t)p->first};
      p->place = places.take(cmd, 1), places.put(cmd, p->place, &at, 1);
    }
    auto& at = plots[p->key];
    if (at) drop(*at);
    asked.erase(p->key), at = std::move(p), dirty = true;
  }
  /** The surface's own number, whatever layer it has here: what is said of it stands in the table of kinds. */
  uint32_t numberOf(uint32_t l) const { return (uint32_t)kinds[(1 * COLUMNS + l) * 4 + 2]; }
  void drop(const Plot& p) {
    if (p.first == NONE) return;
    corners.give(p.first, p.corners), places.give(p.place, 1);
    if (!p.usual) triangles.give(p.index, p.count);
  }
  double nearOf(const Seen& s) const {
    if (!s.country && s.tile.level == facts.top) return 0;
    const double side = facts.side * std::pow(2, s.tile.level), dx = (s.tile.i + 0.5) * side - eye.x, dz = (s.tile.j + 0.5) * side - eye.z, half = side / 2;
    return (dx * way.x + dz * way.z < -half * 1.5 ? 4 : 1) * (std::max(0.0, std::hypot(dx, dz) - half * 1.4) + 1);
  }
  /** Whether a tile has no ground of its kind on it at all: past the place, or for the country's within it. */
  bool nowhere(bool country, int level, int i, int j) const {
    const double s = facts.side * std::pow(2, level), x0 = i * s, z0 = j * s, x1 = x0 + s, z1 = z0 + s, hx = facts.around[0], hz = facts.around[1];
    return country ? x0 >= -hx && z0 >= -hz && x1 <= hx && z1 <= hz : x0 >= hx || z0 >= hz || x1 <= -hx || z1 <= -hz;
  }
  /** What finer tiles there are that cover all of one. */
  bool finer(bool country, int level, int i, int j, int deep, std::vector<Plot*>& out) {
    if (!level) return false;
    const size_t was = out.size();
    for (int q = 0; q < 4; q++) {
      const int a = i * 2 + (q & 1), b = j * 2 + (q >> 1);
      const auto at = plots.find(keyOf(level - 1, a, b, country ? COUNTRY : 0));
      if (at != plots.end()) { out.push_back(at->second.get()); continue; }
      if (nowhere(country, level - 1, a, b) || (deep && finer(country, level - 1, a, b, deep - 1, out))) continue;
      out.resize(was);
      return false;
    }
    return true;
  }
  /**
   * Shows what is wanted, and where that is not made yet the least that lies over the same ground: the finer tiles there were before, or
   * the coarser one. So there is never a hole once there was ground, nor two tiles in one place; and one that is missing makes only its own neighbourhood coarse.
   */
  void settle() {
    std::unordered_map<uint64_t, Seen> names;
    std::unordered_set<uint64_t> within;
    int top = 0;
    const auto of = [](bool country) { return country ? COUNTRY : 0; };
    for (const Seen& s : want) names.emplace(keyOf(s.tile, of(s.country)), s), top = std::max(top, (int)s.tile.level);
    for (const Seen& s : want) for (int l = (int)s.tile.level + 1; l <= top; l++) within.insert(keyOf(l, (int)s.tile.i >> (l - (int)s.tile.level), (int)s.tile.j >> (l - (int)s.tile.level), of(s.country)));
    left = 0;
    for (const auto& [k, s] : names) {
      const auto at = plots.find(k);
      if ((at == plots.end() || at->second->stale || (s.wood && at->second->first != NONE && !at->second->wood)) && !failed.count(k)) left++, seek(k, s);
    }
    const std::function<bool(bool, int, int, int, std::vector<Plot*>&)> cover = [&](bool country, int level, int i, int j, std::vector<Plot*>& out) {
      const uint64_t k = keyOf(level, i, j, of(country));
      const auto at = plots.find(k);
      Plot* m = at == plots.end() ? nullptr : at->second.get();
      if (names.count(k)) { if (m) out.push_back(m); return m || finer(country, level, i, j, 2, out); }
      if (!within.count(k)) return true;
      const size_t was = out.size();
      bool whole = true;
      for (int q = 0; q < 4; q++) whole = cover(country, level - 1, i * 2 + (q & 1), j * 2 + (q >> 1), out) && whole;
      if (!whole && m) return out.resize(was), out.push_back(m), true;
      return whole;
    };
    std::map<uint64_t, Seen> roots;
    for (const Seen& s : want) {
      const int l = (int)s.tile.level, up = s.country ? top : (int)facts.top;
      Seen r{{(double)up, (double)((int)s.tile.i >> (up - l)), (double)((int)s.tile.j >> (up - l))}, s.country, s.country};
      roots.emplace(keyOf(r.tile, of(s.country)), r);
    }
    std::vector<Plot*> show;
    std::unordered_set<uint64_t> kept;
    for (auto& [k, r] : roots) {
      const bool whole = cover(r.country, (int)r.tile.level, (int)r.tile.i, (int)r.tile.j, show);
      // where there is nothing yet, first of all the coarsest there is of the place, so that nobody looks through a hole for long
      if (whole || r.country || names.count(k) || failed.count(k)) continue;
      const double side = facts.side * std::pow(2, r.tile.level);
      r.wood = fineTo() * std::pow(2, r.tile.level) + side * 1.5 > stage.quality().reach * woodsAt[0];
      kept.insert(k);
      if (const auto at = plots.find(k); at == plots.end() || at->second->stale) seek(k, r);
    }
    for (auto& [k, p] : plots) p->shown = false;
    for (Plot* p : show) p->shown = true, p->used = frame;
    for (auto& [k, p] : plots) if (names.count(k) || kept.count(k)) p->used = frame;
    forget([&](const Job& j) { return j.what == What::ground && !names.count(j.key) && !kept.count(j.key); });
    // of what was made and is not shown so much is kept as an eye that turns back would ask for again
    std::vector<Plot*> spare;
    for (auto& [k, p] : plots) if (p->used != frame && (p->seen.country || p->seen.tile.level < facts.top)) spare.push_back(p.get());
    const size_t most = std::max<size_t>(24, want.size() / 2);
    if (spare.size() > most) {
      std::sort(spare.begin(), spare.end(), [](const Plot* a, const Plot* b) { return a->used > b->used; });
      for (size_t i = most; i < spare.size(); i++) { const uint64_t k = spare[i]->key; drop(*spare[i]), plots.erase(k); }
    }
    dirty = false;
  }
  void seek(uint64_t k, const Seen& s) {
    if (asked.count(k)) return;
    Job j = job(What::ground, k, nearOf(s));
    j.seen = s, ask(std::move(j));
  }
  /** What is not wanted any more is not made either; and what is comes in the order in which it is wanted now. */
  template <class Of> void forget(Of gone) {
    std::lock_guard<std::mutex> l(lock);
    std::vector<Job> stay;
    for (Job& j : queue) {
      if (gone(j)) { asked.erase(j.key); continue; }
      if (j.what == What::ground) j.near = nearOf(j.seen);
      stay.push_back(std::move(j));
    }
    queue.swap(stay);
  }

  // ---- the water --------------------------------------------------------------------------------------------------------
  void fill(VkCommandBuffer cmd, Done& d) {
    Pond p;
    p.tile = d.job.tile, p.last = frame, p.stale = old(d.version, p.tile);
    // (sent as it will lie, if that is known: to stitch a whole sea at once is work that is seen)
    const auto is = std::find_if(goal.begin(), goal.end(), [&](const Wet& w) { return keyOf(w.tile, WATER) == d.job.key; });
    for (Pool& q : d.pools) {
      if (q.index.empty()) continue;
      Lay l;
      l.open = q.open, l.corners = (uint32_t)q.corners.size(), l.first = drops.take(cmd, l.corners), drops.put(cmd, l.first, q.corners.data(), l.corners);
      l.order = std::move(q.index), l.rims = std::move(q.rims), l.mid = q.mid, l.radius = q.radius;
      if (is != goal.end()) lie(l, (int)is->seams);
      l.index = waves.take(cmd, (uint32_t)l.order.size()), waves.put(cmd, l.index, l.order.data(), (uint32_t)l.order.size());
      p.parts.push_back(std::move(l));
    }
    // (one that is made anew is seen where the old one was)
    if (const auto at = ponds.find(d.job.key); at != ponds.end()) p.shown = at->second.shown, dry_(at->second);
    ponds[d.job.key] = std::move(p), asked.erase(d.job.key), goalShown = false;
  }
  void dry_(const Pond& p) { for (const Lay& l : p.parts) drops.give(l.first, l.corners), waves.give(l.index, (uint32_t)l.order.size()); }
  /** Lays the edges of a tile along the wider squares beside it, or lets them go. */
  static void lie(Lay& l, int is) {
    for (size_t q = 0; q < l.rims.size() && q < 4; q++) if ((l.seams ^ is) >> q & 1) for (size_t i = 0; i + 2 < l.rims[q].size(); i += 3) l.order[l.rims[q][i]] = is >> q & 1 ? l.rims[q][i + 2] : l.rims[q][i + 1];
    l.seams = is;
  }
  /** What the card may still be drawing from stays as it is: it is written anew elsewhere. */
  void stitch(VkCommandBuffer cmd, Lay& l, int is) {
    if (l.seams == is) return;
    const uint32_t n = (uint32_t)l.order.size();
    lie(l, is), waves.give(l.index, n), l.index = waves.take(cmd, n), waves.put(cmd, l.index, l.order.data(), n);
  }
  void pour(VkCommandBuffer cmd) {
    // (a goal is reached before the next is set, so that one who flies fast still sees water)
    if (!dry && !next.empty()) goal = std::move(next), next.clear(), goalShown = false;
    dry = 0;
    for (const Wet& w : goal) {
      const uint64_t k = keyOf(w.tile, WATER);
      if (const auto at = ponds.find(k); at != ponds.end()) { at->second.last = frame; if (!at->second.stale) continue; }
      if (failed.count(k)) continue;
      dry++;
      if (asked.count(k)) continue;
      const double s = facts.side * std::pow(2, w.tile.level);
      Job j = job(What::water, k, std::hypot((w.tile.i + 0.5) * s - eye.x, (w.tile.j + 0.5) * s - eye.z) + 50);
      j.tile = w.tile, ask(std::move(j));
    }
    if (goalShown || goal.empty() || (dry && anyShown)) return;
    // (the first of it is shown as it comes)
    for (auto& [k, p] : ponds) p.shown = false;
    for (const Wet& w : goal) if (const auto at = ponds.find(keyOf(w.tile, WATER)); at != ponds.end()) {
      at->second.shown = true;
      if (!dry) for (Lay& l : at->second.parts) stitch(cmd, l, (int)w.seams);
    }
    if (dry) return;
    goalShown = anyShown = true;
    std::vector<std::pair<uint64_t, uint64_t>> spare;
    for (const auto& [k, p] : ponds) if (!p.shown) spare.push_back({p.last, k});
    std::sort(spare.begin(), spare.end());
    for (size_t i = 0; i + 24 < spare.size(); i++) dry_(ponds[spare[i].second]), ponds.erase(spare[i].second);
  }

  // ---- a frame ----------------------------------------------------------------------------------------------------------
  void light(Frame& f, const State& s) {
    const M4 back = undone(f.view);
    eye = back.at({0, 0, 0}), way = back.along({0, 0, -1});
    auto m = flexenv::moment(place, s, options.look, begun ? facts.low : 0, {{eye.x, eye.y, eye.z}, water}, 14);
    if (!m) throw Refused(m.why);
    const Light& l = m->light;
    const V3 above = v3(l.above), below = v3(l.below);
    // (light is counted here as three.js counts it: a white wall that the sun shines on squarely is `sun / pi` bright)
    f.time = s.time, f.sunTo = v3(l.sunTo), f.sun = v3(l.sun) * PI, f.secondTo = v3(l.secondTo), f.second = v3(l.second) * PI;
    f.sky = {}, f.sky[0] = (above + below) * 0.5f, f.sky[1] = (above - below) * 0.5f;
    f.fog = v3(l.fog), f.glow = v3(l.glow), f.hue = v3(l.hue), f.thick = (float)l.thick, f.thins = (float)l.thins, f.ground = (float)l.floor;
    f.exposure = (float)l.exposure, f.tone = l.film ? Tone::film : Tone::plain;
    f.wind = {(float)(l.wind[0] * l.speed), (float)(l.wind[1] * l.speed), (float)l.gusts, l.run};
    f.under = {(float)l.level, (float)l.murk, l.drowned, v3(l.underColor), v3(l.underFades)};
    f.lying = {(float)l.snow, (float)l.line, (uint32_t)l.seed, (float)l.wet, (float)l.pools};
    f.hills = {}, f.clouds = {};
    if (hills) f.hills.view = hills.view, f.hills.from[0] = hillsAt[0], f.hills.from[1] = hillsAt[1], f.hills.size[0] = f.hills.size[1] = hillsSize;
    if (clouds) f.clouds = {clouds.view, {(float)l.drift[0], (float)l.drift[1]}, (float)l.cloudFrom, (float)l.cloudTakes};
    if (m->turned) hillsWanted = true, hillsTo = l.sunTo;
    if (m->changed) mirrorDue = true;
    state = s, now = std::move(*m);
  }
  State state;
  double woodsAt[2] = {0.72, 0.98};

  void prepare(VkCommandBuffer cmd) {
    if (!now) throw Refused("a place was not told what moment it is: `light` comes before `stage.begin`");
    frame++;
    const Quality& q = stage.quality();
    const bool had = !!mine;
    {
      std::lock_guard<std::mutex> l(lock);
      mine = land;
      for (Done& d : done) arrived.push_back(std::move(d));
      done.clear();
      if (!alive) told.why = wrong, told.stopped = true;
    }
    if (mine && !had) bring(place, mine);
    if (fresh) begin(cmd);
    size_t bytes = 0;
    for (size_t i = 0; i < arrived.size() && (!bytes || bytes + arrived[0].bytes <= options.sent);) { bytes += arrived[0].bytes, take(cmd, arrived[0]), arrived.pop_front(); }
    if (begun) {
      const double tide = state.tide.value_or(0), flood = state.flood.value_or(0);
      if (!asked.count(CHOOSE) && (length(eye - chosenAt) > fineTo() * 0.008f || std::fabs(tide - chosenTide) + std::fabs(flood - chosenFlood) > 0.02)) {
        Job j = job(What::choose, CHOOSE, -1);
        j.state = state, j.at = {eye.x, eye.y, eye.z}, j.fine = fineTo(), j.reach = q.reach, j.wet = wetTo(), j.least = q.reach < 1200 ? 0 : facts.step > 1 ? -2 : -1;
        chosenAt = eye, chosenTide = tide, chosenFlood = flood, ask(std::move(j));
      }
      if (shoreWanted && !asked.count(SHORE)) shoreWanted = false, ask(job(What::shore, SHORE, 2));
      if (hillsWanted && !asked.count(HILLS)) { Job j = job(What::hills, HILLS, 1); j.at = hillsTo, hillsWanted = false, ask(std::move(j)); }
      if (std::fabs(now->light.year - year) >= 0.01 && !asked.count(WOODS)) {
        Job j = job(What::woods, WOODS, 30);
        year = j.year = now->light.year, ask(std::move(j));
        for (uint32_t l = 0; l < layers.size(); l++) tell(l, kinds[l * 4 + 1], kinds[l * 4 + 3]);
      }
      if (now->light.snow > 0) layer("snow", 10);
      if (dirty) settle();
      pour(cmd);
      if (asked.empty() && arrived.empty()) dirt.clear();
    }
    if (woodsNew) send(cmd, woodMap, woods.data(), woods.size() * 4, 16, fresh ? NEW : READ), woodsNew = false;
    fresh = false;
    say(), bindAll(), paint(cmd);
    gpu.barrier(cmd, SENDS, VK_ACCESS_TRANSFER_WRITE_BIT, VK_PIPELINE_STAGE_VERTEX_INPUT_BIT, VK_ACCESS_VERTEX_ATTRIBUTE_READ_BIT | VK_ACCESS_INDEX_READ_BIT);
    look();
  }
  /** What has to be there before anything is drawn or bound. */
  void begin(VkCommandBuffer cmd) {
    const uint8_t dark[4] = {0, 0, 0, 0};
    send(cmd, none, dark, 4, 4, NEW);
    for (const Image* i : {&colors, &details}) gpu.turn(cmd, i->image, NEW, READ, VK_PIPELINE_STAGE_TOP_OF_PIPE_BIT, 0, LOOKS, VK_ACCESS_SHADER_READ_BIT);
    std::vector<uint16_t> o;
    for (int j = 0; j < 43; j++) for (int i = 0; i < 72; i++) { const uint16_t a = (uint16_t)(j * 73 + i), b = (uint16_t)(a + 73); for (int c : {(int)a, a + 1, (int)b, (int)b, a + 1, b + 1}) o.push_back((uint16_t)c); }
    gpu.put(cmd, dome.buffer, 0, o.data(), o.size() * 2);
    const auto w = woodsFrom();
    if (w) woodsAt[0] = (*w)[0], woodsAt[1] = (*w)[1];
  }
  void take(VkCommandBuffer cmd, Done& d) {
    const uint64_t k = d.job.key;
    if (!d.why.empty()) told.why = d.why, failed.insert(k);
    // (what nobody waits for any more; and what could not be made is not waited for either: what lies over it stays)
    if (!asked.count(k) || !d.why.empty()) { asked.erase(k), dirty = true; return; }
    switch (d.job.what) {
      case What::begin: {
        Beginning& b = *d.begun;
        const auto bytes = [&](const std::vector<uint8_t>& p) { return sent(cmd, VK_FORMAT_R8G8B8A8_UNORM, 256, 256, p); };
        facts = b.facts, blots = bytes(b.blots), crowns = bytes(b.crowns), foam = bytes(b.foam), clouds = bytes(b.clouds), shore = sent(cmd, b.shore), shoreBy = b.shore.by;
        if (b.country.wide) country = sent(cmd, b.country), countryBy = b.country.by;
        else countryBy = shoreBy;
        trains[0] = std::move(b.trains[0]), trains[1] = std::move(b.trains[1]), begun = true;
        break;
      }
      case What::choose: want = std::move(d.chosen.ground), next = std::move(d.chosen.water), water = d.chosen.over, dirty = true; break;
      case What::hills: {
        const auto h = halves(d.hills.data);
        const uint32_t n = (uint32_t)d.hills.points;
        const bool had = (bool)hills;
        if (!had) hills = picture(VK_FORMAT_R16G16_SFLOAT, n, n);
        send(cmd, hills, h.data(), h.size() * 2, 4, had ? READ : NEW), hillsAt[0] = hillsAt[1] = (float)d.hills.from, hillsSize = (float)d.hills.wide;
        break;
      }
      // (what lies on the beds goes by what was dug, too)
      case What::shore: facts = d.facts, gpu.dropLater(shore), shore = sent(cmd, d.shore), shoreBy = d.shore.by; break;
      case What::woods: woods = std::move(d.woods), woodsNew = true; break;
      case What::surface: {
        const uint32_t l = (uint32_t)(k & 0xff) - 1;
        if (l >= colors.layers) deepen(cmd, std::min(COLUMNS, std::max(l + 1, colors.layers + 8)));
        send(cmd, colors, d.color.data(), d.color.size(), 4, READ, l), send(cmd, details, d.detail.data(), d.detail.size(), 4, READ, l), tell(l, (float)d.deep, 1);
        // (the last and smallest of its pictures is one point)
        for (size_t c = 0; c < 3; c++) kinds[(OVER * COLUMNS + l) * 4 + c] = 1 / std::max(lightOf(d.color[d.color.size() - 4 + c]), 0.003f);
        break;
      }
      case What::ground: build(cmd, d); return;
      case What::water: fill(cmd, d); return;
    }
    asked.erase(k);
  }

  /** Tells the shaders of the moment. */
  void say() {
    const Told& t = now->told;
    const Light& l = now->light;
    const Frame& f = stage.frame;
    const float under = l.drowned ? std::min(1.0f, std::max(0.0f, (float)l.sunTo[1] * 4)) : 0, fine = fineTo(), reach = stage.quality().reach;
    shaders::Ground g{};
    put(g.uEye, std::array{(double)eye.x, std::max({facts.low - eye.y, 0.0, eye.y - facts.high}), (double)eye.z, (double)fine}), put(g.uFrom, std::array{eye.x, eye.y, eye.z});
    put(g.uFarWood, std::array{reach * woodsAt[0], reach * woodsAt[1]}), put(g.uPlace, facts.around), put(g.uShade, t.uShade), put(g.uShadowTint, t.uShadowTint), put(g.uMore, t.uMore), put(g.uAbove, t.uAbove), put(g.uBelow, t.uBelow), put(g.uLine, t.uLine), put(g.uGrade, t.uGrade), put(g.uGround, t.uGround), put(g.uShore, t.uShore);
    g.uPoster = (float)t.uPoster, g.uExpose = (float)t.uExpose, g.uNet = under;
    if (const auto at = std::find(layers.begin(), layers.end(), "snow"); at != layers.end()) g.uSnowLayer = (float)(at - layers.begin());
    static_assert(sizeof g.uKindOf == COLUMNS * (ROWS + 1) * 16);
    std::memcpy(g.uKindOf, kinds.data(), sizeof g.uKindOf);
    std::memcpy(groundTold[stage.slot()].memory.at, &g, sizeof g);

    shaders::Water w{};
    put(w.uLie, std::array{t.uTide, t.uFlood, (double)wetTo(), facts.step});
    if (t.uWaves.size() * 4 == sizeof w.uWaves) std::memcpy(w.uWaves, t.uWaves.data(), sizeof w.uWaves);
    if (t.uWaveAgo.size() * 4 == sizeof w.uWaveAgo) std::memcpy(w.uWaveAgo, t.uWaveAgo.data(), sizeof w.uWaveAgo);
    for (size_t i = 0; i < std::size(w.uIceAt) && i < t.uIceAt.size(); i++) w.uIceAt[i][0] = t.uIceAt[i];
    w.uWaveTime = (float)t.uWaveTime, w.uWaveCount = shaders::TRAINS, w.uSurf = (float)t.uSurf, w.uDrops = (float)t.uDrops, w.uWeed = (float)t.uWeed, w.uRun = (float)t.uRun, w.uExpose = (float)t.uExpose, w.uSkyMost = (float)t.uSkyMost, w.uClear = 1;
    put(w.uShoreBy, shoreBy), put(w.uCountryBy, countryBy), put(w.uHalf, std::array{facts.size[0] / 2, facts.size[1] / 2, facts.highest}), put(w.uFoam, t.uFoam), put(w.uShadeOf, t.uShadeOf), put(w.uTakes, t.uTakes), put(w.uTint, t.uTint), put(w.uSteep, t.uSteep), put(w.uWind, t.uWind);
    put(w.uAbove, t.uAbove), put(w.uBelow, t.uBelow), put(w.uLine, t.uLine), put(w.uGrade, t.uGrade), put(w.uZenith, t.uZenith), put(w.uHorizon, t.uHorizon), put(w.uGlow, t.uGlow);
    put(w.uSkyRay, t.uSkyRay), put(w.uSkyMie, t.uSkyMie), put(w.uSkyLost, t.uSkyLost), put(w.uSkyNight, t.uSkyNight), put(w.uSkyEdge, t.uSkyEdge), put(w.uOwnDay, t.uOwnDay), put(w.uOwnEdge, t.uOwnEdge), put(w.uOwnDusk, t.uOwnDusk), put(w.uSkyMore, t.uSkyMore);
    rows(w.uTo, t.uTo), rows(w.uLight, t.uLight), rows(w.uBedOf, std::vector(facts.beds.begin(), facts.beds.end()));
    // (the lens as three.js has it: up is up in it)
    std::memcpy(w.uClip, f.projection.m, sizeof w.uClip), w.uClip[5] = std::fabs(w.uClip[5]);
    put(w.uSight, std::array{f.near_, f.far_, 2.0f}), put(w.uSeen, std::array{1 / std::max(1.0f, f.width), 1 / std::max(1.0f, f.height), 0.0f, 0.0f});
    std::memcpy(waterTold[stage.slot()].memory.at, &w, sizeof w);
  }
  void bindAll() {
    const uint32_t s = stage.slot();
    const auto shown = [&](VkDescriptorSet set, std::array<VkImageView, 8>& was, uint32_t at, VkSampler by, const Image& i, bool there = true) { const VkImageView v = i && there ? i.view : none.view; if (was[at] != v) was[at] = v, gpu.bind(set, at, by, v); };
    using namespace shaders;
    const VkDescriptorSet g = groundSets[s], w = waterSets[s];
    auto &a = groundWas[s], &b = waterWas[s];
    shown(g, a, ground_at::uWoods, points, woodMap), shown(g, a, ground_at::uBlots, round, blots), shown(g, a, ground_at::uRipple, round, ripples.image, ripples.there || begun), shown(g, a, ground_at::uColors, fine, colors), shown(g, a, ground_at::uDetails, fine, details), shown(g, a, ground_at::uCrowns, round, crowns);
    shown(w, b, water_at::uShore, edge, shore), shown(w, b, water_at::uCountry, edge, country ? country : shore), shown(w, b, water_at::uFoamMap, round, foam), shown(w, b, water_at::uChop, round, chop.image, chop.there || begun), shown(w, b, water_at::uWake, round, foam), shown(w, b, water_at::uRipple, round, ripples.image, ripples.there || begun), shown(w, b, water_at::uSkySeen, plain, sky.image);
  }
  void paint(VkCommandBuffer cmd) {
    const uint32_t s = stage.slot();
    if (begun && (painted != now->told.uWaveTime || !ripples.there)) {
      painted = now->told.uWaveTime;
      for (uint32_t i = 0; i < 2; i++) {
        shaders::Trains t{};
        std::memcpy(t.uTrains, trains[i].data(), std::min(sizeof t.uTrains, trains[i].size() * 4)), t.uWaveTime = (float)painted;
        std::memcpy(trainTold[s * 2 + i].memory.at, &t, sizeof t);
        paint(cmd, i ? chop : ripples, ripplePipe, trainPipes, trainSets[s * 2 + i]);
      }
    }
    // (haze and hour go on while nothing has changed by enough: now and then all the same)
    if (!sky.there || mirrorDue || std::fabs(state.time - mirrored) >= 1.5) mirrorDue = false, mirrored = state.time, paint(cmd, sky, mirrorPipe, airPipes, waterSets[s]);
  }
  void paint(VkCommandBuffer cmd, Painted& p, VkPipeline by, VkPipelineLayout layout, VkDescriptorSet set) {
    const Image& i = p.image;
    VkRenderPassBeginInfo b{VK_STRUCTURE_TYPE_RENDER_PASS_BEGIN_INFO};
    b.renderPass = paints, b.framebuffer = p.into, b.renderArea = {{0, 0}, {i.width, i.height}};
    const VkViewport v{0, 0, (float)i.width, (float)i.height, 0, 1};
    const VkDescriptorSet sets[2] = {stage.set(), set};
    gpu.vk.CmdBeginRenderPass(cmd, &b, VK_SUBPASS_CONTENTS_INLINE), gpu.vk.CmdSetViewport(cmd, 0, 1, &v), gpu.vk.CmdSetScissor(cmd, 0, 1, &b.renderArea);
    gpu.vk.CmdBindPipeline(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, by), gpu.vk.CmdBindDescriptorSets(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, layout, 0, 2, sets, 0, nullptr), gpu.vk.CmdDraw(cmd, 3, 1, 0, 0), gpu.vk.CmdEndRenderPass(cmd);
    // and the smaller ones of it, each from the one before
    for (uint32_t l = 1; l < i.levels; l++) {
      gpu.turn(cmd, i.image, NEW, TAKES, LOOKS | SENDS, 0, SENDS, VK_ACCESS_TRANSFER_WRITE_BIT, VK_IMAGE_ASPECT_COLOR_BIT, l, 1);
      const auto size = [&](uint32_t k) { return VkOffset3D{(int32_t)std::max(1u, i.width >> k), (int32_t)std::max(1u, i.height >> k), 1}; };
      const VkImageBlit c{{VK_IMAGE_ASPECT_COLOR_BIT, l - 1, 0, 1}, {{}, size(l - 1)}, {VK_IMAGE_ASPECT_COLOR_BIT, l, 0, 1}, {{}, size(l)}};
      gpu.vk.CmdBlitImage(cmd, i.image, GIVES, i.image, TAKES, 1, &c, VK_FILTER_LINEAR);
      gpu.turn(cmd, i.image, TAKES, GIVES, SENDS, VK_ACCESS_TRANSFER_WRITE_BIT, SENDS, VK_ACCESS_TRANSFER_READ_BIT, VK_IMAGE_ASPECT_COLOR_BIT, l, 1);
    }
    gpu.turn(cmd, i.image, GIVES, READ, SENDS, 0, LOOKS, VK_ACCESS_SHADER_READ_BIT), p.there = true;
  }

  /** What is seen, the nearest of the ground first and the farthest of the water. */
  void look() {
    drawn.clear(), lays.clear();
    for (const auto& [k, p] : plots) if (p->shown && p->first != NONE && stage.seen.box(p->mid, {p->half.x, 0, 0}, {0, p->half.y, 0}, {0, 0, p->half.z})) drawn.push_back(p.get());
    const auto far = [&](const Plot* p) { return std::max(std::fabs(p->mid.x - eye.x) - p->half.x, std::fabs(p->mid.z - eye.z) - p->half.z); };
    std::sort(drawn.begin(), drawn.end(), [&](const Plot* a, const Plot* b) { return a->wood != b->wood ? b->wood : far(a) < far(b); });
    for (const auto& [k, p] : ponds) if (p.shown) for (const Lay& l : p.parts) if (stage.seen.ball(l.mid, l.radius)) lays.push_back({length(l.mid - eye), &l});
    std::sort(lays.begin(), lays.end(), [](const auto& a, const auto& b) { return a.second->open != b.second->open ? a.second->open : a.first > b.first; });
    told.tiles = told.sheets = told.draws = told.triangles = 0, told.meshes = corners.used() + places.used() + triangles.used() + drops.used() + waves.used();
    told.surfaces = (uint64_t)colors.layers * stage.quality().texture * stage.quality().texture * 32 / 3;
    uint32_t paints_ = 0;
    for (uint64_t k : asked) if (k == BEGIN || k == HILLS || k == WOODS || k == SHORE || k & SURFACE) paints_++;
    told.painting = paints_, told.coming = begun ? left + dry + (uint32_t)arrived.size() + (asked.count(CHOOSE) || want.empty() ? 1u : 0u) : 1u;
  }
  void set(VkCommandBuffer cmd, VkPipelineLayout layout, VkDescriptorSet mine) { const VkDescriptorSet sets[2] = {stage.set(), mine}; gpu.vk.CmdBindDescriptorSets(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, layout, 0, 2, sets, 0, nullptr); }
  /** Which of the frame's lamps reach something: a bit for each. `far`: how far a place is from it, squared. */
  template <class Far> std::array<uint32_t, 2> lampsAt(const Far& far) const {
    std::array<uint32_t, 2> on{};
    const auto& all = stage.lamps();
    for (size_t k = 0; k < all.size() && k < 64; k++) if (far(all[k].at) < all[k].reach * all[k].reach) on[k >> 5] |= 1u << (k & 31);
    return on;
  }
  void draw(VkCommandBuffer cmd) {
    if (drawn.empty()) return;
    const VkBuffer from[2] = {corners.buffer(), places.buffer()};
    const VkDeviceSize zero[2] = {0, 0};
    set(cmd, groundPipes, groundSets[stage.slot()]), gpu.vk.CmdBindVertexBuffers(cmd, 0, 2, from, zero), gpu.vk.CmdBindIndexBuffer(cmd, triangles.buffer(), 0, VK_INDEX_TYPE_UINT16);
    VkPipeline by = VK_NULL_HANDLE;
    // (a tile that stays below the snow's line does not ask for it)
    const Light& l = now->light;
    const float line = l.snow <= 0 ? 1e30f : l.line < -5e5 ? -1e30f : (float)l.line - 45;
    for (const Plot* p : drawn) {
      shaders::Tile says = p->says;
      const auto on = lampsAt([&](V3 at) { const V3 d{std::max(std::fabs(at.x - p->mid.x) - p->half.x, 0.0f), std::max(std::fabs(at.y - p->mid.y) - p->half.y, 0.0f), std::max(std::fabs(at.z - p->mid.z) - p->half.z, 0.0f)}; return dot(d, d); });
      const bool lit = on[0] | on[1];
      says.lamps[0] = on[0], says.lamps[1] = on[1];
      if (const VkPipeline is = (p->wood ? wooded : soil)[(l.pools > 0 || p->snow > line) + 2 * p->rock + 4 * lit]; is != by) by = is, gpu.vk.CmdBindPipeline(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, by);
      gpu.vk.CmdPushConstants(cmd, groundPipes, VK_SHADER_STAGE_FRAGMENT_BIT, 0, sizeof says, &says), gpu.vk.CmdDrawIndexed(cmd, p->count, 1, p->index, (int32_t)p->first, p->place);
      told.tiles++, told.draws++, told.triangles += p->count / 3;
    }
  }
  void waters(VkCommandBuffer cmd) {
    set(cmd, airPipes, waterSets[stage.slot()]);
    gpu.vk.CmdBindPipeline(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, air), gpu.vk.CmdBindIndexBuffer(cmd, dome.buffer, 0, VK_INDEX_TYPE_UINT16), gpu.vk.CmdDrawIndexed(cmd, DOME, 1, 0, 0, 0), told.draws++, told.triangles += DOME / 3;
    if (lays.empty()) return;
    // (a lamp's numbers go with the call, which the sky has no use for: it is the slower for them on a card for the hand)
    set(cmd, waterPipes, waterSets[stage.slot()]);
    const VkBuffer from = drops.buffer();
    const VkDeviceSize zero = 0;
    gpu.vk.CmdBindVertexBuffers(cmd, 0, 1, &from, &zero), gpu.vk.CmdBindIndexBuffer(cmd, waves.buffer(), 0, VK_INDEX_TYPE_UINT32);
    VkPipeline by = VK_NULL_HANDLE;
    for (const auto& [far, l] : lays) {
      const auto on = lampsAt([&](V3 at) { const float d = std::max(length(at - l->mid) - l->radius, 0.0f); return d * d; });
      const shaders::Sheet says{{on[0], on[1]}};
      const bool lit = on[0] | on[1];
      if (const VkPipeline is = (l->open ? openWater : nearWater)[lit]; is != by) {
        by = is, gpu.vk.CmdBindPipeline(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, by);
        if (l->open) gpu.vk.CmdSetDepthBias(cmd, 2, 0, 0);
      }
      if (lit) gpu.vk.CmdPushConstants(cmd, waterPipes, VK_SHADER_STAGE_FRAGMENT_BIT, 0, sizeof says, &says);
      gpu.vk.CmdDrawIndexed(cmd, (uint32_t)l->order.size(), 1, l->index, (int32_t)l->first, 0), told.sheets++, told.draws++, told.triangles += (uint32_t)l->order.size() / 3;
    }
  }
};

View::View(Gpu& gpu, Stage& stage, const Target& target, const std::string& model, const ViewOptions& options) : in(std::make_unique<Inside>(gpu, stage, target, model, nullptr, options)) {}
View::View(Gpu& gpu, Stage& stage, const Target& target, const MadePtr& made, const ViewOptions& options) : in(std::make_unique<Inside>(gpu, stage, target, "", made, options)) {}
View::~View() = default;
void View::target(const Target& t) { in->dropPipes(), in->to = t, in->makePipes(); }
double View::place() const { return in->place; }
bool View::ready() const { return !!in->mine; }
const MadePtr& View::made() const { return in->mine; }
Answer<Dirty> View::setGone(const std::vector<AskedGone>& gone) { return in->change({gone, {}}); }
Answer<Dirty> View::setWorks(const std::string& works) { return in->change({{}, works}); }
namespace {
Look finishOf(const Answer<Finishing>& f) {
  Look o;
  if (!f) return o;
  o.line = (float)f->line, o.lineColor = v3(f->lineColor), o.lineOwn = (float)f->lineOwn, o.folds = (float)f->folds, o.hollows = (float)f->hollows, o.bloom = (float)f->bloom, o.corners = (float)f->corners, o.smear = (float)f->smear, o.saturation = (float)f->saturation, o.shadow = v3(f->shadow), o.opens = (float)f->opens;
  return o;
}
}  // namespace
Look View::finish() const { return finishOf(finishing(in->place, in->options.look)); }
Look View::finish(const std::string& model, const std::string& look) {
  const auto p = hold(model, false);
  if (!p) throw Refused(p.why);
  const auto f = finishing(*p, look);
  letGo(*p);
  if (!f) throw Refused(f.why);
  return finishOf(f);
}
void View::light(Frame& f, const State& s) { in->light(f, s); }
void View::prepare(VkCommandBuffer cmd) { in->prepare(cmd); }
void View::draw(VkCommandBuffer cmd) { in->draw(cmd); }
void View::waters(VkCommandBuffer cmd) { in->waters(cmd); }
const Drawing& View::drawing() const { return in->told; }

}  // namespace flexenv
