// The course of the year: how warm a day is, where the season stands, and how much snow and ice a winter has laid by it. The
// snow is reckoned day by day for a stair of heights over two years, once for a model; a frame only looks it up.
#pragma once
#include "../model.h"

namespace env::sky {

/** How warm the days are at the sea's height at a time of the year, °C: the greatest heat is a month behind the highest sun. */
double warmthOn(const Model& m, double day);
/**
 * Where the year stands for what grows, 0 to 4 (`Lying.year`). In a cold country spring comes late and autumn early; near the
 * equator it is always summer.
 */
double yearAt(const Model& m, double day);
/** Metres of snow the season has laid on level open ground so high over the sea, and of ice on still water there. */
double snowOn(const Model& m, double day, double height);
double iceOn(const Model& m, double day, double height);
/** How high over the sea snow begins to lie, metres; past the top of the stair, none does. */
double snowLine(const Model& m, double day);

}  // namespace env::sky
