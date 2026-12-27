// The stage of a frame: what every material of the three libraries is told of it (`flex_frame.glsl`, set 0), and the shadow maps
// that all of them draw into. A frame goes like this, and nothing in it is submitted here:
//
//   gpu.begin(slot);
//   stage.begin(cmd, frame);                        // the camera, the light, the lamps
//   houses.prepare(cmd, stage); people…; land…;     // each sends the card what is new, and finds what is seen
//   for (int k = 0; k < stage.maps(); k++)
//     if (stage.due(k)) { stage.shadeBegin(cmd, k); houses.shade(cmd, stage, k); people…; land…; stage.shadeEnd(cmd, k); }
//   … the pass that the materials draw into begins (`finish.begin(cmd)`, or the game's own) …
//   houses.draw(cmd, stage); people…; land…; houses.panes(cmd, stage);
//   … it ends (`finish.end(cmd)`), and with a finish the game's own pass begins, `finish.draw(cmd)` in it …
//
// What is the stage's of a shader, the same in all three: set 0 and the bindings of it that flex_frame.glsl names; and the
// specialisation constants 0 to 9. A library's own sets begin at 1 and its own constants at 10.
#pragma once
#if defined(FLEX_STAGE_H) && FLEX_STAGE_H != 0x250d518d
#error "Two libraries of this program carry different copies of the shared files in flex/. Give all of them the same copy."
#endif
#ifndef FLEX_STAGE_H
#define FLEX_STAGE_H 0x250d518d
#include "flex_gpu.h"

