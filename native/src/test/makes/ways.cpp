#include "../../game/index.h"
#include "../../land/index.h"
#include "../makes.h"

namespace env::test {
Given make_ways(const Asked& q) {
  const Land& l = q.land();
  const V2 from = q.get<V2>("from"), to = q.get<V2>("to");
  const List<V2> rays = spots(l, 5, 60);
  const auto over = [&](const V2& p, double up) { return P3{p[0], land::heightAt(l, p[0], p[1]) + up, p[1]}; };
  List<OrNull<game::Met>> met;
  for (std::size_t i = 0; i < rays.size(); i++) met.push_back(orNull(game::rayGround(l, over(rays[i], 30), i % 2 ? P3{0.6, -0.8, 0} : P3{0, -0.8, 0.6}, 300)));
  Given g{true};
  g.add("reach", game::reach(l, from)).add("path", orNull(game::pathFor(l, from, to))).add("route", orNull(game::routeFor(l, from, to)));
  g.add("sites", game::sitesFor(l, {.width = 12, .depth = 9, .count = 3})).add("rays", met);
  return g.add("sees", map(rays, [&](const V2& p) { return game::sees(l, over(from, 1.7), over(p, 1.7)); }));
}
}  // namespace env::test
