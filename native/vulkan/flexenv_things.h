// What stands on the land in the view (flexenv_view.cpp): trees and bushes, rocks and loose stones, grass and flowers, and the shadows of all that.
//
// Things are told apart by kind, variant and level, and all of one sort that are in sight are drawn at once, whatever plot of land they come from: what is near as a shape
// with twigs and leaves, farther off as a plainer one, and plants from afar as pictures of themselves, painted here from many ways at once. Grass lies on the card as it grows,
// square by square, and its shaders choose its level. The rules are those of src/three (plants.ts, batches.ts, grass.ts, impostors.ts), and the shaders are made of the same words (things.ts).
#pragma once
#include "flexenv_kit.h"
#include "flexenv_marks.h"
#include <functional>
#include <map>
#include <memory>
#include <unordered_map>
#include <unordered_set>

namespace flexenv {

class ThingsView {
 public:
  /** What a maker gives: what is to be done with it in a frame, and the bytes that sends. It is worked out from the land by a thread of the view's own. */
  struct Made { std::function<void(VkCommandBuffer)> take; size_t bytes = 0; std::string why{}; };
  using Make = std::function<Made(double place)>;
  /** What the view does for it: has something made, the least `near` first; gives a surface its layer among the pictures of the ground, and says whether that is there. */
  struct Helps { std::function<void(double near, Make)> ask; std::function<uint32_t(const std::string&, double near)> layer; std::function<bool(uint32_t)> there; };
  /** What it is told in each frame. `net`: how much of the light that plays on a bed under water. */
  struct Seeing { double place = 0; const State* state = nullptr; const Moment* now = nullptr; const Facts* facts = nullptr; float net = 0; VkImageView colors = VK_NULL_HANDLE, details = VK_NULL_HANDLE, ripple = VK_NULL_HANDLE; const Marks* marks = nullptr; };
  struct Drawn { uint32_t draws = 0; uint64_t triangles = 0; };
  /** `ViewOptions` has them: metres to which there are trees, bushes and rocks, and to which there is grass, and how thick it stands; less than 0 for what goes with the quality. */
  struct Limits { float things = -1, grass = -1, thick = -1; };

  ThingsView(flex::Gpu& gpu, flex::Stage& stage, const std::string& look, const Limits& limits, Helps helps);
  ~ThingsView();
  ThingsView(const ThingsView&) = delete;
  ThingsView& operator=(const ThingsView&) = delete;
  void wish(kit::Wishes& wishes, const flex::Target& target, bool winter = false);
  /** Whether they are drawn with frost and with what is trodden down: only once `wish` with `winter` was made. */
  void winter(bool on) { by_ = &dressed_[on]; }
  void dropPipes();
  /** The land is another in these boxes: what stands there is seen as it was until it is there anew. */
  void change(const Dirty& boxes);
  /** Where grass is trodden down: x and z, metres round it, and how far it is pushed aside. The first eight count. */
  void tread(const std::vector<std::array<float, 4>>& places) { trodden_ = places; }
  /** Finds what is seen, has made what is missing, and paints what pictures are due. */
  void prepare(VkCommandBuffer cmd, const Seeing& seeing);
  /** What throws a shadow, into one of the stage's maps. */
  void shade(VkCommandBuffer cmd, int map);
  /** What is near, before the ground is drawn; what is farther off, after it; and pictures, after the sky. */
  enum class Part { near, far, pictures };
  void draw(VkCommandBuffer cmd, Part part);
  /** Draws a frame of this machine may take. */
  double calls() const { return fine_.calls; }
  /** How much of what is wanted is still to come; and what a frame drew, from `prepare` on. */
  uint32_t coming() const;
  const Drawn& drawn() const { return drawn_; }
  /** Bytes on the card: of shapes and of things, and of pictures. */
  uint64_t meshes() const, pictures() const;

 private:
  /** A corner as the card has it, in two streams: a shadow asks for the first alone, but for what leaves are cut out by. */
  struct Corner { float at[3]; uint8_t bend[4]; };
  struct Face { int16_t way[2]; uint8_t tone[4]; uint16_t uv[2]; };
  /** A thing, a tuft, and a plant that is a picture. */
  struct Laid { float foot[3]; int8_t is[4]; int16_t turn[2]; uint16_t lean[2], by[4]; };
  struct Tuft { float foot[3]; int16_t turn[2]; uint16_t lean[2], wide[2]; uint8_t soil[4], goes[4]; };
  struct Far { float foot[3]; int16_t turn[2]; uint16_t wide[2], lean[2]; uint8_t goes[4]; uint16_t ends[2]; };
  static_assert(sizeof(Corner) == 16 && sizeof(Face) == 12 && sizeof(Laid) == 32 && sizeof(Tuft) == 32 && sizeof(Far) == 32);

