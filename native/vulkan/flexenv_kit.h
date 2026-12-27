// What the pieces of the view have in common: the land (flexenv_view.cpp) and the sky (flexenv_sky.cpp). For them alone; a game includes flexenv_view.h.
#pragma once
#include "flex/flex_stage.h"
#include "flexenv.h"
#include "flexenv_shaders.h"
#include <algorithm>
#include <atomic>
#include <cstring>
#include <exception>
#include <mutex>
#include <thread>

namespace flexenv::kit {
using namespace flex;

inline V3 v3(const std::array<double, 3>& a) { return {(float)a[0], (float)a[1], (float)a[2]}; }
template <size_t N, class T> void put(float (&o)[N], const T& v) { for (size_t i = 0; i < N && i < v.size(); i++) o[i] = (float)v[i]; }
template <size_t N, size_t K> void rows(float (&o)[N][4], const std::vector<std::array<double, K>>& v) { for (size_t i = 0; i < N && i < v.size(); i++) put(o[i], v[i]); }

/** The nearest number of sixteen bits, and never one without end. */
inline uint16_t half(float v) {
  uint32_t b;
  std::memcpy(&b, &v, 4);
  const uint32_t sign = b >> 16 & 0x8000, e = b >> 23 & 255, m = b & 0x7fffff;
  if (e >= 143) return (uint16_t)(sign | 0x7bff);
  if (e < 102) return (uint16_t)sign;
  if (e < 113) { const uint32_t k = 126 - e, w = m | 0x800000; return (uint16_t)(sign | ((w >> k) + (w >> (k - 1) & 1))); }
  return (uint16_t)(sign | std::min(0x7bffu, ((e - 112) << 10 | m >> 13) + (m >> 12 & 1)));
}
/** Tells a frame of the light, the air and the wind of a moment. */
inline void tell(Frame& f, const State& s, const Light& l) {
  const V3 above = v3(l.above), below = v3(l.below);
  // (light is counted here as three.js counts it: a white wall that the sun shines on squarely is `sun / pi` bright)
  f.time = s.time, f.sunTo = v3(l.sunTo), f.sun = v3(l.sun) * 3.14159265f, f.secondTo = v3(l.secondTo), f.second = v3(l.second) * 3.14159265f;
  f.sky = {}, f.sky[0] = (above + below) * 0.5f, f.sky[1] = (above - below) * 0.5f;
  f.fog = v3(l.fog), f.glow = v3(l.glow), f.hue = v3(l.hue), f.thick = (float)l.thick, f.thins = (float)l.thins, f.ground = (float)l.floor;
  f.exposure = (float)l.exposure, f.tone = l.film ? Tone::film : Tone::plain;
  f.wind = {(float)(l.wind[0] * l.speed), (float)(l.wind[1] * l.speed), (float)l.gusts, l.run};
  f.under = {(float)l.level, (float)l.murk, l.drowned, v3(l.underColor), v3(l.underFades)};
  f.lying = {(float)l.snow, (float)l.line, (uint32_t)l.seed, (float)l.wet, (float)l.pools};
}
/** The light a byte of a picture's colour stands for. */
inline float lightOf(uint8_t c) { const float s = (float)c / 255; return s <= 0.04045f ? s / 12.92f : std::pow((s + 0.055f) / 1.055f, 2.4f); }

constexpr VkImageLayout READ = VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL, TAKES = VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL, GIVES = VK_IMAGE_LAYOUT_TRANSFER_SRC_OPTIMAL, NEW = VK_IMAGE_LAYOUT_UNDEFINED;
constexpr VkPipelineStageFlags LOOKS = VK_PIPELINE_STAGE_VERTEX_SHADER_BIT | VK_PIPELINE_STAGE_FRAGMENT_SHADER_BIT, SENDS = VK_PIPELINE_STAGE_TRANSFER_BIT;
constexpr VkFormat LIGHT = VK_FORMAT_R16G16B16A16_SFLOAT;

inline uint32_t levelsOf(uint32_t side) { uint32_t n = 1; while (side >>= 1) n++; return n; }

// ---- pictures
/** `deep`: how many layers a row of pictures has; 0 for a single one. */
inline Image picture(Gpu& gpu, VkFormat format, uint32_t wide, uint32_t high, uint32_t levels = 1, uint32_t deep = 0, VkImageUsageFlags more = 0) {
  if (std::max(wide, high) > gpu.card.limits.maxImageDimension2D) throw Refused("the card has no picture " + std::to_string(std::max(wide, high)) + " points wide, which this place's shore takes");
  ImageWish w;
  w.format = format, w.width = wide, w.height = high, w.levels = levels, w.layers = std::max(1u, deep), w.usage |= more, w.view = deep ? VK_IMAGE_VIEW_TYPE_2D_ARRAY : VK_IMAGE_VIEW_TYPE_2D;
  return gpu.image(w);
}
/** Sends a layer of a picture, all its levels one after the other. `was`: how it lies now; one that is read is waited for. */
inline void send(Gpu& gpu, VkCommandBuffer cmd, const Image& i, const void* from, size_t bytes, uint32_t texel, VkImageLayout was, uint32_t layer = 0) {
  // (a copy begins at a whole point and at a whole four bytes)
  const Gpu::Sent s = gpu.sent((const uint8_t*)from, bytes);
  std::vector<VkBufferImageCopy> parts;
  VkDeviceSize at = s.offset;
  for (uint32_t l = 0; l < i.levels; l++) {
    const uint32_t w = std::max(1u, i.width >> l), h = std::max(1u, i.height >> l);
    parts.push_back({at, 0, 0, {VK_IMAGE_ASPECT_COLOR_BIT, l, layer, 1}, {}, {w, h, 1}}), at += (VkDeviceSize)w * h * texel;
  }
  if (at - s.offset != bytes) throw Refused("a picture that is not as large as it says");
  gpu.turn(cmd, i.image, was, TAKES, LOOKS, 0, SENDS, VK_ACCESS_TRANSFER_WRITE_BIT, VK_IMAGE_ASPECT_COLOR_BIT, 0, i.levels, layer, 1);
  gpu.vk.CmdCopyBufferToImage(cmd, s.buffer, i.image, TAKES, (uint32_t)parts.size(), parts.data());
  gpu.turn(cmd, i.image, TAKES, READ, SENDS, VK_ACCESS_TRANSFER_WRITE_BIT, LOOKS, VK_ACCESS_SHADER_READ_BIT, VK_IMAGE_ASPECT_COLOR_BIT, 0, i.levels, layer, 1);
}

/** Room for more layers in a row of pictures: all there are once over, which is seldom. */
inline void deepen(Gpu& gpu, VkCommandBuffer cmd, Image& o, uint32_t deep) {
  const Image was = o, is = picture(gpu, was.format, was.width, was.height, was.levels, deep, VK_IMAGE_USAGE_TRANSFER_SRC_BIT);
  gpu.turn(cmd, was.image, READ, GIVES, LOOKS | SENDS, VK_ACCESS_TRANSFER_WRITE_BIT, SENDS, VK_ACCESS_TRANSFER_READ_BIT), gpu.turn(cmd, is.image, NEW, TAKES, VK_PIPELINE_STAGE_TOP_OF_PIPE_BIT, 0, SENDS, VK_ACCESS_TRANSFER_WRITE_BIT);
  std::vector<VkImageCopy> parts;
  for (uint32_t l = 0; l < was.levels; l++) parts.push_back({{VK_IMAGE_ASPECT_COLOR_BIT, l, 0, was.layers}, {}, {VK_IMAGE_ASPECT_COLOR_BIT, l, 0, was.layers}, {}, {std::max(1u, was.width >> l), std::max(1u, was.height >> l), 1}});
  gpu.vk.CmdCopyImage(cmd, was.image, GIVES, is.image, TAKES, (uint32_t)parts.size(), parts.data());
  gpu.turn(cmd, is.image, TAKES, READ, SENDS, VK_ACCESS_TRANSFER_WRITE_BIT, LOOKS, VK_ACCESS_SHADER_READ_BIT);
  gpu.dropLater(o), o = is;
}

/** A picture that is painted here, and what a pass draws into: its largest level. */
struct Painted { Image image; VkImageView top = VK_NULL_HANDLE; VkFramebuffer into = VK_NULL_HANDLE; bool there = false; };
/** A pass that paints one. `keeps`: only a part of it, and the rest stays (it is read before and after); else all of it, and smaller ones of it are made next. */
inline VkRenderPass passOf(Gpu& gpu, bool keeps) {
  VkAttachmentDescription a{};
  a.format = LIGHT, a.samples = VK_SAMPLE_COUNT_1_BIT, a.loadOp = a.stencilLoadOp = VK_ATTACHMENT_LOAD_OP_DONT_CARE, a.storeOp = VK_ATTACHMENT_STORE_OP_STORE, a.stencilStoreOp = VK_ATTACHMENT_STORE_OP_DONT_CARE, a.initialLayout = keeps ? READ : NEW, a.finalLayout = keeps ? READ : GIVES;
  const VkAttachmentReference c{0, VK_IMAGE_LAYOUT_COLOR_ATTACHMENT_OPTIMAL};
  VkSubpassDescription s{};
  s.pipelineBindPoint = VK_PIPELINE_BIND_POINT_GRAPHICS, s.colorAttachmentCount = 1, s.pColorAttachments = &c;
  const VkSubpassDependency d[2] = {{VK_SUBPASS_EXTERNAL, 0, LOOKS | SENDS, VK_PIPELINE_STAGE_COLOR_ATTACHMENT_OUTPUT_BIT, 0, VK_ACCESS_COLOR_ATTACHMENT_WRITE_BIT, 0}, {0, VK_SUBPASS_EXTERNAL, VK_PIPELINE_STAGE_COLOR_ATTACHMENT_OUTPUT_BIT, keeps ? LOOKS : SENDS, VK_ACCESS_COLOR_ATTACHMENT_WRITE_BIT, keeps ? VK_ACCESS_SHADER_READ_BIT : VK_ACCESS_TRANSFER_READ_BIT, 0}};
  VkRenderPassCreateInfo i{VK_STRUCTURE_TYPE_RENDER_PASS_CREATE_INFO};
  i.attachmentCount = 1, i.pAttachments = &a, i.subpassCount = 1, i.pSubpasses = &s, i.dependencyCount = 2, i.pDependencies = d;
  VkRenderPass p;
  check(gpu.vk.CreateRenderPass(gpu.host.device, &i, nullptr, &p), "a pass for pictures");
  return p;
}
inline Painted painted(Gpu& gpu, VkRenderPass pass, uint32_t w, uint32_t h, bool levels) {
  Painted p;
  p.image = picture(gpu, LIGHT, w, h, levels ? levelsOf(std::max(w, h)) : 1, 0, VK_IMAGE_USAGE_COLOR_ATTACHMENT_BIT | (levels ? VK_IMAGE_USAGE_TRANSFER_SRC_BIT : 0)), p.top = gpu.view(p.image, VK_IMAGE_VIEW_TYPE_2D, VK_IMAGE_ASPECT_COLOR_BIT, 0, 1, 0, 1);
  VkFramebufferCreateInfo f{VK_STRUCTURE_TYPE_FRAMEBUFFER_CREATE_INFO};
  f.renderPass = pass, f.attachmentCount = 1, f.pAttachments = &p.top, f.width = w, f.height = h, f.layers = 1;
  check(gpu.vk.CreateFramebuffer(gpu.host.device, &f, nullptr, &p.into), "a picture to paint");
  return p;
}
inline void dropLater(Gpu& gpu, Painted& p) {
  gpu.later([g = &gpu, v = p.top, f = p.into] { g->vk.DestroyFramebuffer(g->host.device, f, nullptr), g->vk.DestroyImageView(g->host.device, v, nullptr); }), gpu.dropLater(p.image), p = {};
}
/** Paints it, or as much of it as lies from one column to another, with a shader that covers all of it. */
inline void paint(Gpu& gpu, VkCommandBuffer cmd, VkRenderPass pass, const Painted& p, VkPipeline by, VkPipelineLayout layout, std::array<VkDescriptorSet, 2> sets, uint32_t from = 0, uint32_t to = ~0u) {
  const Image& i = p.image;
  VkRenderPassBeginInfo b{VK_STRUCTURE_TYPE_RENDER_PASS_BEGIN_INFO};
  b.renderPass = pass, b.framebuffer = p.into, b.renderArea = {{(int32_t)from, 0}, {std::min(to, i.width) - from, i.height}};
  const VkViewport v{0, 0, (float)i.width, (float)i.height, 0, 1};
  gpu.vk.CmdBeginRenderPass(cmd, &b, VK_SUBPASS_CONTENTS_INLINE), gpu.vk.CmdSetViewport(cmd, 0, 1, &v), gpu.vk.CmdSetScissor(cmd, 0, 1, &b.renderArea);
  gpu.vk.CmdBindPipeline(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, by), gpu.vk.CmdBindDescriptorSets(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, layout, 0, 2, sets.data(), 0, nullptr), gpu.vk.CmdDraw(cmd, 3, 1, 0, 0), gpu.vk.CmdEndRenderPass(cmd);
}
/** The smaller ones of a painted picture, each from the one before; and then it can be read. */
inline void lessen(Gpu& gpu, VkCommandBuffer cmd, Painted& p) {
  const Image& i = p.image;
  for (uint32_t l = 1; l < i.levels; l++) {
    gpu.turn(cmd, i.image, NEW, TAKES, LOOKS | SENDS, 0, SENDS, VK_ACCESS_TRANSFER_WRITE_BIT, VK_IMAGE_ASPECT_COLOR_BIT, l, 1);
    const auto size = [&](uint32_t k) { return VkOffset3D{(int32_t)std::max(1u, i.width >> k), (int32_t)std::max(1u, i.height >> k), 1}; };
    const VkImageBlit c{{VK_IMAGE_ASPECT_COLOR_BIT, l - 1, 0, 1}, {{}, size(l - 1)}, {VK_IMAGE_ASPECT_COLOR_BIT, l, 0, 1}, {{}, size(l)}};
    gpu.vk.CmdBlitImage(cmd, i.image, GIVES, i.image, TAKES, 1, &c, VK_FILTER_LINEAR);
    gpu.turn(cmd, i.image, TAKES, GIVES, SENDS, VK_ACCESS_TRANSFER_WRITE_BIT, SENDS, VK_ACCESS_TRANSFER_READ_BIT, VK_IMAGE_ASPECT_COLOR_BIT, l, 1);
  }
  gpu.turn(cmd, i.image, GIVES, READ, SENDS, 0, LOOKS, VK_ACCESS_SHADER_READ_BIT), p.there = true;
}

// ---- what shaders are told
/** Sets of one layout, one to each slot, or as many as are asked for: a block of numbers, and pictures from place 1 on. */
struct Sets {
  VkDescriptorSetLayout layout = VK_NULL_HANDLE;
  VkDescriptorPool pool = VK_NULL_HANDLE;
  std::vector<VkDescriptorSet> sets;
  std::vector<Buffer> told;
  std::vector<std::array<VkImageView, 12>> was;