namespace flex {
inline namespace v1_250d518d {

/** One shadow map: what it sees, for whoever draws into it. */
struct Shade {
  /** From the world into the map; and the same as a texture is read. */
  M4 clip, read;
  Seen seen;
  /** To how many metres from the eye it is used, and how wide a point of it is. */
  float reach = 0, point = 0;
  V3 middle;
  float radius = 0;
};

class Stage {
 public:
  Gpu& gpu;
  VkDescriptorSetLayout layout = VK_NULL_HANDLE;
  /** What a pipeline that draws into a shadow map is made for: one depth picture, a sample a pixel. */
  VkRenderPass shadePass = VK_NULL_HANDLE;

  Stage(Gpu& g, const Quality& q) : gpu(g), quality_(q) {
    const uint32_t slots = std::max(1u, g.host.slots);
    const VkShaderStageFlags both = VK_SHADER_STAGE_VERTEX_BIT | VK_SHADER_STAGE_FRAGMENT_BIT | VK_SHADER_STAGE_COMPUTE_BIT;
    const std::vector<Gpu::Bound> bs{{0, VK_DESCRIPTOR_TYPE_UNIFORM_BUFFER, both}, {1, VK_DESCRIPTOR_TYPE_STORAGE_BUFFER, both}, {2, VK_DESCRIPTOR_TYPE_COMBINED_IMAGE_SAMPLER, VK_SHADER_STAGE_FRAGMENT_BIT}, {3, VK_DESCRIPTOR_TYPE_COMBINED_IMAGE_SAMPLER, both}, {4, VK_DESCRIPTOR_TYPE_COMBINED_IMAGE_SAMPLER, both}};
    layout = g.layout(bs), sets_.resize(slots), pool_ = g.sets(layout, bs, slots, sets_.data());
    for (uint32_t i = 0; i < slots; i++) {
      told_.push_back(g.buffer(sizeof(Told), VK_BUFFER_USAGE_UNIFORM_BUFFER_BIT, Where::sent)), lamps_.push_back(g.buffer(LAMPS * sizeof(LampTold), VK_BUFFER_USAGE_STORAGE_BUFFER_BIT, Where::sent));
      g.bind(sets_[i], 0, VK_DESCRIPTOR_TYPE_UNIFORM_BUFFER, told_[i].buffer), g.bind(sets_[i], 1, VK_DESCRIPTOR_TYPE_STORAGE_BUFFER, lamps_[i].buffer);
    }
    sampler_ = g.sampler(VK_FILTER_LINEAR, VK_SAMPLER_ADDRESS_MODE_CLAMP_TO_BORDER, 0, true, VK_BORDER_COLOR_FLOAT_OPAQUE_BLACK);
    level_ = g.sampler(VK_FILTER_LINEAR, VK_SAMPLER_ADDRESS_MODE_CLAMP_TO_EDGE), round_ = g.sampler(VK_FILTER_LINEAR, VK_SAMPLER_ADDRESS_MODE_REPEAT);
    ImageWish w;
    w.format = VK_FORMAT_R8G8B8A8_UNORM, none_ = g.image(w);
    hills_.resize(slots), clouds_.resize(slots);
    for (uint32_t i = 0; i < slots; i++) g.bind(sets_[i], 3, level_, none_.view), g.bind(sets_[i], 4, round_, none_.view);
    makePass(), makeMaps();
  }
  Stage(const Stage&) = delete;
  Stage& operator=(const Stage&) = delete;
  ~Stage() {
    dropMaps();
    for (auto& b : told_) gpu.dropLater(b);
    for (auto& b : lamps_) gpu.dropLater(b);
    gpu.dropLater(none_);
    gpu.later([g = &gpu, s = sampler_, s1 = level_, s2 = round_, p = shadePass, o = pool_, l = layout] { const VkDevice d = g->host.device; for (VkSampler x : {s, s1, s2}) g->vk.DestroySampler(d, x, nullptr); g->vk.DestroyRenderPass(d, p, nullptr), g->vk.DestroyDescriptorPool(d, o, nullptr), g->vk.DestroyDescriptorSetLayout(d, l, nullptr); });
  }

  const Quality& quality() const { return quality_; }
  /** Another quality, from the next `begin` on. Each library is told by itself. */
  void quality(const Quality& q) {
    const bool maps = q.shadow != quality_.shadow || q.cascades != quality_.cascades;
    quality_ = q;
    if (maps) dropMaps(), makeMaps();
  }

  /** Says what this frame is like. The card is done with the frame's slot. */
  void begin(VkCommandBuffer cmd, const Frame& f) {
    frame = f, slot_ = f.slot % (uint32_t)sets_.size();
    clip = f.projection * f.view, seen = Seen(clip), eye = undone(f.view).at({0, 0, 0});
    if (stale_ >> slot_ & 1) gpu.bind(sets_[slot_], 2, sampler_, map_.view), stale_ &= ~(1ull << slot_);
    if (fresh_ && map_) {
      // (a map that nothing was drawn into yet has to be one that can be read)
      gpu.turn(cmd, map_.image, VK_IMAGE_LAYOUT_UNDEFINED, VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL, VK_PIPELINE_STAGE_TOP_OF_PIPE_BIT, 0, VK_PIPELINE_STAGE_FRAGMENT_SHADER_BIT, VK_ACCESS_SHADER_READ_BIT, VK_IMAGE_ASPECT_DEPTH_BIT);
      if (!blank_) gpu.turn(cmd, none_.image, VK_IMAGE_LAYOUT_UNDEFINED, VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL, VK_PIPELINE_STAGE_TOP_OF_PIPE_BIT, 0, VK_PIPELINE_STAGE_VERTEX_SHADER_BIT | VK_PIPELINE_STAGE_FRAGMENT_SHADER_BIT, VK_ACCESS_SHADER_READ_BIT);
      fresh_ = false, blank_ = true;
    }
    // (where a game gives no hills or no clouds nothing reads their picture, but there has to be one)
    const auto shown = [&](std::vector<VkImageView>& was, uint32_t at, VkSampler by, VkImageView is) { if (was[slot_] != is) was[slot_] = is, gpu.bind(sets_[slot_], at, by, is ? is : none_.view); };
    shown(hills_, 3, level_, f.hills.view), shown(clouds_, 4, round_, f.clouds.view);
    fit();
    Told t{};
    std::memcpy(t.view, f.view.m, 64), std::memcpy(t.projection, f.projection.m, 64), std::memcpy(t.clip, clip.m, 64);
    for (int k = 0; k < maps(); k++) std::memcpy(t.shade[k], shades_[k].read.m, 64), set(t.shadeAt[k], shades_[k].reach, shades_[k].point, 0, (float)k);
    set(t.eye, eye, (float)std::fmod(f.time, 16384.0)), set(t.size, f.width, f.height, 1 / std::max(1.0f, f.width), 1 / std::max(1.0f, f.height));
    set(t.lens, f.near_, f.far_, std::fabs(1 / f.projection.m[0]), std::fabs(1 / f.projection.m[5]));
    // (a camera without perspective is as far off as one with a common lens would be that sees as much)
    const bool flat = f.projection.m[15] == 1;
    set(t.sunTo, normal(f.sunTo), f.point), set(t.sun, f.sun, 0), set(t.secondTo, normal(f.secondTo), f.second.x + f.second.y + f.second.z), set(t.second, f.second, 0);
    for (int k = 0; k < 9; k++) set(t.sky[k], f.sky[k], 0);
    set(t.fog, f.fog, f.thick), set(t.glow, f.glow, f.thins), set(t.hue, f.hue, f.ground);
    set(t.tone, f.exposure, (float)(uint32_t)f.tone, 0, 0);
    set(t.wind, f.wind.x, f.wind.z, f.wind.gusts, (float)(f.wind.run - std::floor(f.wind.run / 4096) * 4096));
    set(t.under, f.under.level, f.under.thick, f.under.here ? 1.0f : 0.0f, 0), set(t.underColor, f.under.color, 0), set(t.underFades, f.under.fades, 0);
    set(t.lying, f.lying.snow, f.lying.line, f.lying.wet, f.lying.pools);
    if (f.hills.view) set(t.hills, f.hills.from[0], f.hills.from[1], 1 / f.hills.size[0], 1 / f.hills.size[1]);
    if (f.clouds.view) set(t.clouds, f.clouds.drift[0], f.clouds.drift[1], f.clouds.from, f.clouds.takes);
    if (f.look) {
      const Colouring c = colouringOf(*f.look, f);
      set(t.shown, c.vivid, c.corners, c.open, 0), set(t.dim, c.dim[0], c.dim[1], c.dim[2], c.night);
    }
    near_.clear();
    for (uint32_t i = 0; i < f.lampCount; i++) if (seen.ball(f.lamps[i].at, f.lamps[i].reach)) near_.push_back(f.lamps[i]);
    // (more than there is room for: the ones that light most of what is seen)
    const size_t most = std::min<size_t>(near_.size(), std::min(quality_.lamps, (int)LAMPS));
    std::partial_sort(near_.begin(), near_.begin() + most, near_.end(), [&](const Lamp& a, const Lamp& b) { return length(a.at - eye) - a.reach < length(b.at - eye) - b.reach; });
    near_.resize(most);
    LampTold* l = (LampTold*)lamps_[slot_].memory.at;
    for (size_t i = 0; i < most; i++) set(l[i].at, near_[i].at, near_[i].carried ? -near_[i].reach : near_[i].reach), set(l[i].light, near_[i].color, near_[i].flicker);
    set(t.count, (float)maps(), (float)most, flat ? 1.92f / std::fabs(f.projection.m[5]) : 0.0f, 0);
    std::memcpy(&t.count[3], &f.lying.seed, 4);
    std::memcpy(told_[slot_].memory.at, &t, sizeof t);
    frames_++;
  }

  /** What was said of this frame, and what follows from it. */
  Frame frame;
  M4 clip;
  Seen seen;
  V3 eye;
  VkDescriptorSet set() const { return sets_[slot_]; }
  uint32_t slot() const { return slot_; }
  uint64_t frames() const { return frames_; }
  /** The lamps that light this frame, in the order in which a shader knows them. */
  const std::vector<Lamp>& lamps() const { return near_; }

  // ---- shadows
  int maps() const { return quality_.shadow > 0 ? std::min(quality_.cascades, 4) : 0; }
  const Shade& shade(int k) const { return shades_[k]; }
  /** Whether a map is to be drawn in this frame. What is far off is drawn every second frame unless something calls for more, and one sees no difference. */
  bool due(int k) const { return due_ >> k & 1; }
  /** Something large that throws a shadow has come, gone or moved. */
  void touch() { touched_ = true; }
  void shadeBegin(VkCommandBuffer cmd, int k) {
    VkClearValue c{};
    c.depthStencil = {0, 0};
    const uint32_t n = (uint32_t)quality_.shadow;
    VkRenderPassBeginInfo b{VK_STRUCTURE_TYPE_RENDER_PASS_BEGIN_INFO};
    b.renderPass = shadePass, b.framebuffer = into_[k], b.renderArea = {{0, 0}, {n, n}}, b.clearValueCount = 1, b.pClearValues = &c;
    gpu.vk.CmdBeginRenderPass(cmd, &b, VK_SUBPASS_CONTENTS_INLINE);
    const VkViewport v{0, 0, (float)n, (float)n, 0, 1};
    // (a point's rim is left dark all round: past the map there is no shadow)
    const VkRect2D s{{1, 1}, {n - 2, n - 2}};
    gpu.vk.CmdSetViewport(cmd, 0, 1, &v), gpu.vk.CmdSetScissor(cmd, 0, 1, &s);
    // (cleared by a command as well: some drivers leave out a pass in which nothing is drawn, its clearing too, and the old shadow stays)
    const VkClearAttachment none{VK_IMAGE_ASPECT_DEPTH_BIT, 0, c};
    const VkClearRect all{{{0, 0}, {n, n}}, 0, 1};
    gpu.vk.CmdClearAttachments(cmd, 1, &none, 1, &all);
  }
  void shadeEnd(VkCommandBuffer cmd, int) { gpu.vk.CmdEndRenderPass(cmd); }

 private:
  static constexpr uint32_t LAMPS = 64;
  struct Told { float view[16], projection[16], clip[16], shade[4][16], shadeAt[4][4], eye[4], size[4], lens[4], count[4], sunTo[4], sun[4], secondTo[4], second[4], sky[9][4], fog[4], glow[4], hue[4], tone[4], wind[4], under[4], underColor[4], underFades[4], lying[4], hills[4], clouds[4], shown[4], dim[4]; };
  struct LampTold { float at[4], light[4]; };
  static void set(float* o, float a, float b, float c, float d) { o[0] = a, o[1] = b, o[2] = c, o[3] = d; }
  static void set(float* o, V3 v, float w) { set(o, v.x, v.y, v.z, w); }
  Quality quality_;
  VkDescriptorPool pool_ = VK_NULL_HANDLE;
  std::vector<VkDescriptorSet> sets_;
  std::vector<Buffer> told_, lamps_;
  std::vector<Lamp> near_;
  VkSampler sampler_ = VK_NULL_HANDLE, level_ = VK_NULL_HANDLE, round_ = VK_NULL_HANDLE;
  /** For hills and clouds where there are none, and which picture each slot's set has of either. */
  Image none_;
  std::vector<VkImageView> hills_, clouds_;
  Image map_;
  std::vector<VkImageView> layers_;
  std::vector<VkFramebuffer> into_;
  Shade shades_[4];
  V3 sunWas_[4];
  uint32_t slot_ = 0, due_ = 0;
  uint64_t frames_ = 0, stale_ = 0;
  bool touched_ = true, fresh_ = true, blank_ = false;

  void makePass() {
    VkAttachmentDescription a{};
    a.format = VK_FORMAT_D16_UNORM, a.samples = VK_SAMPLE_COUNT_1_BIT, a.loadOp = VK_ATTACHMENT_LOAD_OP_CLEAR, a.storeOp = VK_ATTACHMENT_STORE_OP_STORE, a.stencilLoadOp = VK_ATTACHMENT_LOAD_OP_DONT_CARE, a.stencilStoreOp = VK_ATTACHMENT_STORE_OP_DONT_CARE, a.initialLayout = VK_IMAGE_LAYOUT_UNDEFINED, a.finalLayout = VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL;
    const VkAttachmentReference r{0, VK_IMAGE_LAYOUT_DEPTH_STENCIL_ATTACHMENT_OPTIMAL};
    VkSubpassDescription s{};
    s.pipelineBindPoint = VK_PIPELINE_BIND_POINT_GRAPHICS, s.pDepthStencilAttachment = &r;
    VkSubpassDependency d[2]{};
    d[0].srcSubpass = VK_SUBPASS_EXTERNAL, d[0].dstSubpass = 0, d[0].srcStageMask = VK_PIPELINE_STAGE_FRAGMENT_SHADER_BIT, d[0].dstStageMask = VK_PIPELINE_STAGE_EARLY_FRAGMENT_TESTS_BIT | VK_PIPELINE_STAGE_LATE_FRAGMENT_TESTS_BIT, d[0].srcAccessMask = VK_ACCESS_SHADER_READ_BIT, d[0].dstAccessMask = VK_ACCESS_DEPTH_STENCIL_ATTACHMENT_WRITE_BIT | VK_ACCESS_DEPTH_STENCIL_ATTACHMENT_READ_BIT;
    d[1].srcSubpass = 0, d[1].dstSubpass = VK_SUBPASS_EXTERNAL, d[1].srcStageMask = VK_PIPELINE_STAGE_LATE_FRAGMENT_TESTS_BIT, d[1].dstStageMask = VK_PIPELINE_STAGE_FRAGMENT_SHADER_BIT, d[1].srcAccessMask = VK_ACCESS_DEPTH_STENCIL_ATTACHMENT_WRITE_BIT, d[1].dstAccessMask = VK_ACCESS_SHADER_READ_BIT;
    VkRenderPassCreateInfo i{VK_STRUCTURE_TYPE_RENDER_PASS_CREATE_INFO};
    i.attachmentCount = 1, i.pAttachments = &a, i.subpassCount = 1, i.pSubpasses = &s, i.dependencyCount = 2, i.pDependencies = d;
    check(gpu.vk.CreateRenderPass(gpu.host.device, &i, nullptr, &shadePass), "a pass for shadows");
  }
  void makeMaps() {
    const uint32_t n = (uint32_t)std::max(1, quality_.shadow), many = (uint32_t)std::max(1, maps());
    ImageWish w;
    w.format = VK_FORMAT_D16_UNORM, w.width = w.height = n, w.layers = many, w.usage = VK_IMAGE_USAGE_DEPTH_STENCIL_ATTACHMENT_BIT | VK_IMAGE_USAGE_SAMPLED_BIT, w.view = VK_IMAGE_VIEW_TYPE_2D_ARRAY, w.aspect = VK_IMAGE_ASPECT_DEPTH_BIT;
    map_ = gpu.image(w);
    for (int k = 0; k < maps(); k++) {
      layers_.push_back(gpu.view(map_, VK_IMAGE_VIEW_TYPE_2D, VK_IMAGE_ASPECT_DEPTH_BIT, (uint32_t)k, 1));
      VkFramebufferCreateInfo i{VK_STRUCTURE_TYPE_FRAMEBUFFER_CREATE_INFO};
      i.renderPass = shadePass, i.attachmentCount = 1, i.pAttachments = &layers_[k], i.width = i.height = n, i.layers = 1;
      into_.emplace_back(), check(gpu.vk.CreateFramebuffer(gpu.host.device, &i, nullptr, &into_[k]), "a shadow map to draw into");
      shades_[k] = Shade{};
    }
    stale_ = ~0ull, fresh_ = touched_ = true;
  }
  void dropMaps() {
    gpu.later([g = &gpu, views = layers_, into = into_, map = map_]() mutable {
      for (VkFramebuffer f : into) g->vk.DestroyFramebuffer(g->host.device, f, nullptr);
      for (VkImageView v : views) g->vk.DestroyImageView(g->host.device, v, nullptr);
      g->drop(map);
    });
    layers_.clear(), into_.clear(), map_ = {};
  }
  /** Lays the maps: each round a ball that holds what is seen as far as it is used, moved by whole points, so that no edge crawls. */
  void fit() {
    due_ = 0;
    const int n = maps();
    if (!n) return;
    const V3 to = normal(frame.sunTo), ahead = undone(frame.view).along({0, 0, -1});
    const float shade = std::min(quality_.shade, frame.far_), x = std::fabs(1 / frame.projection.m[0]), y = std::fabs(1 / frame.projection.m[5]), wide = x * x + y * y;
    const V3 side = normal(std::fabs(to.y) > 0.99f ? cross({1, 0, 0}, to) : cross({0, 1, 0}, to)), up = cross(to, side);
    for (int k = 0; k < n; k++) {
      Shade& s = shades_[k];
      const float first = frame.close > 0 && n > 1 ? std::min(frame.close, shade) : std::max(12.0f, std::pow(shade, 0.65f)), end = k == n - 1 ? shade : first * std::pow(shade / first, (float)k / (float)(n - 1)), from = k ? shades_[k - 1].reach * 0.98f : frame.near_;
      // (the smallest ball round a slice of what is seen has its middle ahead of the eye)
      const float at = std::min(end, 0.5f * (from + end) * (1 + wide)), r = std::sqrt(std::max((end - at) * (end - at) + end * end * wide, (at - from) * (at - from) + from * from * wide));
      // (the far ones have room to spare: they stay where they are until what is seen has nearly left them)
      const float spare = k ? 1.12f : 1.0f, radius = std::ceil(r * spare * 4) / 4, point = 2 * radius / (float)(quality_.shadow - 4);
      const V3 middle = eye + ahead * at;
      const bool turned = dot(sunWas_[k], to) < 0.99999f, left = length(middle - s.middle) > radius - r;
      const bool resized = s.radius != radius || s.reach != end;
      if (k && !turned && !left && !resized && !touched_ && (frames_ + (uint64_t)k) % 2) continue;
      due_ |= 1u << k, sunWas_[k] = to;
      if (!k || turned || left || resized) {
        const float u = std::floor(dot(middle, side) / point) * point, v = std::floor(dot(middle, up) / point) * point, w = dot(middle, to);
        s.middle = side * u + up * v + to * w, s.radius = radius, s.reach = end, s.point = point;
        // (what stands between the map and the sun throws its shadow in as well)
        const float behind = std::max(radius, 60.0f) + 140, deep = behind + radius + 20;
        M4 c;
        c(0, 0) = side.x / radius, c(0, 1) = side.y / radius, c(0, 2) = side.z / radius, c(0, 3) = -u / radius;
        // (up is down in Vulkan's picture, as in `lens`, so that what is seen from in front is so here too)
        c(1, 0) = -up.x / radius, c(1, 1) = -up.y / radius, c(1, 2) = -up.z / radius, c(1, 3) = v / radius;
        c(2, 0) = to.x / deep, c(2, 1) = to.y / deep, c(2, 2) = to.z / deep, c(2, 3) = (radius + 20 - w) / deep;
        s.clip = c, s.seen = Seen(c);
        M4 half;
        half(0, 0) = half(1, 1) = 0.5f, half(0, 3) = half(1, 3) = 0.5f;
        s.read = half * c;
      }
    }
    touched_ = false;
  }
};

}  // namespace v1_250d518d
}  // namespace flex
#endif  // FLEX_STAGE_H
