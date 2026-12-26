#include "flexenv_fall.h"
#include <cmath>

namespace flexenv {
using namespace flex;
using namespace kit;
namespace {
constexpr VkFormat FOUR = VK_FORMAT_R32G32B32A32_SFLOAT;
/** Points along a side of the map of the ground, and metres between two; and so many points on the eye is in the middle of another. */
constexpr uint32_t PATCH = 64;
constexpr double CELL = 0.8, STEP = 8;
}  // namespace

FallView::FallView(Gpu& g, Stage& s, const std::string& look, std::function<void(double, ThingsView::Make)> ask) : gpu(g), stage(s), look_(look), ask_(std::move(ask)) {
  sets_.make(gpu, std::max(1u, gpu.host.slots) * 3, sizeof(shaders::Fall), 2), pipes_ = gpu.pipes({stage.layout, sets_.layout});
  round_ = gpu.sampler(VK_FILTER_LINEAR, VK_SAMPLER_ADDRESS_MODE_REPEAT), points_ = gpu.sampler(VK_FILTER_NEAREST, VK_SAMPLER_ADDRESS_MODE_CLAMP_TO_EDGE);
}
FallView::~FallView() {
  dropPipes(), sets_.drop(gpu), gpu.dropLater(seeds_), gpu.dropLater(patch_);
  gpu.later([g = &gpu, samplers = std::array{round_, points_}, p = pipes_] {
    for (auto x : samplers) g->vk.DestroySampler(g->host.device, x, nullptr);
    g->vk.DestroyPipelineLayout(g->host.device, p, nullptr);
  });
}

void FallView::wish(Wishes& wish, const Target& to) {
  Says says;
  says(1, to.straight);
  Pipe p;
  p.layout = pipes_, p.pass = to.pass, p.subpass = to.subpass, p.samples = to.samples, p.writes = false, p.cull = VK_CULL_MODE_NONE, p.topology = VK_PRIMITIVE_TOPOLOGY_TRIANGLE_STRIP;
  p.blends.assign(to.ink ? 2 : 1, Pipe::over()), p.runs = {{0, 16, VK_VERTEX_INPUT_RATE_INSTANCE}}, p.inputs = {{0, 0, FOUR, 0}};
#define PAIR(name) p.vertex = wish.shader(SPV(shaders::name##_vert)), p.fragment = to.ink ? wish.shader(SPV(shaders::name##_ink_frag)) : wish.shader(SPV(shaders::name##_frag))
  PAIR(fall), wish(p, says, by_[0]), PAIR(splash), wish(p, says, by_[1]), PAIR(driven), wish(p, says, by_[2]);
#undef PAIR
}
void FallView::dropPipes() {
  gpu.later([g = &gpu, ps = by_] { for (auto p : ps) g->vk.DestroyPipeline(g->host.device, p, nullptr); });
  by_ = {};
}

/** Has the map made that the eye wants: the one round the nearest of places so many points apart, so that it is the same one whichever way the eye came. */
void FallView::chart(double x, double z, double cell) {
  const double by = STEP * cell;
  const Patch p{std::round(x / by) * by, std::round(z / by) * by, cell, version_};
  wants_ = !(is_ == p);
  if (!wants_ || !(asked_ == Patch{})) return;
  asked_ = p;
  ask_(0, [this, p](double place) -> ThingsView::Made {
    auto a = landingAt(place, p.x, p.z, p.cell);
    if (!a) return {[this](VkCommandBuffer) { asked_ = {}; }, 0, a.why};
    const size_t bytes = a->data.size() * 4;
    return {[this, p, l = std::make_shared<Landing>(std::move(*a))](VkCommandBuffer cmd) {
      send(gpu, cmd, patch_, l->data.data(), l->data.size() * 4, 16, READ), is_ = p, asked_ = {};
      patchAt_[0] = (float)l->from[0], patchAt_[1] = (float)l->from[1], patchAt_[2] = (float)(1 / l->wide);
    }, bytes};
  });
}

void FallView::prepare(VkCommandBuffer cmd, double place, const State& state, const Moment& now, double calls, VkImageView foam) {
  const Frame& f = stage.frame;
  const Light& l = now.light;
  const V3 eye = stage.eye;
  const float tall = std::fabs(f.projection.m[5]);
  many_ = {}, wants_ = false;
  FallAsk ask{.at = {eye.x, eye.y, eye.z}, .calls = calls};
  if (l.drowned) ask.under = l.underColor;
  const bool flat = f.projection.m[15] == 1;
  if (flat) {
    // (without perspective it goes on round the ground in the middle of the picture, in a box all of that is within; in steps, or every turn of a wheel would throw it all about)
    const V3 back{f.view.m[2], f.view.m[6], f.view.m[10]};
    V3 mid = eye;
    float far = 0;
    if (back.y > 0.02f) for (int k = 0; k < 4; k++) { const auto y = heightOver(place, mid.x, mid.z); if (!y) break; far = std::max(0.0f, (eye.y - (float)*y) / back.y), mid = eye - back * far; }
    const double box = std::pow(2, std::ceil(2 * std::log2(1.25 * std::hypot(2 / f.projection.m[0], 2 / tall))) / 2), up = std::fabs(back.y);
    // (what lies at the foot of a picture that is seen aslant is nearer than its middle, and what falls is to be before that too)
    const float nearer = (float)std::max(0.0, std::min(std::sqrt(1 - std::min(up * up, 1.0)) / (std::max(up, 0.1) * tall), far - box / 2));
    const V3 at = mid + back * nearer;
    ask.at = {mid.x, mid.y, mid.z}, ask.flat = FallAsk::Flat{box, {at.x, at.y, at.z}, std::max(1.0, 2.0 / tall / 14)};
  }
  const auto a = falling(place, state, look_, ask);
  if (!a) throw Refused(a.why);
  if (!*a || !foam) return;
  const Falling& w = **a;
  if (!seeds_) {
    const auto s = fallSeeds(place);
    if (!s) throw Refused(s.why);
    seeds_ = gpu.buffer(s->size() * 4, VK_BUFFER_USAGE_VERTEX_BUFFER_BIT | VK_BUFFER_USAGE_TRANSFER_DST_BIT), gpu.put(cmd, seeds_.buffer, 0, s->data(), s->size() * 4);
    // (of the ground nothing is known yet: it is far down)
    const std::vector<float> low(PATCH * PATCH * 4, -1e4f);
    patch_ = picture(gpu, FOUR, PATCH, PATCH), send(gpu, cmd, patch_, low.data(), low.size() * 4, 16, NEW);
  }
  if (w.open) chart(ask.at[0], ask.at[2], ask.flat ? std::max(CELL, ask.flat->box / (PATCH - 12)) : CELL);

  const Told& t = now.told;
  shaders::Fall u{};
  put(u.uNear, w.near), put(u.uFar, w.far), put(u.uGoes, w.goes), put(u.uEyeGoes, std::array{going_.x, going_.y, going_.z}), put(u.uWay, std::array{w.size, w.long_, w.sway}), put(u.uSay, std::array{w.form, w.drawn, w.hides, w.open ? 1.0 : 0.0}), put(u.uHue, w.hue);
  put(u.uAbove, t.uAbove), put(u.uBelow, t.uBelow), put(u.uLine, t.uLine), put(u.uMore, t.uMore), std::copy_n(patchAt_, 4, u.uPatchAt);
  u.uExpose = (float)t.uExpose, u.uBox = (float)w.box, u.uWider = (float)w.wider, u.uPoint = (flat ? 1 : 2 / tall) / std::max(1.0f, f.height), u.uTurns = (float)w.turns, u.uClock = (float)w.clock, u.uClear = flat ? 0 : clear_;
  put(u.uMid, ask.flat ? ask.flat->at : ask.at);
  const uint32_t from = stage.slot() * 3;
  const auto say = [&](uint32_t k, double many) { sets_.say(from + k, u), sets_.show(gpu, from + k, shaders::fall_at::uPatch, points_, patch_.view), sets_.show(gpu, from + k, shaders::fall_at::uFoamMap, round_, foam), many_[k] = (uint32_t)many; };
  say(0, w.many);
  put(u.uMid, ask.at);
  if (const auto& s = w.splash; s && patchAt_[2] > 0) u.uWide = (float)s->wide, u.uSize = (float)s->size, u.uHail = s->hail, put(u.uAt, s->at), u.uSay[2] = (float)s->hides, say(1, s->many);
  if (const auto& s = w.sheets) u.uWide = (float)s->wide, put(u.uFar, std::array{s->far[0], 0.0, s->far[1]}), put(u.uSay, std::array{0.0, w.drawn > 0 ? 1.0 : 0.0, s->hides, 0.0}), put(u.uHue, s->hue), say(2, s->many);
}

std::array<uint32_t, 2> FallView::draw(VkCommandBuffer cmd) {
  std::array<uint32_t, 2> told{};
  const VkDeviceSize zero = 0;
  // (splashes lie behind the sheets that go by, and those behind what falls)
  for (uint32_t k : {1u, 2u, 0u}) if (many_[k]) {
    const std::array<VkDescriptorSet, 2> sets{stage.set(), sets_.sets[stage.slot() * 3 + k]};
    if (!told[0]) gpu.vk.CmdBindVertexBuffers(cmd, 0, 1, &seeds_.buffer, &zero);
    gpu.vk.CmdBindPipeline(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, by_[k]), gpu.vk.CmdBindDescriptorSets(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, pipes_, 0, 2, sets.data(), 0, nullptr);
    gpu.vk.CmdDraw(cmd, 4, many_[k], 0, 0), told[0]++, told[1] += many_[k] * 2;
  }
  return told;
}

}  // namespace flexenv
