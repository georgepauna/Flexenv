#include "facets.h"
#include "facet_shaders.h"
#include "flexenv_marks.h"
#include "flexenv_sky.h"
#include <cmath>
#include <algorithm>
#include <cstring>
#include <map>
#include <tuple>
#include <unordered_map>

namespace flexenv {
using namespace flex;
using namespace kit;
namespace {

constexpr uint64_t BEGIN = 1, HILLS = 2, CLOUDS = 3, GROUND = 1ull << 62, PLOT = 1ull << 61, THING = 1ull << 60;
/** To how many of its own squares from the eye a level of ground is drawn: a square is seen as wide everywhere, between this and twice as much. */
constexpr float FAR_SQUARES = 24;
/** Metres to which there is ground. */
constexpr float LAST = 26000;
/** Rows of three colours there is room for: the surfaces, and after them what plants and stones are painted with. */
constexpr uint32_t PAINTS = 1024, COATS = 2048;
/** Pixels along a side of the cloth of small triangles. */
constexpr uint32_t CLOTH = 1024;

uint64_t keyOf(int level, int i, int j) { return GROUND | (uint64_t)(level + 8) << 48 | (uint64_t)(uint32_t)(i + (1 << 23)) << 24 | (uint64_t)(uint32_t)(j + (1 << 23)); }

/** A corner of the ground, as the card has it. */
struct Corner { float at[3], to[3]; uint8_t grid[4]; int16_t ways[4]; uint8_t kind[4], other[4], lies[4], nextLies[4], lands[4], nextLands[4]; };
static_assert(sizeof(Corner) == 60);
/** A corner of a thing; one that stands there, as the card has it. */
struct Point { float at[3]; uint8_t sway[4]; int16_t faces[4]; uint8_t tint[4]; };
static_assert(sizeof(Point) == 28);
/** `about[2]` and `until`: from how many metres to how many of the eye it is drawn in this shape; less than nothing where it has no other after that. */
struct Stood { float foot[4], how[4], about[4], until; };
/** The layers there are, and beside how high a thing stands to how many times that it is at its first three levels: what is fine is not to be cut to pieces under one's nose. */
struct Layer { const char* id; float near[3]; float last; bool shades; };
constexpr Layer LAYERS[6] = {{"trees", {3.4f, 7, 15}, 135, true}, {"under", {5, 11, 24}, 110, true}, {"rocks", {5, 11, 26}, 120, true}, {"stones", {6, 14, 30}, 70, false}, {"small", {7, 16, 34}, 60, false}, {"grass", {6, 14, 28}, 50, false}};
/** The level at which a thing is all of one lump (`facet::LEAST`). */
constexpr int LUMP = 3;
/** Metres along a plot. */
constexpr float WIDE = 64;
/** What throws the shadow of a sort is named by its variant and so many more. */
constexpr int SHADES = 64;
/** How far the eye goes before it is asked again which plots are within reach. */
constexpr float ROAMS = 8;
/** The sides of what is seen, for balls and for boxes that stand straight; all at once, and two that everything is within, for processors reckon with four or eight numbers at a time. */
struct Sides {
  float x[8]{}, y[8]{}, z[8]{}, w[8]{0, 0, 0, 0, 0, 0, 1, 1}, a[8]{}, b[8]{}, c[8]{};
  explicit Sides(const flex::Seen& s) { for (int i = 0; i < 6; i++) x[i] = s.side[i][0], y[i] = s.side[i][1], z[i] = s.side[i][2], w[i] = s.side[i][3], a[i] = std::fabs(x[i]), b[i] = std::fabs(y[i]), c[i] = std::fabs(z[i]); }
  bool ball(V3 m, float r) const { int out = 0; for (int i = 0; i < 8; i++) out |= x[i] * m.x + y[i] * m.y + z[i] * m.z + w[i] < -r; return !out; }
  bool box(V3 m, V3 h) const { int out = 0; for (int i = 0; i < 8; i++) out |= x[i] * m.x + y[i] * m.y + z[i] * m.z + w[i] < -(a[i] * h.x + b[i] * h.y + c[i] * h.z); return !out; }
  /** Which of them go through a box, a bit for each. */
  int cuts(V3 m, V3 h) const { int out = 0; for (int i = 0; i < 6; i++) out |= (x[i] * m.x + y[i] * m.y + z[i] * m.z + w[i] < a[i] * h.x + b[i] * h.y + c[i] * h.z) << i; return out; }
};
struct Way { float at[3], on[2]; };
struct Tumble { float at[3], mid[3], way[3], down[2]; uint8_t tone[4]; };
struct Veil { float at[4], color[4]; };
/** What falls: metres a second down, metres a splinter is long and wide, how far it sways, how much of the wind takes it, how many there are in a box of the hardest, how much one hides, and whether it turns over, and glows. */
struct Splinters { const char* name; float down, high, wide, sway, blown, many, hides; bool flake, glows; };
constexpr Splinters FALLING[] = {{"rain", 8.2f, 0.55f, 0.012f, 0, 0.85f, 520, 0.5f, false, false}, {"hail", 13, 0.05f, 0.02f, 0, 0.5f, 300, 0.95f, true, false}, {"snow", 1.15f, 0.05f, 0.034f, 0.22f, 0.9f, 760, 0.95f, true, false}, {"dust", 0.12f, 0.12f, 0.02f, 0.1f, 1, 420, 0.45f, false, false}, {"ash", 0.5f, 0.05f, 0.036f, 0.35f, 0.8f, 420, 0.95f, true, false}, {"spores", 0.03f, 0.05f, 0.04f, 0.7f, 0.35f, 240, 0.7f, true, true}, {"embers", -0.8f, 0.05f, 0.024f, 0.5f, 0.8f, 260, 1, true, true}};
/** A number from 0 to 1 that a few whole numbers always give. */
float dice(uint32_t a, uint32_t b, uint32_t c = 0) {
  uint32_t h = a * 0x27d4eb2du ^ b * 0x165667b1u ^ c * 0x9e3779b9u;
  h = (h ^ h >> 15) * 0x85ebca6bu, h = (h ^ h >> 13) * 0xc2b2ae35u;
  return (float)((h ^ h >> 16) & 0xffffff) / 16777216.0f;
}
/** The numbers of a frame that only this look has: `Own` in facet_texts.ts. */
struct Own { float net[4], to[2][4], light[2][4], ray[4], mie[4], lost[4], night[4], edge[4], day[4], ownEdge[4], dusk[4], skyMore[4], more[4], ices[3][4], tint[4], takes[4], waves[4], cloudLit[4], cloudDim[4], burns[4], went[4], glowTo[4][4], glowOf[4][4], painted[4], turns[4], fallen[4]; };

/** Behind a picture each smaller one of it, the mean of four of its pixels. */
void halved(std::vector<uint8_t>& o, size_t side) {
  for (size_t from = 0; side > 1; from += side * side * 4, side /= 2) for (size_t y = 0; y < side; y += 2) for (size_t x = 0; x < side; x += 2) for (size_t e = 0; e < 4; e++) {
    const uint8_t* p = o.data() + from + (y * side + x) * 4 + e;
    o.push_back((uint8_t)((p[0] + p[4] + p[side * 4] + p[side * 4 + 4] + 2) / 4));
  }
}
std::vector<Corner> cornersOf(const FacetWater& g) {
  std::vector<Corner> o(g.at.size() / 3);
  for (size_t i = 0; i < o.size(); i++) {
    Corner& c = o[i];
    c = {};
    std::memcpy(c.at, &g.at[i * 3], 12), std::memcpy(c.to, &g.to[i * 3], 12), c.grid[0] = g.grid[i * 2], c.grid[1] = g.grid[i * 2 + 1];
    for (size_t e = 0; e < 2; e++) c.ways[e] = (int16_t)(std::clamp(g.flow[i * 2 + e] / 8, -1.0f, 1.0f) * 32767), c.ways[2 + e] = (int16_t)(g.depth[i * 2 + e] / (4 + g.depth[i * 2 + e]) * 32767);
    std::memcpy(c.kind, &g.kind[i * 4], 4), std::memcpy(c.lies, &g.around[i * 8], 4), std::memcpy(c.nextLies, &g.around[i * 8 + 4], 4), c.lands[0] = g.trees[i];
  }
  return o;
}
std::vector<Corner> cornersOf(const FacetGround& g) {
  std::vector<Corner> o(g.at.size() / 3);
  for (size_t i = 0; i < o.size(); i++) {
    Corner& c = o[i];
    c = {};
    std::memcpy(c.at, &g.at[i * 3], 12), std::memcpy(c.to, &g.to[i * 3], 12), std::memcpy(c.ways, &g.normal[i * 4], 8), std::memcpy(c.grid, &g.grid[i * 2], 2);
    std::memcpy(c.kind, &g.kind[i * 4], 4), std::memcpy(c.other, &g.other[i * 2], 2), std::memcpy(c.lies, &g.lies[i * 8], 8), std::memcpy(c.lands, &g.lands[i * 8], 8);
  }
  return o;
}

}  // namespace

struct Facets::Inside {
  Facets& out;
  Gpu& gpu;
  Stage& stage;
  Target to;
  ViewOptions options;
  Makers makers;
  Marks marks{gpu, true};
  std::deque<Makers::Done> arrived;

  // ---- what is known of the place
  Facts facts;
  FacetNet net;
  bool begun = false, fresh = true;
  struct Dirt { uint64_t since; Dirty boxes; };
  std::vector<Dirt> dirt;
  std::optional<Moment> now;
  State state;
  V3 eye;
  /** How high the eye is over the ground, metres. */
  float over = 0;
  /** How much larger things are seen than with an eye that is open for 60 degrees. */
  float lens = 1;
  uint64_t frame = 0;
  uint32_t left = 1;

  // ---- the ground
  struct Plot { uint32_t first = 0, corners = 0, index = 0, count = 0; uint32_t blocks[17]{}; float low = 0, high = 0; uint64_t used = 0; bool stale = false; /** The same of its water, where it has any. */ uint32_t wetFirst = 0, wetCorners = 0, wetIndex = 0, wetCount = 0; uint32_t wets[17]{}; };
  std::unordered_map<uint64_t, Plot> plots;
  struct Placed { float tile[4]; };
  struct Run { Placed tile; uint32_t first, count; int32_t corner; };
  /** What is drawn of the finest level, whose grass is seen from both sides, and of the rest; of water; and that of the ground which something is pressed into. */
  std::vector<Run> near_, far_, wet_, trod_;
  Store corners, triangles;
  /** Whether there is anything pressed into it that is to be seen. */
  bool pressed = false;

  // ---- what stands on it
  /** `bare`: in which seasons some of it is not there, a bit for each. */
  /** `closed`: a body, of which nobody sees the inner side. */
  struct Shape { uint32_t first = 0, corners = 0, index = 0, count = 0, paints = 0, bare = 0; bool there = false, closed = false; };
  /** `came`, `grew`: how many shapes there were when its last one came, and when one last made it larger. */
  struct Sort { int layer; std::string kind, stone, ore; int variant; Shape shapes[4]; float wide = 0, high = 0; uint32_t came = 0, grew = 0; int casts = -1; bool shade = false, known = false, asked[4]{}, wall = kind == "drystone", crop = kind == "wheat" || kind == "barley" || kind == "maize" || kind == "rice"; };
  std::vector<std::unique_ptr<Sort>> sorts;
  std::map<std::tuple<int, std::string, std::string, std::string, int>, int> sortOf;
  /** What is drawn in one shape, all of a bed together: `of` counts four to a sort; `only`: for which shadow maps, all, the first or all but that. */
  struct Row { uint32_t of, from, many; int only = 0; };
  /** A list of what stands in a bed as seen from `at`, which holds good until the eye is farther than `room` from there. `with`: how many shapes there were then. It lies in the bed. */
  struct Choice { V3 at{}; float room = -1; uint32_t with = 0, rows = 0, many = 0; const Row* row = nullptr; const Stood* things = nullptr; const float* asks = nullptr; bool lacks = false; };
  /** `asks`: what is asked of each of the things, number by number and not thing by thing, `many` of each: the middle of what it fills, how far it goes from there, how high its foot is, how far off it comes and goes (squared), and how high it is. */
  struct Listed { std::vector<Row> rows; std::vector<Stood> things; std::vector<float> asks; };
  static constexpr size_t ASKS = 8;
  struct Bed {
    FacetPlot plot; std::vector<int> sort; std::vector<Stood> stood;
    /** The sorts there are in it, each once, and the scale of the largest of each. */
    std::vector<std::pair<int, float>> sorts;
    float low = 0, high = 0; uint64_t used = 0; bool stale = false;
    /** Which one it is of all there have been: another may come to lie where this one lay. */
    uint32_t made = 0;
    /** What is to be seen of it, some of it in two shapes; and what throws shadows. */
    Listed seen, casts;
  };
  std::unordered_map<uint64_t, std::shared_ptr<Bed>> beds;
  /** A bed within reach, and what was chosen of it. */
  struct Near { Bed* bed; uint32_t made; int layer, x, z; Choice seen, casts; };
  /** The least that is asked of a bed: where the eye was when it was gone through and how far it may go from there, the box round what is to be seen of it, whether a shape is missing that it asked for, and the middle of the plot and half of how much its ground rises. */
  struct Short { V3 lies; float rises; V3 at{}; float room = -1; V3 mid{}; uint32_t with = 0; V3 half{}; bool any = false, lacks = false; };
  /** Those of a layer, row by row, as seen from `at`, and how many are `coming` still. What is asked of each in every frame stands side by side, for beds lie all over the memory. */
  struct Round { std::vector<Near> beds; std::vector<Short> shorts; V3 at{}; float reach = 0; uint32_t coming = 0; bool anew = true; } around[6];
  std::vector<Near> was;
  std::vector<Short> wasShort;
  std::vector<const Choice*> shown;
  std::vector<int> cut;
  size_t turnOf = 0;
  /** How many shapes have come, and how many had when one last made its sort larger. */
  uint32_t shapesMade = 1, sizesMade = 1, bedsMade = 0;
  /** Whether a choice made of a bed when there were so many shapes would now be another: only what lacked one is the better for one that has come, and only if it is of a sort that stands there. */
  template <class Made> bool old(Made& n, const Bed& b) const {
    const uint32_t newest = n.lacks ? shapesMade : sizesMade;
    if (n.with >= newest) return false;
    for (const auto& [of, most] : b.sorts) if (const Sort& s = *sorts[(size_t)of]; (n.lacks ? s.came : s.grew) > n.with) return true;
    n.with = newest;
    return false;
  }
  std::vector<std::pair<uint64_t, Stood>> picked;
  /** What of the lists is drawn: first as it is found, and then sort by sort. */
  struct Span { uint32_t of, many; const Stood* at; };
  std::vector<Span> found, spans, keeps;
  std::vector<uint32_t> each;
  Store points, sides;
  std::vector<std::array<float, 4>> coats;
  std::map<std::vector<double>, uint32_t> coatsHad;
  uint32_t coatsOld = 0;
  float sharp = 1;

