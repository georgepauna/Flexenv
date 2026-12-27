// Draws a place with Vulkan: its ground with all that grows and lies on it, its water and the sky over it. A game says where the place is from (a model: `planned`), what
// moment it is and where the eye stands, and draws in a frame of its own beside whatever else it has (flex/flex_stage.h says how a frame goes).
//
//   flexenv::View land(gpu, stage, target, flexenv::planned({.place = "island", .seed = 2})->model);
//   … or in a look of the game's choice, and nothing below is another: flexenv::View land(gpu, stage, target, model, {.look = "faceted"});
//   State now = *flexenv::stateAt(land.place(), {.hour = 10, .weather = "clear"});
//   const flex::Look look = land.finish(); frame.look = &look;   // so that colours are the look's where no finish comes after, too
//   each frame, `frame` with its slot, its picture and its camera:
//     now = *flexenv::later(land.place(), now, dt, {});
//     land.light(frame, now);                         // the sun, the sky, the air, what lies on things: for all that is drawn
//     gpu.begin(slot); stage.begin(cmd, frame);
//     land.prepare(cmd); houses…; people…;
//     for (int k = 0; k < stage.maps(); k++) if (stage.due(k)) { stage.shadeBegin(cmd, k); land.shade(cmd, k); houses…; people…; stage.shadeEnd(cmd, k); }
//     … then the pass …
//     land.draw(cmd); houses.draw(cmd); people…;      // all that is solid
//     land.waters(cmd); houses.panes(cmd);            // the sky behind it, and what is seen through
//     land.falls(cmd);                                // rain, snow and what else is in the air, last of all
//
// The frame's lamps (`frame.lamps`) light the ground, what stands on it and the water as they light houses and people: nothing is to be asked for.
//
// Threads of its own make the ground, as many places at once as there are threads. The land is there once for all of them and for the game:
// the view makes it, and from then on (`ready`) `heightOver(land.place(), x, z)` and its like answer; or the game has it already and gives it:
//   const double held = *flexenv::hold(model, true); flexenv::View land(gpu, stage, target, *flexenv::made(held));
// The thread that holds `held` may go on asking while the view's threads use that land, and may let go of it before the view does.
// Everything here is called from the thread that records the frame.
//
// Where sun, moon, stars and clouds stand is a function of the state, not of how long the program has run. Clouds go by `State::drift`, which `later` carries on:
// a game that sends a state, or keeps one, sends and keeps that too. One without it stands where the clock and the wind of now put it.
//
// A finish (`flex::Finish`) is there before the view that draws into it, and yet is told what the view's look asks of it: that is `View::finish(model)`.
//
// How far plants, rocks and grass go, and how thick grass is, follows from the quality the stage had when the view was made (`Quality::closer`, `reach`, `shade`).
//
// There are no walls of ground that was built on yet, no lightning, and no fall, spray or wake; water hides its bed by its
// colour alone; seas of lava and tar are refused, and looks other than real, natural and faceted. That last one is drawn by a part of its own (facets.h), which has falls and spray, but no
// grass that gives way (`tread`), nothing kept clear of what falls (`air`), and no clouds that are marched through (`ViewOptions::clouds`).
#pragma once
#include "flex/flex_finish.h"
#include "flex/flex_stage.h"
#include "flexenv.h"
#include <memory>