  void make(Gpu& gpu, uint32_t n, size_t bytes, uint32_t pictures) {
    const VkShaderStageFlags both = VK_SHADER_STAGE_VERTEX_BIT | VK_SHADER_STAGE_FRAGMENT_BIT;
    std::vector<Gpu::Bound> b{{0, VK_DESCRIPTOR_TYPE_UNIFORM_BUFFER, both}};
    for (uint32_t i = 1; i <= pictures; i++) b.push_back({i, VK_DESCRIPTOR_TYPE_COMBINED_IMAGE_SAMPLER, both});
    layout = gpu.layout(b), sets.resize(n), was.resize(n), pool = gpu.sets(layout, b, n, sets.data());
    for (uint32_t i = 0; i < n; i++) told.push_back(gpu.buffer(bytes, VK_BUFFER_USAGE_UNIFORM_BUFFER_BIT, Where::sent)), gpu.bind(sets[i], 0, VK_DESCRIPTOR_TYPE_UNIFORM_BUFFER, told[i].buffer);
  }
  void drop(Gpu& gpu) {
    for (Buffer& b : told) gpu.dropLater(b);
    gpu.later([g = &gpu, p = pool, l = layout] { g->vk.DestroyDescriptorPool(g->host.device, p, nullptr), g->vk.DestroyDescriptorSetLayout(g->host.device, l, nullptr); });
  }
  template <class T> void say(uint32_t set, const T& v) { std::memcpy(told[set].memory.at, &v, sizeof v); }
  /** (a set is written only where another picture has come: the card is done with its slot) */
  void show(Gpu& gpu, uint32_t set, uint32_t at, VkSampler by, VkImageView v) { if (was[set][at] != v) was[set][at] = v, gpu.bind(sets[set], at, by, v); }
};

// ---- pipelines
/** The constants that a pipeline's shaders are told, by their numbers. */
class Says {
 public:
  template <class T> Says& operator()(uint32_t id, T v) {
    static_assert(sizeof(T) == 4 || sizeof(T) == 1);
    uint32_t b = 0;
    if constexpr (sizeof(T) == 1) b = v ? VK_TRUE : VK_FALSE;
    else std::memcpy(&b, &v, 4);
    for (size_t i = 0; i < in_.size(); i++) if (in_[i].constantID == id) return is_[i] = b, *this;
    in_.push_back({id, (uint32_t)is_.size() * 4, 4}), is_.push_back(b);
    return *this;
  }
  VkSpecializationInfo info() const { return {(uint32_t)in_.size(), in_.data(), is_.size() * 4, is_.data()}; }