  // ---- the sky
  Buffer dome, domeIndex;
  /** Of an open sky and of a shut one: how many corners its triangles have, where they begin, and where its points do. */
  struct Dome { uint32_t count = 0, index = 0, first = 0; } domes[2];
  /** What comes down where rivers fall, all of the place's. */
  Buffer tumbles;
  /** Six to each of them, as `FallFacets` has them. */
  std::vector<double> tumbled;
  /** What hangs in the sky this frame, corner by corner; how far what falls has come, and when that was. */
  std::vector<Veil> veils;
  /** Where the sky is lighter round something: which way and how wide that is seen, and its light and how that falls off. */
  std::vector<std::array<std::array<float, 4>, 2>> round_;
  /** How far the eye went from one frame to the next, metres, as it is over some frames. */
  V3 went, wasAt;
  /** How far it turned from one frame to the next, about which way, as it is over some frames; and which way its three axes lay. */
  V3 turns, axes[3];
  float fallen[3] = {0, 0, 0};
  double told = -1;

  // ---- pictures, and what goes with each slot
  Image hills, clouds, cloth;
  /** Paints the clouds that all looks have, for the triangles of this one's sky to look them up; and which of its pictures each slot was told of last. */
  SkyView painter;
  std::vector<std::array<VkImageView, 2>> toldSheets, toldMarks;
  bool heads = false;
  /** For the cloth, and for that of the ground, which is seen flat. */
  VkSampler weave = VK_NULL_HANDLE, along = VK_NULL_HANDLE;
  /** Which slots know of the cloth. */
  uint32_t clothed = 0;
  float hillsAt = 0, hillsSize = 0;
  bool hillsWanted = false;
  std::array<double, 3> hillsTo{};
  VkDescriptorSetLayout set = VK_NULL_HANDLE;
  VkDescriptorPool pool = VK_NULL_HANDLE;
  VkPipelineLayout pipes = VK_NULL_HANDLE;
  std::vector<VkDescriptorSet> sets;
  std::vector<Buffer> toldOf, tintsOf, coatsOf;
  std::vector<std::array<float, 4>> tints = std::vector<std::array<float, 4>>(PAINTS * 3);
  uint32_t tintsOld = ~0u;
  double year = -1;
  VkPipeline waterPipe = VK_NULL_HANDLE, groundPipe = VK_NULL_HANDLE, grassPipe = VK_NULL_HANDLE, trodPipe = VK_NULL_HANDLE, tumblePipe = VK_NULL_HANDLE, skyPipe = VK_NULL_HANDLE, veilPipe = VK_NULL_HANDLE, fallPipe = VK_NULL_HANDLE, thingPipe = VK_NULL_HANDLE, bodyPipe = VK_NULL_HANDLE, thinPipe = VK_NULL_HANDLE, castPipe = VK_NULL_HANDLE, castThinPipe = VK_NULL_HANDLE;
  VkPipelineLayout castPipes = VK_NULL_HANDLE, fallPipes = VK_NULL_HANDLE;

  Inside(Facets& f, Gpu& g, Stage& s, const Target& t, const std::string& model, const MadePtr& has, const ViewOptions& o)
      : out(f), gpu(g), stage(s), to(t), options(o), makers(model, has, o.makers), corners(g, VK_BUFFER_USAGE_VERTEX_BUFFER_BIT, {sizeof(Corner)}), triangles(g, VK_BUFFER_USAGE_INDEX_BUFFER_BIT, {2}), points(g, VK_BUFFER_USAGE_VERTEX_BUFFER_BIT, {sizeof(Point)}), sides(g, VK_BUFFER_USAGE_INDEX_BUFFER_BIT, {2}), painter(g, s, 0, true) {
    makers.ask({BEGIN, -1e9, [this](double land) { return begins(land); }});
    makers.ask({CLOUDS, -9e8, [this](double) -> Makers::Made {
      const auto p = std::make_shared<SkyPictures>(skyPictures());
      return {[this, p](VkCommandBuffer cmd) { painter.take(cmd, *p), heads = true; }, p->block.size() + p->high.size(), {}};
    }});
    makeSets(), makePipes();
  }
  ~Inside() {
    dropPipes();
    for (Image* i : {&hills, &clouds, &cloth}) gpu.dropLater(*i);
    for (auto* v : {&toldOf, &tintsOf, &coatsOf}) for (Buffer& b : *v) gpu.dropLater(b);
    for (Buffer* b : {&dome, &domeIndex, &tumbles}) gpu.dropLater(*b);
    gpu.later([g = &gpu, w = weave, a = along, p = pool, l = set, o = pipes, c = castPipes, f = fallPipes] { const VkDevice d = g->host.device; g->vk.DestroySampler(d, w, nullptr), g->vk.DestroySampler(d, a, nullptr), g->vk.DestroyDescriptorPool(d, p, nullptr), g->vk.DestroyDescriptorSetLayout(d, l, nullptr), g->vk.DestroyPipelineLayout(d, o, nullptr), g->vk.DestroyPipelineLayout(d, c, nullptr), g->vk.DestroyPipelineLayout(d, f, nullptr); });
  }

  // ---- things of the card's -----------------------------------------------------------------------------------------------
  void makeSets() {
    const VkShaderStageFlags both = VK_SHADER_STAGE_VERTEX_BIT | VK_SHADER_STAGE_FRAGMENT_BIT;
    const uint32_t slots = std::max(1u, gpu.host.slots);
    const std::vector<Gpu::Bound> b{{0, VK_DESCRIPTOR_TYPE_UNIFORM_BUFFER, both}, {1, VK_DESCRIPTOR_TYPE_STORAGE_BUFFER, VK_SHADER_STAGE_VERTEX_BIT}, {2, VK_DESCRIPTOR_TYPE_STORAGE_BUFFER, VK_SHADER_STAGE_VERTEX_BIT}, {3, VK_DESCRIPTOR_TYPE_COMBINED_IMAGE_SAMPLER, VK_SHADER_STAGE_FRAGMENT_BIT}, {4, VK_DESCRIPTOR_TYPE_COMBINED_IMAGE_SAMPLER, both}, {5, VK_DESCRIPTOR_TYPE_COMBINED_IMAGE_SAMPLER, both}, {6, VK_DESCRIPTOR_TYPE_COMBINED_IMAGE_SAMPLER, VK_SHADER_STAGE_FRAGMENT_BIT}, {7, VK_DESCRIPTOR_TYPE_COMBINED_IMAGE_SAMPLER, both}, {8, VK_DESCRIPTOR_TYPE_COMBINED_IMAGE_SAMPLER, both}};
    weave = gpu.sampler(VK_FILTER_LINEAR, VK_SAMPLER_ADDRESS_MODE_REPEAT), along = gpu.sampler(VK_FILTER_LINEAR, VK_SAMPLER_ADDRESS_MODE_REPEAT, (float)std::min(stage.quality().aniso, 4));
    toldSheets.resize(slots), toldMarks.resize(slots), set = gpu.layout(b), sets.resize(slots), pool = gpu.sets(set, b, slots, sets.data());
    for (uint32_t i = 0; i < slots; i++) {
      toldOf.push_back(gpu.buffer(sizeof(Own), VK_BUFFER_USAGE_UNIFORM_BUFFER_BIT, Where::sent)), tintsOf.push_back(gpu.buffer(tints.size() * 16, VK_BUFFER_USAGE_STORAGE_BUFFER_BIT, Where::sent));
      gpu.bind(sets[i], 0, VK_DESCRIPTOR_TYPE_UNIFORM_BUFFER, toldOf[i].buffer), gpu.bind(sets[i], 1, VK_DESCRIPTOR_TYPE_STORAGE_BUFFER, tintsOf[i].buffer);
      coatsOf.push_back(gpu.buffer(COATS * 80, VK_BUFFER_USAGE_STORAGE_BUFFER_BIT, Where::sent)), gpu.bind(sets[i], 2, VK_DESCRIPTOR_TYPE_STORAGE_BUFFER, coatsOf[i].buffer);
    }
    pipes = gpu.pipes({stage.layout, set}), castPipes = gpu.pipes({stage.layout, set}, 64), fallPipes = gpu.pipes({stage.layout, set}, 64);
  }
  void makePipes() {
    struct Says { VkBool32 maps, straight; int32_t taps; } says{stage.maps() > 0, to.straight, stage.quality().taps};
    const VkSpecializationMapEntry in[3] = {{0, 0, 4}, {1, 4, 4}, {2, 8, 4}};
    const VkSpecializationInfo info{3, in, sizeof says, &says};
    std::vector<VkShaderModule> made;
    const auto shader = [&](const uint32_t* code, size_t bytes) { return made.emplace_back(gpu.shader(code, bytes)); };
    const auto small = VK_FORMAT_R8G8B8A8_UNORM, whole = VK_FORMAT_R8G8B8A8_UINT;
    Pipe p;
    p.pass = to.pass, p.subpass = to.subpass, p.samples = to.samples, p.fragmentSays = &info, p.blends.assign(to.ink ? 2 : 1, Pipe::solid()), p.layout = pipes;
    p.runs = {{0, sizeof(Corner), VK_VERTEX_INPUT_RATE_VERTEX}, {1, sizeof(Placed), VK_VERTEX_INPUT_RATE_INSTANCE}};
    p.inputs = {{0, 0, VK_FORMAT_R32G32B32_SFLOAT, offsetof(Corner, at)}, {1, 0, VK_FORMAT_R32G32B32_SFLOAT, offsetof(Corner, to)}, {2, 0, whole, offsetof(Corner, grid)}, {3, 0, VK_FORMAT_R16G16B16A16_SNORM, offsetof(Corner, ways)}, {4, 0, whole, offsetof(Corner, kind)}, {5, 0, small, offsetof(Corner, other)}, {6, 0, small, offsetof(Corner, lies)}, {7, 0, small, offsetof(Corner, nextLies)}, {8, 0, small, offsetof(Corner, lands)}, {9, 0, small, offsetof(Corner, nextLands)}, {10, 1, VK_FORMAT_R32G32B32A32_SFLOAT, 0}};
    const VkShaderModule solid = to.ink ? shader(SPV(facet_shaders::solid_ink_frag)) : shader(SPV(facet_shaders::solid_frag));
    const VkShaderModule plain = to.ink ? shader(SPV(facet_shaders::plain_ink_frag)) : shader(SPV(facet_shaders::plain_frag));
    p.vertex = shader(SPV(facet_shaders::ground_vert)), p.fragment = to.ink ? shader(SPV(facet_shaders::land_ink_frag)) : shader(SPV(facet_shaders::land_frag)), groundPipe = p.make(gpu);
    p.cull = VK_CULL_MODE_NONE, grassPipe = p.make(gpu);
    p.fragment = to.ink ? shader(SPV(facet_shaders::trod_ink_frag)) : shader(SPV(facet_shaders::trod_frag)), trodPipe = p.make(gpu);
    // (water asks the shadow map once: a triangle of it is in the shade or it is not, so there is no edge that more looks would soften, and it may fill the picture. Its shader has no use for two of the inputs)
    std::erase_if(p.inputs, [](const auto& i) { return i.location == 5 || i.location == 9; });
    says.taps = std::min(says.taps, 1), p.vertex = shader(SPV(facet_shaders::water_vert)), p.fragment = to.ink ? shader(SPV(facet_shaders::wet_ink_frag)) : shader(SPV(facet_shaders::wet_frag)), waterPipe = p.make(gpu), p.fragment = solid, says.taps = stage.quality().taps;
    // (what stands there is seen from both sides: a leaf has two)
    p.runs = {{0, sizeof(Point), VK_VERTEX_INPUT_RATE_VERTEX}, {1, sizeof(Stood), VK_VERTEX_INPUT_RATE_INSTANCE}};
    p.inputs = {{0, 0, VK_FORMAT_R32G32B32_SFLOAT, offsetof(Point, at)}, {1, 0, small, offsetof(Point, sway)}, {3, 0, VK_FORMAT_R16G16B16A16_SNORM, offsetof(Point, faces)}, {4, 0, small, offsetof(Point, tint)}, {5, 1, VK_FORMAT_R32G32B32A32_SFLOAT, 0}, {6, 1, VK_FORMAT_R32G32B32A32_SFLOAT, 16}, {7, 1, VK_FORMAT_R32G32B32A32_SFLOAT, 32}, {2, 1, VK_FORMAT_R32_SFLOAT, offsetof(Stood, until)}};
    p.vertex = shader(SPV(facet_shaders::thing_vert)), thingPipe = p.make(gpu);
    p.cull = VK_CULL_MODE_BACK_BIT, bodyPipe = p.make(gpu), p.cull = VK_CULL_MODE_NONE;
    p.fragment = to.ink ? shader(SPV(facet_shaders::thin_ink_frag)) : shader(SPV(facet_shaders::thin_frag)), thinPipe = p.make(gpu);
    if (stage.maps()) {
      Pipe c;
      // (both sides, of bodies too: one that reaches out of a map has its side to the light cut off there)
      c.pass = stage.shadePass, c.samples = VK_SAMPLE_COUNT_1_BIT, c.layout = castPipes, c.cull = VK_CULL_MODE_NONE, c.blends.clear(), c.runs = p.runs;
      c.inputs = {p.inputs[0], p.inputs[1], p.inputs[3], p.inputs[4], p.inputs[5], p.inputs[6], p.inputs[7]};
      c.vertex = shader(SPV(facet_shaders::cast_vert)), castPipe = c.make(gpu), c.fragment = shader(SPV(facet_shaders::cast_frag)), castThinPipe = c.make(gpu);
    }
    p.runs = {{0, sizeof(Tumble), VK_VERTEX_INPUT_RATE_VERTEX}}, p.fragment = solid, p.vertex = shader(SPV(facet_shaders::tumble_vert));
    p.inputs = {{0, 0, VK_FORMAT_R32G32B32_SFLOAT, offsetof(Tumble, at)}, {1, 0, VK_FORMAT_R32G32B32_SFLOAT, offsetof(Tumble, mid)}, {2, 0, VK_FORMAT_R32G32B32_SFLOAT, offsetof(Tumble, way)}, {3, 0, VK_FORMAT_R32G32_SFLOAT, offsetof(Tumble, down)}, {4, 0, VK_FORMAT_R8G8_UNORM, offsetof(Tumble, tone)}};
    tumblePipe = p.make(gpu);
    p.writes = false, p.runs = {{0, sizeof(Way), VK_VERTEX_INPUT_RATE_VERTEX}}, p.inputs = {{0, 0, VK_FORMAT_R32G32B32_SFLOAT, offsetof(Way, at)}, {1, 0, VK_FORMAT_R32G32_SFLOAT, offsetof(Way, on)}};
    p.vertex = shader(SPV(facet_shaders::sky_vert)), p.fragment = to.ink ? shader(SPV(facet_shaders::air_ink_frag)) : shader(SPV(facet_shaders::air_frag)), skyPipe = p.make(gpu), p.fragment = plain;
    p.writes = false, p.cull = VK_CULL_MODE_NONE, p.blends = Pipe::through(gpu, to.ink), p.runs = {{0, sizeof(Veil), VK_VERTEX_INPUT_RATE_VERTEX}}, p.inputs = {{0, 0, VK_FORMAT_R32G32B32A32_SFLOAT, 0}, {1, 0, VK_FORMAT_R32G32B32A32_SFLOAT, 16}};
    p.fragment = shader(SPV(facet_shaders::veil_frag)), p.vertex = shader(SPV(facet_shaders::veil_vert)), veilPipe = p.make(gpu);
    p.runs.clear(), p.inputs.clear(), p.layout = fallPipes, p.vertex = shader(SPV(facet_shaders::fall_vert)), fallPipe = p.make(gpu);
    for (auto m : made) gpu.vk.DestroyShaderModule(gpu.host.device, m, nullptr);
    Wishes wishes(gpu);
    painter.wish(wishes, to), wishes.make();
  }
  void dropPipes() { painter.dropPipes(), gpu.later([g = &gpu, ps = std::vector{waterPipe, groundPipe, grassPipe, trodPipe, tumblePipe, skyPipe, veilPipe, fallPipe, thingPipe, bodyPipe, thinPipe, castPipe, castThinPipe}] { for (auto p : ps) if (p) g->vk.DestroyPipeline(g->host.device, p, nullptr); }); }
  /** Sends a picture: every smaller one of itself that is told lies behind it. */
  void send(VkCommandBuffer cmd, Image& i, VkFormat format, uint32_t side, const void* from, size_t bytes, uint32_t levels = 1) {
    const bool had = (bool)i;
    if (!had) { ImageWish w; w.format = format, w.width = w.height = side, w.levels = levels, i = gpu.image(w); }
    const Gpu::Sent s = gpu.sent((const uint8_t*)from, bytes);
    std::vector<VkBufferImageCopy> c;
    VkDeviceSize at = s.offset;
    for (uint32_t l = 0; l < levels; l++) c.push_back({at, 0, 0, {VK_IMAGE_ASPECT_COLOR_BIT, l, 0, 1}, {}, {side >> l, side >> l, 1}}), at += (VkDeviceSize)(side >> l) * (side >> l) * 4;
    gpu.turn(cmd, i.image, had ? READ : NEW, TAKES, LOOKS, 0, SENDS, VK_ACCESS_TRANSFER_WRITE_BIT), gpu.vk.CmdCopyBufferToImage(cmd, s.buffer, i.image, TAKES, levels, c.data());
    gpu.turn(cmd, i.image, TAKES, READ, SENDS, VK_ACCESS_TRANSFER_WRITE_BIT, LOOKS, VK_ACCESS_SHADER_READ_BIT);
  }

