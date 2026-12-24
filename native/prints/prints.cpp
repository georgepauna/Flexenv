// Asks the C++ made from the core for every case of `tests/prints.json`, or for one part of so many, and says which are other.
//   prints <prints.json> [part] [parts]
// The cases of one land stay in one part, so that no land is made twice.
#include "gen.h"
#include <chrono>
#include <cstdio>
#include <cstdlib>
#include <fstream>
#include <map>
#include <sstream>
int main(int n, char** a) {
  if (n < 2) return std::printf("prints <prints.json> [part] [parts]\n"), 2;
  std::ifstream f(a[1], std::ios::binary);
  std::stringstream text;
  text << f.rdbuf();
  const int part = n > 2 ? std::atoi(a[2]) : 0, parts = n > 3 ? std::atoi(a[3]) : 1;
  struct Sum { int all = 0, other = 0; double ms = 0; };
  std::map<std::string, Sum> sums;
  std::map<std::string, int> lands;
  js::Enter in;
  try {
    gen::init();
    const int count = (int)gen::native_prints_prints_load(js::str(text.str()));
    for (int i = 0; i < count; i++) {
      const std::string kind = js::utf8(gen::native_prints_prints_kindOf(i)), land = js::utf8(gen::native_prints_prints_landOf(i));
      if ((land.empty() ? i : lands.emplace(land, (int)lands.size()).first->second) % parts != part) continue;
      const auto from = std::chrono::steady_clock::now();
      std::string other;
      try { other = js::utf8(gen::native_prints_prints_otherOf(i)); } catch (const js::Thrown& t) { other = kind + " " + land + " stopped: " + js::utf8(t.v); }
      Sum& s = sums[kind];
      s.all++, s.ms += std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - from).count();
      if (!other.empty() && s.other++ < 6) std::printf("other: %.300s\n", other.c_str());
    }
  } catch (const js::Thrown& t) { return std::printf("stopped: %s\n", js::utf8(t.v).c_str()), 2; }
  int other = 0;
  for (const auto& [kind, s] : sums) std::printf("sum %s %d %d %.0f\n", kind.c_str(), s.all, s.other, s.ms), other += s.other;
  return other ? 1 : 0;
}