  /** What a part of a shape is drawn by. */
  enum class Way : uint8_t { leaf, bark, rock };
  enum class Odd : uint8_t { none, ice, glass, glow };
  struct Packed;
  struct Part_ {
    Way way = Way::bark;
    Odd odd = Odd::none;
    bool both = false, laid = false;
    uint32_t corners = 0, first = 0, index = 0, count = 0, paint = 0;
    /** The layer of its picture among the ground's or the leaves', and whether there is one. */
    uint32_t layer = 0;
    bool pictured = false;
    std::vector<std::optional<std::string>> turns;
    Leaves leaves;
    shaders::Paint says{};
  };
  struct Kind;
  struct Batch {
    Kind* kind = nullptr;
    int lod = 0, variant = 0;
    bool asked = false, made = false, there = false, icy = false;
    std::vector<Part_> parts;
    /** Half as wide as it is, and from what height to what. */
    float wide = 0, low = 0, high = 0;
    /** What of it is in the picture, whole and in part; and what throws a shadow: into the nearest map, and into the others. */
    std::vector<Laid> lists[4];
    uint32_t at[4]{}, n[4]{};
    flex::V3 least, most;
  };
  struct Kind {
    std::string key, layer, name, stone, ore;
    Sort sort;
    /** Which row of the far pictures it has, or none. */
    int row = -1;
    std::array<Batch*, 48> held{};
  };
  /** A plot of trees, bushes, rocks or stones. */
  struct Bed {
    int layer = 0, px = 0, pz = 0;
    uint32_t n = 0;
    float low = 0, top = 0, last = 0;
    std::vector<Kind*> kind;
    std::vector<uint8_t> variant, level, was, fresh, meant;
    std::vector<uint32_t> number;
    std::vector<float> scale, high, round, come;
    std::vector<Laid> laid;
    std::vector<Far> far;
    std::array<uint32_t, 7> ends{};
  };
  struct Block { int layer = 0, bx = 0, bz = 0; std::vector<Bed*> of; uint32_t at = 0, n = 0, room = 0; std::array<uint32_t, 7> ends{}; float low = 0, high = 0; bool anew = true; };
  /** A square of grass or flowers. On the card its tufts lie twice: kind by kind and in each by the number they go by, and then in each by variant first. */
  struct Square {
    struct Run { Kind* kind; uint32_t from, n; std::vector<float> by; std::vector<uint32_t> variant; std::vector<float> own; };
    int x = 0, z = 0;
    float low = 0, high = 0;
    uint32_t at = 0, n = 0;
    std::vector<Run> runs;
  };
  /** What there is of a layer round the eye, in squares of one size, and what is on its way. */
  template <class T> struct Plots { std::unordered_map<uint64_t, std::unique_ptr<T>> at; std::unordered_map<uint64_t, bool> asked; std::unordered_set<uint64_t> stale; std::vector<std::array<int, 2>> missing; int px = 1 << 30, pz = 0; float reach = -1; };
  /** Tufts of a square that are drawn at a level. */
  struct Blades { const Batch* batch; uint32_t from, n; bool whole; flex::V3 mid; float round; };
  struct Known { std::string key, layer, name, stone, ore; Sort sort; };
  struct Slot { flex::Buffer lists; size_t room = 0; uint64_t version = 0; };

  flex::Gpu& gpu;
  flex::Stage& stage;
  std::string look;
  Helps help;
  Finishing finishing_;
  Fineness fine_;
  /** Metres beyond which a game lets nothing be seen. */
  double most_;
  bool begun_ = false, asked_ = false;
  float reach_[4]{};
  std::string stone_;
  std::map<std::string, std::unique_ptr<Kind>> kinds_;
  std::vector<std::unique_ptr<Batch>> batches_;
  std::vector<Kind*> rows_;
  std::shared_ptr<const std::map<std::string, int>> rowOf_;
  Plots<Bed> beds_[4];
  Plots<Square> squares_[2];
  std::map<std::array<int, 3>, Block> blocks_;
  std::vector<Bed*> near_;
  flex::V3 from_{1e30f, 0, 0};
  uint32_t shapes_ = 0;

