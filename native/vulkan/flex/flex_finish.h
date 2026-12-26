// The finish of a picture, one for all three libraries: shade in corners, lines, light that spills, an eye that opens, colour,
// and how light is laid out on a screen. The materials draw into pictures that it owns, with room for light brighter than a
// screen's; it lays them out in the game's own pass, over the whole of the screen, whatever size they were drawn at.
//
//   Target screen{pass, 0, samples};                                      // what the game shows, in a format with the screen's curve or without
//   Finish finish(stage, look, width, height, screen, format);
//   flexitect::View houses(gpu, stage, finish.target()); …
//   each frame: stage.begin(…), the shadow maps, then
//     finish.begin(cmd); houses.draw(cmd); people…; land…; houses.panes(cmd); finish.end(cmd);
//     … the game's own pass begins …  finish.draw(cmd);  … and what lies over the picture (letters, maps) comes after it.
//
// A quality without a finish and a look without lines need none (`Finish::wanted`): then everything is drawn straight to the screen, in the same colours if the frame is told of the look (`Frame::look`).
// **Focus** (`Frame::focus`): what is nearer or further than a distance goes soft. It costs nothing in a frame that does not ask for it. What it needs is made the first time that one does, or by `focuses()` ahead of that. A quality without a
// finish has none of it: a game that wants it there makes a finish all the same. What is seen through is as soft as what is seen behind it, and what is soft has no lines.
// **A picture that depends on its own frame alone**: a look with `opens` less than 0 has an eye that does not open, and then nothing of the finish is kept from one frame to the next.
// **A finished picture that is kept**, to mix it with a later one or to write it down: `draw` takes any pass, so a game draws it into one of its own, into a picture of its own, and does with that what it likes.
// Taken over from Flexenv's finish for three.js, whose numbers it keeps.
#pragma once
#if defined(FLEX_FINISH_H) && FLEX_FINISH_H != 0x1e1dbc4b
#error "Two libraries of this program carry different copies of the shared files in flex/. Give all of them the same copy."
#endif
#ifndef FLEX_FINISH_H
#define FLEX_FINISH_H 0x1e1dbc4b
#include "flex_finish_shaders.h"
#include "flex_stage.h"

