// Holds the library to every fingerprint of `tests/prints.json`, or to one part of so many, and says which are other.
//   prints <prints.json> [part] [parts] [match] [folder]
// `match`: only cases whose line has these letters. With a folder, what is other is written there in full, to be laid beside what Node has.
// The cases of one land stay in one part, so that no land is made twice.
#include "makes.h"
#include <chrono>
#include <cstdio>
#include <cstdlib>
#include <fstream>
#include <sstream>

using namespace env;
using namespace env::test;

int main(int n, char** a) {
  if (n < 2) return std::printf("prints <prints.json> [part] [parts] [match] [folder]\n"), 2;
  std::ifstream f(a[1], std::ios::binary);
  std::stringstream all;
  all << f.rdbuf();
  const int part = n > 2 ? std::atoi(a[2]) : 0, parts = n > 3 ? std::atoi(a[3]) : 1;
  const Str match = n > 4 ? a[4] : "", folder = n > 5 ? a[5] : "";
  struct Sum { int all = 0, other = 0; double ms = 0; };
  std::map<Str, Sum> sums;
  std::map<Str, int> lands;
  const Json stored = parseJson(all.str());
  const Json& cases = *stored.find("cases");
  int turn = 0, dumped = 0;
  for (std::size_t i = 0; i < cases.list.size(); i++) {
    const Json &c = cases.list[i], &ask = *c.find("ask"), &was = *c.find("gives"), *on = c.find("land");
    const Str of = c.find("of")->word, kind = of == "table" ? "table_" + ask.find("name")->word : of, land = on ? on->word : "", line = of + " " + land + " " + toJson(ask);
    const auto* make = find(MAKES, [&](const Named_& m) { return kind == m.kind; });
    if (!make || line.find(match) == Str::npos) continue;
    if ((land.empty() ? turn++ : lands.emplace(land, static_cast<int>(lands.size())).first->second) % parts != part) continue;
    const auto from = std::chrono::steady_clock::now();
    Sum& s = sums[kind];
    s.all++;
    List<Str> other;
    try {
      const LandPtr l = on ? landOf(*stored.find("lands")->find(land)) : nullptr;
      const Given g = make->make({ask, l.get()});
      const auto look = [&](const Str& name, const std::function<void(Eater&)>& told, const Str& before) {
        Print p;
        told(p);
        if (p.said() == before) return;
        other.push_back(name.empty() ? "all" : name);
        if (folder.empty() || dumped >= 12) return;
        Dump d;
        told(d), dumped++;
        std::ofstream(folder + "/" + std::to_string(i) + "." + (name.empty() ? "all" : name) + ".txt", std::ios::binary) << d.out;
      };
      if (was.kind == Json::Word) {
        if (g.apart) other.push_back("one print where there should be several");
        else look("", g.fields[0].second, was.word);
      } else if (!g.apart) other.push_back("several prints where there should be one");
      else {
        for (const auto& [name, told] : g.fields) { const Json* before = was.find(name); if (before) look(name, told, before->word); else other.push_back(name + " (which should not be there)"); }
        for (const auto& [name, before] : was.names) if (!some(g.fields, [&, &name = name](const auto& x) { return x.first == name; })) other.push_back(name + " (missing)");
      }
    } catch (const std::exception& e) { other.push_back("stopped: " + Str(e.what())); }
    s.ms += std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - from).count();
    if (!other.empty() && s.other++ < 8) std::printf("other: %d %.260s: %.400s\n", static_cast<int>(i), line.c_str(), join(other, ", ").c_str()), std::fflush(stdout);
  }
  int other = 0;
  for (const auto& [kind, s] : sums) std::printf("sum %s %d %d %.0f\n", kind.c_str(), s.all, s.other, s.ms), other += s.other;
  return other ? 1 : 0;
}
