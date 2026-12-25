// The land people keep: what is level enough and not too wet, cut into fields. It is worked out once from the wild land;
// what is built later lies over it, and a field is not cut anew for a house put down in it. What a game is told
// (`parcelsOf`) has the works taken out.
#pragma once
#include "../land/types.h"
#include "pens.h"
#include "types.h"

namespace env::fields {

/** How many steps it still takes to know the fields of a land, and one of them. */
int fieldsLeft(const Land& land);
void fieldsStep(const Land& land);

// ---- asked of a place ----
/** The field a place is in, by the wild land: works lie over it. It stays while the land's raster of heights does. */
const Field* fieldAt(const Land& land, double x, double z);
/** On the steps of a hill: how far a place is from the edge of the piece it is on, metres, or -1 where neither it nor what lies across that edge is kept. */
double stepEdge(const Land& land, double x, double z);
/** How far a place is from a line, or `by` where it is farther than that: most of a long line is passed over at a glance. */
double within(const Ring& line, double x, double z, double by, bool closed = false);
/** Whether a place is on kept land or nearer than `by` to it: on a field, a bank between two, a track. */
bool isKept(const Land& land, double x, double z, double by);
const List<const Field*>& fieldsNear(const Land& land, double x, double z);
const List<const Bound*>& boundsNear(const Land& land, double x, double z);
/** The gates about a place, each where it stands in its hedge or wall. */
const List<V2>& gatesNear(const Land& land, double x, double z);
/** Whether a place on a hedge or a wall is left open for a gate. */
bool isGate(const Land& land, double x, double z);
/** The way the furrows run at a place, as a turn about +Y that lays +Z along them; nothing where nothing is ploughed. */
Opt<double> furrowAt(const Land& land, double x, double z);
/** Every field of the land, as a map draws them and a game asks for them: without the ways, floors and pools that lie on them now. */
const List<const Field*>& parcelsOf(const Land& land);

}  // namespace env::fields
