// What kinds of place are put together with: a direction of its own for each, lines and outlines that look as if nobody
// had drawn them, and water as it is in most countries. Everything is drawn from the stream it is handed. What is mostly
// drawn itself (`winding(r, {a, b, 3, S * r.range(…)})`) is handed over in braces: those are worked out from left to right.
#pragma once
#include "../places.h"

namespace env::catalogue {

/**
 * A place's own two ways: `u` across and `v` on, metres from its middle. What is laid out in them is the same composition
 * whichever way it is turned, and whichever hand it is of.
 */
struct Lay {
  /** How far it is from the middle to the edge along each. */
  double U = 0, V = 0;
  /** As far from the middle as this, either way, is outside whatever its shape. */
  double out = 0;
  double hand = 0, s = 0, k = 0;
  V2 at(const V2& p) const { const double u = p[0], v = p[1]; return {u * hand * k + v * s, -u * hand * s + v * k}; }
  List<V2> line(const List<V2>& points) const { return map(points, [&](const V2& p) { return at(p); }); }
  /** The other way round: a place of the map in the lay's own metres. */
  V2 back(const V2& p) const { const double x = p[0], z = p[1]; return {(x * k - z * s) * hand, x * s + z * k}; }
};
/** Lays a place out: `long`, with `v` along its longer side; otherwise any way round. */
Lay layOf(const PlaceContext& c, bool long_ = false);

/** A line drawn round through points. */
List<V2> curve(const List<V2>& p, int n = 5);
struct Winding { V2 a{}, b{}; double bends = 0, swing = 0; };
/** The points a line from one place to another turns at: so many, to one side and the other, each about `swing` metres off the straight. */
List<V2> winding(Rng& r, const Winding& o);
struct Snake { List<V2> line; double swing = 0, long_ = 0; };
/**
 * A river's way down a valley's: along the line, but winding to `swing` metres on both sides of it, about `long` metres from one loop to
 * the next. Its heading swings and not its place, as a river's does, so that it has loops and straights and not a wave.
 */
List<V2> snake(Rng& r, const Snake& o);
/** The place so far along a line, 0 to 1. */
V2 along(const List<V2>& line, double t);
/**
 * As much of a line as stays `room` metres off another one that it comes to. A side valley is laid before the great one and
 * stops at the foot of its wall: the floor of a valley is graded from the ground along it, and would be let down by a hole there.
 */
List<V2> shortOf(const List<V2>& line, const List<V2>& other, double room);
/** The place of a line that is nearest to another. */
V2 nearest(const List<V2>& line, const V2& p);
/** How far a place is off a line. */
inline double offLine(const List<V2>& line, const V2& p) { return alongLine(line, p[0], p[1]).far; }

struct Blob { V2 at{}; double radius = 0, wild = 0.2; Opt<double> long_, turn; int points = 28; };
/** An outline round a place that goes in and out by `wild` of its radius in a few lobes; `long` times as long one way as the other, turned by `turn`. */
Ring blob(Rng& r, const Blob& o);
/** A line that goes on at both ends, as far as the country round a place is made. */
List<V2> farther(const List<V2>& line);
/** The outline of a strip along a line, `half` metres to each side of it (or as many as are said at the share of its length). */
Ring strip(const List<V2>& line, double half);
Ring strip(const List<V2>& line, Call<double(double)> half);
/** What lies on one side of a line from side to side of a place, in a lay's own metres: at greater `v`, or less. The line goes on as far as the country round it does. */
Ring landward(const Lay& lay, const List<V2>& shore, int to = 1);
/** Everything about some holes, as one outline: far out round them, and in to each along a slit, which leaves a way through whatever is laid in it. */
Ring around(const PlaceContext& c, const List<Ring>& holes);
/** An arm that leaves a river at one share of its length and comes back to it at another, `off` metres to one side. */
List<V2> armOf(const List<V2>& line, double from, double to, double off);
/** Up to so many places, each at least `gap` from the others and where `ok` holds. */
List<V2> apart(double many, Call<V2()> pick, double gap, Call<bool(const V2&)> ok = nullptr);
/** Anywhere in the place, no nearer its edge than `inside` of its lesser side. */
inline auto anywhere(const PlaceContext& c, Rng& r, double inside = 0.08) {
  return [&c, &r, inside] { return V2{r.range(-0.5, 0.5) * (c.size[0] - 2 * inside * c.least), r.range(-0.5, 0.5) * (c.size[1] - 2 * inside * c.least)}; };
}

/** What a place says of its water: as `Waters`, with what it leaves out as most countries have it. */
struct SomeWaters { double rivers = 0.5, lakes = 0.4; List<Waters::Said> said; List<Waters::Held> held; Opt<double> clear; Opt<Str> tint; };
/** Water of a country without a sea: streams in most valleys, a lake here and there. */
Waters water(const SomeWaters& more = {});
/** The sea, by how warm the country is: clear and green over coral, grey in the north. */
Waters seaIn(const PlaceContext& c, const SomeWaters& more = {});
/** Dry country that is not sand: where the sand lies deep there are none of these between, or it is a patchwork. */
const List<Str>& notSand();
/** Water with so much earth in it. */
inline constexpr struct { double clear; const char* tint; } brown{0.8, "#4d4128"};
struct Run { Str id; List<V2> line; double width = 0; Opt<double> depth; };
/** A river that was said, in on one side and out on another. */
Waters::Said said(const Run& o);

struct SomeAge { double repose = 36, loose = 0.75, ice = 0; };
/** What the weather did: the everyday case, to be said otherwise where it is. */
inline Age age(double water, const SomeAge& more = {}) { return {.water = water, .repose = more.repose, .loose = more.loose, .ice = more.ice}; }
struct SomeRolls { double crest = 0.2, rough = 0.45, warp = 0.4; Opt<Ring> within; Opt<double> fade; };
inline Form rolls(double height, double length, const SomeRolls& more = {}) { return form::Rolls{.height = height, .length = length, .crest = more.crest, .rough = more.rough, .warp = more.warp, .within = more.within, .fade = more.fade}; }
struct Hill { V2 at{}; double radius = 0, height = 0, rough = 0.5; };
/** A hill as hills are: not a dome but two or three run together, longer one way than the other. */
List<Form> hill(Rng& r, const Hill& o);

}  // namespace env::catalogue