namespace flex {
inline namespace v1_1e1dbc4b {

class Finish {
 public:
  Stage& stage;
  Gpu& gpu;
  static bool wanted(const Quality& q, const Look& l) { return q.finish || l.line > 0; }

  /** `width` and `height` are of the picture that is drawn, in pixels: smaller than the screen for a game that saves; `screen` is what `draw` is called in, `format` that of its picture. */
  Finish(Stage& s, const Look& look, uint32_t width, uint32_t height, const Target& screen, VkFormat format) : stage(s), gpu(s.gpu), look_(look), screen_(screen) {
    const Quality& q = s.quality();
    samples_ = q.samples >= 4 ? VK_SAMPLE_COUNT_4_BIT : VK_SAMPLE_COUNT_1_BIT;
    hollows_ = q.finish && look.hollows > 0, spills_ = q.finish && (look.bloom > 0 || look.opens >= 0), smears_ = q.finish && look.smear > 0;
    rings_ = look.line <= 0 ? 0 : look.line >= 1.8f && q.finish ? 2 : 1, ink_ = rings_ > 0 || hollows_;
    curves_ = format != VK_FORMAT_R8G8B8A8_SRGB && format != VK_FORMAT_B8G8R8A8_SRGB && format != VK_FORMAT_A8B8G8R8_SRGB_PACK32;
    linear_ = gpu.sampler(VK_FILTER_LINEAR, VK_SAMPLER_ADDRESS_MODE_CLAMP_TO_EDGE), nearest_ = gpu.sampler(VK_FILTER_NEAREST, VK_SAMPLER_ADDRESS_MODE_CLAMP_TO_EDGE);
    makePasses(), makePipes(), size(width, height);
  }
  Finish(const Finish&) = delete;
  Finish& operator=(const Finish&) = delete;
  ~Finish() {
    drop();
    gpu.later([g = &gpu, pipes = made_, shaders = shaders_, layouts = std::vector{many_, small_}, sets = std::vector{input_, read_}, passes = std::vector{pass_, two8_, one16_, more16_, two16_}, samplers = std::vector{linear_, nearest_}] {
      const VkDevice d = g->host.device;
      for (auto x : pipes) g->vk.DestroyPipeline(d, x, nullptr);
      for (auto x : shaders) g->vk.DestroyShaderModule(d, x, nullptr);
      for (auto x : layouts) g->vk.DestroyPipelineLayout(d, x, nullptr);
      for (auto x : sets) g->vk.DestroyDescriptorSetLayout(d, x, nullptr);
      for (auto x : passes) g->vk.DestroyRenderPass(d, x, nullptr);
      for (auto x : samplers) g->vk.DestroySampler(d, x, nullptr);
    });
  }

  /** What the materials are to draw into. It stays the same when the size changes. */
  Target target() const { return {pass_, 0, samples_, ink_, false}; }
  uint32_t width() const { return w_; }
  uint32_t height() const { return h_; }
  /** Another size of the picture, before the frame's `begin`. (`Frame::width` and `height` are this size.) */
  void size(uint32_t width, uint32_t height) {
    width = std::max(1u, width), height = std::max(1u, height);
    if (width != w_ || height != h_) drop(), w_ = width, h_ = height, makePictures();
  }

  /** The pass begins that everything is drawn in, over the whole of the picture. */
  void begin(VkCommandBuffer cmd) {
    VkClearValue c[6]{};
    into(cmd, pass_, frame_, w_, h_, c, 6);
  }
  /** It ends, and what the finish needs of the picture is worked out. */
  void end(VkCommandBuffer cmd) {
    auto& vk = gpu.vk;
    const Frame& f = stage.frame;
    vk.CmdNextSubpass(cmd, VK_SUBPASS_CONTENTS_INLINE);
    whole(cmd, many_, keep_, inputs_), vk.CmdEndRenderPass(cmd);
    if (hollows_) smaller(cmd);
    if (ink_) into(cmd, two8_, shutInto_, shut_.width, shut_.height), whole(cmd, small_, hollow_, sets_[0]), vk.CmdEndRenderPass(cmd);
    if (focused()) soften(cmd);
    if (!spills_) return;
    // (how light open country is under this sky, which is what an eye is used to)
    const float light = openLight(f);
    for (int i = 0; i < SPILLS; i++) {
      const Image& from = i ? spill_[i - 1] : color_;
      const float p[4] = {1.0f / (float)from.width, 1.0f / (float)from.height, i ? 0 : 0.85f / f.exposure, i ? 0 : 0.12f * f.exposure};
      into(cmd, one16_, spillInto_[i], spill_[i].width, spill_[i].height), whole(cmd, small_, down_, sets_[1 + i], p, 16), vk.CmdEndRenderPass(cmd);
    }
    // (at once when it first looks, and somewhat even while the game's clock stands)
    const float past = (float)std::min(0.5, std::max(0.01, f.time - looked_)), e[4] = {std::log2(light), fresh_ ? 1 : 1 - std::exp(-1.4f * past), look_.opens, 0};
    if (fresh_) for (const Image& i : eyes_) gpu.turn(cmd, i.image, VK_IMAGE_LAYOUT_UNDEFINED, VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL, VK_PIPELINE_STAGE_TOP_OF_PIPE_BIT, 0, VK_PIPELINE_STAGE_FRAGMENT_SHADER_BIT, VK_ACCESS_SHADER_READ_BIT);
    looked_ = f.time, fresh_ = false, eye_ ^= 1;
    into(cmd, one16_, eyeInto_[eye_], 1, 1), whole(cmd, small_, look_.opens >= 0 ? opens_ : still_, sets_[1 + SPILLS + eye_], e, 16), vk.CmdEndRenderPass(cmd);
    for (int i = SPILLS - 1; i > 0; i--) {
      const float p[4] = {1.0f / (float)spill_[i].width, 1.0f / (float)spill_[i].height, 0, 0};
      into(cmd, more16_, spillInto_[i - 1], spill_[i - 1].width, spill_[i - 1].height), whole(cmd, small_, up_, sets_[2 + SPILLS + i], p, 16), vk.CmdEndRenderPass(cmd);
    }
  }
  /** Makes what focus needs, which takes a moment, so that no frame has to wait for it. */
  void focuses() {
    if (!two16_) makeFocus();
    if (!focusPool_) makeFocusPictures();
  }
  /** Lays the finished picture out, in the game's own pass, over its whole viewport. */
  void draw(VkCommandBuffer cmd) {
    const Frame& f = stage.frame;
    // (on a small screen a line is thinner, but by less than the picture is; and it is never thinner than a point can show: it is paler instead)
    const float high = std::pow((float)h_ / 1080.0f, 0.6f), line = look_.line * high, wide = std::max(line, 1.0f);
    const Colouring c = colouringOf(look_, f);
    const float p[20] = {wide, std::min(1.0f, std::sqrt(line / wide)), look_.lineOwn, look_.folds,
                         look_.lineColor.x / f.exposure, look_.lineColor.y / f.exposure, look_.lineColor.z / f.exposure, look_.hollows,
                         look_.bloom, c.corners, look_.smear * 1.6f * high, c.vivid,
                         c.dim[0], c.dim[1], c.dim[2], c.night,
                         c.open, wide * std::max(look_.outline, 1.0f), f.focus.at, disc()};
    if (focused()) whole(cmd, small_, lastFocus_, focusSets_[2 + eye_], p, 80);
    else whole(cmd, small_, last_, sets_[LAST + eye_], p, 80);
  }

 private:
  static constexpr int SPILLS = 5;
  /** Sizes of the picture of how near things are. */
  static constexpr uint32_t NEARS = 3;
  /** The first of the two sets that the last step reads. */
  static constexpr size_t LAST = 2 + SPILLS * 2;
  Look look_;
  Target screen_;
  VkSampleCountFlagBits samples_ = VK_SAMPLE_COUNT_4_BIT;
  bool ink_ = false, hollows_ = false, spills_ = false, smears_ = false, curves_ = false, fresh_ = true;
  int rings_ = 0;
  uint32_t w_ = 0, h_ = 0, eye_ = 0;
  double looked_ = 0;
  VkSampler linear_ = VK_NULL_HANDLE, nearest_ = VK_NULL_HANDLE;
  VkDescriptorSetLayout input_ = VK_NULL_HANDLE, read_ = VK_NULL_HANDLE;
  VkPipelineLayout many_ = VK_NULL_HANDLE, small_ = VK_NULL_HANDLE;
  VkRenderPass pass_ = VK_NULL_HANDLE, two8_ = VK_NULL_HANDLE, one16_ = VK_NULL_HANDLE, more16_ = VK_NULL_HANDLE, two16_ = VK_NULL_HANDLE;
  VkPipeline keep_ = VK_NULL_HANDLE, hollow_ = VK_NULL_HANDLE, down_ = VK_NULL_HANDLE, up_ = VK_NULL_HANDLE, opens_ = VK_NULL_HANDLE, still_ = VK_NULL_HANDLE, last_ = VK_NULL_HANDLE, soft_ = VK_NULL_HANDLE, round_ = VK_NULL_HANDLE, lastFocus_ = VK_NULL_HANDLE;
  std::vector<VkPipeline> made_;
  std::vector<VkShaderModule> shaders_;
  VkShaderModule whole_ = VK_NULL_HANDLE, lay_ = VK_NULL_HANDLE;
  std::vector<Gpu::Bound> inputBounds_, readBounds_;
  // the pictures: with all their samples, which live within the pass alone; and what is kept of them
  Image colors_, inks_, depths_, color_, inkOne_, near_, shut_, spill_[SPILLS], eyes_[2];
  VkImageView nearLargest_ = VK_NULL_HANDLE;
  VkFramebuffer frame_ = VK_NULL_HANDLE, shutInto_ = VK_NULL_HANDLE, spillInto_[SPILLS]{}, eyeInto_[2]{};
  // for focus: the picture at half its size with how soft each point is; what is sharp or behind that, gone soft; and what stands before it. Then what is read for each of the two steps and for the last (twice, for the eye)
  Image softly_, behind_, before_;
  VkFramebuffer softInto_ = VK_NULL_HANDLE, roundInto_ = VK_NULL_HANDLE;
  VkDescriptorPool focusPool_ = VK_NULL_HANDLE;
  VkDescriptorSet focusSets_[4]{};
  VkDescriptorPool pools_[2]{};
  VkDescriptorSet inputs_ = VK_NULL_HANDLE;
  std::vector<VkDescriptorSet> sets_;
  static constexpr VkFormat LIGHT = VK_FORMAT_R16G16B16A16_SFLOAT, INK = VK_FORMAT_R8G8B8A8_UNORM, DEPTH = VK_FORMAT_D32_SFLOAT, NEAR = VK_FORMAT_R32_SFLOAT;

  bool focused() const { const Focus& f = stage.frame.focus; return f.at > 0 && f.soft > 0; }
  /** Half a disc that comes from far off, in points of the picture at half its size. */
  float disc() const { return std::min(stage.frame.focus.soft, 0.03f) * (float)h_ * 0.25f; }
  void soften(VkCommandBuffer cmd) {
    focuses();
    const float s[4] = {stage.frame.focus.at, 0, 0, 0}, r[4] = {1.0f / (float)softly_.width, 1.0f / (float)softly_.height, disc(), 0};
    into(cmd, one16_, softInto_, softly_.width, softly_.height), whole(cmd, small_, soft_, focusSets_[0], s, 16), gpu.vk.CmdEndRenderPass(cmd);
    into(cmd, two16_, roundInto_, softly_.width, softly_.height), whole(cmd, small_, round_, focusSets_[1], r, 16), gpu.vk.CmdEndRenderPass(cmd);
  }
  void into(VkCommandBuffer cmd, VkRenderPass pass, VkFramebuffer to, uint32_t w, uint32_t h, const VkClearValue* clear = nullptr, uint32_t n = 0) {
    VkRenderPassBeginInfo b{VK_STRUCTURE_TYPE_RENDER_PASS_BEGIN_INFO};
    b.renderPass = pass, b.framebuffer = to, b.renderArea = {{0, 0}, {w, h}}, b.clearValueCount = n, b.pClearValues = clear;
    gpu.vk.CmdBeginRenderPass(cmd, &b, VK_SUBPASS_CONTENTS_INLINE);
    const VkViewport v{0, 0, (float)w, (float)h, 0, 1};
    const VkRect2D s{{0, 0}, {w, h}};
    gpu.vk.CmdSetViewport(cmd, 0, 1, &v), gpu.vk.CmdSetScissor(cmd, 0, 1, &s);
  }
  void whole(VkCommandBuffer cmd, VkPipelineLayout layout, VkPipeline pipe, VkDescriptorSet own, const float* pushed = nullptr, uint32_t bytes = 0) {
    const VkDescriptorSet s[2] = {stage.set(), own};
    gpu.vk.CmdBindDescriptorSets(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, layout, 0, 2, s, 0, nullptr);
    if (bytes) gpu.vk.CmdPushConstants(cmd, layout, VK_SHADER_STAGE_FRAGMENT_BIT, 0, bytes, pushed);
    gpu.vk.CmdBindPipeline(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, pipe), gpu.vk.CmdDraw(cmd, 3, 1, 0, 0);
  }

  void makePasses() {
    // ---- the pass everything is drawn in, and a second step of it that keeps one sample of depth and ink
    const bool many = samples_ != VK_SAMPLE_COUNT_1_BIT;
    std::vector<VkAttachmentDescription> a;
    const auto add = [&](VkFormat f, VkSampleCountFlagBits s, bool cleared, bool kept, VkImageLayout end) {
      VkAttachmentDescription d{};
      d.format = f, d.samples = s, d.loadOp = cleared ? VK_ATTACHMENT_LOAD_OP_CLEAR : VK_ATTACHMENT_LOAD_OP_DONT_CARE, d.storeOp = kept ? VK_ATTACHMENT_STORE_OP_STORE : VK_ATTACHMENT_STORE_OP_DONT_CARE, d.stencilLoadOp = VK_ATTACHMENT_LOAD_OP_DONT_CARE, d.stencilStoreOp = VK_ATTACHMENT_STORE_OP_DONT_CARE, d.finalLayout = end;
      a.push_back(d);
      return (uint32_t)a.size() - 1;
    };
    const VkImageLayout COLOR = VK_IMAGE_LAYOUT_COLOR_ATTACHMENT_OPTIMAL, READ = VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL, DEEP = VK_IMAGE_LAYOUT_DEPTH_STENCIL_READ_ONLY_OPTIMAL;
    const uint32_t color = add(LIGHT, samples_, true, !many, many ? COLOR : READ), deep = add(DEPTH, samples_, true, false, DEEP), one = many ? add(LIGHT, VK_SAMPLE_COUNT_1_BIT, false, true, READ) : color, close = add(NEAR, VK_SAMPLE_COUNT_1_BIT, false, true, READ);
    const uint32_t ink = ink_ ? add(INK, samples_, true, false, READ) : 0, kept = ink_ ? add(INK, VK_SAMPLE_COUNT_1_BIT, false, true, READ) : 0;
    const VkAttachmentReference into[2] = {{color, COLOR}, {ink, COLOR}}, depth{deep, VK_IMAGE_LAYOUT_DEPTH_STENCIL_ATTACHMENT_OPTIMAL}, brought[2] = {{one, COLOR}, {VK_ATTACHMENT_UNUSED, COLOR}}, read[2] = {{deep, DEEP}, {ink, READ}}, to[2] = {{close, COLOR}, {kept, COLOR}};
    VkSubpassDescription s[2]{};
    s[0].pipelineBindPoint = s[1].pipelineBindPoint = VK_PIPELINE_BIND_POINT_GRAPHICS;
    s[0].colorAttachmentCount = ink_ ? 2 : 1, s[0].pColorAttachments = into, s[0].pDepthStencilAttachment = &depth, s[0].pResolveAttachments = many ? brought : nullptr;
    s[1].inputAttachmentCount = ink_ ? 2 : 1, s[1].pInputAttachments = read, s[1].colorAttachmentCount = ink_ ? 2 : 1, s[1].pColorAttachments = to, s[1].preserveAttachmentCount = 1, s[1].pPreserveAttachments = &one;
    const VkPipelineStageFlags drawn = VK_PIPELINE_STAGE_COLOR_ATTACHMENT_OUTPUT_BIT | VK_PIPELINE_STAGE_EARLY_FRAGMENT_TESTS_BIT | VK_PIPELINE_STAGE_LATE_FRAGMENT_TESTS_BIT;
    const VkAccessFlags wrote = VK_ACCESS_COLOR_ATTACHMENT_WRITE_BIT | VK_ACCESS_DEPTH_STENCIL_ATTACHMENT_WRITE_BIT, touches = wrote | VK_ACCESS_COLOR_ATTACHMENT_READ_BIT | VK_ACCESS_DEPTH_STENCIL_ATTACHMENT_READ_BIT;
    const VkSubpassDependency d[4] = {{VK_SUBPASS_EXTERNAL, 0, drawn | VK_PIPELINE_STAGE_FRAGMENT_SHADER_BIT, drawn, wrote | VK_ACCESS_SHADER_READ_BIT, touches, 0},
                                      {VK_SUBPASS_EXTERNAL, 1, drawn | VK_PIPELINE_STAGE_FRAGMENT_SHADER_BIT, VK_PIPELINE_STAGE_COLOR_ATTACHMENT_OUTPUT_BIT, wrote | VK_ACCESS_SHADER_READ_BIT, VK_ACCESS_COLOR_ATTACHMENT_WRITE_BIT, 0},
                                      {0, 1, drawn, drawn | VK_PIPELINE_STAGE_FRAGMENT_SHADER_BIT, wrote, touches | VK_ACCESS_INPUT_ATTACHMENT_READ_BIT, VK_DEPENDENCY_BY_REGION_BIT},
                                      {1, VK_SUBPASS_EXTERNAL, drawn, VK_PIPELINE_STAGE_FRAGMENT_SHADER_BIT, wrote, VK_ACCESS_SHADER_READ_BIT, 0}};
    VkRenderPassCreateInfo i{VK_STRUCTURE_TYPE_RENDER_PASS_CREATE_INFO};
    i.attachmentCount = (uint32_t)a.size(), i.pAttachments = a.data(), i.subpassCount = 2, i.pSubpasses = s, i.dependencyCount = 4, i.pDependencies = d;
    check(gpu.vk.CreateRenderPass(gpu.host.device, &i, nullptr, &pass_), "a pass to draw in");
    two8_ = small(VK_FORMAT_R8G8_UNORM, false), one16_ = small(LIGHT, false), more16_ = small(LIGHT, true);
  }
  /** A pass into a picture that is read after it, or into two: what was there is of no matter, or it is added to. */
  VkRenderPass small(VkFormat f, bool more, uint32_t n = 1) {
    VkAttachmentDescription a{};
    a.format = f, a.samples = VK_SAMPLE_COUNT_1_BIT, a.loadOp = more ? VK_ATTACHMENT_LOAD_OP_LOAD : VK_ATTACHMENT_LOAD_OP_DONT_CARE, a.storeOp = VK_ATTACHMENT_STORE_OP_STORE, a.stencilLoadOp = VK_ATTACHMENT_LOAD_OP_DONT_CARE, a.stencilStoreOp = VK_ATTACHMENT_STORE_OP_DONT_CARE, a.initialLayout = more ? VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL : VK_IMAGE_LAYOUT_UNDEFINED, a.finalLayout = VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL;
    const VkAttachmentDescription all[2] = {a, a};
    const VkAttachmentReference r[2] = {{0, VK_IMAGE_LAYOUT_COLOR_ATTACHMENT_OPTIMAL}, {1, VK_IMAGE_LAYOUT_COLOR_ATTACHMENT_OPTIMAL}};
    VkSubpassDescription s{};
    s.pipelineBindPoint = VK_PIPELINE_BIND_POINT_GRAPHICS, s.colorAttachmentCount = n, s.pColorAttachments = r;
    const VkPipelineStageFlags both = VK_PIPELINE_STAGE_COLOR_ATTACHMENT_OUTPUT_BIT | VK_PIPELINE_STAGE_FRAGMENT_SHADER_BIT;
    const VkSubpassDependency d[2] = {{VK_SUBPASS_EXTERNAL, 0, both, both, VK_ACCESS_COLOR_ATTACHMENT_WRITE_BIT | VK_ACCESS_SHADER_READ_BIT, VK_ACCESS_COLOR_ATTACHMENT_WRITE_BIT | VK_ACCESS_COLOR_ATTACHMENT_READ_BIT | VK_ACCESS_SHADER_READ_BIT, 0},
                                      {0, VK_SUBPASS_EXTERNAL, VK_PIPELINE_STAGE_COLOR_ATTACHMENT_OUTPUT_BIT, both, VK_ACCESS_COLOR_ATTACHMENT_WRITE_BIT, VK_ACCESS_SHADER_READ_BIT | VK_ACCESS_COLOR_ATTACHMENT_READ_BIT | VK_ACCESS_COLOR_ATTACHMENT_WRITE_BIT, 0}};
    VkRenderPassCreateInfo i{VK_STRUCTURE_TYPE_RENDER_PASS_CREATE_INFO};
    i.attachmentCount = n, i.pAttachments = all, i.subpassCount = 1, i.pSubpasses = &s, i.dependencyCount = 2, i.pDependencies = d;
    VkRenderPass p;
    check(gpu.vk.CreateRenderPass(gpu.host.device, &i, nullptr, &p), "a pass of the finish");
    return p;
  }
  VkShaderModule shader(const uint32_t* code, size_t bytes) { return shaders_.push_back(gpu.shader(code, bytes)), shaders_.back(); }
  VkPipeline make(VkShaderModule f, VkPipelineLayout l, VkRenderPass pass, uint32_t subpass, std::vector<VkPipelineColorBlendAttachmentState> blends, VkSampleCountFlagBits s = VK_SAMPLE_COUNT_1_BIT, const VkSpecializationInfo* says = nullptr) {
    Pipe p;
    p.vertex = whole_, p.cull = VK_CULL_MODE_NONE, p.depth = false;
    p.fragment = f, p.layout = l, p.pass = pass, p.subpass = subpass, p.blends = std::move(blends), p.samples = s, p.fragmentSays = says;
    return made_.push_back(p.make(gpu)), made_.back();
  }
  /** The step that lays the picture out, for frames with focus or without. */
  VkPipeline makeLast(bool focus) {
    const struct { int32_t rings; VkBool32 hollows, spills, smears, cleans, curves, outlines, focus; } says{rings_, hollows_, spills_, smears_, look_.saturation > 1.1f, curves_, rings_ > 0 && look_.outline > 1, focus};
    VkSpecializationMapEntry in[8];
    for (uint32_t i = 0; i < 8; i++) in[i] = {3 + i, i * 4, 4};
    const VkSpecializationInfo info{8, in, sizeof says, &says};
    std::vector<VkPipelineColorBlendAttachmentState> blends(screen_.ink ? 2 : 1, Pipe::solid(0));
    blends[0] = Pipe::solid();
    return make(lay_, small_, screen_.pass, screen_.subpass, blends, screen_.samples, &info);
  }
  void makeFocus() {
    two16_ = small(LIGHT, false, 2);
    soft_ = make(shader(SPV(flex_soft_frag)), small_, one16_, 0, {Pipe::solid()}), round_ = make(shader(SPV(flex_round_frag)), small_, two16_, 0, {Pipe::solid(), Pipe::solid()}), lastFocus_ = makeLast(true);
  }
  void makePipes() {
    const VkShaderStageFlags F = VK_SHADER_STAGE_FRAGMENT_BIT;
    for (uint32_t i = 0; i < (ink_ ? 2u : 1u); i++) inputBounds_.push_back({i, VK_DESCRIPTOR_TYPE_INPUT_ATTACHMENT, F});
    for (uint32_t i = 0; i < 8; i++) readBounds_.push_back({i, VK_DESCRIPTOR_TYPE_COMBINED_IMAGE_SAMPLER, F});
    input_ = gpu.layout(inputBounds_), read_ = gpu.layout(readBounds_), many_ = gpu.pipes({stage.layout, input_}), small_ = gpu.pipes({stage.layout, read_}, 80, F);
    whole_ = shader(SPV(flex_whole_vert)), lay_ = shader(SPV(flex_last_frag));
    const bool many = samples_ != VK_SAMPLE_COUNT_1_BIT;
    keep_ = make(ink_ ? many ? shader(SPV(flex_keep_ink_many_frag)) : shader(SPV(flex_keep_ink_frag)) : many ? shader(SPV(flex_keep_many_frag)) : shader(SPV(flex_keep_frag)), many_, pass_, 1, std::vector<VkPipelineColorBlendAttachmentState>(ink_ ? 2 : 1, Pipe::solid()));
    if (ink_) {
      const int32_t looks = hollows_ ? 9 : 0;
      const VkSpecializationMapEntry in{3, 0, 4};
      const VkSpecializationInfo info{1, &in, 4, &looks};
      hollow_ = make(shader(SPV(flex_hollow_frag)), small_, two8_, 0, {Pipe::solid()}, VK_SAMPLE_COUNT_1_BIT, &info);
    }
    if (spills_) {
      auto added = Pipe::solid();
      added.blendEnable = VK_TRUE, added.srcColorBlendFactor = added.dstColorBlendFactor = added.srcAlphaBlendFactor = added.dstAlphaBlendFactor = VK_BLEND_FACTOR_ONE;
      down_ = make(shader(SPV(flex_down_frag)), small_, one16_, 0, {Pipe::solid()}), up_ = make(shader(SPV(flex_up_frag)), small_, more16_, 0, {added});
      const VkBool32 still = VK_TRUE;
      const VkSpecializationMapEntry in{3, 0, 4};
      const VkSpecializationInfo says{1, &in, 4, &still};
      const VkShaderModule eye = shader(SPV(flex_eye_frag));
      if (look_.opens >= 0) opens_ = make(eye, small_, one16_, 0, {Pipe::solid()});
      else still_ = make(eye, small_, one16_, 0, {Pipe::solid()}, VK_SAMPLE_COUNT_1_BIT, &says);
    }
    last_ = makeLast(false);
  }

  Image picture(VkFormat f, uint32_t w, uint32_t h, VkImageUsageFlags usage, VkSampleCountFlagBits s = VK_SAMPLE_COUNT_1_BIT, uint32_t levels = 1) {
    ImageWish i;
    i.levels = levels;
    i.format = f, i.width = std::max(1u, w), i.height = std::max(1u, h), i.usage = usage, i.samples = s, i.aspect = f == DEPTH ? VK_IMAGE_ASPECT_DEPTH_BIT : VK_IMAGE_ASPECT_COLOR_BIT;
    return gpu.image(i, usage & VK_IMAGE_USAGE_TRANSIENT_ATTACHMENT_BIT ? Where::within : Where::card);
  }
  void put(VkDescriptorSet set, uint32_t at, VkImageView view, bool smooth) { gpu.bind(set, at, smooth ? linear_ : nearest_, view); }
  /** What the last step reads, but for what focus makes; and what a step has no use for has to be some picture all the same. */
  void putLast(VkDescriptorSet set, int eye) {
    put(set, 0, color_.view, true), put(set, 1, near_.view, false), put(set, 2, ink_ ? inkOne_.view : near_.view, false);
    put(set, 3, ink_ ? shut_.view : near_.view, false), put(set, 4, spills_ ? spill_[0].view : color_.view, true), put(set, 5, spills_ ? eyes_[eye].view : near_.view, false), put(set, 6, color_.view, true), put(set, 7, color_.view, true);
  }
  void makeFocusPictures() {
    const VkImageUsageFlags READ = VK_IMAGE_USAGE_COLOR_ATTACHMENT_BIT | VK_IMAGE_USAGE_SAMPLED_BIT;
    for (Image* i : {&softly_, &behind_, &before_}) *i = picture(LIGHT, (w_ + 1) / 2, (h_ + 1) / 2, READ);
    softInto_ = framebuffer(one16_, {softly_.view}, softly_.width, softly_.height), roundInto_ = framebuffer(two16_, {behind_.view, before_.view}, softly_.width, softly_.height);
    focusPool_ = gpu.sets(read_, readBounds_, 4, focusSets_);
    put(focusSets_[0], 0, color_.view, false), put(focusSets_[0], 1, near_.view, false), put(focusSets_[1], 0, softly_.view, false);
    for (int i = 0; i < 2; i++) putLast(focusSets_[2 + i], i), put(focusSets_[2 + i], 6, behind_.view, true), put(focusSets_[2 + i], 7, before_.view, true);
  }
  void makePictures() {
    const bool many = samples_ != VK_SAMPLE_COUNT_1_BIT;
    const VkImageUsageFlags C = VK_IMAGE_USAGE_COLOR_ATTACHMENT_BIT, READ = C | VK_IMAGE_USAGE_SAMPLED_BIT, WITHIN = VK_IMAGE_USAGE_TRANSIENT_ATTACHMENT_BIT, INPUT = VK_IMAGE_USAGE_INPUT_ATTACHMENT_BIT;
    color_ = picture(LIGHT, w_, h_, READ), near_ = picture(NEAR, w_, h_, READ | VK_IMAGE_USAGE_TRANSFER_SRC_BIT | VK_IMAGE_USAGE_TRANSFER_DST_BIT, VK_SAMPLE_COUNT_1_BIT, hollows_ && std::min(w_, h_) >= 1u << NEARS ? NEARS : 1), nearLargest_ = gpu.view(near_, VK_IMAGE_VIEW_TYPE_2D, VK_IMAGE_ASPECT_COLOR_BIT, 0, 1, 0, 1), depths_ = picture(DEPTH, w_, h_, VK_IMAGE_USAGE_DEPTH_STENCIL_ATTACHMENT_BIT | INPUT | WITHIN, samples_);
    if (many) colors_ = picture(LIGHT, w_, h_, C | WITHIN, samples_);
    if (ink_) inks_ = picture(INK, w_, h_, C | INPUT | WITHIN, samples_), inkOne_ = picture(INK, w_, h_, READ);
    std::vector<VkImageView> v{many ? colors_.view : color_.view, depths_.view};
    if (many) v.push_back(color_.view);
    v.push_back(nearLargest_);
    if (ink_) v.push_back(inks_.view), v.push_back(inkOne_.view);
    frame_ = framebuffer(pass_, v, w_, h_);
    if (ink_) shut_ = picture(VK_FORMAT_R8G8_UNORM, w_ >> 1, h_ >> 1, READ), shutInto_ = framebuffer(two8_, {shut_.view}, shut_.width, shut_.height);
    if (spills_) {
      for (int i = 0; i < SPILLS; i++) spill_[i] = picture(LIGHT, w_ >> (i + 1), h_ >> (i + 1), READ), spillInto_[i] = framebuffer(one16_, {spill_[i].view}, spill_[i].width, spill_[i].height);
      for (int i = 0; i < 2; i++) eyes_[i] = picture(LIGHT, 1, 1, READ), eyeInto_[i] = framebuffer(one16_, {eyes_[i].view}, 1, 1);
      fresh_ = true;
    }
    // ---- what each step reads: the hollows, each halving, the eye (twice, for it reads what it was), each laying together, and the last (twice, for the eye)
    pools_[0] = gpu.sets(input_, inputBounds_, 1, &inputs_);
    gpu.bindInput(inputs_, 0, depths_.view, VK_IMAGE_LAYOUT_DEPTH_STENCIL_READ_ONLY_OPTIMAL);
    if (ink_) gpu.bindInput(inputs_, 1, inks_.view);
    sets_.assign(LAST + 2, VK_NULL_HANDLE), pools_[1] = gpu.sets(read_, readBounds_, (uint32_t)sets_.size(), sets_.data());
    put(sets_[0], 0, color_.view, true), put(sets_[0], 1, near_.view, false), put(sets_[0], 2, ink_ ? inkOne_.view : near_.view, false);
    if (spills_) {
      for (int i = 0; i < SPILLS; i++) put(sets_[1 + i], 0, i ? spill_[i - 1].view : color_.view, true);
      for (int i = 0; i < 2; i++) put(sets_[1 + SPILLS + i], 0, spill_[SPILLS - 1].view, true), put(sets_[1 + SPILLS + i], 5, eyes_[i ^ 1].view, false);
      for (int i = 1; i < SPILLS; i++) put(sets_[2 + SPILLS + i], 0, spill_[i].view, true);
    }
    for (int i = 0; i < 2; i++) putLast(sets_[LAST + i], i);
  }
  /** Smaller pictures of how near things are, of which each point is one of the largest's and no mixture. */
  void smaller(VkCommandBuffer cmd) {
    if (near_.levels < 2) return;
    const VkImageLayout READ = VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL, FROM = VK_IMAGE_LAYOUT_TRANSFER_SRC_OPTIMAL, TO = VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL;
    const VkPipelineStageFlags F = VK_PIPELINE_STAGE_FRAGMENT_SHADER_BIT, T = VK_PIPELINE_STAGE_TRANSFER_BIT;
    const uint32_t more = near_.levels - 1;
    gpu.turn(cmd, near_.image, READ, FROM, F, 0, T, VK_ACCESS_TRANSFER_READ_BIT, VK_IMAGE_ASPECT_COLOR_BIT, 0, 1);
    gpu.turn(cmd, near_.image, VK_IMAGE_LAYOUT_UNDEFINED, TO, F, 0, T, VK_ACCESS_TRANSFER_WRITE_BIT, VK_IMAGE_ASPECT_COLOR_BIT, 1, more);
    VkImageBlit b[NEARS]{};
    for (uint32_t i = 0; i < more; i++) {
      // (what does not fill a point at the far edges is left, so that every point is of the same measure)
      const int32_t w = (int32_t)(w_ >> (i + 1)), h = (int32_t)(h_ >> (i + 1)), s = 2 << i;
      b[i].srcSubresource = {VK_IMAGE_ASPECT_COLOR_BIT, 0, 0, 1}, b[i].dstSubresource = {VK_IMAGE_ASPECT_COLOR_BIT, i + 1, 0, 1}, b[i].srcOffsets[1] = {w * s, h * s, 1}, b[i].dstOffsets[1] = {w, h, 1};
    }
    gpu.vk.CmdBlitImage(cmd, near_.image, FROM, near_.image, TO, more, b, VK_FILTER_NEAREST);
    gpu.turn(cmd, near_.image, FROM, READ, T, 0, F, VK_ACCESS_SHADER_READ_BIT, VK_IMAGE_ASPECT_COLOR_BIT, 0, 1);
    gpu.turn(cmd, near_.image, TO, READ, T, VK_ACCESS_TRANSFER_WRITE_BIT, F, VK_ACCESS_SHADER_READ_BIT, VK_IMAGE_ASPECT_COLOR_BIT, 1, more);
  }
  VkFramebuffer framebuffer(VkRenderPass pass, const std::vector<VkImageView>& views, uint32_t w, uint32_t h) {
    VkFramebufferCreateInfo i{VK_STRUCTURE_TYPE_FRAMEBUFFER_CREATE_INFO};
    i.renderPass = pass, i.attachmentCount = (uint32_t)views.size(), i.pAttachments = views.data(), i.width = w, i.height = h, i.layers = 1;
    VkFramebuffer f;
    check(gpu.vk.CreateFramebuffer(gpu.host.device, &i, nullptr, &f), "pictures to draw into");
    return f;
  }
  void drop() {
    if (!w_) return;
    std::vector<VkFramebuffer> into{frame_, shutInto_, eyeInto_[0], eyeInto_[1], softInto_, roundInto_};
    into.insert(into.end(), spillInto_, spillInto_ + SPILLS);
    gpu.later([g = &gpu, into, a = pools_[0], b = pools_[1], c = focusPool_, v = nearLargest_] {
      g->vk.DestroyImageView(g->host.device, v, nullptr);
      for (VkFramebuffer f : into) if (f) g->vk.DestroyFramebuffer(g->host.device, f, nullptr);
      g->vk.DestroyDescriptorPool(g->host.device, a, nullptr), g->vk.DestroyDescriptorPool(g->host.device, b, nullptr);
      if (c) g->vk.DestroyDescriptorPool(g->host.device, c, nullptr);
    });
    for (Image* i : {&colors_, &inks_, &depths_, &color_, &inkOne_, &near_, &shut_, &eyes_[0], &eyes_[1]}) gpu.dropLater(*i);
    for (Image& i : spill_) gpu.dropLater(i);
    if (focusPool_) for (Image* i : {&softly_, &behind_, &before_}) gpu.dropLater(*i);
    softInto_ = roundInto_ = VK_NULL_HANDLE, focusPool_ = VK_NULL_HANDLE, w_ = h_ = 0;
  }
};

}  // namespace v1_1e1dbc4b
}  // namespace flex
#endif  // FLEX_FINISH_H