 private:
  std::vector<VkSpecializationMapEntry> in_;
  std::vector<uint32_t> is_;
};
/** Pipelines that are wanted. (A driver takes half a second and more for one: they are written down first, and made side by side.) */
class Wishes {
 public:
  Gpu& gpu;
  explicit Wishes(Gpu& g) : gpu(g) {}
  ~Wishes() { for (auto m : made_) gpu.vk.DestroyShaderModule(gpu.host.device, m, nullptr); }
  Wishes(const Wishes&) = delete;
  Wishes& operator=(const Wishes&) = delete;
  VkShaderModule shader(const uint32_t* code, size_t bytes) { return made_.emplace_back(gpu.shader(code, bytes)); }
  void operator()(const Pipe& p, const Says& says, VkPipeline& into) { all_.push_back({p, says, &into}); }
  /** All of them, by so many threads at most. */
  void make(size_t most = 8) {
    std::atomic<size_t> next{0};
    std::mutex one;
    std::exception_ptr broke;
    const auto work = [&] {
      for (size_t i; (i = next++) < all_.size();) try {
        Wish& w = all_[i];
        const VkSpecializationInfo is = w.says.info();
        w.pipe.vertexSays = w.pipe.fragmentSays = &is, *w.to = w.pipe.make(gpu);
      } catch (...) { const std::lock_guard<std::mutex> l(one); broke = std::current_exception(); }
    };
    std::vector<std::thread> hands(std::clamp<size_t>(std::thread::hardware_concurrency() / 2, 1, most) - 1);
    for (auto& h : hands) h = std::thread(work);
    work();
    for (auto& h : hands) h.join();
    if (broke) std::rethrow_exception(broke);
  }

 private:
  struct Wish { Pipe pipe; Says says; VkPipeline* to; };
  std::vector<Wish> all_;
  std::vector<VkShaderModule> made_;
};

}  // namespace flexenv::kit