  // ---- what was built and taken away --------------------------------------------------------------------------------------
  /** Whether a tile of ground or a plot of what stands there, by its key, lies where something is other than it was. */
  bool touched(const Dirty& boxes, uint64_t key) const {
    double x, z, side, by;
    if (key >> 61 == GROUND >> 61) {
      const double s = facts.step * std::pow(2.0, (int)(key >> 48 & 0xff) - 8);
      x = (double)(int)((key >> 24 & 0xffffff) - (1 << 23)), z = (double)(int)((key & 0xffffff) - (1 << 23)), side = 16 * s, by = 3 * s;
    } else x = (double)(int)((key >> 28 & 0xffffff) - (1 << 23)), z = (double)(int)((key & 0xffffff) - (1 << 23)), side = WIDE, by = 8;
    return std::any_of(boxes.begin(), boxes.end(), [&](const std::array<double, 4>& b) { return b[0] <= (x + 1) * side + by && b[2] >= x * side - by && b[1] <= (z + 1) * side + by && b[3] >= z * side - by; });
  }
  /** Whether something made when the land had had so many changes is out of date by now. */
  bool old(uint64_t version, uint64_t key) const { return std::any_of(dirt.begin(), dirt.end(), [&](const Dirt& d) { return d.since > version && touched(d.boxes, key); }); }
  void changed(const Dirty& boxes) {
    if (boxes.empty()) return;
    dirt.push_back({makers.version(), boxes});
    for (auto& [k, p] : plots) if (touched(boxes, k)) p.stale = true;
    for (auto& [k, b] : beds) if (touched(boxes, k)) b->stale = true, around[k >> 56 & 7].anew = true;
    left = std::max(left, 1u), stage.touch();
  }

  // ---- what the makers do -------------------------------------------------------------------------------------------------
  Makers::Made begins(double land) {
    const auto f = flexenv::facts(land);
    const auto n = facetNet(land);
    const auto s = facetSky(), cloudy = facetSky(true);
    auto cut = facetCloth(CLOTH);
    auto c = cloudShade(land);
    const auto w = facetFalls(land);
    if (!f || !n || !s || !cloudy || !c || !w || !cut) return {{}, 0, f.why + n.why + s.why + cloudy.why + c.why + w.why + cut.why};
    // (far off all there is of a triangle is its tone, and then not that)
    const auto shards = std::make_shared<std::vector<uint8_t>>(std::move(cut->data));
    halved(*shards, CLOTH);
    halved(*c, 256);
    const auto water = std::make_shared<std::vector<Tumble>>(w->tone.size() / 2);
    for (size_t i = 0; i < water->size(); i++) { Tumble& t = (*water)[i]; std::memcpy(t.at, &w->at[i * 3], 12), std::memcpy(t.mid, &w->mid[i * 3], 12), std::memcpy(t.way, &w->way[i * 3], 12), std::memcpy(t.down, &w->down[i * 2], 8), t.tone[0] = w->tone[i * 2], t.tone[1] = (uint8_t)(w->tone[i * 2 + 1] * 255), t.tone[2] = t.tone[3] = 0; }
    auto ways = std::make_shared<std::vector<Way>>();
    auto folds = std::make_shared<std::vector<uint16_t>>();
    std::array<Dome, 2> skies;
    for (int k = 0; k < 2; k++) {
      const FacetSky& of = k ? *cloudy : *s;
      skies[k] = {(uint32_t)of.index.size(), (uint32_t)folds->size(), (uint32_t)ways->size()};
      for (size_t i = 0; i < of.at.size() / 3; i++) { Way w; std::memcpy(w.at, &of.at[i * 3], 12), std::memcpy(w.on, &of.on[i * 2], 8), ways->push_back(w); }
      folds->insert(folds->end(), of.index.begin(), of.index.end());
    }
    return {[this, shards, water, each = w->each, f = *f, n = *n, ways, folds, skies, c = std::make_shared<std::vector<uint8_t>>(std::move(*c))](VkCommandBuffer cmd) {
      facts = f, net = n, begun = true;
      for (int k = 0; k < 2; k++) domes[k] = skies[k];
      dome = gpu.buffer(ways->size() * sizeof(Way), VK_BUFFER_USAGE_VERTEX_BUFFER_BIT | VK_BUFFER_USAGE_TRANSFER_DST_BIT), domeIndex = gpu.buffer(folds->size() * 2, VK_BUFFER_USAGE_INDEX_BUFFER_BIT | VK_BUFFER_USAGE_TRANSFER_DST_BIT);
      gpu.put(cmd, dome.buffer, 0, ways->data(), ways->size() * sizeof(Way)), gpu.put(cmd, domeIndex.buffer, 0, folds->data(), folds->size() * 2);
      send(cmd, clouds, VK_FORMAT_R8G8B8A8_UNORM, 256, c->data(), c->size(), 9), send(cmd, cloth, VK_FORMAT_R8G8B8A8_UNORM, CLOTH, shards->data(), shards->size(), 1 + (uint32_t)std::log2(CLOTH));
      if (tumbled = each; !water->empty()) tumbles = gpu.buffer(water->size() * sizeof(Tumble), VK_BUFFER_USAGE_VERTEX_BUFFER_BIT | VK_BUFFER_USAGE_TRANSFER_DST_BIT), gpu.put(cmd, tumbles.buffer, 0, water->data(), water->size() * sizeof(Tumble));
    }, 0, {}};
  }
  Makers::Made soil(double land, const Tile& tile, uint64_t key) {
    const auto g = facetGround(land, tile);
    if (!g) return {{}, 0, g.why};
    const auto c = std::make_shared<std::vector<Corner>>(cornersOf(*g));
    auto w = facetWater(land, tile);
    if (!w) return {{}, 0, w.why};
    const auto wc = std::make_shared<std::vector<Corner>>(cornersOf(*w));
    const size_t bytes = (c->size() + wc->size()) * sizeof(Corner) + (g->index.size() + w->index.size()) * 2;
    return {[this, key, c, index = std::make_shared<std::vector<uint16_t>>(std::move(g->index)), blocks = g->blocks, low = g->low, high = std::max(g->high, w->index.empty() ? g->high : w->high), wc, wi = std::make_shared<std::vector<uint16_t>>(std::move(w->index)), wets = w->blocks](VkCommandBuffer cmd) {
      Plot p;
      p.corners = (uint32_t)c->size(), p.first = corners.take(cmd, p.corners), corners.put(cmd, p.first, c->data(), p.corners);
      p.count = (uint32_t)index->size(), p.index = triangles.take(cmd, p.count), triangles.put(cmd, p.index, index->data(), p.count);
      for (size_t b = 0; b < 17; b++) p.blocks[b] = (uint32_t)blocks[b];
      if (!wi->empty()) {
        p.wetCorners = (uint32_t)wc->size(), p.wetFirst = corners.take(cmd, p.wetCorners), corners.put(cmd, p.wetFirst, wc->data(), p.wetCorners);
        p.wetCount = (uint32_t)wi->size(), p.wetIndex = triangles.take(cmd, p.wetCount), triangles.put(cmd, p.wetIndex, wi->data(), p.wetCount);
        for (size_t b = 0; b < 17; b++) p.wets[b] = (uint32_t)wets[b];
      }
      p.low = (float)low, p.high = (float)high, p.used = frame;
      if (const auto had = plots.find(key); had != plots.end()) drop(had->second);
      plots[key] = p;
    }, bytes, {}};
  }
  void drop(const Plot& p) {
    corners.give(p.first, p.corners), triangles.give(p.index, p.count);
    if (p.wetCount) corners.give(p.wetFirst, p.wetCorners), triangles.give(p.wetIndex, p.wetCount);
  }