  // ---- on the card
  flex::Store corners_, index_, tufts_, fars_;
  kit::Sets sets_;
  /** Which of them is drawn by, and what they show of the ground's. */
  uint32_t set_ = 0;
  /** The camera of the frame before, and whether things are sorted for just that one. */
  float stood_[16]{};
  bool exact_ = false;
  const Marks* marks_ = nullptr;
  VkImageView ripple_ = VK_NULL_HANDLE, colors_ = VK_NULL_HANDLE, details_ = VK_NULL_HANDLE;
  std::vector<Slot> slots_;
  std::vector<Laid> lists_;
  uint64_t version_ = 1;
  VkDescriptorSetLayout paintSet_ = VK_NULL_HANDLE;
  struct Paints { flex::Buffer said; VkDescriptorPool pool = VK_NULL_HANDLE; VkDescriptorSet set = VK_NULL_HANDLE; };
  std::vector<Paints> paints_;
  uint32_t painted_ = 0;
  VkPipelineLayout pipes_ = VK_NULL_HANDLE, shades_ = VK_NULL_HANDLE;
  VkSampler fineSampler_ = VK_NULL_HANDLE, edge_ = VK_NULL_HANDLE, round_ = VK_NULL_HANDLE, level_ = VK_NULL_HANDLE;
  flex::Image leaves_, ways_, sheets_, tinted_, faced_, deep_;
  std::map<std::string, uint32_t> leafAt_;
  std::vector<bool> leafThere_;
  VkRenderPass paintPass_ = VK_NULL_HANDLE, layPass_ = VK_NULL_HANDLE;
  VkFramebuffer paintInto_ = VK_NULL_HANDLE;
  uint32_t across_ = 0;
  std::vector<bool> rowDone_;
  std::vector<float> rowTold_ = std::vector<float>(sizeof(shaders::Things::uKindRow) / 4);
  /** What draws them for the eye. `bark`: by whether a picture lies along it and whether a lamp reaches it. Twice: without a word of frost and of what is trodden down, and with both. */
  struct Dressed { VkPipeline leafCut, leaf[2], bark[2][2], open[2], rock[2], holed[2], rockHoled, odd[3], oddRock, tuftLeaf[2], tuft[2], tuftHoled, tuftGlow, picture; } dressed_[2]{};
  const Dressed* by_ = dressed_;
  VkPipeline shadeSolid_ = VK_NULL_HANDLE, shadeLeaf_ = VK_NULL_HANDLE, shadeHoled_ = VK_NULL_HANDLE, shadePicture_ = VK_NULL_HANDLE, paint_[2]{}, lay_ = VK_NULL_HANDLE;

  // ---- what the eye sees, a little widened, so that it holds good until the eye has moved or turned by some
  struct Sight { flex::V3 eye, way, light; float side[4][4]{}, lens[16]{}, dark = 0, shaped = 0, split = 0, high = 0; bool any = false; } sight_;
  bool fading_ = false, stirred_ = true;
  double clock_ = -1, year_ = -1;
  float dt_ = 0;
  std::vector<std::array<float, 4>> trodden_;
  std::vector<Blades> blades_[3];
  std::vector<const Block*> seen_;
  Drawn drawn_;
  VkPipeline bound_ = VK_NULL_HANDLE;
  uint32_t boundSet_ = ~0u;

  bool none() const { return most_ <= 0 && fine_.grass <= 0; }
  /** Metres to which plants of a layer are drawn as pictures. */
  double lastOf(int layer) const { return std::min(fine_.far * (layer == 0 ? 1 : 0.32), most_); }
  void ask(double near, Make make) { help.ask(near, std::move(make)); }
  void begin();
  Kind* kindOf(const Known& k);
  Batch* batch(Kind& k, int lod, int variant, double near);
  void fetch(Batch& b, double near);
  void land(VkCommandBuffer cmd, Batch& b, Packed& p);
  uint32_t leafLayer(const std::string& id, double near);
  uint32_t paint(const shaders::Paint& p);
  bool whole(Batch& b);
  void season(double year);
  template <class T> bool update(Plots<T>& p, float side, float reach, size_t most, const std::function<void(int, int, double)>& seek, const std::function<void(T&)>& drop);
  void seekBed(int layer, int px, int pz, double near);
  void seekSquare(int layer, int x, int z, double near);
  void settle(Bed& b, const Bed* was);
  void leave(Bed& b);
  bool turn(bool anyhow);
  bool sees(flex::V3 at, float r, float far) const;
  bool casts(flex::V3 at, float r, float high, float far) const;
  void put(Batch& b, int list, const Bed& bed, uint32_t i, float there);
  void shadow(Kind& k, const Bed& bed, uint32_t i, float far, int at);
  int levelFor(Kind& k, int want, int variant, float far);
  void place(Bed& b);
  void things();
  void grass();
  void pictures(VkCommandBuffer cmd);
  void paintKind(VkCommandBuffer cmd, int row, const Batch& b);
  void show(uint32_t set);
  void say(const Seeing& s);
  void bind(VkCommandBuffer cmd, VkPipelineLayout layout, VkPipeline by, uint32_t paint);
  void one(VkCommandBuffer cmd, const Part_& p, uint32_t from, uint32_t n);
  void shapes(VkCommandBuffer cmd, int lod);
  void tufts(VkCommandBuffer cmd, int lod);
  void lamps(VkCommandBuffer cmd, flex::V3 mid, flex::V3 half, bool& lit);
};

}  // namespace flexenv
