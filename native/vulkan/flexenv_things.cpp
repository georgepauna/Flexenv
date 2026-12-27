#include "flexenv_things.h"
#include <cmath>
#include <cstddef>

namespace flexenv {
using namespace flex;
using namespace kit;
namespace {
constexpr const char* NAMES[4] = {"trees", "under", "rocks", "stones"};
constexpr const char* GRASS[2] = {"grass", "small"};
constexpr int TREES = 0, UNDER = 1, ROCKS = 2, STONES = 3;
/** Metres along a plot, and along a square of grass and of flowers. */
constexpr float PLOT = 64, WIDE[2] = {8, 16};
constexpr uint8_t NOWHERE = 3;
/** Metres and radians that what is seen is good for; seconds in which one level gives way to the next, and how much farther off than its end a level is kept; metres within which plots are not looked for anew. */
constexpr float STEP = 0.6f, TURN = 0.045f, FADE = 0.4f, BACK = 1.07f, CLOSE = 12;
/** How wide the band is in which a shape gives way to its picture, one level of grass to the next, and the shadow of a shape to that of a picture, beside the distance it lies at. */
constexpr float BAND = 0.14f, GRASSY = 0.16f, FAINT = 0.2f;
/** From where on plants are left out, one after another, and how many more of a close wood; shares of the farthest distance by which they are parted (src/three/impostors.ts); plots along a block of them. */
constexpr double FIRST = 0.35, LAST = 0.8, SPARED = 0.55;
constexpr std::array<double, 7> LOTS{0.9, 0.8, 0.7, 0.6, 0.5, 0.42, 0};
constexpr int SIDE = 4;
/** Points along one of the ways a plant is painted from, and how many times as sharp it is painted. */
constexpr uint32_t POINTS = 96, SHARP = 3;
constexpr uint32_t PAINTS = 1024, SAID = 256;
constexpr VkFormat SHEET = VK_FORMAT_R8G8B8A8_UNORM, DEEP = VK_FORMAT_D16_UNORM;

uint64_t keyOf(int x, int z) { return (uint64_t)(uint32_t)x << 32 | (uint32_t)z; }
float smooth(float t) { return t * t * (3 - 2 * t); }
float off(int x, int z, float side, V3 e) { return std::hypot(std::max(std::max(x * side - e.x, e.x - (x + 1) * side), 0.0f), std::max(std::max(z * side - e.z, e.z - (z + 1) * side), 0.0f)); }
int8_t signed8(float v) { return (int8_t)std::lround(std::clamp(v, -1.0f, 1.0f) * 127); }
int16_t signed16(float v) { return (int16_t)std::lround(std::clamp(v, -1.0f, 1.0f) * 32767); }
uint8_t whole8(float v) { return (uint8_t)std::lround(std::clamp(v, 0.0f, 1.0f) * 255); }
uint32_t mixed(uint32_t v) { return v * 0x9e3779b1u; }
/** The light of a colour told as `#rrggbb`. */
V3 lit(const std::string& c) {
  const auto two = [&](size_t i) { return lightOf((uint8_t)std::strtoul(c.substr(i, 2).c_str(), nullptr, 16)); };
  return c.size() < 7 ? V3{1, 1, 1} : V3{two(1), two(3), two(5)};
}
/** How much of the grass there is stands at a distance (`thickAt` in src/paint/things.ts). */
float thickAt(float far, float most) { const float u = far / most; return u >= 1 ? 0 : (u < 0.3f ? 1 : 1 - 0.8f * std::pow((u - 0.3f) / 0.7f, 0.8f)) * std::min(1.0f, (1 - u) * 8); }
/** What a machine is asked to do with things, by how near it takes them (src/three/types.ts). */
Fineness finenessOf(const Quality& q) {
  struct At { float closer, near[3], grass, thick, calls; };
  static constexpr At all[5] = {{0.5f, {0, 18, 70}, 18, 0.25f, 250}, {0.75f, {12, 35, 120}, 30, 0.4f, 600}, {1, {25, 70, 200}, 45, 0.6f, 1200}, {1.5f, {45, 120, 320}, 70, 0.85f, 2000}, {2, {80, 200, 520}, 110, 1, 4000}};
  int k = 0;
  while (k < 3 && q.closer > all[k + 1].closer) k++;
  const At &a = all[k], &b = all[k + 1];
  const float t = std::clamp((q.closer - a.closer) / (b.closer - a.closer), 0.0f, 1.0f);
  const auto at = [&](float x, float y) { return (double)(x + (y - x) * t); };
  return {.plants = {at(a.near[0], b.near[0]), at(a.near[1], b.near[1]), at(a.near[2], b.near[2])}, .far = q.reach, .grass = at(a.grass, b.grass), .thick = at(a.thick, b.thick), .calls = at(a.calls, b.calls)};
}
/** A kind as it is drawn where a game lets nothing be seen from farther than `most` metres. */
Sort within(Sort s, double most) {
  for (double* d : {&s.near[0], &s.near[1], &s.near[2], &s.far}) *d = std::min(*d, most);
  return s;
}
}  // namespace

/** A shape as it goes to the card. */
struct ThingsView::Packed {
  struct One { Part_ part; std::vector<Corner> corners; std::vector<Face> faces; std::vector<uint16_t> index; std::string surface, picture; };
  std::vector<One> parts;
  float wide = 0, low = 1e30f, high = -1e30f;
  size_t bytes = 0;
  std::string why;
};

ThingsView::ThingsView(Gpu& g, Stage& s, const std::string& l, const Limits& to, Helps h)
    : gpu(g), stage(s), look(l), help(std::move(h)), fine_(finenessOf(s.quality())), most_(to.things < 0 ? 1e9 : to.things), corners_(g, VK_BUFFER_USAGE_VERTEX_BUFFER_BIT, {sizeof(Corner), sizeof(Face)}), index_(g, VK_BUFFER_USAGE_INDEX_BUFFER_BIT, {2}), tufts_(g, VK_BUFFER_USAGE_VERTEX_BUFFER_BIT, {sizeof(Tuft)}), fars_(g, VK_BUFFER_USAGE_VERTEX_BUFFER_BIT, {sizeof(Far)}) {
  const uint32_t slots = std::max(1u, gpu.host.slots);
  // (one more to each slot for painting with: a set may not be changed once something of the frame is drawn with it)
  sets_.make(gpu, slots * 2, sizeof(shaders::Things), 10), slots_.resize(slots);
  paintSet_ = gpu.layout({{0, VK_DESCRIPTOR_TYPE_UNIFORM_BUFFER_DYNAMIC, VK_SHADER_STAGE_VERTEX_BIT | VK_SHADER_STAGE_FRAGMENT_BIT}});
  pipes_ = gpu.pipes({stage.layout, sets_.layout, paintSet_}, 8, VK_SHADER_STAGE_FRAGMENT_BIT), shades_ = gpu.pipes({stage.layout, sets_.layout, paintSet_}, 4, VK_SHADER_STAGE_VERTEX_BIT);
  const float aniso = (float)stage.quality().aniso;
  fineSampler_ = gpu.sampler(VK_FILTER_LINEAR, VK_SAMPLER_ADDRESS_MODE_REPEAT, aniso), edge_ = gpu.sampler(VK_FILTER_LINEAR, VK_SAMPLER_ADDRESS_MODE_CLAMP_TO_EDGE, aniso), round_ = gpu.sampler(VK_FILTER_LINEAR, VK_SAMPLER_ADDRESS_MODE_REPEAT, std::min(aniso, 4.0f)), level_ = gpu.sampler(VK_FILTER_LINEAR, VK_SAMPLER_ADDRESS_MODE_CLAMP_TO_EDGE);
  const uint32_t n = (uint32_t)stage.quality().texture;
  leaves_ = picture(gpu, VK_FORMAT_R8G8B8A8_SRGB, n, n, levelsOf(n), 4, VK_IMAGE_USAGE_TRANSFER_SRC_BIT), ways_ = picture(gpu, VK_FORMAT_R8G8B8A8_UNORM, n, n, levelsOf(n), 4, VK_IMAGE_USAGE_TRANSFER_SRC_BIT);
  if (to.grass >= 0) fine_.grass = to.grass;
  if (to.thick >= 0) fine_.thick = std::min(to.thick, 1.0f);
  if (fine_.grass <= 0 || fine_.thick <= 0) fine_.grass = fine_.thick = 0;
  across_ = fine_.calls < 1000 ? 5 : fine_.calls < 1600 ? 6 : fine_.calls < 3000 ? 7 : 8;
  // the passes that a plant is painted in, from all its ways and three times as sharp as is kept, and laid down on its sheets
  const auto pass = [&](bool deep) {
    VkAttachmentDescription a[3]{};
    for (int i = 0; i < 3; i++) a[i].format = i < 2 ? SHEET : DEEP, a[i].samples = VK_SAMPLE_COUNT_1_BIT, a[i].loadOp = deep ? VK_ATTACHMENT_LOAD_OP_CLEAR : VK_ATTACHMENT_LOAD_OP_DONT_CARE, a[i].storeOp = i < 2 ? VK_ATTACHMENT_STORE_OP_STORE : VK_ATTACHMENT_STORE_OP_DONT_CARE, a[i].stencilLoadOp = VK_ATTACHMENT_LOAD_OP_DONT_CARE, a[i].stencilStoreOp = VK_ATTACHMENT_STORE_OP_DONT_CARE, a[i].initialLayout = NEW, a[i].finalLayout = i == 2 ? VK_IMAGE_LAYOUT_DEPTH_STENCIL_ATTACHMENT_OPTIMAL : deep ? READ : GIVES;
    const VkAttachmentReference c[2] = {{0, VK_IMAGE_LAYOUT_COLOR_ATTACHMENT_OPTIMAL}, {1, VK_IMAGE_LAYOUT_COLOR_ATTACHMENT_OPTIMAL}}, d{2, VK_IMAGE_LAYOUT_DEPTH_STENCIL_ATTACHMENT_OPTIMAL};
    VkSubpassDescription s{};
    s.pipelineBindPoint = VK_PIPELINE_BIND_POINT_GRAPHICS, s.colorAttachmentCount = 2, s.pColorAttachments = c, s.pDepthStencilAttachment = deep ? &d : nullptr;
    const VkPipelineStageFlags into = VK_PIPELINE_STAGE_COLOR_ATTACHMENT_OUTPUT_BIT | VK_PIPELINE_STAGE_EARLY_FRAGMENT_TESTS_BIT | VK_PIPELINE_STAGE_LATE_FRAGMENT_TESTS_BIT;
    const VkAccessFlags wrote = VK_ACCESS_COLOR_ATTACHMENT_WRITE_BIT | VK_ACCESS_DEPTH_STENCIL_ATTACHMENT_WRITE_BIT;
    const VkSubpassDependency y[2] = {{VK_SUBPASS_EXTERNAL, 0, LOOKS | SENDS | into, into, wrote, wrote, 0}, {0, VK_SUBPASS_EXTERNAL, into, deep ? LOOKS : SENDS, wrote, deep ? VK_ACCESS_SHADER_READ_BIT : VK_ACCESS_TRANSFER_READ_BIT, 0}};
    VkRenderPassCreateInfo i{VK_STRUCTURE_TYPE_RENDER_PASS_CREATE_INFO};
    i.attachmentCount = deep ? 3 : 2, i.pAttachments = a, i.subpassCount = 1, i.pSubpasses = &s, i.dependencyCount = 2, i.pDependencies = y;
    VkRenderPass p;
    check(gpu.vk.CreateRenderPass(gpu.host.device, &i, nullptr, &p), "a pass for the pictures of plants");
    return p;
  };
  paintPass_ = pass(true), layPass_ = pass(false);
}
ThingsView::~ThingsView() {
  dropPipes(), sets_.drop(gpu);
  for (Image* i : {&leaves_, &ways_, &sheets_, &tinted_, &faced_, &deep_}) gpu.dropLater(*i);
  for (Slot& s : slots_) gpu.dropLater(s.lists);
  for (Paints& p : paints_) gpu.dropLater(p.said), gpu.later([g = &gpu, o = p.pool] { g->vk.DestroyDescriptorPool(g->host.device, o, nullptr); });
  gpu.later([g = &gpu, samplers = std::array{fineSampler_, edge_, round_, level_}, os = std::array{pipes_, shades_}, passes = std::array{paintPass_, layPass_}, l = paintSet_, f = paintInto_] {
    const VkDevice d = g->host.device;
    for (auto x : samplers) g->vk.DestroySampler(d, x, nullptr);
    for (auto x : os) g->vk.DestroyPipelineLayout(d, x, nullptr);
    for (auto x : passes) g->vk.DestroyRenderPass(d, x, nullptr);
    g->vk.DestroyDescriptorSetLayout(d, l, nullptr), g->vk.DestroyFramebuffer(d, f, nullptr);
  });
}

// ---- pipelines ----------------------------------------------------------------------------------------------------------
void ThingsView::wish(Wishes& wish, const Target& to, bool winter) {
  Dressed& d = dressed_[winter];
  const Quality& q = stage.quality();
  Says says;
  says(0, stage.maps() > 0)(1, to.straight)(2, (int32_t)q.taps)(16, (float)std::min(q.aniso, 8))(21, finishing_.mixed)(22, finishing_.drawn)(23, false)(26, to.samples > VK_SAMPLE_COUNT_1_BIT)(27, 0)(28, false)(29, q.closer > 0.5f)(31, winter);
  Pipe p;
  p.pass = to.pass, p.subpass = to.subpass, p.samples = to.samples, p.blends.assign(to.ink ? 2 : 1, Pipe::solid()), p.layout = pipes_;
  const auto small = VK_FORMAT_R8G8B8A8_UNORM, two = VK_FORMAT_R16G16_SFLOAT, way = VK_FORMAT_R16G16_SNORM, place = VK_FORMAT_R32G32B32_SFLOAT;
  const std::vector<VkVertexInputAttributeDescription> shape{{0, 0, place, offsetof(Corner, at)}, {1, 0, small, offsetof(Corner, bend)}, {2, 1, way, offsetof(Face, way)}, {3, 1, small, offsetof(Face, tone)}, {4, 1, two, offsetof(Face, uv)}};
  const auto with = [&](std::vector<VkVertexInputAttributeDescription> more) { p.inputs = shape, p.inputs.insert(p.inputs.end(), more.begin(), more.end()); };
  /** Without what a shader does not read. */
  const auto less = [](std::vector<VkVertexInputAttributeDescription> of, std::initializer_list<uint32_t> no) { std::erase_if(of, [&](const auto& a) { return std::find(no.begin(), no.end(), a.location) != no.end(); }); return of; };
  p.runs = {{0, sizeof(Corner), VK_VERTEX_INPUT_RATE_VERTEX}, {1, sizeof(Face), VK_VERTEX_INPUT_RATE_VERTEX}, {2, sizeof(Laid), VK_VERTEX_INPUT_RATE_INSTANCE}};
  const auto of = [&](const uint32_t* plain, size_t bytes, const uint32_t* ink, size_t more) { return to.ink ? wish.shader(ink, more) : wish.shader(plain, bytes); };
#define EITHER(name) of(SPV(shaders::name##_frag), SPV(shaders::name##_ink_frag))
  // (how much of a point a leaf takes is no part of its colour; where a card has one rule for both pictures it is written all the same, and nobody reads it)
  const auto cut = Pipe::solid(!to.ink || Pipe::spares(gpu) ? 7 : 0xf);
  const auto leafy = [&](bool on) { p.covers = on, p.cull = on ? VK_CULL_MODE_NONE : VK_CULL_MODE_BACK_BIT, p.blends[0] = on ? cut : Pipe::solid(); };
  with({{5, 2, place, offsetof(Laid, foot)}, {6, 2, VK_FORMAT_R8G8B8A8_SNORM, offsetof(Laid, is)}, {7, 2, way, offsetof(Laid, turn)}, {8, 2, two, offsetof(Laid, lean)}, {9, 2, VK_FORMAT_R16G16B16A16_SFLOAT, offsetof(Laid, by)}});
  const auto thing = p.inputs;
  p.vertex = wish.shader(SPV(shaders::shape_vert)), p.fragment = wish.shader(SPV(shaders::leaf_cut_frag)), leafy(true);
  const auto blends = p.blends;
  for (auto& b : p.blends) b = Pipe::solid(0);
  wish(p, says, d.leafCut), p.fragment = EITHER(leaf), p.blends = blends, p.covers = p.writes = false, p.nearer = VK_COMPARE_OP_EQUAL;
  for (int l = 0; l < 2; l++) wish(p, says(23, l > 0), d.leaf[l]);
  p.writes = true, p.nearer = VK_COMPARE_OP_GREATER_OR_EQUAL;
  leafy(false), p.fragment = EITHER(bark);
  for (int l = 0; l < 2; l++) for (int laid = 0; laid < 2; laid++) wish(p, says(23, l > 0)(28, laid > 0), d.bark[laid][l]);
  p.cull = VK_CULL_MODE_NONE;
  for (int l = 0; l < 2; l++) wish(p, says(23, l > 0)(28, false), d.open[l]);
  // (what may leave out points of itself, and what is of an odd kind, there is little of: one of each does for lamps too)
  p.fragment = EITHER(bark_holed), says(23, true);
  for (int laid = 0; laid < 2; laid++) wish(p, says(28, laid > 0), d.holed[laid]);
  says(28, false);
  for (int k = 0; k < 3; k++) wish(p, says(27, k + 1), d.odd[k]);
  says(27, 0), p.vertex = wish.shader(SPV(shaders::rock_vert)), p.cull = VK_CULL_MODE_BACK_BIT, p.fragment = EITHER(rock_holed);
  wish(p, says, d.rockHoled), wish(p, says(27, 1), d.oddRock), says(27, 0), p.fragment = EITHER(rock);
  for (int l = 0; l < 2; l++) wish(p, says(23, l > 0), d.rock[l]);
  with({{5, 2, place, offsetof(Tuft, foot)}, {7, 2, way, offsetof(Tuft, turn)}, {8, 2, two, offsetof(Tuft, lean)}, {9, 2, two, offsetof(Tuft, wide)}, {6, 2, small, offsetof(Tuft, soil)}, {10, 2, small, offsetof(Tuft, goes)}});
  p.vertex = wish.shader(SPV(shaders::tuft_vert)), p.fragment = EITHER(tuft_leaf), leafy(true);
  for (int l = 0; l < 2; l++) wish(p, says(23, l > 0), d.tuftLeaf[l]);
  leafy(false), p.cull = VK_CULL_MODE_NONE, p.fragment = EITHER(tuft);
  for (int l = 0; l < 2; l++) wish(p, says(23, l > 0), d.tuft[l]);
  p.fragment = EITHER(tuft_holed), wish(p, says, d.tuftHoled), wish(p, says(27, 3), d.tuftGlow), says(27, 0);
  p.runs = {{0, sizeof(Far), VK_VERTEX_INPUT_RATE_INSTANCE}}, p.inputs = {{5, 0, place, offsetof(Far, foot)}, {7, 0, way, offsetof(Far, turn)}, {9, 0, two, offsetof(Far, wide)}, {8, 0, two, offsetof(Far, lean)}, {10, 0, small, offsetof(Far, goes)}, {11, 0, VK_FORMAT_R16G16_UNORM, offsetof(Far, ends)}};
  const auto far = p.inputs;
  p.vertex = wish.shader(SPV(shaders::picture_vert)), p.fragment = EITHER(picture), leafy(true), wish(p, says(23, false), d.picture);
#undef EITHER
  if (winter) return;
  p.covers = false, p.pass = stage.shadePass, p.subpass = 0, p.samples = VK_SAMPLE_COUNT_1_BIT, p.layout = shades_, p.blends.clear(), p.biased = true, p.clamps = true;
  if (stage.maps()) {
    p.vertex = wish.shader(SPV(shaders::picture_shade_vert)), p.fragment = wish.shader(SPV(shaders::picture_shade_frag)), wish(p, says, shadePicture_);
    p.runs = {{0, sizeof(Corner), VK_VERTEX_INPUT_RATE_VERTEX}, {1, sizeof(Face), VK_VERTEX_INPUT_RATE_VERTEX}, {2, sizeof(Laid), VK_VERTEX_INPUT_RATE_INSTANCE}}, p.inputs = less(thing, {2, 3});
    p.vertex = wish.shader(SPV(shaders::shape_shade_vert)), p.fragment = wish.shader(SPV(shaders::leaf_shade_frag)), wish(p, says, shadeLeaf_), p.fragment = wish.shader(SPV(shaders::holed_shade_frag)), wish(p, says, shadeHoled_), p.fragment = VK_NULL_HANDLE, wish(p, says, shadeSolid_);
  }
  p.biased = p.clamps = false, p.layout = pipes_, p.pass = paintPass_, p.blends.assign(2, Pipe::solid()), p.inputs = less(shape, {1}), p.runs = {{0, sizeof(Corner), VK_VERTEX_INPUT_RATE_VERTEX}, {1, sizeof(Face), VK_VERTEX_INPUT_RATE_VERTEX}};
  p.vertex = wish.shader(SPV(shaders::paint_vert)), p.fragment = wish.shader(SPV(shaders::paint_frag)), wish(p, says, paint_[0]), p.fragment = wish.shader(SPV(shaders::paint_leaf_frag)), wish(p, says, paint_[1]);
  p.pass = layPass_, p.depth = false, p.runs.clear(), p.inputs.clear(), p.vertex = wish.shader(SPV(shaders::whole_vert)), p.fragment = wish.shader(SPV(shaders::lay_frag)), wish(p, says, lay_);
}
void ThingsView::dropPipes() {
  std::vector<VkPipeline> all{shadeSolid_, shadeLeaf_, shadeHoled_, shadePicture_, paint_[0], paint_[1], lay_};
  for (VkPipeline* p : {&shadeSolid_, &shadeLeaf_, &shadeHoled_, &shadePicture_, &paint_[0], &paint_[1], &lay_}) *p = VK_NULL_HANDLE;
  for (Dressed& d : dressed_) { const auto* of = reinterpret_cast<const VkPipeline*>(&d); all.insert(all.end(), of, of + sizeof d / sizeof *of), d = {}; }
  gpu.later([g = &gpu, ps = std::move(all)] { for (auto p : ps) g->vk.DestroyPipeline(g->host.device, p, nullptr); });
}

// ---- kinds and their shapes ---------------------------------------------------------------------------------------------
/** What there may be in the place is asked first: how far each layer is looked for, and which plants have pictures. */
void ThingsView::begin() {
  asked_ = true;
  ask(-1.5, [this, fine = fine_, most = most_](double place) {
    auto all = std::make_shared<std::vector<Known>>();
    if (most > 0) for (const char* layer : NAMES) if (const auto ids = kindsIn(place, layer)) for (const std::string& id : *ids) if (auto s = sortOf(layer, id, fine)) all->push_back({std::string(layer) + "/" + id, layer, id, "", "", within(std::move(*s), most)});
    return Made{[this, all](VkCommandBuffer) {
      auto rows = std::make_shared<std::map<std::string, int>>();
      for (const Known& k : *all) {
        const int l = (int)(std::find(std::begin(NAMES), std::end(NAMES), k.layer) - std::begin(NAMES));
        reach_[l] = std::max({reach_[l], (float)k.sort.far, (float)std::min(most_, l == TREES ? fine_.far : fine_.plants[1])});
        if (!k.sort.pictured || rows->size() >= shaders::KIND_ROOM) continue;
        rows->emplace(k.name, (int)rows->size());
      }
      rowOf_ = rows, rows_.assign(rows->size(), nullptr), rowDone_.assign(rows->size(), false);
      for (const Known& k : *all) if (k.sort.pictured && rows->count(k.name)) rows_[(size_t)rows->at(k.name)] = kindOf(k);
      begun_ = true;
    }};
  });
}
ThingsView::Kind* ThingsView::kindOf(const Known& k) {
  auto& at = kinds_[k.key];
  if (!at) {
    at = std::make_unique<Kind>();
    at->key = k.key, at->layer = k.layer, at->name = k.name, at->stone = k.stone, at->ore = k.ore, at->sort = k.sort;
    if (rowOf_ && k.sort.pictured) if (const auto r = rowOf_->find(k.name); r != rowOf_->end()) at->row = r->second;
  }
  return at.get();
}
/** All of a kind's variant at a level, if it can be drawn; its shape is asked for if it cannot. */
ThingsView::Batch* ThingsView::batch(Kind& k, int lod, int variant, double near) {
  const int v = variant % std::max(1, k.sort.variants[(size_t)lod]);
  Batch*& b = k.held[(size_t)(lod * 16 + v)];
  if (!b) batches_.push_back(std::make_unique<Batch>()), b = batches_.back().get(), b->kind = &k, b->lod = lod, b->variant = v;
  if (!b->asked) fetch(*b, near);
  return b->there || whole(*b) ? b : nullptr;
}
/** Whether its shape has come, and all the pictures on it. */
bool ThingsView::whole(Batch& b) {
  if (!b.made || b.parts.empty()) return false;
  for (const Part_& p : b.parts) if (p.pictured && !(p.way == Way::leaf ? leafThere_[p.layer] : help.there(p.layer))) return false;
  return b.there = stirred_ = true;
}
void ThingsView::fetch(Batch& b, double near) {
  b.asked = true, shapes_++;
  const Kind& k = *b.kind;
  ask(near, [this, to = &b, layer = k.layer, name = k.name, stone = k.stone, ore = k.ore, sort = k.sort, lod = b.lod, variant = b.variant, look = look, f = finishing_](double place) {
    auto o = std::make_shared<Packed>();
    const auto s = shape(place, layer, name, variant, stone, ore, lod, look);
    if (!s) o->why = s.why;
    const bool grass = layer == GRASS[0], tuft = grass || layer == GRASS[1], tree = layer == NAMES[TREES], under = layer == NAMES[UNDER];
    if (s) for (const Shape::Part& from : s->parts) {
      const Shape::Paint& p = from.paint;
      const size_t n = from.position.size() / 3;
      if (n > 65535) { o->why = name + " has more corners than a number of sixteen bits counts"; break; }
      if (from.index.empty()) continue;
      Packed::One one;
      Part_& is = one.part;
      is.both = p.both, is.turns = p.turns, is.corners = (uint32_t)n, is.count = (uint32_t)from.index.size();
      is.odd = p.kind == "ice" ? Odd::ice : p.kind == "glass" ? Odd::glass : p.kind == "glow" ? Odd::glow : Odd::none;
      Answer<Coat> coat;
      if (p.picture) is.way = Way::leaf, one.picture = *p.picture;
      else if (p.surface && f.grain > 0 && !tuft) if ((coat = coatOf(*p.surface))) one.surface = *p.surface, is.way = coat->boxed ? Way::rock : Way::bark, is.laid = !coat->boxed;
      float most = 1e-3f;
      for (float c : from.color) most = std::max(most, c);
      one.corners.resize(n), one.faces.resize(n), one.index.assign(from.index.begin(), from.index.end());
      for (size_t i = 0; i < n; i++) {
        Corner& c = one.corners[i];
        Face& e = one.faces[i];
        const float *at = &from.position[i * 3], *w = &from.normal[i * 3], l = std::max(1e-6f, std::fabs(w[0]) + std::fabs(w[1]) + std::fabs(w[2]));
        std::memcpy(c.at, at, 12);
        const float sway[3] = {from.sway.empty() ? 0 : from.sway[i * 3], from.sway.empty() ? 0 : from.sway[i * 3 + 1], from.sway.empty() ? 0 : from.sway[i * 3 + 2]};
        c.bend[0] = whole8(std::sqrt(std::max(0.0f, sway[0]) / 4)), c.bend[1] = whole8(std::sqrt(std::max(0.0f, sway[1]))), c.bend[2] = whole8(sway[2]), c.bend[3] = 0;
        float x = w[0] / l, y = w[1] / l;
        if (w[2] < 0) { const float u = (1 - std::fabs(y)) * (x >= 0 ? 1.0f : -1.0f), v = (1 - std::fabs(x)) * (y >= 0 ? 1.0f : -1.0f); x = u, y = v; }
        e.way[0] = signed16(x), e.way[1] = signed16(y);
        for (int k = 0; k < 3; k++) e.tone[k] = from.color.empty() ? 255 : whole8(std::sqrt(std::max(0.0f, from.color[i * 3 + (size_t)k]) / most));
        e.tone[3] = 255;
        for (int k = 0; k < 2; k++) e.uv[k] = half(from.uv.empty() ? 0 : from.uv[i * 2 + (size_t)k]);
        o->wide = std::max(o->wide, std::hypot(at[0], at[2])), o->low = std::min(o->low, at[1]), o->high = std::max(o->high, at[1]);
      }
      shaders::Paint& t = is.says;
      const auto four = [](float (&to)[4], V3 v, float w) { to[0] = v.x, to[1] = v.y, to[2] = v.z, to[3] = w; };
      const auto hex = [&](size_t i) { return p.turns.size() > i && p.turns[i]; };
      const V3 own = lit(p.color), base = hex(1) ? lit(*p.turns[1]) : own;
      four(t.uTintOf, own, (float)p.rough);
      if (p.varies) { const V3 v = lit(*p.varies); four(t.uVaries, {v.x / std::max(base.x, 0.01f), v.y / std::max(base.y, 0.01f), v.z / std::max(base.z, 0.01f)}, 1); }
      else four(t.uVaries, {1, 1, 1}, 0);
      four(t.uOwn, {(float)p.through[0], p.leafy ? 1.0f : 0.0f, (float)p.lines}, 1);
      four(t.uThroughOf, {(float)p.through[1], (float)p.through[2], (float)p.through[3]}, p.turns.empty() ? 0.0f : 1.0f);
      four(t.uSurf, {coat ? (float)(1 / coat->metres) : 1, (float)(p.picture ? f.leaf : f.grain), (float)f.relief}, 0);
      four(t.uMeanOf, coat ? lit(coat->color) : V3{1, 1, 1}, most);
      // (a tree has a bole where bark and leaves are of one paint; a bush its wood everywhere in it, and nothing but a haze for its twigs from afar)
      if (tree && lod > 0) four(t.uBole, {(float)sort.bole[0], (float)sort.bole[1], (float)sort.bole[2]}, 1);
      else if (under) four(t.uBole, {0, 0, lod == 2 ? (float)sort.bole[2] : 0.0f}, 0.25f);
      if (tuft && !sort.size.empty()) {
        double tall = 0;
        for (const Vec3& v : sort.size) tall += v[1] / (double)sort.size.size();
        const Vec3 &first = sort.size[0], &mine = sort.size[(size_t)variant % sort.size.size()];
        const float high = (float)tall;
        four(t.uTall, {high, grass ? std::clamp((high - 0.1f) / 0.45f, 0.0f, 1.0f) : 1.0f, (float)sort.near[0]}, (float)sort.near[1]);
        four(t.uStep, lod ? V3{1, 1, (float)lod} : V3{(float)(first[0] / mine[0]), (float)(first[1] / mine[1]), 0}, (float)variant);
      }
      // (which lines the finish may draw round it: flexInk in flex/flex_frame.glsl says the numbers)
      const float row = p.lines <= 0 || tuft ? 0.0f : p.lines < 0.5 ? 2.0f : p.lines < 0.9 ? 32.0f : 128.0f;
      four(t.uKnown, {row, std::max(1.0f, std::min(row, 128.0f) - 1), tree || under ? 1.0f : 0.0f}, grass ? 1.0f : 0.0f);
      // (a season without leaves is given the colour they had last or will have next, so that none turns black as it goes)
      for (size_t i = 0; i < 4; i++) {
        const std::string* c = nullptr;
        for (size_t by : {0u, 3u, 1u, 2u}) if (!c && hex((i + by) % 4)) c = &*p.turns[(i + by) % 4];
        four(t.uTurns[i], c ? lit(*c) : V3{}, hex(i) ? 1.0f : 0.0f);
      }
      o->bytes += n * (sizeof(Corner) + sizeof(Face)) + one.index.size() * 2, o->parts.push_back(std::move(one));
    }
    return Made{[this, to, o](VkCommandBuffer cmd) { land(cmd, *to, *o); }, o->bytes, o->why};
  });
}
void ThingsView::land(VkCommandBuffer cmd, Batch& b, Packed& p) {
  shapes_--, b.made = true, b.wide = p.wide, b.low = p.low, b.high = p.high;
  for (Packed::One& o : p.parts) {
    Part_ is = std::move(o.part);
    is.first = corners_.take(cmd, is.corners), corners_.put(cmd, is.first, o.corners.data(), is.corners, 0), corners_.put(cmd, is.first, o.faces.data(), is.corners, 1);
    is.index = index_.take(cmd, is.count), index_.put(cmd, is.index, o.index.data(), is.count);
    is.pictured = !o.picture.empty() || !o.surface.empty(), is.layer = !o.picture.empty() ? leafLayer(o.picture, 8) : !o.surface.empty() ? help.layer(o.surface, 8) : 0;
    is.says.uSurf[3] = (float)is.layer, is.paint = paint(is.says), is.leaves = leavesNow(is.turns, std::max(0.0, year_)), b.icy |= is.odd == Odd::ice, b.parts.push_back(std::move(is));
  }
  stirred_ = true;
}
/** A paint's numbers, which never change once they are written. */
uint32_t ThingsView::paint(const shaders::Paint& p) {
  static_assert(sizeof p <= SAID);
  if (painted_ == paints_.size() * PAINTS) {
    Paints n;
    n.said = gpu.buffer(PAINTS * SAID, VK_BUFFER_USAGE_UNIFORM_BUFFER_BIT, Where::sent);
    n.pool = gpu.sets(paintSet_, {{0, VK_DESCRIPTOR_TYPE_UNIFORM_BUFFER_DYNAMIC, VK_SHADER_STAGE_VERTEX_BIT | VK_SHADER_STAGE_FRAGMENT_BIT}}, 1, &n.set);
    gpu.bind(n.set, 0, VK_DESCRIPTOR_TYPE_UNIFORM_BUFFER_DYNAMIC, n.said.buffer, 0, sizeof p), paints_.push_back(n);
  }
  std::memcpy((uint8_t*)paints_[painted_ / PAINTS].said.memory.at + (size_t)(painted_ % PAINTS) * SAID, &p, sizeof p);
  return painted_++;
}
uint32_t ThingsView::leafLayer(const std::string& id, double near) {
  const auto at = leafAt_.find(id);
  if (at != leafAt_.end()) return at->second;
  const uint32_t l = (uint32_t)leafAt_.size();
  leafAt_[id] = l, leafThere_.push_back(false), shapes_++;
  ask(near, [this, id, l, size = stage.quality().texture, look = look](double place) {
    auto color = std::make_shared<std::vector<uint8_t>>(), ways = std::make_shared<std::vector<uint8_t>>();
    if (const auto a = leaf(place, id, size, look)) for (const Leaf::Level& k : a->levels) color->insert(color->end(), k.color.begin(), k.color.end()), ways->insert(ways->end(), k.ways.begin(), k.ways.end());
    return Made{[this, color, ways, l](VkCommandBuffer cmd) {
      shapes_--;
      // (one that cannot be made leaves what it is on undrawn)
      if (color->empty()) return;
      if (l >= leaves_.layers) for (Image* o : {&leaves_, &ways_}) deepen(gpu, cmd, *o, std::max(l + 1, o->layers + 8));
      send(gpu, cmd, leaves_, color->data(), color->size(), 4, READ, l), send(gpu, cmd, ways_, ways->data(), ways->size(), 4, READ, l), leafThere_[l] = stirred_ = true;
    }, color->size() * 2};
  });
  return l;
}
/** What of each paint is there at a time of the year. */
void ThingsView::season(double year) {
  if (std::fabs(year - year_) < 0.002) return;
  year_ = year;
  for (auto& b : batches_) for (Part_& p : b->parts) if (!p.turns.empty()) p.leaves = leavesNow(p.turns, year);
}

// ---- plots, nearest first -----------------------------------------------------------------------------------------------
/** Gives whether any came or went. Never more than `most` are asked for at a time, so that a flyer is not kept waiting by country long passed. */
template <class T> bool ThingsView::update(Plots<T>& p, float side, float reach, size_t most, const std::function<void(int, int, double)>& seek, const std::function<void(T&)>& drop) {
  const V3 e = sight_.eye;
  const int px = (int)std::floor(e.x / side), pz = (int)std::floor(e.z / side), r = (int)std::ceil(reach / side) + 1;
  bool changed = false;
  if (px != p.px || pz != p.pz || reach != p.reach) {
    p.px = px, p.pz = pz, p.reach = reach, p.missing.clear();
    for (auto i = p.at.begin(); i != p.at.end();) {
      if (off((int)(i->first >> 32), (int)(uint32_t)i->first, side, e) <= reach + side * 1.5f) { ++i; continue; }
      drop(*i->second), i = p.at.erase(i), changed = true;
    }
    for (int j = pz - r; j <= pz + r; j++) for (int i = px - r; i <= px + r; i++) if (off(i, j, side, e) <= reach + side * 0.25f && !p.at.count(keyOf(i, j)) && !p.asked.count(keyOf(i, j))) p.missing.push_back({i, j});
  }
  // what changed under the eye goes before all else
  for (auto i = p.stale.begin(); i != p.stale.end();) {
    if (p.asked.count(*i)) { ++i; continue; }
    p.asked[*i] = false, seek((int)(*i >> 32), (int)(uint32_t)*i, -1), i = p.stale.erase(i);
  }
  const float long_ = std::max(1e-3f, std::hypot(sight_.way.x, sight_.way.z));
  while (p.asked.size() < most && !p.missing.empty()) {
    size_t best = 0;
    float least = 1e30f;
    for (size_t i = 0; i < p.missing.size(); i++) {
      const auto [x, z] = p.missing[i];
      const float d = off(x, z, side, e), ahead = (((x + 0.5f) * side - e.x) * sight_.way.x + ((z + 0.5f) * side - e.z) * sight_.way.z) / long_, by = ahead < -side * 0.75f ? d * 2.2f + side : d;
      if (by < least) least = by, best = i;
    }
    const auto [x, z] = p.missing[best];
    p.missing[best] = p.missing.back(), p.missing.pop_back(), p.asked[keyOf(x, z)] = false, seek(x, z, least);
  }
  return changed;
}
void ThingsView::seekBed(int layer, int px, int pz, double near) {
  struct Come { Bed bed; std::vector<Known> kinds; std::vector<uint16_t> of; };
  ask(near + (layer == TREES ? 20 : 45), [this, layer, px, pz, fine = fine_, most = most_, reach = lastOf(layer), rows = rowOf_](double place) {
    auto o = std::make_shared<Come>();
    Bed& b = o->bed;
    b.layer = layer, b.px = px, b.pz = pz, b.low = 1e30f, b.top = -1e30f;
    if (const auto s = strewn(place, NAMES[layer], px, pz)) {
      const bool rock = layer >= ROCKS;
      const uint32_t n = b.n = (uint32_t)s->kind.size();
      std::map<std::array<int, 3>, uint16_t> known;
      std::vector<std::vector<Far>> lots(LOTS.size());
      b.variant.assign(s->variant.begin(), s->variant.end()), b.number.assign(s->number.begin(), s->number.end()), b.scale = s->scale;
      b.level.assign(n, NOWHERE), b.was.assign(n, NOWHERE), b.fresh.assign(n, 1), b.meant.assign(n, 0), b.come.assign(n, 1), b.high.resize(n), b.round.resize(n), b.laid.resize(n);
      for (uint32_t i = 0; i < n; i++) {
        const int stone = rock && !s->stone.empty() ? s->stone[i] : -1, ore = rock && !s->ore.empty() ? s->ore[i] : 0;
        const auto [at, is_new] = known.try_emplace({s->kind[i], stone, ore}, (uint16_t)o->kinds.size());
        if (is_new) {
          const std::string &name = s->kinds[s->kind[i]], of = stone >= 0 ? s->stones[(size_t)stone] : "", bears = ore ? s->ores[(size_t)ore - 1] : "";
          const auto sort = sortOf(NAMES[layer], name, fine);
          o->kinds.push_back({std::string(NAMES[layer]) + "/" + name + (of.empty() ? "" : "/" + of) + (bears.empty() ? "" : "/" + bears), NAMES[layer], name, of, bears, sort ? within(*sort, most) : Sort{}});
        }
        o->of.push_back(at->second);
        const Sort& sort = o->kinds[at->second].sort;
        const Vec3 none{1, 1, 1}, &size = s->variant[i] < sort.size.size() ? sort.size[s->variant[i]] : sort.size.empty() ? none : sort.size[0], &first = sort.size.empty() ? none : sort.size[0];
        const float k = s->scale[i], *foot = &s->at[(size_t)i * 3];
        b.high[i] = (float)size[1] * k, b.round[i] = (float)std::sqrt(size[0] * size[0] + size[1] * size[1] + size[2] * size[2]) / 2 * k * 1.1f, b.low = std::min(b.low, foot[1]), b.top = std::max(b.top, foot[1] + b.high[i]), b.last = std::max(b.last, (float)sort.near[2]);
        Laid& l = b.laid[i];
        std::memcpy(l.foot, foot, 12), l.is[0] = signed8(s->tint[i]), l.is[1] = 127, l.is[2] = signed8(s->own[i]), l.is[3] = 0, l.turn[0] = signed16(std::cos(s->turn[i])), l.turn[1] = signed16(std::sin(s->turn[i])), l.lean[0] = half(s->lean[(size_t)i * 2]), l.lean[1] = half(s->lean[(size_t)i * 2 + 1]);
        for (int c = 0; c < 3; c++) l.by[c] = half(k);
        l.by[3] = half(b.high[i]);
        // as a picture, if it has any: some are let go sooner than others, and most of a close wood
        const auto row = rows->find(o->kinds[at->second].name);
        if (!sort.pictured || row == rows->end()) continue;
        const double roll = mixed(s->number[i] + 1) / 4294967296.0, left = 1 - SPARED * s->own[i], last = std::floor(sort.far * (roll > left ? FIRST + (LAST - FIRST) * (1 - roll) / (1 - left) : LAST + (1 - LAST) * (1 - roll / left)));
        size_t q = 0;
        while (q + 1 < LOTS.size() && last <= LOTS[q] * reach) q++;
        Far f{};
        std::memcpy(f.foot, foot, 12), std::memcpy(f.turn, l.turn, 4), std::memcpy(f.lean, l.lean, 4), f.wide[0] = half((float)(k * size[0] / first[0])), f.wide[1] = half((float)(k * size[1] / first[1]));
        f.goes[0] = whole8(s->tint[i]), f.goes[1] = (uint8_t)row->second, f.goes[2] = whole8(std::min(s->own[i], 0.99f)), f.ends[0] = (uint16_t)std::min(last, 65535.0), lots[q].push_back(f);
      }
      for (size_t q = 0; q < LOTS.size(); q++) b.far.insert(b.far.end(), lots[q].begin(), lots[q].end()), b.ends[q] = (uint32_t)b.far.size();
    }
    return Made{[this, o](VkCommandBuffer) {
      Bed& b = o->bed;
      auto& p = beds_[b.layer];
      const uint64_t k = keyOf(b.px, b.pz);
      const bool again = p.asked[k];
      p.asked.erase(k);
      if (again) p.stale.insert(k);
      if (off(b.px, b.pz, PLOT, sight_.eye) > p.reach + PLOT * 1.5f) return;
      std::vector<Kind*> kinds;
      for (const Known& of : o->kinds) kinds.push_back(kindOf(of));
      for (uint16_t of : o->of) b.kind.push_back(kinds[of]);
      auto& at = p.at[k];
      settle(b, at.get());
      if (at) leave(*at);
      at = std::make_unique<Bed>(std::move(b)), stirred_ = true, from_ = {1e30f, 0, 0};
      if (at->far.empty()) return;
      const std::array<int, 3> of{at->layer, (int)std::floor(at->px / (float)SIDE), (int)std::floor(at->pz / (float)SIDE)};
      Block& y = blocks_[of];
      y.layer = of[0], y.bx = of[1], y.bz = of[2], y.anew = true, y.of.push_back(at.get());
    }, 0};
  });
}
/** What stood here before goes on as it was; what is new comes in. */
void ThingsView::settle(Bed& b, const Bed* was) {
  if (!was) return;
  std::unordered_map<uint32_t, uint32_t> stood;
  for (uint32_t i = 0; i < was->n; i++) stood[was->number[i]] = i;
  for (uint32_t i = 0; i < b.n; i++) if (const auto at = stood.find(b.number[i]); at != stood.end() && was->kind[at->second] == b.kind[i]) b.level[i] = was->level[at->second], b.was[i] = was->was[at->second], b.come[i] = was->come[at->second], b.fresh[i] = was->fresh[at->second], b.meant[i] = was->meant[at->second];
}
void ThingsView::leave(Bed& b) {
  from_ = {1e30f, 0, 0}, stirred_ = true, near_.clear();
  const auto at = blocks_.find({b.layer, (int)std::floor(b.px / (float)SIDE), (int)std::floor(b.pz / (float)SIDE)});
  if (at == blocks_.end()) return;
  std::erase(at->second.of, &b), at->second.anew = true;
}
void ThingsView::seekSquare(int layer, int x, int z, double near) {
  struct Come { Square square; std::vector<Known> kinds; std::vector<Tuft> tufts; };
  ask(near * 2 + 4, [this, layer, x, z, fine = fine_, look = look](double place) {
    auto o = std::make_shared<Come>();
    Square& s = o->square;
    s.x = x, s.z = z;
    const int side = (int)(PLOT / WIDE[layer]), px = (int)std::floor(x / (double)side), pz = (int)std::floor(z / (double)side);
    if (const auto t = flexenv::tufts(place, GRASS[layer], px, pz, (z - pz * side) * side + (x - px * side), fine.thick, look)) {
      s.low = (float)t->low, s.high = (float)t->high;
      const uint32_t n = s.n = (uint32_t)t->turn.size();
      o->tufts.resize(n);
      for (const Tufts::Run& r : t->runs) {
        const auto sort = sortOf(GRASS[layer], r.kind, fine);
        if (!r.n || !sort) continue;
        o->kinds.push_back({std::string(GRASS[layer]) + "/" + r.kind, GRASS[layer], r.kind, "", "", *sort});
        const uint32_t many = (uint32_t)std::max(1, sort->variants[0]);
        Square::Run run{nullptr, r.from, r.n, {t->by.begin() + r.from, t->by.begin() + r.from + r.n}, {}, {}};
        for (uint32_t i = r.from; i < r.from + r.n; i++) {
          Tuft& f = o->tufts[i];
          std::memcpy(f.foot, &t->at[(size_t)i * 3], 12), f.turn[0] = signed16(std::cos(t->turn[i])), f.turn[1] = signed16(std::sin(t->turn[i])), f.lean[0] = half(t->lean[(size_t)i * 2]), f.lean[1] = half(t->lean[(size_t)i * 2 + 1]), f.wide[0] = half(t->scale[i] * t->size[(size_t)i * 2]), f.wide[1] = half(t->scale[i] * t->size[(size_t)i * 2 + 1]);
          std::memcpy(f.soil, &t->ground[(size_t)i * 3], 3), f.soil[3] = whole8(t->tint[i]), f.goes[0] = whole8(t->by[i]), f.goes[1] = (uint8_t)(t->variant[i] % many), f.goes[2] = f.goes[3] = 0;
        }
        // once more, by variant: each of those near by is drawn with a shape of its own
        for (uint32_t v = 0; v < many; v++) {
          run.variant.push_back((uint32_t)run.own.size());
          for (uint32_t i = r.from; i < r.from + r.n; i++) if (o->tufts[i].goes[1] == v) run.own.push_back(t->by[i]), o->tufts.push_back(o->tufts[i]);
        }
        run.variant.push_back((uint32_t)run.own.size()), s.runs.push_back(std::move(run));
      }
    }
    return Made{[this, o, layer](VkCommandBuffer cmd) {
      Square& s = o->square;
      auto& p = squares_[layer];
      const uint64_t k = keyOf(s.x, s.z);
      const bool again = p.asked[k];
      p.asked.erase(k);
      if (again) p.stale.insert(k);
      if (off(s.x, s.z, WIDE[layer], sight_.eye) > p.reach + WIDE[layer] * 1.5f) return;
      for (size_t i = 0; i < s.runs.size(); i++) s.runs[i].kind = kindOf(o->kinds[i]);
      auto& at = p.at[k];
      if (at) tufts_.give(at->at, at->n);
      s.n = (uint32_t)o->tufts.size();
      if (s.n) s.at = tufts_.take(cmd, s.n), tufts_.put(cmd, s.at, o->tufts.data(), s.n);
      at = std::make_unique<Square>(std::move(s));
    }, o->tufts.size() * sizeof(Tuft)};
  });
}
void ThingsView::change(const Dirty& boxes) {
  const auto touch = [&](auto& p, float side) {
    // (what stands past an edge has its leaves over it, and a crown shuts out the sky there)
    const auto hit = [&](uint64_t k) { const float x = (float)(int)(k >> 32) * side, z = (float)(int)(uint32_t)k * side; return std::any_of(boxes.begin(), boxes.end(), [&](const std::array<double, 4>& b) { return b[0] <= x + side + 8 && b[2] >= x - 8 && b[1] <= z + side + 8 && b[3] >= z - 8; }); };
    for (const auto& [k, t] : p.at) if (hit(k)) p.stale.insert(k);
    for (auto& [k, again] : p.asked) if (hit(k)) again = true;
  };
  for (auto& p : beds_) touch(p, PLOT);
  for (int i = 0; i < 2; i++) touch(squares_[i], WIDE[i]);
}

// ---- what the eye sees --------------------------------------------------------------------------------------------------
/** Takes the camera's view if it is another than the one there is. */
bool ThingsView::turn(bool anyhow) {
  const Frame& f = stage.frame;
  Sight& s = sight_;
  const V3 way = undone(f.view).along({0, 0, -1}), to = normal(f.sunTo);
  const float dark = stage.maps() ? stage.quality().shade : 0;
  if (!anyhow && s.any && dark == s.dark && !std::memcmp(s.lens, f.projection.m, 64) && dot(way, s.way) > 1 - TURN * TURN / 2 && length(stage.eye - s.eye) < STEP && (!dark || dot(to, s.light) > 0.9998f)) return false;
  s.any = true, s.eye = stage.eye, s.way = way, s.light = to, s.dark = dark, std::memcpy(s.lens, f.projection.m, 64), std::memcpy(s.side, stage.seen.side, sizeof s.side);
  // a shadow is as long as the light is low, to a limit; under a horizon there is none
  s.high = to.y > 0.02f ? std::min(6.0f, 1 / to.y) : 0, s.split = dark ? stage.shade(0).reach : 0, s.shaped = std::min(s.split * 0.7f, 30.0f);
  return true;
}
bool ThingsView::sees(V3 at, float r, float far) const {
  const float by = -(r + STEP + far * TURN);
  for (const auto& p : sight_.side) if (p[0] * at.x + p[1] * at.y + p[2] * at.z + p[3] <= by) return false;
  return true;
}
/** Whether the shadow of a ball, whose foot is `high` under it, may be in the picture. */
bool ThingsView::casts(V3 at, float r, float high, float far) const {
  if (far - r > sight_.dark || sight_.high <= 0) return false;
  const float by = -(r + STEP + far * TURN);
  const V3 d = sight_.light * (-(high * 2 + 2) * sight_.high);
  for (const auto& p : sight_.side) { const float a = p[0] * at.x + p[1] * at.y + p[2] * at.z + p[3]; if (std::max(a, a + p[0] * d.x + p[1] * d.y + p[2] * d.z) < by) return false; }
  return true;
}

/** `list`: whole in the picture, in part, in the nearest map of shadows, in the others. */
void ThingsView::put(Batch& b, int list, const Bed& bed, uint32_t i, float there) {
  Laid l = bed.laid[i];
  const auto& size = b.kind->sort.size;
  const size_t v = bed.variant[i];
  if ((size_t)b.variant != v && v < size.size() && (size_t)b.variant < size.size()) for (int c = 0; c < 3; c++) l.by[c] = half(bed.scale[i] * (float)(size[v][(size_t)c] / size[(size_t)b.variant][(size_t)c]));
  l.is[1] = signed8(there);
  if (b.icy) l.is[2] = 0;
  b.lists[list].push_back(l);
}
/** Puts a thing among those that throw a shadow: a plant never by its finest level, a rock by its own near by, or it would throw one on itself. */
void ThingsView::shadow(Kind& k, const Bed& bed, uint32_t i, float far, int at) {
  const int v = bed.variant[i];
  if (bed.layer <= UNDER) {
    const int lod = far < k.sort.near[1] ? 1 : 2;
    Batch* b = batch(k, lod, v, far);
    if (!b && lod == 1) b = batch(k, 2, v, far);
    const float t = k.sort.pictured ? (far / sight_.shaped - 1 + FAINT) / FAINT : 0;
    if (b && t < 1) put(*b, 2, bed, i, t > 0 ? 1 - smooth(t) : 1);
    return;
  }
  const int lod = at < NOWHERE ? at : far < k.sort.near[0] ? 0 : far < k.sort.near[1] ? 1 : 2;
  Batch *b = batch(k, lod, v, far), *coarse = bed.layer == STONES || stage.maps() < 2 ? nullptr : batch(k, 2, v, far + 40);
  if (b && far - bed.round[i] < sight_.split * 1.3f) put(*b, 2, bed, i, 1);
  if (coarse) put(*coarse, 3, bed, i, 1);
}
/** The nearest level that can be drawn to the one that is wanted, and what is wanted asked for. */
int ThingsView::levelFor(Kind& k, int want, int variant, float far) {
  // (the coarse is quick to make and is asked for first, so that a thing is there at once and grows its twigs after)
  if (batch(k, want, variant, want == 2 ? far * 0.3 : far + 15 * (2 - want))) return want;
  for (int l = 2; l >= 0; l--) if (l != want && (l > want || k.sort.near[(size_t)l] > 0) && batch(k, l, variant, far * 0.3)) return l;
  return NOWHERE;
}
void ThingsView::place(Bed& b) {
  const V3 e = sight_.eye;
  const float dark = !sight_.dark ? 0 : b.layer == ROCKS ? sight_.dark : b.layer == STONES ? 12 : sight_.shaped;
  for (uint32_t i = 0; i < b.n; i++) {
    Kind& k = *b.kind[i];
    const auto& near = k.sort.near;
    const float *at = b.laid[i].foot, h = b.high[i], over = e.y - at[1], dy = over < 0 ? over : std::max(0.0f, over - h), dx = at[0] - e.x, dz = at[2] - e.z, d2 = dx * dx + dz * dz + dy * dy, last = (float)near[2];
    if (d2 >= last * last) { b.level[i] = NOWHERE, b.come[i] = 1, b.fresh[i] = 0; continue; }
    const float d = std::sqrt(d2);
    const V3 mid{at[0], at[1] + h * 0.5f, at[2]};
    const bool seen = sees(mid, b.round[i], d), dims = d < dark && (seen || casts(mid, b.round[i], h, d));
    if (!seen) {
      // (nobody sees it change: it will be settled when one looks)
      b.level[i] = NOWHERE, b.come[i] = 1, b.fresh[i] = 0;
      if (dims) shadow(k, b, i, d, NOWHERE);
      continue;
    }
    const int had = b.level[i], v = b.variant[i];
    if (b.come[i] < 1) fading_ |= (b.come[i] = std::min(1.0f, b.come[i] + dt_ / FADE)) < 1;
    else {
      // (what goes to and fro about a border does not change each time)
      int want = d < near[0] ? 0 : d < near[1] ? 1 : 2;
      if (had < want && had != NOWHERE && b.meant[i] && d < near[(size_t)had] * BACK) want = had;
      const int to = want == had ? had : levelFor(k, want, v, d);
      // (what only stands in for a shape that is not there yet is not held on to, or it would stay where that one came late)
      b.meant[i] = to == want;
      // what was not in the picture is there at once, and what could not be drawn yet comes in when it can
      if (to != had && to != NOWHERE) b.was[i] = (uint8_t)had, b.level[i] = (uint8_t)to, b.come[i] = had == NOWHERE && !b.fresh[i] ? 1.0f : 0.0f, b.fresh[i] = 0, fading_ |= b.come[i] < 1;
      else if (to == NOWHERE) b.fresh[i] = 1;
    }
    const int level = b.level[i];
    if (level == NOWHERE) continue;
    if (dims) shadow(k, b, i, d, level);
    // towards its last reach level 2 thins out, and the picture, where there is one, comes in by as much
    const float begins = last * (k.sort.pictured ? 1 - BAND : 0.8f), rest = level == 2 && d > begins ? 1 - smooth((d - begins) / (last - begins)) : 1, come = b.come[i];
    if (Batch* is = batch(k, level, v, d)) { const float there = rest * (come < 1 ? std::max(come, 0.01f) : 1); put(*is, there < 0.995f, b, i, there); }
    if (come < 1 && b.was[i] != NOWHERE) if (Batch* old = batch(k, b.was[i], v, d)) put(*old, 1, b, i, -(1 - come) * rest);
  }
}
/** Sorts what stands round the eye into what is drawn of it. */
void ThingsView::things() {
  const V3 e = sight_.eye;
  for (int l = 0; l < 4; l++) if (reach_[l] > 0 && update<Bed>(beds_[l], PLOT, reach_[l], l == TREES ? 8 : 5, [&, l](int x, int z, double near) { seekBed(l, x, z, near); }, [&](Bed& b) { leave(b); })) from_ = {1e30f, 0, 0};
  if (length(from_ - stage.eye) > CLOSE) {
    from_ = stage.eye, near_.clear(), stirred_ = true;
    for (auto& p : beds_) for (auto& [k, b] : p.at) if (b->n && off(b->px, b->pz, PLOT, from_) <= b->last + CLOSE) near_.push_back(b.get());
    // (in one order whatever order they came in: what is drawn over what is then the same on every run)
    std::sort(near_.begin(), near_.end(), [](const Bed* a, const Bed* b) { return std::array{a->layer, a->px, a->pz} < std::array{b->layer, b->px, b->pz}; });
  }
  for (auto& b : batches_) if (b->made && !b->there) (void)whole(*b);
  // (what is sorted holds good for some steps of the eye; where it stands still it is sorted for just that place, or a picture would tell which way one had come)
  const bool rests = !std::memcmp(stood_, stage.frame.view.m, 64), exact = rests && !exact_;
  std::memcpy(stood_, stage.frame.view.m, 64);
  if (!turn(stirred_ || fading_ || exact)) return;
  exact_ = rests;
  stirred_ = fading_ = false;
  for (auto& b : batches_) for (auto& l : b->lists) l.clear();
  for (Bed* b : near_) if (off(b->px, b->pz, PLOT, e) <= b->last && stage.eye.y - b->top <= b->last) place(*b);
  lists_.clear();
  for (auto& b : batches_) {
    V3 lo{1e30f, 1e30f, 1e30f}, hi{-1e30f, -1e30f, -1e30f};
    for (size_t l = 0; l < 4; l++) {
      // (the nearest first: what stands behind it need not be worked out. A crown covers itself many times over, and others behind it)
      const auto far = [&](const Laid& x) { const float dx = x.foot[0] - e.x, dy = x.foot[1] - e.y, dz = x.foot[2] - e.z; return std::array{dx * dx + dy * dy + dz * dz, x.foot[0], x.foot[2]}; };
      if (l < 2) std::stable_sort(b->lists[l].begin(), b->lists[l].end(), [&](const Laid& x, const Laid& y) { return far(x) < far(y); });
      b->at[l] = (uint32_t)lists_.size(), b->n[l] = (uint32_t)b->lists[l].size(), lists_.insert(lists_.end(), b->lists[l].begin(), b->lists[l].end());
      if (l < 2) for (const Laid& x : b->lists[l]) lo = {std::min(lo.x, x.foot[0]), std::min(lo.y, x.foot[1]), std::min(lo.z, x.foot[2])}, hi = {std::max(hi.x, x.foot[0]), std::max(hi.y, x.foot[1]), std::max(hi.z, x.foot[2])};
    }
    // (as it may lie when it is leaned, and half as large again as the shape)
    const float r = std::max(b->wide, b->high) * 1.5f;
    b->least = lo - V3{r, 2, r}, b->most = hi + V3{r, r, r};
  }
  version_++;
}
/** Which tufts of which squares are drawn, and by which level. */
void ThingsView::grass() {
  for (auto& l : blades_) l.clear();
  const V3 e = stage.eye;
  const float reach = (float)fine_.grass;
  if (reach <= 0) return;
  for (int l = 0; l < 2; l++) {
    const float side = WIDE[l];
    update<Square>(squares_[l], side, reach, 12, [&, l](int x, int z, double near) { seekSquare(l, x, z, near); }, [&](Square& s) { tufts_.give(s.at, s.n); });
    std::vector<std::pair<float, const Square*>> all;
    for (const auto& [k, s] : squares_[l].at) {
      if (s->runs.empty()) continue;
      const float x = (s->x + 0.5f) * side, z = (s->z + 0.5f) * side, dx = std::max(0.0f, std::fabs(e.x - x) - side / 2), dz = std::max(0.0f, std::fabs(e.z - z) - side / 2), dy = std::max({0.0f, e.y - s->high, s->low - e.y}), near = std::sqrt(dx * dx + dy * dy + dz * dz);
      if (near < reach && stage.seen.box({x, (s->low + s->high) / 2, z}, {side / 2 + 1, 0, 0}, {0, (s->high - s->low) / 2 + 0.5f, 0}, {0, 0, side / 2 + 1})) all.push_back({near, s.get()});
    }
    std::sort(all.begin(), all.end(), [](const auto& a, const auto& b) { return a.first != b.first ? a.first < b.first : a.second->x != b.second->x ? a.second->x < b.second->x : a.second->z < b.second->z; });
    for (const auto& [near, s] : all) {
      const float far = near + side * 1.42f + s->high - s->low, much = l ? 1 : thickAt(near, reach) * 1.12f;
      const V3 mid{(s->x + 0.5f) * side, (s->low + s->high) / 2, (s->z + 0.5f) * side};
      const float round = side * 0.75f + (s->high - s->low) / 2;
      uint32_t twice = 0;
      for (const auto& r : s->runs) twice += r.n;
      const uint32_t second = s->at + s->n - twice;
      uint32_t gone = 0;
      for (const Square::Run& r : s->runs) {
        // (how many go by a number under so much: they lie in order)
        const auto many = [&](const std::vector<float>& by, uint32_t from, uint32_t to) { return much >= 1 ? to - from : (uint32_t)(std::lower_bound(by.begin() + from, by.begin() + to, much + 0.002f) - by.begin()) - from; };
        const float r0 = (float)r.kind->sort.near[0], r1 = (float)r.kind->sort.near[1], a0 = r0 * (1 - GRASSY), a1 = r1 * (1 - GRASSY);
        const uint32_t n = many(r.by, 0, r.n);
        const auto blades = [&](int lod, const Batch* b, uint32_t from, uint32_t n, bool all) { if (b && n) blades_[lod].push_back({b, from, n, all, mid, round}); };
        if (near < r0) for (uint32_t v = 0; v + 1 < r.variant.size(); v++) blades(0, batch(*r.kind, 0, (int)v, near), second + gone + r.variant[v], many(r.own, r.variant[v], r.variant[v + 1]), far <= a0);
        if (near < r1 && far > a0) blades(1, batch(*r.kind, 1, 0, near * 0.6), s->at + r.from, n, near >= r0 && far <= a1);
        if (far > a1) blades(2, batch(*r.kind, 2, 0, near * 0.3), s->at + r.from, n, near >= r1);
        gone += r.n;
      }
    }
  }
}

// ---- plants from afar ---------------------------------------------------------------------------------------------------
/** Fills what blocks are other than they were, a few in a frame, finds those that are seen, and paints one kind. */
void ThingsView::pictures(VkCommandBuffer cmd) {
  seen_.clear();
  int filled = 0;
  for (auto i = blocks_.begin(); i != blocks_.end();) {
    Block& b = i->second;
    if (b.anew && filled < 4) {
      filled++, b.anew = false;
      if (b.n) fars_.give(b.at, b.n);
      if (b.n = 0; b.of.empty()) { i = blocks_.erase(i); continue; }
      std::sort(b.of.begin(), b.of.end(), [](const Bed* x, const Bed* y) { return std::array{x->px, x->pz} < std::array{y->px, y->pz}; });
      std::vector<Far> all;
      b.low = 1e30f, b.high = -1e30f;
      for (size_t q = 0; q < LOTS.size(); q++) { for (const Bed* o : b.of) all.insert(all.end(), o->far.begin() + (q ? o->ends[q - 1] : 0), o->far.begin() + o->ends[q]); b.ends[q] = (uint32_t)all.size(); }
      for (const Bed* o : b.of) b.low = std::min(b.low, o->low), b.high = std::max(b.high, o->top);
      if (b.n = (uint32_t)all.size(); b.n) b.at = fars_.take(cmd, b.n), fars_.put(cmd, b.at, all.data(), b.n);
    }
    if (b.n) seen_.push_back(&b);
    ++i;
  }
  if (rows_.empty()) return;
  for (size_t r = 0; r < rows_.size(); r++) if (!rowDone_[r] && rows_[r]) {
    const Batch* b = batch(*rows_[r], 2, 0, 30);
    if (!b) continue;
    paintKind(cmd, (int)r, *b), rowDone_[r] = true;
    break;
  }
  // (what it is painted on is large, and nobody needs it any more)
  if (tinted_ && std::all_of(rowDone_.begin(), rowDone_.end(), [](bool d) { return d; })) {
    for (Image* i : {&tinted_, &faced_, &deep_}) gpu.dropLater(*i);
    gpu.later([g = &gpu, f = paintInto_] { g->vk.DestroyFramebuffer(g->host.device, f, nullptr); }), paintInto_ = VK_NULL_HANDLE;
  }
}
void ThingsView::paintKind(VkCommandBuffer cmd, int row, const Batch& b) {
  const uint32_t side = across_ * POINTS, large = side * SHARP;
  const auto into = [&](VkRenderPass pass, std::initializer_list<VkImageView> views, uint32_t n) {
    VkFramebufferCreateInfo f{VK_STRUCTURE_TYPE_FRAMEBUFFER_CREATE_INFO};
    f.renderPass = pass, f.attachmentCount = (uint32_t)views.size(), f.pAttachments = views.begin(), f.width = f.height = n, f.layers = 1;
    VkFramebuffer o;
    check(gpu.vk.CreateFramebuffer(gpu.host.device, &f, nullptr, &o), "a picture of a plant");
    return o;
  };
  if (!sheets_) {
    sheets_ = picture(gpu, SHEET, side, side, levelsOf(side), (uint32_t)rows_.size() * 2, VK_IMAGE_USAGE_COLOR_ATTACHMENT_BIT | VK_IMAGE_USAGE_TRANSFER_SRC_BIT);
    gpu.turn(cmd, sheets_.image, NEW, READ, VK_PIPELINE_STAGE_TOP_OF_PIPE_BIT, 0, LOOKS, VK_ACCESS_SHADER_READ_BIT);
  }
  if (!tinted_) {
    tinted_ = picture(gpu, SHEET, large, large, 1, 0, VK_IMAGE_USAGE_COLOR_ATTACHMENT_BIT), faced_ = picture(gpu, SHEET, large, large, 1, 0, VK_IMAGE_USAGE_COLOR_ATTACHMENT_BIT);
    ImageWish w;
    w.format = DEEP, w.width = w.height = large, w.usage = VK_IMAGE_USAGE_DEPTH_STENCIL_ATTACHMENT_BIT, w.aspect = VK_IMAGE_ASPECT_DEPTH_BIT, deep_ = gpu.image(w), paintInto_ = into(paintPass_, {tinted_.view, faced_.view, deep_.view}, large);
  }
  const Kind& k = *b.kind;
  // (what is in the ground is not to be seen)
  const float low = std::max(b.low, 0.0f), high = (b.high - low) / 2, middle = (b.high + low) / 2, tall = k.sort.size.empty() ? b.high : (float)k.sort.size[0][1];
  const bool tree = k.layer == NAMES[TREES];
  const auto open = [&](VkRenderPass pass, VkFramebuffer to, uint32_t n, uint32_t clears) {
    const VkClearValue none[3]{};
    VkRenderPassBeginInfo i{VK_STRUCTURE_TYPE_RENDER_PASS_BEGIN_INFO};
    i.renderPass = pass, i.framebuffer = to, i.renderArea = {{0, 0}, {n, n}}, i.clearValueCount = clears, i.pClearValues = none;
    const VkViewport v{0, 0, (float)n, (float)n, 0, 1};
    gpu.vk.CmdBeginRenderPass(cmd, &i, VK_SUBPASS_CONTENTS_INLINE), gpu.vk.CmdSetViewport(cmd, 0, 1, &v), gpu.vk.CmdSetScissor(cmd, 0, 1, &i.renderArea);
    bound_ = VK_NULL_HANDLE, boundSet_ = ~0u;
  };
  // (its shape may have been sent in this very frame)
  gpu.barrier(cmd, SENDS, VK_ACCESS_TRANSFER_WRITE_BIT, VK_PIPELINE_STAGE_VERTEX_INPUT_BIT, VK_ACCESS_VERTEX_ATTRIBUTE_READ_BIT | VK_ACCESS_INDEX_READ_BIT);
  const uint32_t own = set_, painting = own + (uint32_t)slots_.size();
  shaders::Things t{};
  t.uWays = (float)across_, sets_.say(painting, t), show(painting), set_ = painting;
  const VkBuffer from[2] = {corners_.buffer(0), corners_.buffer(1)};
  const VkDeviceSize zero[2] = {0, 0};
  open(paintPass_, paintInto_, large, 3), gpu.vk.CmdBindVertexBuffers(cmd, 0, 2, from, zero), gpu.vk.CmdBindIndexBuffer(cmd, index_.buffer(), 0, VK_INDEX_TYPE_UINT16);
  // (in the order they were made in: the second paint of a plant is its leaves, where it has two)
  for (size_t i = 0; i < b.parts.size(); i++) {
    const Part_& p = b.parts[i];
    shaders::Paint is = p.says;
    is.uTall[0] = b.wide, is.uTall[1] = high, is.uTall[2] = middle, is.uTall[3] = i ? 1.0f : 0.0f, is.uBole[0] = is.uBole[1] = 0;
    if (b.parts.size() == 1 && tree) is.uBole[0] = (float)k.sort.bole[0] * tall, is.uBole[1] = (float)k.sort.bole[1];
    const uint32_t said = paint(is);
    bind(cmd, pipes_, paint_[p.way == Way::leaf], said), gpu.vk.CmdDrawIndexed(cmd, p.count, across_ * across_, p.index, (int32_t)p.first, 0);
  }
  gpu.vk.CmdEndRenderPass(cmd);
  const uint32_t layer = (uint32_t)row * 2;
  const VkImageView top[2] = {gpu.view(sheets_, VK_IMAGE_VIEW_TYPE_2D, VK_IMAGE_ASPECT_COLOR_BIT, layer, 1, 0, 1), gpu.view(sheets_, VK_IMAGE_VIEW_TYPE_2D, VK_IMAGE_ASPECT_COLOR_BIT, layer + 1, 1, 0, 1)};
  const VkFramebuffer to = into(layPass_, {top[0], top[1]}, side);
  open(layPass_, to, side, 0), bind(cmd, pipes_, lay_, 0), gpu.vk.CmdDraw(cmd, 3, 1, 0, 0), gpu.vk.CmdEndRenderPass(cmd);
  set_ = own, boundSet_ = ~0u;
  gpu.later([g = &gpu, to, a = top[0], b = top[1]] { g->vk.DestroyFramebuffer(g->host.device, to, nullptr), g->vk.DestroyImageView(g->host.device, a, nullptr), g->vk.DestroyImageView(g->host.device, b, nullptr); });
  for (uint32_t l = 1; l < sheets_.levels; l++) {
    gpu.turn(cmd, sheets_.image, NEW, TAKES, LOOKS | SENDS, 0, SENDS, VK_ACCESS_TRANSFER_WRITE_BIT, VK_IMAGE_ASPECT_COLOR_BIT, l, 1, layer, 2);
    const auto size = [&](uint32_t q) { const int32_t n = (int32_t)std::max(1u, side >> q); return VkOffset3D{n, n, 1}; };
    const VkImageBlit c{{VK_IMAGE_ASPECT_COLOR_BIT, l - 1, layer, 2}, {{}, size(l - 1)}, {VK_IMAGE_ASPECT_COLOR_BIT, l, layer, 2}, {{}, size(l)}};
    gpu.vk.CmdBlitImage(cmd, sheets_.image, GIVES, sheets_.image, TAKES, 1, &c, VK_FILTER_LINEAR);
    gpu.turn(cmd, sheets_.image, TAKES, GIVES, SENDS, VK_ACCESS_TRANSFER_WRITE_BIT, SENDS, VK_ACCESS_TRANSFER_READ_BIT, VK_IMAGE_ASPECT_COLOR_BIT, l, 1, layer, 2);
  }
  gpu.turn(cmd, sheets_.image, GIVES, READ, SENDS, 0, LOOKS, VK_ACCESS_SHADER_READ_BIT, VK_IMAGE_ASPECT_COLOR_BIT, 0, sheets_.levels, layer, 2);

  // what its cards are told of it
  const auto tell = [&](size_t line, std::array<float, 4> v) { std::copy(v.begin(), v.end(), rowTold_.begin() + (ptrdiff_t)((line * shaders::KIND_ROOM + (size_t)row) * 4)); };
  tell(0, {b.wide, high, middle, tall}), tell(1, {(float)k.sort.near[2] * (1 - BAND), (float)k.sort.near[2], tree ? 1.0f : 0.25f, (float)k.sort.far});
  for (size_t i = 0; i < 2; i++) for (size_t j = 0; j < 5; j++) {
    std::array<float, 4> c{1, 1, 1, i < b.parts.size() ? 0.0f : 1.0f};
    if (i < b.parts.size()) {
      const shaders::Paint& p = b.parts[i].says;
      const bool turns = !b.parts[i].turns.empty(), there = turns && j < 4 && j < b.parts[i].turns.size() && b.parts[i].turns[j];
      for (size_t q = 0; q < 3; q++) c[q] = j == 4 ? p.uVaries[q] : there ? p.uTurns[j][q] / std::max(p.uTintOf[q], 0.01f) : 1;
      if (!i && j == 3) c[3] = (float)k.sort.bole[2];
    }
    tell(2 + i * 5 + j, c);
  }
}

// ---- a frame ------------------------------------------------------------------------------------------------------------
void ThingsView::prepare(VkCommandBuffer cmd, const Seeing& s) {
  drawn_ = {}, bound_ = VK_NULL_HANDLE, boundSet_ = ~0u;
  if (none()) return;
  if (!asked_) {
    if (const auto f = finishing(s.place, look)) finishing_ = *f;
    for (const Image* i : {&leaves_, &ways_}) gpu.turn(cmd, i->image, NEW, READ, VK_PIPELINE_STAGE_TOP_OF_PIPE_BIT, 0, LOOKS, VK_ACCESS_SHADER_READ_BIT);
    begin();
  }
  dt_ = (float)std::clamp(s.state->time - clock_, 1.0 / 120, 0.1), clock_ = s.state->time;
  season(s.now->light.year);
  if (begun_) things(), grass();
  set_ = stage.slot(), ripple_ = s.ripple, colors_ = s.colors, details_ = s.details, marks_ = s.marks;
  if (begun_) pictures(cmd);
  show(set_), say(s);
}
/** The pictures that shaders are shown by one of the sets. */
void ThingsView::show(uint32_t set) {
  namespace at = shaders::things_at;
  sets_.show(gpu, set, at::uRipple, round_, ripple_), sets_.show(gpu, set, at::uLeaves, edge_, leaves_.view), sets_.show(gpu, set, at::uLeafWays, edge_, ways_.view), sets_.show(gpu, set, at::uColors, fineSampler_, colors_), sets_.show(gpu, set, at::uDetails, fineSampler_, details_);
  sets_.show(gpu, set, at::uPictures, level_, sheets_ ? sheets_.view : leaves_.view), sets_.show(gpu, set, at::uTinted, level_, tinted_ ? tinted_.view : ripple_), sets_.show(gpu, set, at::uFaced, level_, faced_ ? faced_.view : ripple_);
  sets_.show(gpu, set, at::uMarks, marks_->points, marks_->list()), sets_.show(gpu, set, at::uPressed, marks_->smooth, marks_->masks());
}
/** Tells the shaders of the moment. */
void ThingsView::say(const Seeing& s) {
  const Told& t = s.now->told;
  shaders::Things o{};
  for (size_t i = 0; i < std::size(o.uTread) && i < trodden_.size(); i++) std::copy(trodden_[i].begin(), trodden_[i].end(), o.uTread[i]);
  o.uFarCrowd[0] = sight_.dark ? sight_.dark * 0.7f : -2, o.uFarCrowd[1] = sight_.dark ? sight_.dark : -1, o.uYear = (float)s.now->light.year, o.uTuftMost = (float)fine_.grass, o.uMarked = marks_->any() ? 1.0f : 0.0f, kit::put(o.uFrost, t.uFrost);
  kit::put(o.uFarShade, std::array{sight_.shaped, sight_.dark, 0.0f}), kit::put(o.uShadowTint, t.uShadowTint), kit::put(o.uMore, t.uMore), kit::put(o.uAbove, t.uAbove), kit::put(o.uBelow, t.uBelow), kit::put(o.uLine, t.uLine);
  if (const auto k = kind(s.place, "meadow", s.now->light.year); k && k->size() >= 19) kit::put(o.uTurned, std::array{(*k)[16], (*k)[17], (*k)[18]});
  o.uPoster = (float)t.uPoster, o.uExpose = (float)t.uExpose, o.uNet = s.net, o.uWays = (float)across_, o.uFarSoft[0] = stage.quality().samples > 1 ? 1.0f : 0.0f;
  std::memcpy(o.uKindRow, rowTold_.data(), sizeof o.uKindRow), sets_.say(stage.slot(), o);
  Slot& l = slots_[stage.slot()];
  if (l.version == version_ || lists_.empty()) return;
  if (l.room < lists_.size()) gpu.dropLater(l.lists), l.room = lists_.size() * 3 / 2 + 256, l.lists = gpu.buffer(l.room * sizeof(Laid), VK_BUFFER_USAGE_VERTEX_BUFFER_BIT, Where::sent);
  std::memcpy(l.lists.memory.at, lists_.data(), lists_.size() * sizeof(Laid)), l.version = version_;
}
void ThingsView::bind(VkCommandBuffer cmd, VkPipelineLayout layout, VkPipeline by, uint32_t paint) {
  if (by != bound_) bound_ = by, gpu.vk.CmdBindPipeline(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, by);
  if (paint == boundSet_ || paints_.empty()) return;
  const uint32_t at = paint % PAINTS * SAID;
  const VkDescriptorSet sets[3] = {stage.set(), sets_.sets[set_], paints_[paint / PAINTS].set};
  if (boundSet_ == ~0u) gpu.vk.CmdBindDescriptorSets(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, layout, 0, 3, sets, 1, &at);
  else gpu.vk.CmdBindDescriptorSets(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, layout, 2, 1, &sets[2], 1, &at);
  boundSet_ = paint;
}
/** Says which lamps reach a box, and whether any does. */
void ThingsView::lamps(VkCommandBuffer cmd, V3 mid, V3 half, bool& lit) {
  uint32_t on[2]{};
  const auto& all = stage.lamps();
  for (size_t k = 0; k < all.size() && k < 64; k++) {
    const V3 d{std::max(std::fabs(all[k].at.x - mid.x) - half.x, 0.0f), std::max(std::fabs(all[k].at.y - mid.y) - half.y, 0.0f), std::max(std::fabs(all[k].at.z - mid.z) - half.z, 0.0f)};
    if (dot(d, d) < all[k].reach * all[k].reach) on[k >> 5] |= 1u << (k & 31);
  }
  lit = on[0] | on[1], gpu.vk.CmdPushConstants(cmd, pipes_, VK_SHADER_STAGE_FRAGMENT_BIT, 0, sizeof on, on);
}
void ThingsView::one(VkCommandBuffer cmd, const Part_& p, uint32_t from, uint32_t n) {
  gpu.vk.CmdDrawIndexed(cmd, p.count, n, p.index, (int32_t)p.first, from), drawn_.draws++, drawn_.triangles += (uint64_t)p.count / 3 * n;
}
void ThingsView::shapes(VkCommandBuffer cmd, int lod) {
  const Slot& l = slots_[stage.slot()];
  if (lists_.empty() || !l.lists) return;
  const VkBuffer from[3] = {corners_.buffer(0), corners_.buffer(1), l.lists.buffer};
  const VkDeviceSize zero[3] = {0, 0, 0};
  gpu.vk.CmdBindVertexBuffers(cmd, 0, 3, from, zero), gpu.vk.CmdBindIndexBuffer(cmd, index_.buffer(), 0, VK_INDEX_TYPE_UINT16);
  // what is solid first, whole and in part, and then leaves: cut out all of them, and then lit where they are seen
  enum { SOLID, CUT, LIT };
  for (const int turn : {SOLID, CUT, LIT}) for (const auto& b : batches_) if (b->lod == lod && b->n[0] + b->n[1]) {
    bool lit = false, told = false;
    for (const Part_& p : b->parts) if ((p.way == Way::leaf) == (turn != SOLID) && p.leaves.any) {
      if (turn == CUT) { bind(cmd, pipes_, by_->leafCut, p.paint), one(cmd, p, b->at[0], b->n[0] + b->n[1]); continue; }
      if (!told) lamps(cmd, (b->least + b->most) * 0.5f, (b->most - b->least) * 0.5f, lit), told = true;
      const bool rock = p.way == Way::rock;
      const VkPipeline holed = rock ? p.odd == Odd::ice ? by_->oddRock : by_->rockHoled : p.odd != Odd::none ? by_->odd[(int)p.odd - 1] : by_->holed[p.laid];
      if (turn == LIT) { bind(cmd, pipes_, by_->leaf[lit], p.paint), one(cmd, p, b->at[0], b->n[0] + b->n[1]); continue; }
      if (p.odd != Odd::none || !p.leaves.all) { bind(cmd, pipes_, holed, p.paint), one(cmd, p, b->at[0], b->n[0] + b->n[1]); continue; }
      if (b->n[0]) bind(cmd, pipes_, rock ? by_->rock[lit] : p.both && !p.laid ? by_->open[lit] : by_->bark[p.laid][lit], p.paint), one(cmd, p, b->at[0], b->n[0]);
      if (b->n[1]) bind(cmd, pipes_, holed, p.paint), one(cmd, p, b->at[1], b->n[1]);
    }
  }
}
void ThingsView::tufts(VkCommandBuffer cmd, int lod) {
  if (blades_[lod].empty()) return;
  const VkBuffer from[3] = {corners_.buffer(0), corners_.buffer(1), tufts_.buffer()};
  const VkDeviceSize zero[3] = {0, 0, 0};
  gpu.vk.CmdBindVertexBuffers(cmd, 0, 3, from, zero), gpu.vk.CmdBindIndexBuffer(cmd, index_.buffer(), 0, VK_INDEX_TYPE_UINT16);
  // (all of a shape one after another, and in that the nearest first)
  std::stable_sort(blades_[lod].begin(), blades_[lod].end(), [](const Blades& a, const Blades& b) { return a.batch != b.batch ? a.batch->parts[0].paint < b.batch->parts[0].paint : a.whole > b.whole; });
  for (const Blades& s : blades_[lod]) {
    bool lit = false, told = false;
    for (const Part_& p : s.batch->parts) if (p.leaves.any) {
      if (!told) lamps(cmd, s.mid, {s.round, s.round, s.round}, lit), told = true;
      const VkPipeline by = p.way == Way::leaf ? by_->tuftLeaf[lit] : p.odd == Odd::glow ? by_->tuftGlow : s.whole && p.leaves.all ? by_->tuft[lit] : by_->tuftHoled;
      bind(cmd, pipes_, by, p.paint), one(cmd, p, s.from, s.n);
    }
  }
}
void ThingsView::draw(VkCommandBuffer cmd, Part part) {
  bound_ = VK_NULL_HANDLE, boundSet_ = ~0u;
  if (part == Part::near) { for (int l = 0; l < 2; l++) shapes(cmd, l), tufts(cmd, l); return; }
  if (part == Part::far) { tufts(cmd, 2), shapes(cmd, 2); return; }
  if (seen_.empty() || !sheets_ || paints_.empty()) return;
  // (a leaf's paint does for all of them: their colours stand in the table of kinds)
  uint32_t by = ~0u;
  for (const auto& b : batches_) for (const Part_& p : b->parts) if (by == ~0u && b->lod == 2 && b->kind->row >= 0 && (p.says.uOwn[1] > 0.5f)) by = p.paint;
  if (by == ~0u) return;
  const VkBuffer from = fars_.buffer();
  const VkDeviceSize zero = 0;
  gpu.vk.CmdBindVertexBuffers(cmd, 0, 1, &from, &zero);
  const V3 e = stage.eye;
  const float wide = SIDE * PLOT;
  std::vector<std::pair<float, const Block*>> all;
  for (const Block* b : seen_) {
    const V3 mid{(b->bx + 0.5f) * wide, (b->low + b->high) / 2, (b->bz + 0.5f) * wide}, half{wide / 2 + 12, (b->high - b->low) / 2 + 4, wide / 2 + 12};
    if (!stage.seen.box(mid, {half.x, 0, 0}, {0, half.y, 0}, {0, 0, half.z})) continue;
    all.push_back({std::hypot(std::max(0.0f, std::fabs(e.x - mid.x) - wide / 2), std::max(0.0f, std::fabs(e.z - mid.z) - wide / 2)), b});
  }
  std::sort(all.begin(), all.end(), [](const auto& a, const auto& b) { return a.first != b.first ? a.first < b.first : std::array{a.second->layer, a.second->bx, a.second->bz} < std::array{b.second->layer, b.second->bx, b.second->bz}; });
  for (const auto& [near, b] : all) {
    const double reach = lastOf(b->layer);
    size_t q = 0;
    while (q < LOTS.size() && (q ? LOTS[q - 1] : 1) * reach > near) q++;
    if (!q || !b->ends[q - 1]) continue;
    bind(cmd, pipes_, by_->picture, by), gpu.vk.CmdDraw(cmd, 6, b->ends[q - 1], 0, b->at), drawn_.draws++, drawn_.triangles += (uint64_t)b->ends[q - 1] * 2;
  }
}
void ThingsView::shade(VkCommandBuffer cmd, int k) {
  const Slot& l = slots_[stage.slot()];
  if (paints_.empty() || sight_.high <= 0) return;
  bound_ = VK_NULL_HANDLE, boundSet_ = ~0u;
  const VkDeviceSize zero[3] = {0, 0, 0};
  gpu.vk.CmdPushConstants(cmd, shades_, VK_SHADER_STAGE_VERTEX_BIT, 0, 4, &k);
  bool biased = false;
  // (dynamic state is said again after a pipeline that has none of it, and once is enough here)
  const auto with = [&](VkPipeline by, uint32_t paint) { bind(cmd, shades_, by, paint); if (!biased) biased = true, gpu.vk.CmdSetDepthBias(cmd, -1.5f, 0, -1.75f); };
  if (const int list = k ? 3 : 2; !lists_.empty() && l.lists) {
    const VkBuffer from[3] = {corners_.buffer(0), corners_.buffer(1), l.lists.buffer};
    gpu.vk.CmdBindVertexBuffers(cmd, 0, 3, from, zero), gpu.vk.CmdBindIndexBuffer(cmd, index_.buffer(), 0, VK_INDEX_TYPE_UINT16);
    for (const bool leaves : {false, true}) for (const auto& b : batches_) if (b->n[list]) for (const Part_& p : b->parts) if ((p.way == Way::leaf) == leaves && p.leaves.any && p.odd != Odd::glow) {
      const bool plant = b->kind->sort.pictured;
      with(leaves ? shadeLeaf_ : plant || !p.leaves.all ? shadeHoled_ : shadeSolid_, p.paint), one(cmd, p, b->at[list], b->n[list]);
    }
  }
  if (seen_.empty() || !sheets_) return;
  const VkBuffer from = fars_.buffer();
  gpu.vk.CmdBindVertexBuffers(cmd, 0, 1, &from, zero);
  const float wide = SIDE * PLOT, reach = std::min(stage.shade(k).reach, sight_.dark);
  for (const Block* b : seen_) {
    const V3 mid{(b->bx + 0.5f) * wide, (b->low + b->high) / 2, (b->bz + 0.5f) * wide};
    const float near = std::hypot(std::max(0.0f, std::fabs(stage.eye.x - mid.x) - wide / 2), std::max(0.0f, std::fabs(stage.eye.z - mid.z) - wide / 2));
    if (near > reach || !stage.shade(k).seen.box(mid, {wide / 2 + 12, 0, 0}, {0, (b->high - b->low) / 2 + 4, 0}, {0, 0, wide / 2 + 12})) continue;
    with(shadePicture_, 0), gpu.vk.CmdDraw(cmd, 6, b->n, 0, b->at), drawn_.draws++, drawn_.triangles += (uint64_t)b->n * 2;
  }
}
uint32_t ThingsView::coming() const {
  if (none()) return 0;
  if (!begun_) return 1;
  size_t n = shapes_ + (fading_ ? 1 : 0) + (stirred_ ? 1 : 0);
  for (const auto& p : beds_) n += p.asked.size() + p.missing.size() + p.stale.size();
  for (const auto& p : squares_) n += p.asked.size() + p.missing.size() + p.stale.size();
  for (const auto& [k, b] : blocks_) n += b.anew;
  for (bool d : rowDone_) n += !d;
  return (uint32_t)n;
}
uint64_t ThingsView::meshes() const { return corners_.used() + index_.used() + tufts_.used() + fars_.used() + lists_.size() * sizeof(Laid) * slots_.size(); }
uint64_t ThingsView::pictures() const { return (uint64_t)leaves_.layers * leaves_.width * leaves_.width * 32 / 3 + (sheets_ ? (uint64_t)sheets_.layers * sheets_.width * sheets_.width * 16 / 3 : 0); }

}  // namespace flexenv