  /** Of what stands there: a plot of a layer, and the shape of a sort at a level. */
  Makers::Made plant(double land, int layer, int px, int pz, uint64_t key) {
    auto p = facetPlot(land, LAYERS[layer].id, px, pz);
    if (!p) return {{}, 0, p.why};
    const auto b = std::make_shared<Bed>();
    b->plot = std::move(*p);
    const FacetPlot& s = b->plot;
    b->low = 1e9f, b->high = -1e9f, b->stood.resize(s.kind.size());
    for (size_t i = 0; i < s.kind.size(); i++) {
      b->stood[i] = {{s.at[i * 3], s.at[i * 3 + 1], s.at[i * 3 + 2], s.turn[i]}, {s.scale[i], s.lean[i * 2], s.lean[i * 2 + 1], s.tint[i]}, {s.about[i * 2], layer > 3 ? -1 : s.about[i * 2 + 1], 0, 0}, 1e9f};
      b->low = std::min(b->low, s.at[i * 3 + 1]), b->high = std::max(b->high, s.at[i * 3 + 1]);
    }
    return {[this, b, key, layer, px, pz](VkCommandBuffer) {
      const FacetPlot& s = b->plot;
      for (size_t i = 0; i < s.kind.size(); i++) {
        const std::string stone = s.stones.empty() ? "" : s.stones[s.stone[i]], ore = s.ore.empty() || !s.ore[i] ? "" : s.ores[s.ore[i] - 1u];
        const auto [at, fresh] = sortOf.try_emplace({layer, s.kinds[s.kind[i]], stone, ore, s.variant[i]}, (int)sorts.size());
        if (fresh) sorts.push_back(std::make_unique<Sort>(Sort{layer, s.kinds[s.kind[i]], stone, ore, s.variant[i]}));
        b->sort.push_back(at->second);
        const auto of = std::find_if(b->sorts.begin(), b->sorts.end(), [&](const auto& o) { return o.first == at->second; });
        if (of == b->sorts.end()) b->sorts.push_back({at->second, s.scale[i]}); else of->second = std::max(of->second, s.scale[i]);
      }
      b->used = frame, b->made = ++bedsMade, beds[key] = b, joins(*b, layer, px, pz), stage.touch();
    }, 0, {}};
  }
  /** Whether triangles close a body in, with their outer sides out: every edge has two of them, but for those at its foot, which stands on the ground, and the three where a stem ends within a crown. */
  static bool closes(const std::vector<Point>& c, const std::vector<uint16_t>& index, float high) {
    using At = std::array<float, 3>;
    std::map<std::pair<At, At>, int> edges;
    float within = 0;
    const auto at = [&](size_t i) { const Point& p = c[index[i]]; return At{p.at[0], p.at[1], p.at[2]}; };
    for (size_t t = 0; t + 2 < index.size(); t += 3) {
      const At p = at(t), q = at(t + 1), r = at(t + 2);
      within += p[0] * (q[1] * r[2] - q[2] * r[1]) + p[1] * (q[2] * r[0] - q[0] * r[2]) + p[2] * (q[0] * r[1] - q[1] * r[0]);
      for (const auto& [a, b] : {std::pair{p, q}, std::pair{q, r}, std::pair{r, p}}) if (a != b) edges[a < b ? std::pair{a, b} : std::pair{b, a}] += a < b ? 1 : -1;
    }
    int open = 0;
    for (const auto& [e, n] : edges) open += n && std::max(e.first[1], e.second[1]) > 0.03f * high + 0.02f;
    return within > 0 && open <= 3;
  }
  Makers::Made shaped(double land, int sort, int lod, const Sort& of) {
    auto t = facetThing(land, LAYERS[of.layer].id, of.kind, of.variant, of.stone, options.look, of.shade ? lod + 3 : lod, of.ore);
    if (!t) return {{}, 0, t.why};
    const auto c = std::make_shared<std::vector<Point>>(t->at.size() / 3);
    for (size_t i = 0; i < c->size(); i++) {
      Point& p = (*c)[i];
      std::memcpy(p.at, &t->at[i * 3], 12), std::memcpy(p.sway, &t->sway[i * 3], 3), std::memcpy(p.faces, &t->normal[i * 3], 6), std::memcpy(p.tint, &t->tint[i * 4], 4), p.faces[3] = lod == LUMP ? 32767 : 0;
      // (what it has of its own comes with it: the place of a point among all there are is another in every run)
      const float own = (float)(i * 1973 & 1023) * 0.6180339f + (float)(i & 7) * 0.13f;
      p.sway[3] = (uint8_t)((own - std::floor(own)) * 255);
    }
    const auto index = std::make_shared<std::vector<uint16_t>>(std::move(t->index));
    return {[this, sort, lod, c, index, closed = closes(*c, *index, (float)t->high), open = t->open && !of.shade, paints = std::move(t->paints), wide = (float)t->wide, high = (float)t->high](VkCommandBuffer cmd) {
      Sort& s = *sorts[(size_t)sort];
      Shape& h = s.shapes[lod];
      h.corners = (uint32_t)c->size(), h.count = (uint32_t)index->size(), h.there = true, h.closed = closed;
      if (h.count) h.first = points.take(cmd, h.corners), points.put(cmd, h.first, c->data(), h.corners), h.index = sides.take(cmd, h.count), sides.put(cmd, h.index, index->data(), h.count);
      const auto [at, fresh] = coatsHad.try_emplace(paints, (uint32_t)coats.size() / 5);
      if (fresh) for (size_t i = 0; i < paints.size(); i += 4) coats.push_back({(float)paints[i], (float)paints[i + 1], (float)paints[i + 2], (float)paints[i + 3]});
      if (coats.size() > COATS * 5) coats.resize(COATS * 5), out.told.why = "there are more paints in this place than the look has room for";
      for (size_t i = 0; i + 19 < paints.size(); i += 20) for (int q = 0; q < 4; q++) h.bare |= paints[i + (size_t)q * 4 + 3] < 1 ? 1u << q : 0;
      h.paints = at->second, coatsOld = ~0u, s.came = ++shapesMade, stage.touch();
      if (s.known && (wide > s.wide || high > s.high)) s.grew = sizesMade = shapesMade;
      // (what is higher is seen from farther off)
      if (high > s.high) around[s.layer].anew = true;
      s.wide = std::max(s.wide, wide), s.high = std::max(s.high, high), s.known = true;
      // (one whose boughs are seen throws the shadow of another shape, which is a sort of its own)
      if (open && s.casts < 0) {
        const auto [by, fresh] = sortOf.try_emplace({s.layer, s.kind, s.stone, s.ore, s.variant + SHADES}, (int)sorts.size());
        if (s.casts = by->second; fresh) sorts.push_back(std::make_unique<Sort>(Sort{s.layer, s.kind, s.stone, s.ore, s.variant})), sorts.back()->shade = true;
      }
    }, c->size() * sizeof(Point) + index->size() * 2, {}};
  }
  void wish(int sort, int lod, double away) {
    Sort& s = *sorts[(size_t)sort];
    if (s.asked[lod]) return;
    s.asked[lod] = true;
    makers.ask({THING | (uint64_t)sort << 2 | (uint64_t)lod, away - 400, [this, sort, lod, layer = s.layer, kind = s.kind, stone = s.stone, ore = s.ore, variant = s.variant, shade = s.shade](double land) { Sort own{layer, kind, stone, ore, variant}; own.shade = shade; return shaped(land, sort, lod, own); }});
  }
  /** The nearest there is to a level of a sort. */
  static int nearest(const Sort& s, int lod) {
    for (int d = 0; d < 4; d++) for (const int l : {lod + d, lod - d}) if (l >= 0 && l < 4 && s.shapes[l].there) return l;
    return -1;
  }
  /** Metres beyond which a game lets nothing of a layer be seen. */
  float farthest(int layer) const { const float o = layer < 4 ? options.things : options.thick == 0 ? 0 : options.grass; return o < 0 ? 1e9f : o; }
  /** Which beds of a layer are within reach, and asks for those that are not there. */
  void round(int layer) {
    Round& r = around[layer];
    const Layer& l = LAYERS[layer];
    r.anew = false, r.at = eye, r.coming = 0;
    // (what had been chosen of a bed that is still there stays good)
    was.swap(r.beds), r.beds.clear(), wasShort.swap(r.shorts), r.shorts.clear();
    float most = 0;
    for (const auto& s : sorts) if (s->layer == layer) most = std::max(most, s->known ? s->high * 1.5f : 0.5f);
    constexpr float FIRST[6] = {600, 200, 300, 60, 30, 30};
    const float reach = std::min({stage.quality().reach, std::max(FIRST[layer], most * l.last) * sharp, farthest(layer)}) + ROAMS * 2;
    r.reach = reach;
    const int i0 = (int)std::floor((eye.x - reach) / WIDE), i1 = (int)std::floor((eye.x + reach) / WIDE), j0 = (int)std::floor((eye.z - reach) / WIDE), j1 = (int)std::floor((eye.z + reach) / WIDE);
    size_t w = 0;
    for (int j = j0; j <= j1; j++) for (int i = i0; i <= i1; i++) {
      const float away = awayFrom(i, j);
      if (away > reach) continue;
      const uint64_t k = PLOT | (uint64_t)layer << 56 | (uint64_t)(uint32_t)(i + (1 << 23)) << 28 | (uint64_t)(uint32_t)(j + (1 << 23));
      const auto at = beds.find(k);
      if ((at == beds.end() || at->second->stale) && !makers.asked.count(k)) makers.ask({k, away + (at == beds.end() ? 0.0 : -1000.0), [this, layer, i, j, k](double land) { return plant(land, layer, i, j, k); }});
      r.coming += at == beds.end() || at->second->stale;
      if (at == beds.end()) continue;
      Bed& b = *at->second;
      b.used = frame;
      if (b.stood.empty()) continue;
      while (w < was.size() && (was[w].z < j || (was[w].z == j && was[w].x < i))) w++;
      if (w < was.size() && was[w].made == b.made) r.beds.push_back(was[w]), r.shorts.push_back(wasShort[w]); else r.beds.push_back({&b, b.made, layer, i, j, {}, {}}), r.shorts.push_back(shortOf(b, i, j));
    }
  }
  static Short shortOf(const Bed& b, int i, int j) { return {{((float)i + 0.5f) * WIDE, (b.low + b.high) / 2, ((float)j + 0.5f) * WIDE}, (b.high - b.low) / 2}; }
  /** A bed that has come takes its place among those within reach: also one that by now is out of it, where there was one before, for that is gone. */
  void joins(Bed& b, int layer, int i, int j) {
    Round& r = around[layer];
    if (r.anew) return;
    r.coming -= r.coming > 0;
    const auto at = std::lower_bound(r.beds.begin(), r.beds.end(), std::pair{j, i}, [](const Near& n, const std::pair<int, int>& to) { return std::pair{n.z, n.x} < to; });
    const bool there = at != r.beds.end() && at->x == i && at->z == j;
    if (!there && awayFrom(i, j) > r.reach) return;
    const auto near = r.shorts.begin() + (at - r.beds.begin());
    if (b.stood.empty()) { if (there) r.beds.erase(at), r.shorts.erase(near); return; }
    const Near n{&b, b.made, layer, i, j, {}, {}};
    const Short is = shortOf(b, i, j);
    if (there) *at = n, *near = is; else r.shorts.insert(near, is), r.beds.insert(at, n);
  }
  /** How far the eye is from a plot, in plan. */
  float awayFrom(int i, int j) const {
    const float dx = std::max({(float)i * WIDE - eye.x, 0.0f, eye.x - (float)(i + 1) * WIDE}), dz = std::max({(float)j * WIDE - eye.z, 0.0f, eye.z - (float)(j + 1) * WIDE});
    return std::sqrt(dx * dx + dz * dz);
  }
  bool roams(V3 at, float room) const { const V3 d = eye - at; return room < 0 || dot(d, d) > room * room; }
  /** What was picked, shape by shape, as a list in a bed. */
  void list(Choice& c, Listed& to, float room) {
    std::sort(picked.begin(), picked.end(), [](const auto& a, const auto& b) { return a.first < b.first; });
    to.rows.clear(), to.things.clear();
    uint32_t last = ~0u;
    for (const auto& [k, o] : picked) {
      if (const uint32_t of = (uint32_t)(k >> 32); of != last) last = of, to.rows.push_back({of >> 2, (uint32_t)to.things.size(), 0, (int)(of & 3)});
      to.things.push_back(o), to.rows.back().many++;
    }
    const size_t n = to.things.size();
    to.asks.resize(n * ASKS);
    for (const Row& r : to.rows) for (size_t i = r.from; i < r.from + r.many; i++) {
      const Sort& s = *sorts[r.of >> 2];
      const Stood& o = to.things[i];
      const float size = s.high * o.how[0], comes = o.about[2] * 0.86f, all[ASKS] = {o.foot[0], o.foot[1] + size * 0.5f, o.foot[2], std::max(size * 0.6f, s.wide * o.how[0]) * 1.15f, o.foot[1], comes * comes, o.until * o.until, size};
      for (size_t a = 0; a < ASKS; a++) to.asks[a * n + i] = all[a];
    }
    c = {eye, room, shapesMade, (uint32_t)to.rows.size(), (uint32_t)n, to.rows.data(), to.things.data(), to.asks.data()};
  }
  /** (The height behind the point has as many digits as are left beside any number of paints: those are counted as they come.) */
  void takes(int sort, int has, int only, const Stood& o, float from, float until) {
    const Sort& s = *sorts[(size_t)sort];
    Stood& p = picked.emplace_back((uint64_t)((uint32_t)sort << 4 | (uint32_t)has << 2 | (uint32_t)only) << 32 | picked.size(), o).second;
    p.about[2] = from, p.about[3] = (float)s.shapes[has].paints + std::floor(std::min(s.high / 128, 0.95f) * 8192) / 8192, p.until = until;
  }
  /** Chooses the shapes in which what stands in a bed is drawn, each from where to where: the shader knows how far it has grown out of the one before or gone back into the next. Gives back how many things it went through. */
  size_t pick(Near& n, Short& to) {
    Bed& b = *n.bed;
    const Layer& l = LAYERS[n.layer];
    const float away = awayFrom(n.x, n.z), margin = std::max(3.0f, away * 0.05f), most = farthest(n.layer);
    to.lacks = false, picked.clear();
    V3 low{1e9f, 1e9f, 1e9f}, high{-1e9f, -1e9f, -1e9f};
    // (most beds are too far off for anything in them to be seen)
    bool any = false;
    for (const auto& [of, large] : b.sorts) {
      const Sort& s = *sorts[(size_t)of];
      if (!s.known) wish(of, 3, away), to.lacks = true;
      else any = any || away <= std::min(std::max(s.high, s.wide * 0.8f) * large * sharp * l.last, most) + margin;
    }
    const size_t many = any ? b.stood.size() : 0;
    for (size_t t = 0; t < many; t++) {
      const int of = b.sort[t];
      const Sort& s = *sorts[(size_t)of];
      // (the ground has shards of its own: of what grows on it a part is enough)
      if (n.layer == 5 && (t * 40503u >> 4) % 100 >= (options.thick >= 0 ? (uint32_t)(options.thick * 100 + 0.5f) : s.crop ? 60u : 30u)) continue;
      if (!s.known) continue;
      const Stood& o = b.stood[t];
      const float x = o.foot[0] - eye.x, y = o.foot[1] - eye.y, z = o.foot[2] - eye.z, size = s.high * o.how[0], tall = std::max(size, s.wide * o.how[0] * 0.8f) * sharp, d = std::sqrt(x * x + y * y + z * z);
      // (whether a game lets it be seen less far than it would be)
      const bool sooner = most < tall * l.last;
      if (d > (sooner ? most : tall * l.last) + margin) continue;
      // (corn is stalks as fine as straw: near by too it is told by the shapes that others have a little farther off. And a dry wall is its stones)
      const float fine = n.layer == 5 && s.crop ? 0.22f : s.wall ? 2.4f : 1;
      for (int lod = 0; lod < 4; lod++) {
        const float from = lod ? tall * l.near[lod - 1] * fine : 0;
        float until = lod < 3 ? tall * l.near[lod] * fine : tall * l.last;
        if (sooner && from >= most) break;
        const bool ends = lod == 3 || (sooner && until >= most);
        if (sooner) until = std::min(until, most);
        if (d > until + margin || d < from * 0.86f - margin) continue;
        if (!s.shapes[lod].there) wish(of, lod, d), to.lacks = true;
        if (const int has = nearest(s, lod); has >= 0) takes(of, has, 0, o, from, ends ? -until : until);
      }
      const float r = std::max(size * 0.6f, s.wide * o.how[0]) * 1.15f, m = o.foot[1] + size * 0.5f;
      low = {std::min(low.x, o.foot[0] - r), std::min(low.y, m - r), std::min(low.z, o.foot[2] - r)}, high = {std::max(high.x, o.foot[0] + r), std::max(high.y, m + r), std::max(high.z, o.foot[2] + r)};
    }
    // (not all beds have to be gone through again at one and the same step)
    list(n.seen, b.seen, margin * (0.6f + 0.4f * dice((uint32_t)frame, (uint32_t)n.x, (uint32_t)n.z)));
    to.at = n.seen.at, to.room = n.seen.room, to.with = n.seen.with, to.any = n.seen.rows, to.mid = (low + high) * 0.5f, to.half = (high - low) * 0.5f;
    return many;
  }
  /** The same for what throws shadows: one shape for all maps, and for the first a finer one where the eye is near. */
  void pickCasts(Near& n) {
    Bed& b = *n.bed;
    bool lacks = false;
    const float room = std::max(3.0f, awayFrom(n.x, n.z) * 0.1f), most = farthest(n.layer) + room;
    picked.clear();
    for (size_t t = 0; t < b.stood.size(); t++) {
      const Sort& s = *sorts[(size_t)b.sort[t]];
      if (!s.known) { lacks = true; continue; }
      const Stood& o = b.stood[t];
      const float x = o.foot[0] - eye.x, z = o.foot[2] - eye.z, tall = std::max(s.high, s.wide * 0.8f) * o.how[0] * sharp;
      if (x * x + z * z > most * most) continue;
      const bool close = x * x + z * z < tall * tall * 9;
      for (int want = close ? 1 : 2; want < 3; want++) {
        const int of = s.casts < 0 ? (int)b.sort[t] : s.casts;
        const Sort& by = *sorts[(size_t)of];
        if (!by.shapes[want].there) wish(of, want, 100), lacks = true;
        if (const int has = nearest(by, want); has >= 0) takes(of, has, close ? want : 0, o, 0, 1e9f);
      }
    }
    list(n.casts, b.casts, room);
    n.casts.lacks = lacks;
  }
  /** What is seen of what stands there: from lists that each bed keeps, for to go over every single plant in every frame took the processor longer than all else. */
  void stands() {
    found.clear();
    const float as = now ? lens * stage.quality().closer : 1;
    if (as != sharp) { sharp = as; for (Round& r : around) r.beds.clear(), r.shorts.clear(), r.anew = true; }
    // (the eye has gone on: a layer a frame is looked round for)
    bool went = false;
    for (int l = 0; l < 6; l++) if (farthest(l) > 0) {
      Round& r = around[l];
      const V3 d = eye - r.at;
      const bool far = !went && dot(d, d) > ROAMS * ROAMS;
      if (r.anew || far || (int)(frame % 64) == l * 8) round(l);
      went = went || far, left += r.coming;
    }
    const Sides seen(stage.seen);
    // (a shape that has come changes what some beds show: they are looked through again a part at a time)
    size_t some = 6000, i = 0, stopped = 0;
    shown.clear(), cut.clear();
    for (Round& r : around) for (size_t q = 0; q < r.shorts.size(); q++) {
      Short& n = r.shorts[q];
      const bool gone = roams(n.at, n.room);
      if (i++; gone || old(n, *r.beds[q].bed)) {
        if (gone || (some && i > turnOf)) some -= std::min(some, pick(r.beds[q], n) + 1);
        if (!some && !stopped) stopped = i;
        left += old(n, *r.beds[q].bed);
      }
      left += n.lacks;
      if (n.any && seen.box(n.mid, n.half)) shown.push_back(&r.beds[q].seen), cut.push_back(seen.cuts(n.mid, n.half));
    }
    finds(seen, 0, 0);
    turnOf = stopped;
    if (frame % 64 == 63) std::erase_if(beds, [&](const auto& b) { return b.second->used + 600 < frame; });
  }
  /** Has what is `shown` looked through: the lists lie all over the memory, and are sent for before they are wanted. */
  void finds(const Sides& in, float least, int map) {
    for (size_t i = 0; i < shown.size(); i++) {
      if (i + 6 < shown.size()) { const Choice& c = *shown[i + 6]; fetch(c.asks, c.many * ASKS * 4), fetch(c.row, c.rows * sizeof(Row)); }
      find(*shown[i], in, cut[i], least, map);
    }
  }
  static void fetch([[maybe_unused]] const void* at, [[maybe_unused]] size_t bytes) {
#ifdef __GNUC__
    for (size_t i = 0; i < bytes; i += 64) __builtin_prefetch((const char*)at + i);
#endif
  }
  /**
   * What of a list is within sides, runs of it at once. A list is of a little more than there is to see: what is not is left out one by one, for a shape costs the card more than it costs to ask. `cuts`: which of the
   * sides go through what the list fills; `least`: how large something is at the least; `map`: which shadow map, counted from 1, or 0 for the picture.
   */
  void find(const Choice& c, const Sides& in, int cuts, float least, int map) {
    const size_t n = c.many;
    if (outside.size() < n) outside.resize(n);
    int* const __restrict out = outside.data();
    const float *x = c.asks, *y = x + n, *z = y + n, *r = z + n, *foot = r + n, *comes = foot + n, *goes = comes + n, *size = goes + n;
    if (map) for (size_t i = 0; i < n; i++) out[i] = size[i] < least;
    else for (size_t i = 0; i < n; i++) {
      const float dx = x[i] - eye.x, dy = foot[i] - eye.y, dz = z[i] - eye.z, d = dx * dx + dy * dy + dz * dz;
      out[i] = (d < comes[i]) | (d >= goes[i]);
    }
    for (int k = 0; k < 6; k++) if (cuts >> k & 1) {
      const float a = in.x[k], b = in.y[k], e = in.z[k], w = in.w[k];
      for (size_t i = 0; i < n; i++) out[i] |= a * x[i] + b * y[i] + e * z[i] + w < -r[i];
    }
    for (const Row* p = c.row; p < c.row + c.rows; p++) {
      if (map && p->only && (p->only == 1) != (map == 1)) continue;
      const uint32_t end = p->from + p->many;
      for (uint32_t i = p->from; i < end;) {
        while (i < end && out[i]) i++;
        const uint32_t from = i;
        while (i < end && !out[i]) i++;
        if (i > from) found.push_back({p->of, i - from, c.things + from});
      }
    }
  }
  std::vector<int> outside;
  /** Sends what was found to the card, sort by sort, and draws it: with one pipeline what is whole at this time of the year, and with the other what sheds its leaves, for one that can leave out points is drawn slower. */
  void stood(VkCommandBuffer cmd, bool cast, VkPipeline whole, VkPipeline body, VkPipeline thin) {
    if (found.empty() || !points.buffer()) return;
    each.assign(sorts.size() * 4 + 1, 0), spans.resize(found.size());
    size_t all = 0;
    for (const Span& p : found) each[p.of + 1]++, all += p.many;
    for (size_t k = 1; k < each.size(); k++) each[k] += each[k - 1];
    for (const Span& p : found) spans[each[p.of]++] = p;
    // (now each tells where those of its sort end)
    const Gpu::Sent at = gpu.sent(all * sizeof(Stood)), c = gpu.sent(sorts.size() * 4 * sizeof(VkDrawIndexedIndirectCommand));
    auto* call = (VkDrawIndexedIndirectCommand*)c.at;
    uint32_t from = 0, k = 0, many[3]{};
    // (leaves, that have two sides; bodies; what sheds something. Of each the finest first, for they are the nearest; and by their names, for they come in another order in every run, and of two that are just as near the first is seen)
    for (int way = 0; way < 3; way++) for (uint32_t l = 0; l < 4; l++) for (const auto& [name, q] : sortOf) {
      const uint32_t of = (uint32_t)q * 4 + l, begin = of ? each[of - 1] : 0, end = each[of];
      if (begin == end) continue;
      const Shape& h = sorts[(size_t)q]->shapes[l];
      if (!h.count || (shedding(h) ? 2 : h.closed ? 1 : 0) != way) continue;
      const uint32_t first = from;
      for (uint32_t p = begin; p < end; p++) {
        if (p + 8 < spans.size()) fetch(spans[p + 8].at, std::min(spans[p + 8].many, 8u) * sizeof(Stood));
        std::memcpy(at.at + from * sizeof(Stood), spans[p].at, spans[p].many * sizeof(Stood)), from += spans[p].many;
      }
      many[way]++, call[k++] = {h.count, from - first, h.index, (int32_t)h.first, first};
      if (!cast) out.told.triangles += h.count / 3 * (from - first);
    }
    if (!k) return;
    const VkBuffer b[2] = {points.buffer(), at.buffer};
    const VkDeviceSize o[2] = {0, at.offset};
    gpu.vk.CmdBindVertexBuffers(cmd, 0, 2, b, o), gpu.vk.CmdBindIndexBuffer(cmd, sides.buffer(), 0, VK_INDEX_TYPE_UINT16);
    for (const auto& [pipe, begin, end] : {std::tuple{whole, 0u, many[0]}, std::tuple{body, many[0], many[0] + many[1]}, std::tuple{thin, many[0] + many[1], k}}) {
      if (begin == end) continue;
      gpu.vk.CmdBindPipeline(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, pipe);
      if (gpu.host.features.multiDrawIndirect && gpu.host.features.drawIndirectFirstInstance) gpu.vk.CmdDrawIndexedIndirect(cmd, c.buffer, c.offset + begin * sizeof(VkDrawIndexedIndirectCommand), end - begin, sizeof(VkDrawIndexedIndirectCommand)), out.told.draws += !cast;
      else for (uint32_t i = begin; i < end; i++) gpu.vk.CmdDrawIndexed(cmd, call[i].indexCount, call[i].instanceCount, call[i].firstIndex, call[i].vertexOffset, call[i].firstInstance), out.told.draws += !cast;
    }
  }
  /** Whether something of a shape is not there at this time of the year, for the earliest of its kind or the latest (`yearOf` in `facet_texts.ts`). */
  bool shedding(const Shape& h) const {
    if (h.bare) for (const double early : {-0.13, 0.13}) {
      const double y = std::fmod(now->light.year + 3.5 + early, 4.0), f = y - std::floor(y);
      const int q = (int)y & 3;
      if ((f < 0.68 && h.bare >> q & 1) || (f > 0.32 && h.bare >> ((q + 1) & 3) & 1)) return true;
    }
    return false;
  }
  void shade(VkCommandBuffer cmd, int map) {
    if (!castPipe || !now) return;
    const Shade& to = stage.shade(map);
    // (what is seen was found before, and is drawn after the maps)
    keeps.swap(found), found.clear();
    shown.clear(), cut.clear();
    const Sides seen(to.seen);
    for (int l = 0; l < 6; l++) if (LAYERS[l].shades) for (size_t q = 0; q < around[l].beds.size(); q++) {
      const Short& is = around[l].shorts[q];
      const V3 mid = is.lies + V3{0, 12, 0}, half{WIDE * 0.7f, is.rises + 14, WIDE * 0.7f};
      if (!seen.box(mid, half)) continue;
      Near& n = around[l].beds[q];
      if (roams(n.casts.at, n.casts.room) || old(n.casts, *n.bed)) pickCasts(n);
      shown.push_back(&n.casts), cut.push_back(seen.cuts(mid, half));
    }
    finds(seen, to.point * 5, map + 1);
    const VkDescriptorSet d[2] = {stage.set(), sets[stage.slot()]};
    gpu.vk.CmdBindDescriptorSets(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, castPipes, 0, 2, d, 0, nullptr);
    gpu.vk.CmdPushConstants(cmd, castPipes, VK_SHADER_STAGE_VERTEX_BIT | VK_SHADER_STAGE_FRAGMENT_BIT, 0, 64, &to.clip);
    stood(cmd, true, castPipe, castPipe, castThinPipe), keeps.swap(found);
  }

