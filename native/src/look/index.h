// How a place is drawn, from as real as code makes it to a cartoon. A look is data: a slider for each thing that sets one manner
// apart from another. It says nothing of the land. The same model in two looks is the same place: the same ground, the same trees in
// the same spots and the same colliders.
#pragma once
#include "../model.h"

namespace env {

struct Look {
  Str id;
  Str label;
  Str says;

  // ---- what things are made as
  /** Foliage: cards with leaves drawn on them, clumps of larger painted leaves, round masses, or faceted ones. */
  /** `cards`, `clumps`, `blobs`, `facets` */
  Str leaves;
  /** How few and thick the shapes are: 0 every twig, 1 a trunk and a crown. */
  double chunk = 0;
  /** Every triangle flat, with an edge to it. */
  bool facet = false;
  /** How much of the small roughness of a rock, a trunk or a crown is made in its shape, 0 to 1. */
  double rough = 0;
  /** Grass: single blades, tufts drawn on cards, a few chunky spikes, or none. */
  /** `blades`, `tufts`, `spikes`, `none` */
  Str grass;

  // ---- what they are made of
  /** How surfaces are drawn: as they are, as brush strokes, as inked lines on flat colour, or as flat colour. */
  /** `real`, `painted`, `ink`, `flat` */
  Str surface;
  /** How strongly the picture of a surface shows on it, and its relief, 0 to 1. */
  double grain = 0;
  double relief = 0;

  // ---- how light falls on them
  /** As light does; softly wrapped round; or in steps. */
  /** `real`, `soft`, `cel` */
  Str shade;
  /** Steps of light, for `cel`, and how soft the edge between two is, 0 to 1. */
  double bands = 0;
  double edge = 0;
  /** What shadow is mixed with, and how much: a painter's shadow is blue, not black. */
  Str shadow;
  double shadowed = 0;
  /** How much lighter shade is kept than it is: 0 as it is, 1 twice as light. */
  double fill = 0;
  /** Light from the sky round the edge of what stands up, 0 to 1. */
  double rim = 0;
  /** Outlines: how wide, in pixels at 1080 lines, and of what colour. 0 for none. */
  double line = 0;
  Str lineColor;
  /** How much a line has of the colour of what it goes round, 0 to 1. */
  double lineOwn = 0;
  /** Hatching in the shade, 0 to 1. */
  double hatch = 0;

  // ---- colour
  double saturation = 0;
  double contrast = 0;
  /** Below 0 cooler, above 0 warmer. */
  double warm = 0;
  /** How far each surface's colour is drawn towards one plain, brighter colour of its own, 0 to 1. */
  double poster = 0;
  /** How exposure is laid out: as film does it, or not at all; and how bright, 1 being as the eye would settle on. */
  /** `film`, `plain` */
  Str tone;
  double bright = 0;
  /** How much light spills from what is brighter than the picture can show, 0 to 1. */
  double bloom = 0;
  /** How far a brush smears the finished picture, 0 to 1: where the quality has a `finish`. */
  double smear = 0;

  // ---- air and water
  /** `real`, `painted`, `flat` */
  Str sky;
  /** `real`, `puffs`, `strokes` */
  Str clouds;
  /** `real`, `painted`, `toon` */
  Str water;
  /** How much of the haze of distance there is beside what there would be: 1 as real. */
  double haze = 0;
};
FIELDS(Look, id, label, says, leaves, chunk, facet, rough, grass, surface, grain, relief, shade, bands, edge, shadow, shadowed, fill, rim, line, lineColor, lineOwn, hatch, saturation, contrast, warm, poster, tone, bright, bloom, smear, sky, clouds, water, haze)
const List<Look>& LOOKS();
/** A look by id, with sliders of a model's or a caller's own over it. */
Look lookOf(std::string_view id);
Look lookOf(const LookSaid& from);

}  // namespace env