namespace flexenv {
class Facets;
class Marks;

/** What was drawn in the last frame, and what it takes. */
struct Drawing {
  uint32_t tiles = 0, sheets = 0, draws = 0, triangles = 0;
  /** Bytes on the card: what is drawn from, and the pictures. */
  uint64_t meshes = 0, surfaces = 0;
  /** Tiles, and pictures, that are still on their way there. */
  uint32_t coming = 0, painting = 0;
  /** What could not be made, and why: the last of it; and whether nothing more will come, since the place itself could not be made. */
  std::string why;
  bool stopped = false;
};
struct ViewOptions {
  /** A look by its name; left out, the place's own. */
  std::string look;
  /** Threads that make things. */
  int makers = 3;
  /** Metres to which the ground is at its finest; 0 for as many as go with the quality's `reach`. */
  float fine = 0;
  /** Bytes that are sent to the card in one frame at the most, but always one thing. */
  uint32_t sent = 8u << 20;
  /** Steps a ray takes through the clouds that the eye sees, marched anew in each frame; 0 for clouds that are only painted on the sky, which costs next to nothing; less than 0 for as many as go with the quality: 24 at `high`, 48 at `ultra`, else none. */
  int clouds = -1;
  /**
   * Metres to which trees, bushes, rocks and loose stones are drawn, and no farther than goes with the quality; 0 for none, less than 0 for as far as goes with it. Beyond, the ground is painted as woods where there are any, but not in the look `faceted`.
   * This and the two below say what is drawn and nothing else: what stands where, and what one runs into, is the same for every machine.
   */
  float things = -1;
  /** Metres to which there is grass, with its flowers, and how thick it stands, 0 to 1; 0 in either for none, less than 0 for what goes with the quality: 18 and 0.25 at `phone`, 110 and 1 at `ultra`. (`faceted` has its own numbers, the same at every quality.) */
  float grass = -1, thick = -1;
};

/** A mark that a foot leaves in frost and in snow. */
struct Print {
  /** Where its middle is, and the way it points, along x and z. */
  double x = 0, z = 0;
  Vec2 to{0, -1};
  /** How long it is, metres. */
  float size = 0.3f;
  /** `boot`, `foot` (a bare one), `paw` (of a large beast), or a kind of the game's own (`View::shape`). */
  std::string shape = "boot";
  /** Whether it is of a left foot: a right one is that in a mirror. */
  bool left = false;
  /** How deep it was trodden, metres, and no deeper than the snow lies there; 0 for as much as goes with its size. In frost alone it is a mark of a centimetre. */
  float deep = 0;
  bool operator==(const Print&) const = default;
};
/** A stretch of ground where somebody lay: its outline, points along x and z, and how deep it is pressed (0 for as deep as one lies in snow). */
struct Patch {
  std::vector<Vec2> outline;
  float deep = 0;
  bool operator==(const Patch&) const = default;
};

class View {
 public:
  View(flex::Gpu& gpu, flex::Stage& stage, const flex::Target& target, const std::string& model, const ViewOptions& options = {});
  /** The same of a land that is there already: `made` of a place that some thread holds with its land. */
  View(flex::Gpu& gpu, flex::Stage& stage, const flex::Target& target, const MadePtr& made, const ViewOptions& options = {});
  ~View();
  View(const View&) = delete;
  View& operator=(const View&) = delete;
  /** Another quality or another picture to draw into (the stage has been told its quality). */
  void target(const flex::Target& target);
  /** The number of the place on the thread that made this view, for the functions of `flexenv.h`: those that ask for the land answer once it is `ready`. */
  double place() const;
  /** Whether the land is made. It is looked for in `prepare`; until then there is nothing to be seen of it either. */
  bool ready() const;
  /** The land, for other threads to hold; nothing until it is `ready`. */
  const MadePtr& made() const;
  /**
   * Takes things away and brings them back, or builds, while frames are drawn: `setGone` and `setWorks` of `flexenv.h`, with the whole list each time, for this view's place and for its threads.
   * At once `place()` and `made()` have the land as it is then. Only the ground and the water that this touches are made anew, and until they are there they are seen as they were. Not before it is `ready`.
   */
  Answer<Dirty> setGone(const std::vector<AskedGone>& gone);
  Answer<Dirty> setWorks(const std::string& works);
  /** What the look asks of a finish; and the same before there is a view, by a model and a look's name (left out, the place's own). */
  flex::Look finish() const;
  static flex::Look finish(const std::string& model, const std::string& look = {});

  /** Tells a frame of the light, the air and the wind of a moment, before `stage.begin`. The frame has its camera and its lens already. */
  void light(flex::Frame& frame, const State& state);
  /** Sends what is new, paints what moves and finds what is seen: once a frame after `stage.begin`, outside of any pass. */
  void prepare(VkCommandBuffer cmd);
  /** What throws a shadow, the land itself too, into one of the stage's maps: between `shadeBegin` and `shadeEnd`. */
  void shade(VkCommandBuffer cmd, int map);
  /** Where grass and flowers are pushed aside and down, from the next `prepare` on: x and z, to how many metres round it, and how many metres they give way there. The first eight count. */
  void tread(const std::vector<std::array<float, 4>>& places);
  /**
   * What is pressed into the frost (`State::frost`) and the snow, from the next `prepare` on and as long as it is listed: with the whole list each time, which costs nothing where it is the same as before. Where neither lies nothing is seen of it, and none on the ice of a lake.
   * Of prints the last 256 count, of patches the last 16; where more than ten lie over one another the last ten. Refused where a print is of a kind that there is not. Grass lies flat in them.
   */
  void prints(const std::vector<Print>& prints);
  void patches(const std::vector<Patch>& patches);
  /** A kind of print of the game's own, or another shape for one there is: a mask, a byte to a point, 0 where the ground is as it was to 255 where it is pressed the deepest. Its first row is where the print points to, it is of a left foot, and all of it is as long and as wide as `Print::size`. */
  void shape(const std::string& name, uint32_t wide, uint32_t high, const uint8_t* mask);
  /**
   * How what falls is seen, from the next `prepare` on. `clear`: metres to what a picture is of: before that there is little of it, so that a face in a close shot is not hidden; 0 for as much everywhere.
   * `goes`: how the eye itself goes, m/s, by which drops and flakes are drawn out as well. Left out it counts as standing: from where it stood in the last frame it is not told, for a cut is no flight.
   */
  void air(float clear, flex::V3 goes = {});
  /** The ground and what stands on it; and after everything solid of the game's, the sky behind it and the water. */
  void draw(VkCommandBuffer cmd);
  void waters(VkCommandBuffer cmd);
  /** What falls or drifts through the air, and splashes where it lands: after all that is seen through. Where each drop and flake is follows from the state and from where the eye is, so the same moment has the same ones. */
  void falls(VkCommandBuffer cmd);
  const Drawing& drawing() const;

 private:
  struct Inside;
  Marks& marks();
  /** One of the two: the look of flat triangles is drawn by a part of its own (facets.h). */
  std::unique_ptr<Inside> in;
  std::unique_ptr<Facets> facets;
  std::string look;
};

}  // namespace flexenv