  // ---- which triangles are drawn --------------------------------------------------------------------------------------------
  float stepAt(int level) const { return (float)net.step * std::pow(2.0f, (float)level); }
  /** How far a square stretch of a level is from the eye at the least; by the same measure as the shader has. */
  float awayFrom(float x0, float z0, float side) const {
    const float dx = std::max({x0 - eye.x, 0.0f, eye.x - x0 - side}), dz = std::max({z0 - eye.z, 0.0f, eye.z - z0 - side});
    return std::sqrt(dx * dx + dz * dz + over * over);
  }
  Plot* plotOf(int level, int i, int j, float away) {
    const uint64_t k = keyOf(level, i, j);
    const auto at = plots.find(k);
    if (at != plots.end()) at->second.used = frame;
    if ((at == plots.end() || at->second.stale) && !makers.asked.count(k)) {
      const Tile t{(double)level, (double)i, (double)j};
      // (the wider come first, so that nobody looks through a hole for long)
      makers.ask({k, away - level * 1000.0, [this, t, k](double land) { return soil(land, t, k); }});
    }
    if (at == plots.end() || at->second.stale) left++;
    return at == plots.end() ? nullptr : &at->second;
  }
  /** A node is a quarter of a tile, eight squares a side. What of it is near enough is drawn a level finer, if that is there. */
  void node(int level, int ni, int nj, Plot* mine, bool shown) {
    const float s = stepAt(level), half_ = 4 * s;
    // (tiles have twice the side: which quarter this is says where its blocks lie)
    const int quarter = (ni & 1) + 2 * (nj & 1);
    if (shown) {
      const float low = mine ? mine->low : (float)facts.low - 50, high = mine ? mine->high : (float)facts.highest + 400;
      shown = stage.seen.box({(ni * 2 + 1) * half_, (low + high) / 2, (nj * 2 + 1) * half_}, {half_ * 1.1f, 0, 0}, {0, (high - low) / 2 + 0.5f, 0}, {0, 0, half_ * 1.1f});
    }
    uint32_t mask = 0;
    for (int q = 0; q < 4; q++) {
      const int ci = ni * 2 + (q & 1), cj = nj * 2 + (q >> 1);
      const float away = awayFrom(ci * half_, cj * half_, half_), reach = FAR_SQUARES * s * 0.5f;
      if (level > net.finest && away < reach * 1.12f) {
        // (what will soon be near enough is asked for beforehand)
        Plot* p = plotOf(level - 1, ci >> 1, cj >> 1, away);
        const bool finer = away < reach && p;
        if (away < reach) node(level - 1, ci, cj, p, shown && finer);
        if (finer) continue;
      }
      mask |= 1u << q;
    }
    if (!shown || !mine || !mask) return;
    for (int q = 0; q < 4;) {
      if (!(mask >> q & 1)) { q++; continue; }
      int e = q;
      const auto trod = [&](int k) { const float x = (float)(ni * 2 + (k & 1)) * half_, z = (float)(nj * 2 + (k >> 1)) * half_; return pressed && awayFrom(x, z, half_) < 200 && marks.in(x, z, x + half_, z + half_); };
      const bool is = trod(q);
      while (e < 4 && mask >> e & 1 && trod(e) == is) e++;
      const uint32_t a = mine->blocks[quarter * 4 + q], b = mine->blocks[quarter * 4 + e];
      if (b > a) (is ? trod_ : level == net.finest ? near_ : far_).push_back({{{(float)(ni >> 1) * 16 * s, (float)(nj >> 1) * 16 * s, s, (float)level}}, mine->index + a, b - a, (int32_t)mine->first});
      if (mine->wetCount) if (const uint32_t c = mine->wets[quarter * 4 + q], d = mine->wets[quarter * 4 + e]; d > c) wet_.push_back({{{(float)(ni >> 1) * 16 * s, (float)(nj >> 1) * 16 * s, s, (float)level}}, mine->wetIndex + c, d - c, (int32_t)mine->wetFirst});
      q = e;
    }
  }
  void choose() {
    near_.clear(), far_.clear(), wet_.clear(), trod_.clear(), left = 0, pressed = marks.any() && (now->told.uFrost[0] > 0 || now->light.snow > 0);
    int top = (int)net.finest;
    while (FAR_SQUARES * stepAt(top) < LAST) top++;
    const float side = 8 * stepAt(top);
    const int i0 = (int)std::floor((eye.x - LAST) / side), i1 = (int)std::floor((eye.x + LAST) / side), j0 = (int)std::floor((eye.z - LAST) / side), j1 = (int)std::floor((eye.z + LAST) / side);
    for (int j = j0; j <= j1; j++) for (int i = i0; i <= i1; i++) if (const float away = awayFrom(i * side, j * side, side); away < LAST) node(top, i, j, plotOf(top, i >> 1, j >> 1, away), true);
    // of what nobody looks at so much is kept as one who turns round or walks back would ask for again
    if (frame % 32) return;
    std::vector<std::pair<uint64_t, uint64_t>> spare;
    for (const auto& [k, p] : plots) if (p.used + 60 < frame) spare.push_back({p.used, k});
    std::sort(spare.begin(), spare.end());
    for (size_t i = 0; i + 64 < spare.size(); i++) drop(plots[spare[i].second]), plots.erase(spare[i].second);
    makers.sort([&](Makers::Job& j) { return j.key < GROUND || plots.count(j.key) || true; });
  }

