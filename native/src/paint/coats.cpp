#include "coats.h"

namespace env::paint {
Nature natureOf(const Str& kind, const Opt<Str>& picture) {
  static const List<Str> BLADES{"grass", "drygrass", "sedge", "wheat", "rice", "seagrass", "cottongrass"};
  Nature n{0.92, 0, {0, 1.25, 1.1, 0.55}, kind == "leaf", 1};
  if (kind == "ground") n.rough = 0.95;
  if (kind == "water") n.rough = 0.12;
  if (kind == "metal") n.rough = 0.42, n.metal = 0.85;
  if (kind == "glow") n.rough = 0.6;
  if (kind == "leaf") n.rough = 0.72, n.through[0] = 0.8;
  if (kind == "ice") n.rough = 0.2, n.through = {0.7, 0.55, 0.95, 1.25};
  if (kind == "glass") n.rough = 0.07, n.through = {1, 1, 1.05, 1.15};
  n.lines = picture ? (includes(BLADES, *picture) ? 0 : 0.34) : n.leafy ? 0.67 : 1;
  return n;
}
Leaves leavesNow(const std::array<Opt<Str>, 4>& turns, double year) {
  Leaves o;
  for (const double by : {-0.63, -0.37}) {
    const double y = year + by - floor((year + by) / 4) * 4, i = floor(y);
    const bool a = !!turns[static_cast<int>(i) & 3], b = !!turns[(static_cast<int>(i) + 1) & 3];
    o.any = o.any || (a && y - i < 0.68) || (b && y - i > 0.32), o.all = o.all && (a || y - i >= 0.68) && (b || y - i <= 0.32);
  }
  return o;
}
}  // namespace env::paint
