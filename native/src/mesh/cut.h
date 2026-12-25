// Triangles cut along outlines. A piece is a list of plan coordinates, x and z by turns, always convex.
#pragma once
#include "../land/works.h"

namespace env::mesh {

using land::Done;
/** Marks every square of a tile that an outline goes through or touches. */
void squaresOn(const Doubles& ring, double x0, double z0, double s, Bytes& mark);
/** The part of a convex piece on one side of a line: where `nx x + nz z <= c`. Each point has `w` numbers, the first two its place; the rest are mixed. */
List<double> clipped(const List<double>& p, double nx, double nz, double c, int w = 2);
/**
 * A triangle in pieces, none of which any of the outlines goes through: each lies wholly in or out of each. First the corners
 * of the outlines that fall inside it are made corners of pieces, so that what then crosses a piece crosses all of it, and no
 * cut runs on past an outline into the triangle beside this one.
 */
List<List<double>> splitBy(const List<double>& triangle, const List<const Done*>& cuts);

}  // namespace env::mesh