  // ---- a frame ---------------------------------------------------------------------------------------------------------------
  void light(Frame& f, const State& s) {
    eye = undone(f.view).at({0, 0, 0}), lens = std::fabs(f.projection(1, 1)) / 1.732f;
    // (one that is somewhere else all at once has not gone there)
    const V3 on = eye - wasAt;
    // (in its first frame it has come from nowhere)
    went = now && dot(on, on) < 100 ? went + (on - went) * 0.12f : V3{}, wasAt = eye;
    const M4 back = undone(f.view);
    V3 round;
    for (int i = 0; i < 3; i++) { const V3 a = back.along({i == 0 ? 1.0f : 0.0f, i == 1 ? 1.0f : 0.0f, i == 2 ? 1.0f : 0.0f}); round = round + cross(axes[i], a) * 0.5f, axes[i] = a; }
    turns = now && dot(on, on) < 100 && dot(round, round) < 0.25f ? turns + (round - turns) * 0.12f : V3{};
    std::optional<Over> water;
    auto m = flexenv::moment(out.place, s, options.look, begun ? facts.low : 0, {{eye.x, eye.y, eye.z}, water}, 14);
    if (!m) throw Refused(m.why);
    const Light& l = m->light;
    tell(f, s, l);
    f.hills = {}, f.clouds = {};
    if (hills) f.hills.view = hills.view, f.hills.from[0] = f.hills.from[1] = hillsAt, f.hills.size[0] = f.hills.size[1] = hillsSize;
    if (clouds) f.clouds = {clouds.view, {(float)l.drift[0], (float)l.drift[1]}, (float)l.cloudFrom, (float)l.cloudTakes};
    if (m->turned) hillsWanted = true, hillsTo = l.sunTo;
    state = s, now = std::move(*m);
  }
  void prepare(VkCommandBuffer cmd) {
    if (!now) throw Refused("a place was not told what moment it is: `light` comes before `stage.begin`");
    frame++;
    const bool had = !!out.mine;
    makers.collect(arrived, out.mine, out.told.why, out.told.stopped);
    if (out.mine && !had) bring(out.place, out.mine);
    size_t bytes = 0;
    // (what the frame before still reads is written past only when it has been read)
    gpu.barrier(cmd, VK_PIPELINE_STAGE_VERTEX_INPUT_BIT, 0, SENDS, VK_ACCESS_TRANSFER_WRITE_BIT);
    while (!arrived.empty() && (!bytes || bytes + arrived[0].made.bytes <= options.sent)) {
      Makers::Done& d = arrived[0];
      bytes += d.made.bytes;
      if (!d.made.why.empty()) out.told.why = d.made.why;
      if (d.made.put && makers.asked.count(d.key)) d.made.put(cmd);
      // (one that was begun before the last change serves until there is a newer one)
      if (d.key >= PLOT && !dirt.empty() && old(d.version, d.key)) {
        if (const auto p = plots.find(d.key); p != plots.end()) p->second.stale = true;
        if (const auto b = beds.find(d.key); b != beds.end()) b->second->stale = true, around[d.key >> 56 & 7].anew = true;
      }
      if (d.made.why.empty()) makers.asked.erase(d.key);
      arrived.pop_front();
    }
    if (makers.asked.empty() && arrived.empty()) dirt.clear();
    marks.prepare(cmd);
    if (begun && out.mine) {
      if (hillsWanted && !makers.asked.count(HILLS)) {
        hillsWanted = false;
        makers.ask({HILLS, -1e8, [this, to = hillsTo](double land) -> Makers::Made {
          const auto h = hillShade(land, to);
          if (!h) return {{}, 0, h.why};
          auto d = std::make_shared<std::vector<uint16_t>>(h->data.size());
          for (size_t i = 0; i < d->size(); i++) (*d)[i] = half(h->data[i]);
          return {[this, d, n = (uint32_t)h->points, from = (float)h->from, wide = (float)h->wide](VkCommandBuffer cmd) { send(cmd, hills, VK_FORMAT_R16G16_SFLOAT, n, d->data(), d->size() * 2), hillsAt = from, hillsSize = wide; }, d->size() * 2, {}};
        }});
      }
      over = 0;
      if (const auto g = heightOver(out.place, eye.x, eye.z)) over = std::max(0.0f, eye.y - (float)*g);
      choose();
      stands();
    }
    if (std::fabs(now->light.year - year) >= 0.01) paint();
    if (clouds) painter.prepare(cmd, state, *now, clouds.view, heads ? clouds.view : VK_NULL_HANDLE, false);
    heavens(), say();
    gpu.barrier(cmd, SENDS, VK_ACCESS_TRANSFER_WRITE_BIT, VK_PIPELINE_STAGE_VERTEX_INPUT_BIT, VK_ACCESS_VERTEX_ATTRIBUTE_READ_BIT | VK_ACCESS_INDEX_READ_BIT);
    Drawing& t = out.told;
    t.tiles = t.sheets = t.draws = t.triangles = 0, t.meshes = corners.used() + triangles.used() + points.used() + sides.used(), t.surfaces = 0;
    t.painting = (uint32_t)makers.asked.count(HILLS), t.coming = begun ? left + (uint32_t)(arrived.size() + makers.asked.count(CLOUDS)) : 1u;
  }
  /** What every surface is painted with at this time of the year. */
  void paint() {
    year = now->light.year, tintsOld = ~0u;
    const auto& ids = surfaces();
    for (size_t i = 0; i < ids.size() && i < 256; i++) {
      const auto k = kind(out.place, ids[i], std::max(0.0, year));
      if (!k) { out.told.why = k.why; continue; }
      const std::vector<double>& v = *k;
      for (size_t c = 0; c < 3; c++) tints[i * 3][c] = (float)v[8 + c], tints[i * 3 + 1][c] = (float)v[12 + c], tints[i * 3 + 2][c] = (float)v[16 + c];
      tints[i * 3][3] = (float)v[7];
    }
  }
  void say() {
    const uint32_t s = stage.slot();
    if (cloth && !(clothed >> s & 1)) gpu.bind(sets[s], 3, weave, cloth.view), gpu.bind(sets[s], 6, along, cloth.view), clothed |= 1u << s;
    if (tintsOld >> s & 1) std::memcpy(tintsOf[s].memory.at, tints.data(), tints.size() * 16), tintsOld &= ~(1u << s);
    if (coatsOld >> s & 1 && !coats.empty()) std::memcpy(coatsOf[s].memory.at, coats.data(), coats.size() * 16), coatsOld &= ~(1u << s);
    const SkyView::Seen& sheets = painter.seen();
    if (sheets.is && toldSheets[s] != std::array{sheets.was, sheets.is}) toldSheets[s] = {sheets.was, sheets.is}, gpu.bind(sets[s], 4, painter.turning(), sheets.was), gpu.bind(sets[s], 5, painter.turning(), sheets.is);
    const Told& t = now->told;
    Own o{};
    o.more[1] = sheets.there ? sheets.mix : -1;
    for (size_t e = 0; e < 2; e++) o.painted[e] = (float)sheets.wasGone[e], o.painted[2 + e] = (float)sheets.isGone[e];
    o.net[0] = eye.x, o.net[1] = eye.z, o.net[2] = over, o.net[3] = FAR_SQUARES;
    for (size_t i = 0; i < 2; i++) put(o.to[i], t.uTo[i]), put(o.light[i], t.uLight[i]);
    put(o.ray, t.uSkyRay), put(o.mie, t.uSkyMie), put(o.lost, t.uSkyLost), put(o.night, t.uSkyNight), put(o.edge, t.uSkyEdge), put(o.day, t.uOwnDay), put(o.ownEdge, t.uOwnEdge), put(o.dusk, t.uOwnDusk), put(o.skyMore, t.uSkyMore);
    o.more[0] = (float)t.uSkyMost, o.more[2] = (float)now->light.year;
    for (size_t i = 0; i < t.uIceAt.size() && i < 12; i++) o.ices[i / 4][i % 4] = t.uIceAt[i];
    for (int e = 0; e < 3; e++) o.tint[e] = (float)t.uTint[(size_t)e];
    o.tint[3] = t.uShadeOf.empty() ? 0.02f : (float)t.uShadeOf[0];
    for (size_t e = 0; e < 4 && e < t.uTakes.size(); e++) o.takes[e] = (float)t.uTakes[e];
    const float blows = (float)now->light.speed;
    o.waves[0] = std::min(0.7f, 0.004f * std::pow(blows, 1.8f)), o.waves[1] = (float)(t.uTide + t.uFlood), o.waves[2] = std::clamp((blows - 9) * 0.03f, 0.0f, 0.3f), o.waves[3] = (float)t.uSurf;
    const Overhead& v = now->overhead;
    for (int e = 0; e < 3; e++) o.cloudLit[e] = (float)v.lit[e], o.cloudDim[e] = (float)v.shade[e];
    o.cloudLit[3] = (float)v.dark, o.cloudDim[3] = (float)v.shut;
    const auto rise = [](float a, float b, float x) { const float t = std::clamp((x - a) / (b - a), 0.0f, 1.0f); return t * t * (3 - 2 * t); };
    const float low = rise(0.55f, 0.12f, o.to[0][1]) * rise(-0.16f, -0.04f, o.to[0][1]), glows = low * rise(0.1f, 0.75f, (float)v.shut) * (o.cloudLit[0] + o.cloudLit[1] + o.cloudLit[2]) / 3;
    o.burns[0] = glows * 1.5f, o.burns[1] = glows * 0.62f, o.burns[2] = glows * 0.16f, o.burns[3] = low;
    o.went[0] = went.x, o.went[1] = went.y, o.went[2] = went.z, o.went[3] = (float)round_.size();
    if (const std::array<VkImageView, 2> is{marks.list(), marks.masks()}; toldMarks[s] != is) toldMarks[s] = is, gpu.bind(sets[s], 7, marks.points, is[0]), gpu.bind(sets[s], 8, marks.smooth, is[1]);
    o.fallen[0] = (float)t.uFrost[0], o.fallen[1] = (float)t.uFrost[1], o.fallen[2] = pressed ? 1.0f : 0.0f;
    o.turns[0] = turns.x, o.turns[1] = turns.y, o.turns[2] = turns.z;
    for (size_t i = 0; i < round_.size(); i++) std::memcpy(o.glowTo[i], round_[i][0].data(), 16), std::memcpy(o.glowOf[i], round_[i][1].data(), 16);
    std::memcpy(toldOf[s].memory.at, &o, sizeof o);
  }
  /** (What is bound for one layout holds for no other that is told constants in another way.) */
  void bind(VkCommandBuffer cmd, VkPipelineLayout to) { const VkDescriptorSet s[2] = {stage.set(), sets[stage.slot()]}; gpu.vk.CmdBindDescriptorSets(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, to, 0, 2, s, 0, nullptr); }
  void bind(VkCommandBuffer cmd) { bind(cmd, pipes); }
  /** All runs of a pipeline in one call where the card can take them so. */
  void run(VkCommandBuffer cmd, const std::vector<Run>& runs) {
    if (runs.empty()) return;
    const Gpu::Sent places = gpu.sent(runs.size() * sizeof(Placed));
    for (size_t i = 0; i < runs.size(); i++) std::memcpy(places.at + i * sizeof(Placed), &runs[i].tile, sizeof(Placed)), out.told.triangles += runs[i].count / 3;
    gpu.vk.CmdBindVertexBuffers(cmd, 1, 1, &places.buffer, &places.offset);
    out.told.tiles += (uint32_t)runs.size();
    if (gpu.host.features.multiDrawIndirect && gpu.host.features.drawIndirectFirstInstance) {
      const Gpu::Sent calls = gpu.sent(runs.size() * sizeof(VkDrawIndexedIndirectCommand));
      auto* c = (VkDrawIndexedIndirectCommand*)calls.at;
      for (size_t i = 0; i < runs.size(); i++) c[i] = {runs[i].count, 1, runs[i].first, runs[i].corner, (uint32_t)i};
      gpu.vk.CmdDrawIndexedIndirect(cmd, calls.buffer, calls.offset, (uint32_t)runs.size(), sizeof(VkDrawIndexedIndirectCommand)), out.told.draws++;
    } else for (size_t i = 0; i < runs.size(); i++) gpu.vk.CmdDrawIndexed(cmd, runs[i].count, 1, runs[i].first, runs[i].corner, (uint32_t)i), out.told.draws++;
  }
  void draw(VkCommandBuffer cmd) {
    if (!corners.buffer()) return;
    bind(cmd);
    // (what stands there hides ground)
    stood(cmd, false, thingPipe, bodyPipe, thinPipe);
    const VkBuffer from = corners.buffer();
    const VkDeviceSize zero = 0;
    gpu.vk.CmdBindVertexBuffers(cmd, 0, 1, &from, &zero), gpu.vk.CmdBindIndexBuffer(cmd, triangles.buffer(), 0, VK_INDEX_TYPE_UINT16);
    // (the nearest first: what they hide costs nothing)
    gpu.vk.CmdBindPipeline(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, grassPipe), run(cmd, near_);
    if (!trod_.empty()) gpu.vk.CmdBindPipeline(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, trodPipe), run(cmd, trod_);
    std::reverse(far_.begin(), far_.end());
    std::stable_sort(far_.begin(), far_.end(), [](const Run& a, const Run& b) { return a.tile.tile[3] < b.tile.tile[3]; });
    gpu.vk.CmdBindPipeline(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, groundPipe), run(cmd, far_);
    if (!tumbled.empty()) {
      gpu.vk.CmdBindPipeline(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, tumblePipe), gpu.vk.CmdBindVertexBuffers(cmd, 0, 1, &tumbles.buffer, &zero);
      for (size_t i = 0; i < tumbled.size(); i += 6) if (const double* e = &tumbled[i]; stage.seen.ball({(float)e[2], (float)e[3], (float)e[4]}, (float)e[5])) gpu.vk.CmdDraw(cmd, (uint32_t)e[1], 1, (uint32_t)e[0], 0), out.told.draws++, out.told.triangles += (uint32_t)e[1] / 3;
      gpu.vk.CmdBindVertexBuffers(cmd, 0, 1, &from, &zero);
    }
    if (!wet_.empty()) out.told.sheets = (uint32_t)wet_.size(), gpu.vk.CmdBindPipeline(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, waterPipe), run(cmd, wet_);
  }
  /** A flat piece in the sky: the ways to its corners, the light it adds, and how much it hides of what is behind it. `there`: it stands at these places instead, before what is farther. */
  void piece(const V3& a, const V3& b, const V3& c, const V3& color, float hides, bool there = false) {
    for (const V3* p : {&a, &b, &c}) veils.push_back({{p->x, p->y, p->z, there ? 1.0f : 0.0f}, {color.x, color.y, color.z, hides}});
  }
  /** What lies between two uneven rings round a way, or a ring and its middle, piece by piece: `each` is given how far out the middle of one is (`x`, `y` in radii) and its number. */
  template <class F> void ring(const V3& to, const V3& x, const V3& y, float wide, uint32_t seed, float r0, int n, float r1, int m, F&& each) {
    const auto corner = [&](float r, int many, int i) {
      const uint32_t at = (uint32_t)((i % many + many) % many) + (uint32_t)(r * 1000) * 64u;
      const float a = ((float)i + (r > 1.001f ? 0.8f : 0.3f) * (dice(seed, at) - 0.5f)) / (float)many * 6.2831853f, d = r * (r > 0.999f && r < 1.001f ? 1 : 0.88f + 0.24f * dice(seed, at, 1));
      return std::array<float, 2>{std::cos(a) * d, std::sin(a) * d};
    };
    const auto way = [&](const std::array<float, 2>& p) { return to + x * (p[0] * wide) + y * (p[1] * wide); };
    uint32_t k = (uint32_t)(r1 * 977);
    const auto put = [&](const std::array<float, 2>& a, const std::array<float, 2>& b, const std::array<float, 2>& c) {
      V3 color; float hides = 0;
      each((a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, k++, color, hides);
      if (hides > 0.002f || color.x + color.y + color.z > 1e-5f) piece(way(a), way(b), way(c), color, hides);
    };
    if (n < 2) { for (int i = 0; i < m; i++) put({0, 0}, corner(r1, m, i), corner(r1, m, i + 1)); return; }
    for (int i = 0, j = 0; i < n || j < m;) {
      if (j < m && (i >= n || (float)(j + 1) / (float)m <= (float)(i + 1) / (float)n)) put(corner(r0, n, i), corner(r1, m, j), corner(r1, m, j + 1)), j++;
      else put(corner(r0, n, i), corner(r1, m, j), corner(r0, n, i + 1)), i++;
    }
  }
  /** Has the sky lighter round something, by its own triangles. */
  void glow(V3 to, float wide, V3 color, float falls) { if (round_.size() < 4) round_.push_back({std::array{to.x, to.y, to.z, wide}, std::array{color.x, color.y, color.z, falls}}); }
  /** Stars, northern lights, moons, planets and suns, each of a few flat pieces. */
  void heavens() {
    const Overhead& v = now->overhead;
    const float expose = std::max((float)now->told.uExpose, 1e-3f), open = 1 - (float)v.shut;
    veils.clear(), round_.clear();
    const auto of = [](const Vec3& p) { return V3{(float)p[0], (float)p[1], (float)p[2]}; };
    const auto turned = [&](const V3& p) { const V3 q{(float)v.turned[0], (float)v.turned[1], (float)v.turned[2]}, t = cross(q, p) * 2.0f; return p + t * (float)v.turned[3] + cross(q, t); };
    if (v.stars > 0.01 && open > 0.02f) for (uint32_t i = 0; i < 520; i++) {
      const float h = 1 - 2 * dice(i, 1), a = 6.2831853f * dice(i, 2), s = std::sqrt(std::max(0.0f, 1 - h * h)), rare = dice(i, 3);
      const V3 w = turned({s * std::cos(a), h, s * std::sin(a)});
      if (w.y < 0.02f) continue;
      bool hidden = false;
      for (const Body& b : v.bodies) hidden = hidden || dot(w, of(b.to)) > 0.997f;
      if (hidden) continue;
      // (for every large one there are many small)
      const float big = 0.0011f + 0.0034f * std::pow(rare, 9.0f), beat = 1 - 0.35f * (1 - w.y) * (0.5f + 0.5f * std::sin((float)std::fmod(state.time, 4096.0) * (2 + 4 * dice(i, 4)) + 40 * dice(i, 5)));
      const float light = (float)v.stars * open * beat * std::min(1.0f, w.y * 5) * (0.35f + 0.9f * rare) / expose, warm = dice(i, 6);
      const V3 x = normal(cross(std::fabs(w.y) < 0.95f ? V3{0, 1, 0} : V3{1, 0, 0}, w)), y = cross(w, x), color{light * (warm < 0.2f ? 1.0f : 0.8f), light * 0.88f, light * (warm < 0.2f ? 0.66f : 1.05f)};
      const auto at = [&](float t) { t += 6.28f * warm; return w + x * (std::cos(t) * big) + y * (std::sin(t) * big); };
      piece(at(0), at(2.1f), at(4.2f), color, std::min(1.0f, light * expose));
    }
    if (v.aurora > 0.01) for (uint32_t c = 0; c < 3; c++) for (int i = 0; i < 34; i++) {
      const auto foot = [&](int k) { const float a = -1.5f + 0.09f * (float)k + 0.25f * std::sin((float)k * 0.42f + (float)c * 2.1f + (float)std::fmod(state.time, 4096.0) * 0.05f) + 0.3f * (float)c; return V3{std::sin(a), 0.18f + 0.11f * (float)c + 0.05f * std::sin((float)k * 0.3f + (float)c), -std::cos(a)}; };
      const V3 a = foot(i), b = foot(i + 1), tall{0, 0.28f + 0.22f * dice(c, (uint32_t)i, 11), 0};
      const float beat = (0.5f + 0.5f * std::sin((float)std::fmod(state.time, 4096.0) * 0.4f + (float)i * 0.9f + (float)c)) * (float)v.aurora * open / expose * 0.13f;
      piece(a, b, a + tall * 0.55f, V3{0.18f, 1, 0.5f} * beat, 0), piece(b, b + tall * 0.6f, a + tall * 0.55f, V3{0.2f, 0.75f, 0.6f} * (beat * 0.7f), 0), piece(a + tall * 0.55f, b + tall * 0.6f, a + tall, V3{0.5f, 0.3f, 0.75f} * (beat * 0.4f), 0);
    }
    // (showers far off, each a curtain in uneven folds that the wind leans; they stand where they are for a day)
    if ((v.falls == "rain" || v.falls == "snow") && v.hard > 0.15) for (uint32_t c = 0; c < 4; c++) {
      const uint32_t day = (uint32_t)std::max(0.0, std::floor(state.day)) + 311;
      const float wide = 0.16f + 0.2f * dice(day, c, 21), from = 1.5708f * (float)c + 1.2f * dice(day, c, 22), top = 0.2f + 0.14f * dice(day, c, 23), leans = (float)v.hard * 0.1f * (float)(now->light.wind[0] * std::cos(from) + now->light.wind[1] * std::sin(from));
      const int n = 11, rows = 4;
      const auto corner = [&](int i, int j) {
        const uint32_t k = (uint32_t)(i * 8 + j) + c * 512;
        const float up = (float)j / (float)rows, a = from + wide * (((float)i + 0.7f * (dice(day, k, 24) - 0.5f)) / (float)n - 0.5f) * (1.1f - 0.25f * up) + leans * up, y = -0.01f + (top + 0.03f) * (up + (j > 0 && j < rows ? 0.16f * (dice(day, k, 25) - 0.5f) : 0));
        return eye + V3{std::sin(a), y, -std::cos(a)} * 3500.0f;
      };
      for (int i = 0; i < n; i++) for (int j = 0; j < rows; j++) for (int e = 0; e < 2; e++) {
        const V3 a = corner(i + e, j + e), b = corner(i + 1, j), d = corner(i, j + 1);
        const uint32_t k = (uint32_t)((i * 8 + j) * 2 + e) + c * 1024;
        // (a fold is of one light from top to bottom, more or less)
        const float u = ((float)i + 0.5f) / (float)n * 2 - 1, fold = dice(day, (uint32_t)i + c * 64, 26), light = 0.9f + 0.9f * fold + 0.3f * dice(day, k, 27), thick = (1 - u * u) * (0.35f + 0.65f * fold) * std::min(1.0f, 1.3f - 0.28f * (float)j) * std::min(1.0f, (float)v.hard * 1.1f);
        piece(a, b, d, of(v.lit) * light * thick, thick, true);
      }
    }
    V3 lamp = of(now->light.sunTo);
    for (const Body& b : v.bodies) if (b.kind == "sun") { lamp = of(b.to); break; }
    for (uint32_t i = 0; i < v.bodies.size(); i++) {
      const Body& b = v.bodies[i];
      const V3 to = of(b.to), hue = of(b.color);
      const bool sun = b.kind == "sun";
      const float wide = std::tan((float)b.size * (b.size > 4 ? 1.0f : sun ? 4.2f : 10.0f) / 360 * 3.14159265f), shown = open * std::clamp((to.y + 0.03f + wide) / (2 * wide + 0.03f), 0.0f, 1.0f);
      if (shown < 0.01f) continue;
      const V3 x = normal(cross(std::fabs(to.y) < 0.98f ? V3{0, 1, 0} : V3{1, 0, 0}, to)), y = cross(to, x);
      if (sun) {
        const V3 beam = of(now->light.sun);
        const float most = std::max({beam.x, beam.y, beam.z}), bright = shown * 1.5f / expose / std::max(most, 0.02f) * std::min(1.0f, most * 4 + 0.05f);
        const V3 c = beam * bright;
        const auto disc = [&](float, float, uint32_t k, V3& color, float& hides) { color = c * (0.93f + 0.14f * dice(i, k)), hides = shown; };
        ring(to, x, y, wide, 71 + i, 0, 1, 1, 11, disc);
        glow(to, wide, c * 0.11f, 2);
        continue;
      }
      const float bright = 0.16f / std::pow(expose, 0.2f);
      // (paler than it is and cooler: its light is the blue of the night)
      const V3 cold = V3{0.80f, 0.95f, 1.12f} * (0.25f * hue.x + 0.6f * hue.y + 0.15f * hue.z), face = (hue * 0.35f + cold * 0.65f) * (bright * shown);
      const auto ball = [&](float px, float py, uint32_t k, V3& color, float& hides) {
        const float z = std::sqrt(std::max(0.0f, 1 - px * px - py * py)), day = dot(x * px + y * py - to * z, lamp), t = std::clamp((day + 0.04f) / 0.26f, 0.0f, 1.0f), lit = t * t * (3 - 2 * t) * (0.62f + 0.38f * std::clamp(day, 0.0f, 1.0f));
        // (its seas are a few dark pieces, always the same)
        color = face * ((lit + 0.012f) * (dice(i, k, 7) < 0.3f ? 0.62f + 0.2f * dice(i, k, 8) : 0.88f + 0.24f * dice(i, k, 8))), hides = std::min(1.0f, lit * 1.4f) * shown;
        // (its halo lies before its dark side as well, or that would be a hole in it)
        if (const float a = v.stars < 0.08 ? 0 : 0.5f * (float)b.full * (1 - lit); a > 0) color = color + V3{face.x * 0.75f, face.y * 0.9f, face.z * 1.1f} * (a * 0.8f), hides = std::max(hides, a * 0.25f);
      };
      ring(to, x, y, wide, 91 + i, 0, 1, 0.42f, 7, ball), ring(to, x, y, wide, 91 + i, 0.42f, 7, 0.76f, 11, ball), ring(to, x, y, wide, 91 + i, 0.76f, 11, 1, 15, ball);
      if (v.stars >= 0.08) glow(to, wide, V3{face.x * 0.75f, face.y * 0.9f, face.z * 1.1f} * (0.65f * (float)b.full), 1.25f);
    }
  }
  void falls(VkCommandBuffer cmd) {
    const Overhead& v = now->overhead;
    const Light& l = now->light;
    const float past = told < 0 ? 0 : (float)std::clamp(state.time - told, 0.0, 0.25);
    told = state.time;
    const Splinters* f = nullptr;
    for (const Splinters& k : FALLING) if (v.falls == k.name) f = &k;
    if (!f || v.hard < 0.01 || l.drowned) return;
    const float goes[3] = {(float)l.wind[0] * (float)l.speed * f->blown, -f->down, (float)l.wind[1] * (float)l.speed * f->blown};
    for (int e = 0; e < 3; e++) fallen[e] += goes[e] * past;
    const bool rain = v.falls == "rain" || v.falls == "hail", dust = v.falls == "dust";
    const float many = std::round(f->many * (0.12f + 0.88f * (float)v.hard)), hue[3] = {dust ? (float)v.haze[0] : f->glows && v.falls == "embers" ? 1.6f : v.falls == "spores" ? 0.5f : v.falls == "ash" ? 0.5f : rain ? 0.95f : 1.5f, dust ? (float)v.haze[1] : v.falls == "embers" ? 0.45f : v.falls == "spores" ? 0.9f : v.falls == "ash" ? 0.48f : rain ? 0.98f : 1.54f, dust ? (float)v.haze[2] : v.falls == "embers" ? 0.08f : v.falls == "spores" ? 0.6f : v.falls == "ash" ? 0.46f : rain ? 1.0f : 1.6f};
    const float says[16] = {goes[0], goes[1], goes[2], f->high, fallen[0], fallen[1], fallen[2], f->wide, hue[0], hue[1], hue[2], f->hides, f->sway, v.falls == "snow" ? 2.0f : f->flake ? 1.0f : 0.0f, f->glows ? 1.0f : 0.0f, many};
    bind(cmd, fallPipes);
    gpu.vk.CmdBindPipeline(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, fallPipe), gpu.vk.CmdPushConstants(cmd, fallPipes, VK_SHADER_STAGE_VERTEX_BIT | VK_SHADER_STAGE_FRAGMENT_BIT, 0, sizeof says, says);
    gpu.vk.CmdDraw(cmd, (uint32_t)many * 9, 1, 0, 0), out.told.draws++, out.told.triangles += (uint32_t)many * 3;
  }
  void waters(VkCommandBuffer cmd) {
    const Dome& d = domes[now->overhead.shut > 0.1];
    if (!d.count) return;
    bind(cmd);
    const VkDeviceSize zero = 0;
    gpu.vk.CmdBindPipeline(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, skyPipe), gpu.vk.CmdBindVertexBuffers(cmd, 0, 1, &dome.buffer, &zero), gpu.vk.CmdBindIndexBuffer(cmd, domeIndex.buffer, 0, VK_INDEX_TYPE_UINT16);
    gpu.vk.CmdDrawIndexed(cmd, d.count, 1, d.index, (int32_t)d.first, 0), out.told.draws++, out.told.triangles += d.count / 3;
    if (!veils.empty()) {
      const Gpu::Sent s = gpu.sent(veils.size() * sizeof(Veil));
      std::memcpy(s.at, veils.data(), veils.size() * sizeof(Veil));
      gpu.vk.CmdBindPipeline(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, veilPipe), gpu.vk.CmdBindVertexBuffers(cmd, 0, 1, &s.buffer, &s.offset), gpu.vk.CmdDraw(cmd, (uint32_t)veils.size(), 1, 0, 0);
      out.told.draws++, out.told.triangles += (uint32_t)veils.size() / 3;
    }
  }
};

Facets::Facets(Gpu& gpu, Stage& stage, const Target& target, const std::string& model, const MadePtr& made, const ViewOptions& options) : mine(made) {
  const auto p = made ? hold(made) : hold(model, false);
  if (!p) throw Refused(p.why);
  place = *p;
  if (made) (void)groundAt(place, 0, 0), (void)waterAt(place, 0, 0);
  in = std::make_unique<Inside>(*this, gpu, stage, target, model, made, options);
}
Facets::~Facets() { in.reset(), letGo(place); }
void Facets::target(const Target& t) { in->dropPipes(), in->to = t, in->makePipes(); }
Answer<Dirty> Facets::change(Makers::Change c) {
  if (!mine) return {{}, "the land of this view is not made yet: it can be changed once the view is `ready`"};
  const bool works = !c.gone;
  Answer<Dirty> d = Makers::follow(place, c);
  if (!d) return d;
  const auto m = flexenv::made(place);
  if (!m) return {{}, m.why};
  mine = *m, in->makers.change(*m, std::move(c)), in->changed(*d);
  if (works) in->hillsWanted |= in->now.has_value();
  return d;
}
void Facets::light(Frame& frame, const State& state) { in->light(frame, state); }
void Facets::prepare(VkCommandBuffer cmd) { in->prepare(cmd); }
void Facets::shade(VkCommandBuffer cmd, int map) { in->shade(cmd, map); }
void Facets::draw(VkCommandBuffer cmd) { in->draw(cmd); }
void Facets::waters(VkCommandBuffer cmd) { in->waters(cmd); }
void Facets::falls(VkCommandBuffer cmd) { in->falls(cmd); }
Marks& Facets::marks() { return in->marks; }

}  // namespace flexenv
