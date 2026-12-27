#include "flexenv_sky.h"
#include <cmath>
#include <cstddef>

namespace flexenv {
using namespace flex;
using namespace kit;
namespace {
constexpr uint32_t DOME = 72 * 43 * 6;
/** So many strips a sky is painted in; so many kilometres clouds and eye may have gone since, or it is another sky; and kilometres to a map of clouds (`src/paint/clouds.ts`). */
constexpr int STRIPS = 32;
constexpr double FAR_OFF = 0.6, TILE = 9;
constexpr uint32_t BLOCK = 64, HIGH = 384;
struct Size { uint32_t wide, high; int slices; };
/** Steps up through the northern lights (`foldsOf` in src/three/sky.ts). */
int foldsOf(int texture) { return texture <= 128 ? 8 : texture <= 256 ? 12 : 18; }
/** The size of the painted sky and the steps through it (`pictureOf` in src/three/clouds.ts). */
Size sizeOf(int texture) { return texture <= 128 ? Size{1024, 192, 22} : texture <= 256 ? Size{2048, 320, 32} : Size{1536, 256, 28}; }
bool apart(const std::vector<double>& a, const std::vector<double>& b, double by) {
  for (size_t i = 0; i < a.size() && i < b.size(); i++) if (std::fabs(a[i] - b[i]) > by * (1 + std::fabs(a[i]))) return true;
  return a.size() != b.size();
}
}  // namespace

SkyView::SkyView(Gpu& g, Stage& s, int steps, bool alone) : gpu(g), stage(s), only_(alone), asked_(steps), strip_(STRIPS) {
  const uint32_t slots = std::max(1u, gpu.host.slots);
  sets_.make(gpu, slots, sizeof(shaders::Sky), 6), pipes_ = gpu.pipes({stage.layout, sets_.layout}), strips_ = passOf(gpu, true), whole_ = passOf(gpu, false);
  round_ = gpu.sampler(VK_FILTER_LINEAR, VK_SAMPLER_ADDRESS_MODE_REPEAT, std::min((float)stage.quality().aniso, 4.0f)), edge_ = gpu.sampler(VK_FILTER_LINEAR, VK_SAMPLER_ADDRESS_MODE_CLAMP_TO_EDGE);
  // (the painted sky goes on round it, and ends overhead)
  VkSamplerCreateInfo i{VK_STRUCTURE_TYPE_SAMPLER_CREATE_INFO};
  i.magFilter = i.minFilter = VK_FILTER_LINEAR, i.mipmapMode = VK_SAMPLER_MIPMAP_MODE_NEAREST, i.addressModeU = VK_SAMPLER_ADDRESS_MODE_REPEAT, i.addressModeV = i.addressModeW = VK_SAMPLER_ADDRESS_MODE_CLAMP_TO_EDGE;
  check(gpu.vk.CreateSampler(gpu.host.device, &i, nullptr, &turning_), "a sampler");
  const Size z = sizeOf(stage.quality().texture);
  slices_ = z.slices;
  for (Sheet& s_ : sheets_) (Painted&)s_ = painted(gpu, strips_, z.wide, z.high, false);
  if (only_) return;
  mirror_ = painted(gpu, whole_, 512, 128, true);
  dome_ = gpu.buffer(DOME * 2, VK_BUFFER_USAGE_INDEX_BUFFER_BIT | VK_BUFFER_USAGE_TRANSFER_DST_BIT);
}
SkyView::~SkyView() {
  dropPipes(), sets_.drop(gpu);
  for (Sheet& s : sheets_) dropLater(gpu, s);
  dropLater(gpu, mirror_), dropLater(gpu, view_), gpu.dropLater(veil_), gpu.dropLater(dome_), gpu.dropLater(field_);
  gpu.later([g = &gpu, samplers = std::array{round_, turning_, edge_}, passes = std::array{strips_, whole_}, p = pipes_, b = block_] {
    const VkDevice d = g->host.device;
    for (auto x : samplers) g->vk.DestroySampler(d, x, nullptr);
    for (auto x : passes) g->vk.DestroyRenderPass(d, x, nullptr);
    g->vk.DestroyPipelineLayout(d, p, nullptr), g->vk.DestroyImageView(d, b.view, nullptr), g->vk.DestroyImage(d, b.image, nullptr), g->vk.FreeMemory(d, b.memory, nullptr);
  });
}

void SkyView::wish(Wishes& wish, const Target& to) {
  const Quality& q = stage.quality();
  // (as `clouds` of the qualities in src/three/types.ts)
  steps_ = asked_ >= 0 ? asked_ : q.texture >= 1024 ? 48 : q.texture >= 512 ? 24 : 0;
  if (only_) return wishPainter(wish);
  Says says;
  says(1, to.straight), says(25, foldsOf(q.texture));
  Pipe p;
  p.layout = pipes_, p.pass = to.pass, p.subpass = to.subpass, p.samples = to.samples, p.writes = false, p.cull = VK_CULL_MODE_NONE;
  const auto of = [&](const uint32_t* plain, size_t bytes, const uint32_t* ink, size_t more) { return to.ink ? wish.shader(ink, more) : wish.shader(plain, bytes); };
#define EITHER(name) of(SPV(shaders::name##_frag), SPV(shaders::name##_ink_frag))
  p.blends.assign(to.ink ? 2 : 1, Pipe::solid()), p.vertex = wish.shader(SPV(shaders::dome_vert));
  p.fragment = EITHER(day), wish(p, says, day_), p.fragment = EITHER(night), wish(p, says, night_);
  // (what lies over it leaves the second picture as it is: nothing is laid over that, by the same rule)
  p.blends.assign(to.ink ? 2 : 1, Pipe::over()), p.vertex = wish.shader(SPV(shaders::layer_vert)), p.fragment = q.finish ? EITHER(beams) : EITHER(layer), wish(p, says, layer_);
  p.topology = VK_PRIMITIVE_TOPOLOGY_TRIANGLE_STRIP;
  const auto four = VK_FORMAT_R32G32B32A32_SFLOAT;
  p.runs = {{0, sizeof(Row), VK_VERTEX_INPUT_RATE_INSTANCE}}, p.inputs = {{0, 0, four, offsetof(Row, at)}, {1, 0, four, offsetof(Row, right)}, {2, 0, four, offsetof(Row, up)}, {3, 0, four, offsetof(Row, tint)}, {4, 0, four, offsetof(Row, lamp)}};
  p.vertex = wish.shader(SPV(shaders::body_vert));
  p.fragment = EITHER(sun), wish(p, says, bodies_[0]), p.fragment = EITHER(moon), wish(p, says, bodies_[1]), p.fragment = EITHER(planet), wish(p, says, bodies_[2]), p.fragment = EITHER(ringed), wish(p, says, bodies_[3]);
  // (a star is light added to the sky)
  auto adds = Pipe::over();
  adds.dstColorBlendFactor = adds.dstAlphaBlendFactor = VK_BLEND_FACTOR_ONE;
  p.blends.assign(to.ink ? 2 : 1, adds), p.runs = {{0, 24, VK_VERTEX_INPUT_RATE_INSTANCE}}, p.inputs = {{0, 0, VK_FORMAT_R32G32B32_SFLOAT, 0}, {1, 0, VK_FORMAT_R32G32B32_SFLOAT, 12}};
  p.vertex = wish.shader(SPV(shaders::stars_vert)), p.fragment = EITHER(stars), wish(p, says, stars_);
#undef EITHER
  Pipe w;
  w.layout = pipes_, w.cull = VK_CULL_MODE_NONE, w.depth = false, w.blends.assign(1, Pipe::solid()), w.vertex = wish.shader(SPV(shaders::whole_vert));
  w.pass = whole_, w.fragment = wish.shader(SPV(shaders::mirror_frag)), wish(w, says, mirrors_);
  wishPainter(wish), w.pass = strips_;
  if (steps_ > 0) w.fragment = wish.shader(SPV(shaders::own_frag)), wish(w, Says()(24, steps_), own_);
}
void SkyView::wishPainter(Wishes& wish) {
  Pipe w;
  w.layout = pipes_, w.cull = VK_CULL_MODE_NONE, w.depth = false, w.blends.assign(1, Pipe::solid()), w.vertex = wish.shader(SPV(shaders::whole_vert));
  w.pass = strips_, w.fragment = wish.shader(SPV(shaders::painted_frag)), wish(w, Says()(24, slices_), painter_);
}
void SkyView::dropPipes() {
  gpu.later([g = &gpu, ps = std::array{day_, night_, stars_, bodies_[0], bodies_[1], bodies_[2], bodies_[3], layer_, painter_, own_, mirrors_}] { for (auto p : ps) g->vk.DestroyPipeline(g->host.device, p, nullptr); });
  day_ = night_ = stars_ = layer_ = painter_ = own_ = mirrors_ = VK_NULL_HANDLE;
  for (auto& b : bodies_) b = VK_NULL_HANDLE;
}

void SkyView::take(VkCommandBuffer cmd, const SkyPictures& p) {
  const auto pairs = VK_FORMAT_R8G8_UNORM;
  // (all its levels: each point is the mean of four)
  std::vector<uint8_t> high = p.high;
  for (size_t from = 0, side = HIGH; side > 1; side >>= 1) {
    const size_t n = side / 2, to = high.size();
    high.resize(to + n * n * 2);
    for (size_t y = 0; y < n; y++) for (size_t x = 0; x < n; x++) for (size_t c = 0; c < 2; c++) {
      const uint8_t *a = &high[from + (y * 2 * side + x * 2) * 2 + c], *b = a + side * 2;
      high[to + (y * n + x) * 2 + c] = (uint8_t)((a[0] + a[2] + b[0] + b[2] + 2) >> 2);
    }
    from = to;
  }
  veil_ = picture(gpu, pairs, HIGH, HIGH, levelsOf(HIGH)), send(gpu, cmd, veil_, high.data(), high.size(), 2, NEW);

  VkImageCreateInfo i{VK_STRUCTURE_TYPE_IMAGE_CREATE_INFO};
  i.imageType = VK_IMAGE_TYPE_3D, i.format = pairs, i.extent = {BLOCK, BLOCK, BLOCK}, i.mipLevels = i.arrayLayers = 1, i.samples = VK_SAMPLE_COUNT_1_BIT, i.usage = VK_IMAGE_USAGE_SAMPLED_BIT | VK_IMAGE_USAGE_TRANSFER_DST_BIT;
  check(gpu.vk.CreateImage(gpu.host.device, &i, nullptr, &block_.image), "a picture with depth");
  VkMemoryRequirements r;
  gpu.vk.GetImageMemoryRequirements(gpu.host.device, block_.image, &r);
  VkPhysicalDeviceMemoryProperties has;
  gpu.vk.GetPhysicalDeviceMemoryProperties(gpu.host.card, &has);
  VkMemoryAllocateInfo a{VK_STRUCTURE_TYPE_MEMORY_ALLOCATE_INFO};
  a.allocationSize = r.size, a.memoryTypeIndex = ~0u;
  for (uint32_t k = has.memoryTypeCount; k-- > 0;) if (r.memoryTypeBits >> k & 1 && (a.memoryTypeIndex == ~0u || has.memoryTypes[k].propertyFlags & VK_MEMORY_PROPERTY_DEVICE_LOCAL_BIT) && !(has.memoryTypes[k].propertyFlags & VK_MEMORY_PROPERTY_LAZILY_ALLOCATED_BIT)) a.memoryTypeIndex = k;
  check(gpu.vk.AllocateMemory(gpu.host.device, &a, nullptr, &block_.memory), "memory of the card"), check(gpu.vk.BindImageMemory(gpu.host.device, block_.image, block_.memory, 0), "memory for a picture");
  VkImageViewCreateInfo v{VK_STRUCTURE_TYPE_IMAGE_VIEW_CREATE_INFO};
  v.image = block_.image, v.viewType = VK_IMAGE_VIEW_TYPE_3D, v.format = pairs, v.subresourceRange = {VK_IMAGE_ASPECT_COLOR_BIT, 0, 1, 0, 1};
  check(gpu.vk.CreateImageView(gpu.host.device, &v, nullptr, &block_.view), "a view of a picture");
  const Gpu::Sent s = gpu.sent(p.block.data(), p.block.size());
  const VkBufferImageCopy c{s.offset, 0, 0, {VK_IMAGE_ASPECT_COLOR_BIT, 0, 0, 1}, {}, {BLOCK, BLOCK, BLOCK}};
  gpu.turn(cmd, block_.image, NEW, TAKES, VK_PIPELINE_STAGE_TOP_OF_PIPE_BIT, 0, SENDS, VK_ACCESS_TRANSFER_WRITE_BIT), gpu.vk.CmdCopyBufferToImage(cmd, s.buffer, block_.image, TAKES, 1, &c), gpu.turn(cmd, block_.image, TAKES, READ, SENDS, VK_ACCESS_TRANSFER_WRITE_BIT, LOOKS, VK_ACCESS_SHADER_READ_BIT);

  field_ = gpu.buffer(p.stars.size() * 4, VK_BUFFER_USAGE_VERTEX_BUFFER_BIT | VK_BUFFER_USAGE_TRANSFER_DST_BIT), many_ = (uint32_t)(p.stars.size() / 6);
  gpu.put(cmd, field_.buffer, 0, p.stars.data(), p.stars.size() * 4);
}

/** Kilometres that clouds have gone against the eye since a sheet was painted. (A hundred maps on, everything is where it was.) */
std::array<double, 2> SkyView::gone(const Sheet& s, const std::array<double, 2>& drift) const {
  const auto maps = [](double v) { return v - std::round(v / 100) * 100; };
  return {(stage.eye.x - s.eye.x) / 1000 - maps(drift[0] - s.drift[0]) * TILE, (stage.eye.z - s.eye.z) / 1000 - maps(drift[1] - s.drift[1]) * TILE};
}

void SkyView::prepare(VkCommandBuffer cmd, const State& state, const Moment& now, VkImageView none, VkImageView clouds, bool changed) {
  const Told& t = now.told;
  const Frame& f = stage.frame;
  const uint32_t slot = stage.slot();
  if (fresh_) {
    fresh_ = false;
    std::vector<uint16_t> o;
    for (int j = 0; j < 43; j++) for (int i = 0; i < 72; i++) { const uint16_t a = (uint16_t)(j * 73 + i), b = (uint16_t)(a + 73); for (int c : {(int)a, a + 1, (int)b, (int)b, a + 1, b + 1}) o.push_back((uint16_t)c); }
    if (!only_) gpu.put(cmd, dome_.buffer, 0, o.data(), o.size() * 2);
    for (Sheet& s : sheets_) gpu.turn(cmd, s.image.image, NEW, READ, VK_PIPELINE_STAGE_TOP_OF_PIPE_BIT, 0, LOOKS, VK_ACCESS_SHADER_READ_BIT);
  }
  const std::array<double, 2> drift = now.light.drift;
  cloudy_ = clouds && block_.view && t.uCloud.size() == 4 && t.uCloud[0] < 1.5;

  // another sky: at once after a jump of the hour, the weather, the clock or the eye, and where the clock stands; while a day goes by in a minute the strips do it, some of them to a frame
  const Sheet* onto = nullptr;
  int from = 0, to = 0;
  float mix = 1;
  if (cloudy_) {
    const auto far = gone(sheet(1), drift);
    const bool back = state.time < clock_, goes = state.time - clock_ > 0.004 || back, jumped = last_.empty() || before_.empty() || apart(before_, t.mood, 0.05) || back || std::hypot(far[0], far[1]) > FAR_OFF;
    const bool all = jumped || (!goes && apart(last_, t.mood, 0.03));
    before_ = t.mood;
    if (all || goes) {
      if (all || strip_ == STRIPS) strip_ = 0, sheet(2).drift = drift, sheet(2).eye = stage.eye;
      onto = &sheet(2), from = strip_, to = strip_ = std::min(STRIPS, from + (all ? STRIPS : apart(last_, t.mood, 0.05) ? 6 : 1)), clock_ = state.time;
      if (strip_ == STRIPS) turn_++, alone_ = all, last_ = t.mood;
      changed |= all;
    }
    // (while a new one is painted, the last comes up out of the one before it)
    mix = alone_ ? 1 : (float)(strip_ % STRIPS) / STRIPS;
  }
  const Sheet &was = sheet(alone_ ? 1 : 0), &is = sheet(1);
  shows_ = {was.image.view, is.image.view, gone(was, drift), gone(is, drift), mix, cloudy_};
  const bool own = cloudy_ && own_ && f.projection.m[15] == 0, mirrors = !only_ && (changed || !mirror_.there || std::fabs(state.time - mirrored_) >= 1.5);

  shaders::Sky u{};
  put(u.uZenith, t.uZenith), put(u.uHorizon, t.uHorizon), put(u.uGlow, t.uGlow), put(u.uSkyRay, t.uSkyRay), put(u.uSkyMie, t.uSkyMie), put(u.uSkyLost, t.uSkyLost), put(u.uSkyNight, t.uSkyNight), put(u.uSkyEdge, t.uSkyEdge), put(u.uOwnDay, t.uOwnDay), put(u.uOwnEdge, t.uOwnEdge), put(u.uOwnDusk, t.uOwnDusk), put(u.uSkyMore, t.uSkyMore);
  rows(u.uTo, t.uTo), rows(u.uLight, t.uLight), rows(u.uTurning, t.uTurn), rows(u.uHidden, t.uHidden), put(u.uNight, t.uNight), put(u.uCloud, t.uCloud), put(u.uCloudLit, t.uCloudLit), put(u.uCloudShade, t.uCloudShade), put(u.uCloudHigh, t.uCloudHigh), put(u.uHigh, t.uHigh), put(u.uGrade, t.uGrade), put(u.uFrom, now.light.sunTo);
  u.uSkyMost = (float)t.uSkyMost, u.uExpose = (float)t.uExpose, u.uClear = cloudy_ ? 0.0f : 1.0f, u.uPaintedMix = mix, u.uPixel = 2 * 3.14159265f / (float)is.image.width;
  put(u.uCloudDrift, drift), put(u.uPaintedAt[0], gone(was, drift)), put(u.uPaintedAt[1], gone(is, drift));
  if (onto) put(u.uPaintDrift, onto->drift), put(u.uPaintEye, std::array{onto->eye.x, onto->eye.y, onto->eye.z});
  // (what the eye has right, over and before it, as wide and as high as it sees at one metre; and a picture's first row is its uppermost here)
  const float *e = f.view.m, wide = 1 / std::fabs(f.projection.m[0]), tall = 1 / std::fabs(f.projection.m[5]);
  const uint32_t w = std::max(1u, (uint32_t)std::ceil(f.width / 2)), h = std::max(1u, (uint32_t)std::ceil(f.height / 2));
  put(u.uAcross, std::array{e[0] * wide, e[4] * wide, e[8] * wide}), put(u.uUpward, std::array{-e[1] * tall, -e[5] * tall, -e[9] * tall}), put(u.uAhead, std::array{-e[2], -e[6], -e[10]}), put(u.uViewSize, std::array{f.width, f.height, own ? 1.0f : 0.0f}), u.uOwnPixel = 2 * tall / (float)h;
  if (own && (view_.image.width != w || view_.image.height != h)) {
    if (view_.image) dropLater(gpu, view_);
    view_ = painted(gpu, strips_, w, h, false), gpu.turn(cmd, view_.image.image, NEW, READ, VK_PIPELINE_STAGE_TOP_OF_PIPE_BIT, 0, LOOKS, VK_ACCESS_SHADER_READ_BIT), seen_.clear();
  }
  using namespace shaders;
  sets_.say(slot, u);
  sets_.show(gpu, slot, sky_at::uCloudMap, round_, clouds ? clouds : none), sets_.show(gpu, slot, sky_at::uCloudBlock, round_, block_.view ? block_.view : none), sets_.show(gpu, slot, sky_at::uCloudVeil, round_, veil_ ? veil_.view : none);
  sets_.show(gpu, slot, sky_at::uPaintedWas, turning_, cloudy_ ? was.image.view : none), sets_.show(gpu, slot, sky_at::uPaintedNow, turning_, cloudy_ ? is.image.view : none), sets_.show(gpu, slot, sky_at::uView, edge_, own ? view_.image.view : none);

  const std::array<VkDescriptorSet, 2> sets{stage.set(), sets_.sets[slot]};
  if (onto) { const uint32_t each = onto->image.width / STRIPS; paint(gpu, cmd, strips_, *onto, painter_, pipes_, sets, (uint32_t)from * each, (uint32_t)to * each); }
  if (own) {
    // (nothing moves while the eye and the clock stand still)
    std::vector<double> key{state.time, drift[0], drift[1], f.projection.m[0], f.projection.m[5]};
    key.insert(key.end(), e, e + 16), key.insert(key.end(), t.mood.begin(), t.mood.end());
    if (key != seen_) seen_ = std::move(key), paint(gpu, cmd, strips_, view_, own_, pipes_, sets);
  }
  // (haze and hour go on while nothing has changed by enough: now and then all the same)
  if (mirrors) mirrored_ = state.time, paint(gpu, cmd, whole_, mirror_, mirrors_, pipes_, sets), lessen(gpu, cmd, mirror_);

  if (only_) return;
  dark_ = t.uNight.size() == 4 && (t.uNight[0] > 0.01 || t.uNight[1] > 0), starry_ = many_ && t.uNight.size() == 4 && t.uNight[0] > 0.01;
  shown_.clear();
  for (const Told::Body& b : t.bodies) if (b.seen) {
    const int kind = b.kind == "sun" ? 0 : b.kind == "moon" ? 1 : b.rings ? 3 : 2;
    const auto row = [](const Vec3& v, double w_) { return std::array<double, 4>{v[0], v[1], v[2], w_}; };
    Row r;
    put(r.at, row(b.to, b.size)), put(r.right, row(b.right, kind == 0 ? 22 : kind == 3 ? 2.6 : 1.1)), put(r.up, row(b.up, 0)), put(r.tint, row(b.color, b.bright)), put(r.lamp, row(b.lamp, 0)), shown_.push_back({kind, r});
  }
}

std::array<uint32_t, 2> SkyView::draw(VkCommandBuffer cmd) {
  const auto& vk = gpu.vk;
  const std::array<VkDescriptorSet, 2> sets{stage.set(), sets_.sets[stage.slot()]};
  const VkDeviceSize zero = 0;
  std::array<uint32_t, 2> told{1, DOME / 3};
  const auto by = [&](VkPipeline p) { vk.CmdBindPipeline(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, p); };
  vk.CmdBindDescriptorSets(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, pipes_, 0, 2, sets.data(), 0, nullptr), vk.CmdBindIndexBuffer(cmd, dome_.buffer, 0, VK_INDEX_TYPE_UINT16);
  by(dark_ ? night_ : day_), vk.CmdDrawIndexed(cmd, DOME, 1, 0, 0, 0);
  if (starry_) by(stars_), vk.CmdBindVertexBuffers(cmd, 0, 1, &field_.buffer, &zero), vk.CmdDraw(cmd, 4, many_, 0, 0), told[0]++, told[1] += many_ * 2;
  if (!shown_.empty()) {
    std::vector<Row> rows_;
    for (const auto& [kind, r] : shown_) rows_.push_back(r);
    const Gpu::Sent s = gpu.sent(rows_.data(), rows_.size());
    vk.CmdBindVertexBuffers(cmd, 0, 1, &s.buffer, &s.offset);
    for (uint32_t i = 0; i < shown_.size(); i++) by(bodies_[shown_[i].first]), vk.CmdDraw(cmd, 4, 1, 0, i), told[0]++, told[1] += 2;
  }
  if (cloudy_) by(layer_), vk.CmdDrawIndexed(cmd, DOME, 1, 0, 0, 0), told[0]++, told[1] += DOME / 3;
  return told;
}

}  // namespace flexenv
