// The little that each of the three libraries needs of Vulkan beside its own drawing: its functions, memory, buffers and
// pictures, what is sent to the card, what is let go once the card is done with it, and pipelines. One `Gpu` serves all three
// if the game makes it and hands it to each; a library that is given none makes its own.
#pragma once
#if defined(FLEX_GPU_H) && FLEX_GPU_H != 0x250d518d
#error "Two libraries of this program carry different copies of the shared files in flex/. Give all of them the same copy."
#endif
#ifndef FLEX_GPU_H
#define FLEX_GPU_H 0x250d518d
#include "flex_host.h"
#include <functional>
#include <memory>
#include <stdexcept>
#include <string>
#include <vector>

namespace flex {
inline namespace v1_250d518d {

#define FLEX_CALLS(X) \
  X(GetPhysicalDeviceProperties) X(GetPhysicalDeviceMemoryProperties) X(GetPhysicalDeviceFormatProperties)
#define FLEX_DEVICE_CALLS(X) \
  X(AllocateMemory) X(FreeMemory) X(MapMemory) X(UnmapMemory) X(FlushMappedMemoryRanges) X(CreateBuffer) X(DestroyBuffer) X(GetBufferMemoryRequirements) X(BindBufferMemory) \
  X(CreateImage) X(DestroyImage) X(GetImageMemoryRequirements) X(BindImageMemory) X(CreateImageView) X(DestroyImageView) X(CreateSampler) X(DestroySampler) \
  X(CreateShaderModule) X(DestroyShaderModule) X(CreatePipelineLayout) X(DestroyPipelineLayout) X(CreateGraphicsPipelines) X(CreateComputePipelines) X(DestroyPipeline) \
  X(CreateDescriptorSetLayout) X(DestroyDescriptorSetLayout) X(CreateDescriptorPool) X(DestroyDescriptorPool) X(AllocateDescriptorSets) X(UpdateDescriptorSets) \
  X(CreateRenderPass) X(DestroyRenderPass) X(CreateFramebuffer) X(DestroyFramebuffer) X(CmdBeginRenderPass) X(CmdNextSubpass) X(CmdEndRenderPass) \
  X(CmdBindPipeline) X(CmdBindDescriptorSets) X(CmdBindVertexBuffers) X(CmdBindIndexBuffer) X(CmdPushConstants) X(CmdSetViewport) X(CmdSetScissor) X(CmdClearAttachments) X(CmdSetDepthBias) \
  X(CmdDraw) X(CmdDrawIndexed) X(CmdDrawIndexedIndirect) X(CmdDispatch) X(CmdDispatchIndirect) X(CmdCopyBuffer) X(CmdCopyBufferToImage) X(CmdCopyImage) X(CmdBlitImage) X(CmdFillBuffer) X(CmdPipelineBarrier)

/** Something Vulkan would not do. */
struct Refused : std::runtime_error { using std::runtime_error::runtime_error; };
inline void check(VkResult r, const char* what) { if (r < 0) throw Refused(std::string(what) + ": Vulkan says " + std::to_string((int)r)); }

struct Calls {
#define X(n) PFN_vk##n n = nullptr;
  FLEX_CALLS(X) FLEX_DEVICE_CALLS(X)
#undef X
  /** With what core 1.1 has not: null where the game did not say it is there. */
  PFN_vkCmdDrawIndexedIndirectCount CmdDrawIndexedIndirectCount = nullptr;
};

class Gpu;
/** A stretch of the card's memory; `at` is where a processor sees it, if it can. */
struct Memory {
  VkDeviceMemory from = VK_NULL_HANDLE;
  VkDeviceSize offset = 0, size = 0;
  uint8_t* at = nullptr;
  uint32_t block = ~0u;
};
struct Buffer {
  VkBuffer buffer = VK_NULL_HANDLE;
  VkDeviceSize size = 0;
  Memory memory;
  explicit operator bool() const { return buffer != VK_NULL_HANDLE; }
};
struct Image {
  VkImage image = VK_NULL_HANDLE;
  VkImageView view = VK_NULL_HANDLE;
  VkFormat format = VK_FORMAT_UNDEFINED;
  uint32_t width = 0, height = 0, layers = 1, levels = 1;
  VkSampleCountFlagBits samples = VK_SAMPLE_COUNT_1_BIT;
  Memory memory;
  explicit operator bool() const { return image != VK_NULL_HANDLE; }
};
struct ImageWish {
  VkFormat format = VK_FORMAT_R8G8B8A8_UNORM;
  uint32_t width = 1, height = 1, layers = 1, levels = 1;
  VkImageUsageFlags usage = VK_IMAGE_USAGE_SAMPLED_BIT | VK_IMAGE_USAGE_TRANSFER_DST_BIT;
  VkSampleCountFlagBits samples = VK_SAMPLE_COUNT_1_BIT;
  VkImageViewType view = VK_IMAGE_VIEW_TYPE_2D;
  VkImageAspectFlags aspect = VK_IMAGE_ASPECT_COLOR_BIT;
  VkImageCreateFlags flags = 0;
};
/** Where memory is to lie: with the card alone; where a processor writes and the card reads; or nowhere at all, for a picture that lives within one pass, on a card that draws in tiles. */
enum class Where { card, sent, within };

class Gpu {
 public:
  Host host;
  Calls vk;
  VkPhysicalDeviceProperties card{};

  explicit Gpu(const Host& h) : host(h), later_(std::max(1u, h.slots)), sent_(std::max(1u, h.slots)) {
#define X(n) vk.n = (PFN_vk##n)h.get(h.instance, "vk" #n); if (!vk.n) throw Refused("Vulkan has no vk" #n);
    FLEX_CALLS(X)
#undef X
    const auto from = (PFN_vkGetDeviceProcAddr)h.get(h.instance, "vkGetDeviceProcAddr");
#define X(n) vk.n = (PFN_vk##n)from(h.device, "vk" #n); if (!vk.n) throw Refused("Vulkan has no vk" #n);
    FLEX_DEVICE_CALLS(X)
#undef X
    if (h.drawCount) {
      vk.CmdDrawIndexedIndirectCount = (PFN_vkCmdDrawIndexedIndirectCount)from(h.device, "vkCmdDrawIndexedIndirectCount");
      if (!vk.CmdDrawIndexedIndirectCount) vk.CmdDrawIndexedIndirectCount = (PFN_vkCmdDrawIndexedIndirectCount)from(h.device, "vkCmdDrawIndexedIndirectCountKHR");
    }
    vk.GetPhysicalDeviceProperties(h.card, &card);
    vk.GetPhysicalDeviceMemoryProperties(h.card, &types_);
  }
  Gpu(const Gpu&) = delete;
  Gpu& operator=(const Gpu&) = delete;
  /** The card must be done with everything (`vkDeviceWaitIdle`). */
  ~Gpu() {
    for (auto& l : later_) { for (auto& f : l) f(); l.clear(); }
    for (auto& s : sent_) for (auto& b : s) drop(b);
    for (Block& b : blocks_) if (b.memory) vk.FreeMemory(host.device, b.memory, nullptr);
  }

  // ---- memory
  Buffer buffer(VkDeviceSize size, VkBufferUsageFlags usage, Where where = Where::card) {
    Buffer b;
    b.size = std::max<VkDeviceSize>(size, 16);
    VkBufferCreateInfo i{VK_STRUCTURE_TYPE_BUFFER_CREATE_INFO};
    i.size = b.size, i.usage = usage;
    check(vk.CreateBuffer(host.device, &i, nullptr, &b.buffer), "a buffer");
    VkMemoryRequirements r;
    vk.GetBufferMemoryRequirements(host.device, b.buffer, &r);
    b.memory = take(r, where, false);
    check(vk.BindBufferMemory(host.device, b.buffer, b.memory.from, b.memory.offset), "memory for a buffer");
    return b;
  }
  Image image(const ImageWish& w, Where where = Where::card) {
    Image o;
    o.format = w.format, o.width = w.width, o.height = w.height, o.layers = w.layers, o.levels = w.levels, o.samples = w.samples;
    VkImageCreateInfo i{VK_STRUCTURE_TYPE_IMAGE_CREATE_INFO};
    i.flags = w.flags, i.imageType = VK_IMAGE_TYPE_2D, i.format = w.format, i.extent = {w.width, w.height, 1}, i.mipLevels = w.levels, i.arrayLayers = w.layers, i.samples = w.samples, i.usage = w.usage;
    check(vk.CreateImage(host.device, &i, nullptr, &o.image), "a picture");
    VkMemoryRequirements r;
    vk.GetImageMemoryRequirements(host.device, o.image, &r);
    o.memory = take(r, where, true);
    check(vk.BindImageMemory(host.device, o.image, o.memory.from, o.memory.offset), "memory for a picture");
    o.view = view(o, w.view, w.aspect);
    return o;
  }
  VkImageView view(const Image& of, VkImageViewType type, VkImageAspectFlags aspect, uint32_t layer = 0, uint32_t layers = VK_REMAINING_ARRAY_LAYERS, uint32_t level = 0, uint32_t levels = VK_REMAINING_MIP_LEVELS) {
    VkImageViewCreateInfo v{VK_STRUCTURE_TYPE_IMAGE_VIEW_CREATE_INFO};
    v.image = of.image, v.viewType = type, v.format = of.format, v.subresourceRange = {aspect, level, levels, layer, layers};
    VkImageView o;
    check(vk.CreateImageView(host.device, &v, nullptr, &o), "a view of a picture");
    return o;
  }
  void drop(Buffer& b) { if (b.buffer) vk.DestroyBuffer(host.device, b.buffer, nullptr), give(b.memory), b = {}; }
  void drop(Image& i) { if (i.image) { if (i.view) vk.DestroyImageView(host.device, i.view, nullptr); vk.DestroyImage(host.device, i.image, nullptr), give(i.memory), i = {}; } }
  /** Lets something go once the card is done with every frame that may still read it. (What is called then must not lean on a thing that may be gone itself; this `Gpu` is still there.) */
  void later(std::function<void()> f) { later_[slot_].push_back(std::move(f)); }
  void dropLater(Buffer& b) { if (b) later([this, b]() mutable { drop(b); }), b = {}; }
  void dropLater(Image& i) { if (i) later([this, i]() mutable { drop(i); }), i = {}; }

  // ---- a frame
  /** A new frame begins, whose slot the card is done with. Whoever owns this `Gpu` calls it, once a frame and before anything is recorded. */
  void begin(uint32_t slot) {
    slot_ = slot % (uint32_t)later_.size();
    std::vector<std::function<void()>> done;
    done.swap(later_[slot_]);
    for (auto& f : done) f();
    // (what was asked for in pieces last time is one piece now)
    auto& mine = sent_[slot_];
    if (mine.size() > 1) {
      VkDeviceSize all = 0;
      for (auto& b : mine) all += b.size, drop(b);
      mine.clear(), mine.push_back(buffer(all, SENT, Where::sent));
    }
    used_ = 0;
  }
  uint32_t slot() const { return slot_; }
  /** Room for this frame that a processor writes and the card reads, good until the frame's slot comes round again. */
  struct Sent { VkBuffer buffer; VkDeviceSize offset; uint8_t* at; };
  Sent sent(VkDeviceSize size, VkDeviceSize align = 16) {
    auto& mine = sent_[slot_];
    align = std::max<VkDeviceSize>(align, 16);
    if (!mine.empty()) {
      const VkDeviceSize o = (used_ + align - 1) / align * align;
      if (o + size <= mine.back().size) { used_ = o + size; return {mine.back().buffer, o, mine.back().memory.at + o}; }
    }
    mine.push_back(buffer(std::max<VkDeviceSize>(size, mine.empty() ? 1 << 20 : mine.back().size), SENT, Where::sent));
    used_ = size;
    return {mine.back().buffer, 0, mine.back().memory.at};
  }
  template <class T> Sent sent(const T* from, size_t n, VkDeviceSize align = 16) { Sent s = sent(n * sizeof(T), align); if (n) std::memcpy(s.at, from, n * sizeof(T)); return s; }
  /** Bytes into a buffer of the card's, copied when `cmd` runs. What reads them after waits by a barrier of its own. */
  void put(VkCommandBuffer cmd, VkBuffer to, VkDeviceSize offset, const void* from, VkDeviceSize size) {
    if (!size) return;
    const Sent s = sent((const uint8_t*)from, size);
    const VkBufferCopy c{s.offset, offset, size};
    vk.CmdCopyBuffer(cmd, s.buffer, to, 1, &c);
  }
  void barrier(VkCommandBuffer cmd, VkPipelineStageFlags from, VkAccessFlags wrote, VkPipelineStageFlags to, VkAccessFlags reads) {
    VkMemoryBarrier b{VK_STRUCTURE_TYPE_MEMORY_BARRIER};
    b.srcAccessMask = wrote, b.dstAccessMask = reads;
    vk.CmdPipelineBarrier(cmd, from, to, 0, 1, &b, 0, nullptr, 0, nullptr);
  }
  void turn(VkCommandBuffer cmd, VkImage i, VkImageLayout was, VkImageLayout is, VkPipelineStageFlags from, VkAccessFlags wrote, VkPipelineStageFlags to, VkAccessFlags reads, VkImageAspectFlags aspect = VK_IMAGE_ASPECT_COLOR_BIT, uint32_t level = 0, uint32_t levels = VK_REMAINING_MIP_LEVELS, uint32_t layer = 0, uint32_t layers = VK_REMAINING_ARRAY_LAYERS) {
    VkImageMemoryBarrier b{VK_STRUCTURE_TYPE_IMAGE_MEMORY_BARRIER};
    b.srcAccessMask = wrote, b.dstAccessMask = reads, b.oldLayout = was, b.newLayout = is, b.srcQueueFamilyIndex = b.dstQueueFamilyIndex = VK_QUEUE_FAMILY_IGNORED, b.image = i, b.subresourceRange = {aspect, level, levels, layer, layers};
    vk.CmdPipelineBarrier(cmd, from, to, 0, 0, nullptr, 0, nullptr, 1, &b);
  }

  // ---- making things
  VkSampler sampler(VkFilter filter, VkSamplerAddressMode at, float aniso = 0, bool compares = false, VkBorderColor border = VK_BORDER_COLOR_FLOAT_OPAQUE_BLACK) {
    VkSamplerCreateInfo i{VK_STRUCTURE_TYPE_SAMPLER_CREATE_INFO};
    i.magFilter = i.minFilter = filter, i.mipmapMode = filter == VK_FILTER_LINEAR ? VK_SAMPLER_MIPMAP_MODE_LINEAR : VK_SAMPLER_MIPMAP_MODE_NEAREST, i.addressModeU = i.addressModeV = i.addressModeW = at, i.maxLod = VK_LOD_CLAMP_NONE, i.borderColor = border;
    if (aniso > 1 && host.features.samplerAnisotropy) i.anisotropyEnable = VK_TRUE, i.maxAnisotropy = std::min(aniso, card.limits.maxSamplerAnisotropy);
    // (depth is 1 near and 0 far off: what is lit is at least as near to the light as what threw the shadow)
    if (compares) i.compareEnable = VK_TRUE, i.compareOp = VK_COMPARE_OP_GREATER_OR_EQUAL;
    VkSampler s;
    check(vk.CreateSampler(host.device, &i, nullptr, &s), "a sampler");
    return s;
  }
  VkShaderModule shader(const uint32_t* code, size_t bytes) {
    VkShaderModuleCreateInfo i{VK_STRUCTURE_TYPE_SHADER_MODULE_CREATE_INFO};
    i.codeSize = bytes, i.pCode = code;
    VkShaderModule m;
    check(vk.CreateShaderModule(host.device, &i, nullptr, &m), "a shader");
    return m;
  }
  struct Bound { uint32_t at; VkDescriptorType type; VkShaderStageFlags stages; uint32_t many = 1; };
  VkDescriptorSetLayout layout(const std::vector<Bound>& bs) {
    std::vector<VkDescriptorSetLayoutBinding> v;
    for (const Bound& b : bs) v.push_back({b.at, b.type, b.many, b.stages, nullptr});
    VkDescriptorSetLayoutCreateInfo i{VK_STRUCTURE_TYPE_DESCRIPTOR_SET_LAYOUT_CREATE_INFO};
    i.bindingCount = (uint32_t)v.size(), i.pBindings = v.data();
    VkDescriptorSetLayout l;
    check(vk.CreateDescriptorSetLayout(host.device, &i, nullptr, &l), "a layout of descriptors");
    return l;
  }
  /** As many sets of one layout as asked for, out of a pool of their own. */
  VkDescriptorPool sets(VkDescriptorSetLayout l, const std::vector<Bound>& bs, uint32_t n, VkDescriptorSet* out) {
    std::vector<VkDescriptorPoolSize> v;
    for (const Bound& b : bs) v.push_back({b.type, b.many * n});
    VkDescriptorPoolCreateInfo i{VK_STRUCTURE_TYPE_DESCRIPTOR_POOL_CREATE_INFO};
    i.maxSets = n, i.poolSizeCount = (uint32_t)v.size(), i.pPoolSizes = v.data();
    VkDescriptorPool p;
    check(vk.CreateDescriptorPool(host.device, &i, nullptr, &p), "a pool of descriptors");
    const std::vector<VkDescriptorSetLayout> ls(n, l);
    VkDescriptorSetAllocateInfo a{VK_STRUCTURE_TYPE_DESCRIPTOR_SET_ALLOCATE_INFO};
    a.descriptorPool = p, a.descriptorSetCount = n, a.pSetLayouts = ls.data();
    check(vk.AllocateDescriptorSets(host.device, &a, out), "sets of descriptors");
    return p;
  }
  void bind(VkDescriptorSet s, uint32_t at, VkDescriptorType type, VkBuffer b, VkDeviceSize offset = 0, VkDeviceSize size = VK_WHOLE_SIZE) {
    const VkDescriptorBufferInfo i{b, offset, size};
    VkWriteDescriptorSet w{VK_STRUCTURE_TYPE_WRITE_DESCRIPTOR_SET};
    w.dstSet = s, w.dstBinding = at, w.descriptorCount = 1, w.descriptorType = type, w.pBufferInfo = &i;
    vk.UpdateDescriptorSets(host.device, 1, &w, 0, nullptr);
  }
  void bind(VkDescriptorSet s, uint32_t at, VkSampler sampler, VkImageView view, VkImageLayout layout = VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL) {
    const VkDescriptorImageInfo i{sampler, view, layout};
    VkWriteDescriptorSet w{VK_STRUCTURE_TYPE_WRITE_DESCRIPTOR_SET};
    w.dstSet = s, w.dstBinding = at, w.descriptorCount = 1, w.descriptorType = VK_DESCRIPTOR_TYPE_COMBINED_IMAGE_SAMPLER, w.pImageInfo = &i;
    vk.UpdateDescriptorSets(host.device, 1, &w, 0, nullptr);
  }
  /** A picture of the pass that is being drawn, which a later step of the pass reads at its own place. */
  void bindInput(VkDescriptorSet s, uint32_t at, VkImageView view, VkImageLayout layout = VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL) {
    const VkDescriptorImageInfo i{VK_NULL_HANDLE, view, layout};
    VkWriteDescriptorSet w{VK_STRUCTURE_TYPE_WRITE_DESCRIPTOR_SET};
    w.dstSet = s, w.dstBinding = at, w.descriptorCount = 1, w.descriptorType = VK_DESCRIPTOR_TYPE_INPUT_ATTACHMENT, w.pImageInfo = &i;
    vk.UpdateDescriptorSets(host.device, 1, &w, 0, nullptr);
  }
  VkPipelineLayout pipes(std::initializer_list<VkDescriptorSetLayout> sets, uint32_t pushed = 0, VkShaderStageFlags stages = VK_SHADER_STAGE_VERTEX_BIT | VK_SHADER_STAGE_FRAGMENT_BIT) {
    const VkPushConstantRange r{stages, 0, pushed};
    VkPipelineLayoutCreateInfo i{VK_STRUCTURE_TYPE_PIPELINE_LAYOUT_CREATE_INFO};
    i.setLayoutCount = (uint32_t)sets.size(), i.pSetLayouts = sets.begin(), i.pushConstantRangeCount = pushed ? 1 : 0, i.pPushConstantRanges = &r;
    VkPipelineLayout l;
    check(vk.CreatePipelineLayout(host.device, &i, nullptr, &l), "a layout of a pipeline");
    return l;
  }
  /** The first of some formats that a picture may have for what it is to be used for. */
  VkFormat best(std::initializer_list<VkFormat> of, VkFormatFeatureFlags wants) {
    for (VkFormat f : of) { VkFormatProperties p; vk.GetPhysicalDeviceFormatProperties(host.card, f, &p); if ((p.optimalTilingFeatures & wants) == wants) return f; }
    return VK_FORMAT_UNDEFINED;
  }
  /** How much of the card's memory is taken, in bytes, and how much of that is in use; without what lives within a pass alone, where a card has such memory, for it is never there. */
  VkDeviceSize taken() const { VkDeviceSize s = 0; for (const Block& b : blocks_) if (there(b)) s += b.size; return s; }
  VkDeviceSize inUse() const { VkDeviceSize s = 0; for (const Block& b : blocks_) if (there(b)) { s += b.size; for (const Free& f : b.free) s -= f.size; } return s; }

 private:
  static constexpr VkBufferUsageFlags SENT = VK_BUFFER_USAGE_TRANSFER_SRC_BIT | VK_BUFFER_USAGE_UNIFORM_BUFFER_BIT | VK_BUFFER_USAGE_STORAGE_BUFFER_BIT | VK_BUFFER_USAGE_INDIRECT_BUFFER_BIT | VK_BUFFER_USAGE_VERTEX_BUFFER_BIT | VK_BUFFER_USAGE_INDEX_BUFFER_BIT;
  struct Free { VkDeviceSize offset, size; };
  struct Block { VkDeviceMemory memory = VK_NULL_HANDLE; VkDeviceSize size = 0; uint32_t type = 0; bool pictures = false; uint8_t* at = nullptr; std::vector<Free> free; };
  VkPhysicalDeviceMemoryProperties types_{};
  std::vector<Block> blocks_;
  std::vector<std::vector<std::function<void()>>> later_;
  std::vector<std::vector<Buffer>> sent_;
  VkDeviceSize used_ = 0;
  uint32_t slot_ = 0;

  bool there(const Block& b) const { return b.memory && !(types_.memoryTypes[b.type].propertyFlags & VK_MEMORY_PROPERTY_LAZILY_ALLOCATED_BIT); }
  uint32_t type(uint32_t bits, Where where) const {
    // (a card whose own memory a processor can write is sent things there; else they go through the machine's)
    const VkMemoryPropertyFlags wants[3][3] = {{VK_MEMORY_PROPERTY_DEVICE_LOCAL_BIT, 0, 0},
                                               {VK_MEMORY_PROPERTY_HOST_VISIBLE_BIT | VK_MEMORY_PROPERTY_HOST_COHERENT_BIT | VK_MEMORY_PROPERTY_DEVICE_LOCAL_BIT, VK_MEMORY_PROPERTY_HOST_VISIBLE_BIT | VK_MEMORY_PROPERTY_HOST_COHERENT_BIT, VK_MEMORY_PROPERTY_HOST_VISIBLE_BIT | VK_MEMORY_PROPERTY_HOST_COHERENT_BIT},
                                               {VK_MEMORY_PROPERTY_DEVICE_LOCAL_BIT | VK_MEMORY_PROPERTY_LAZILY_ALLOCATED_BIT, VK_MEMORY_PROPERTY_DEVICE_LOCAL_BIT, 0}};
    for (VkMemoryPropertyFlags w : wants[(int)where]) for (uint32_t i = 0; i < types_.memoryTypeCount; i++) if (bits >> i & 1 && (types_.memoryTypes[i].propertyFlags & w) == w) return i;
    throw Refused("no memory of the sort that is wanted");
  }
  Memory take(const VkMemoryRequirements& r, Where where, bool pictures) {
    const uint32_t t = type(r.memoryTypeBits, where);
    const bool seen = where == Where::sent;
    for (uint32_t i = 0; i < blocks_.size(); i++) {
      Block& b = blocks_[i];
      // (pictures and buffers in blocks of their own: some cards want them pages apart)
      if (!b.memory || b.type != t || b.pictures != pictures || (seen && !b.at)) continue;
      for (size_t k = 0; k < b.free.size(); k++) {
        const Free f = b.free[k];
        const VkDeviceSize o = (f.offset + r.alignment - 1) / r.alignment * r.alignment, end = o + r.size;
        if (end > f.offset + f.size) continue;
        b.free.erase(b.free.begin() + k);
        if (f.offset + f.size > end) b.free.insert(b.free.begin() + k, {end, f.offset + f.size - end});
        if (o > f.offset) b.free.insert(b.free.begin() + k, {f.offset, o - f.offset});
        return {b.memory, o, r.size, b.at ? b.at + o : nullptr, i};
      }
    }
    Block b;
    const VkDeviceSize heap = types_.memoryHeaps[types_.memoryTypes[t].heapIndex].size, usual = std::min<VkDeviceSize>(heap / 16, seen ? 8 << 20 : 32 << 20);
    b.size = r.size > usual / 2 ? r.size : usual, b.type = t, b.pictures = pictures;
    VkMemoryAllocateInfo a{VK_STRUCTURE_TYPE_MEMORY_ALLOCATE_INFO};
    a.allocationSize = b.size, a.memoryTypeIndex = t;
    check(vk.AllocateMemory(host.device, &a, nullptr, &b.memory), "memory of the card");
    if (seen) check(vk.MapMemory(host.device, b.memory, 0, VK_WHOLE_SIZE, 0, (void**)&b.at), "memory to be written");
    b.free.push_back({0, b.size});
    uint32_t i = 0;
    while (i < blocks_.size() && blocks_[i].memory) i++;
    if (i == blocks_.size()) blocks_.push_back(std::move(b));
    else blocks_[i] = std::move(b);
    return take(r, where, pictures);
  }
  void give(const Memory& m) {
    if (m.block == ~0u) return;
    Block& b = blocks_[m.block];
    size_t k = 0;
    while (k < b.free.size() && b.free[k].offset < m.offset) k++;
    b.free.insert(b.free.begin() + k, {m.offset, m.size});
    if (k + 1 < b.free.size() && b.free[k].offset + b.free[k].size == b.free[k + 1].offset) b.free[k].size += b.free[k + 1].size, b.free.erase(b.free.begin() + k + 1);
    if (k && b.free[k - 1].offset + b.free[k - 1].size == b.free[k].offset) b.free[k - 1].size += b.free[k].size, b.free.erase(b.free.begin() + k);
    if (b.free.size() == 1 && b.free[0].size == b.size) vk.FreeMemory(host.device, b.memory, nullptr), b = {};
  }
};

/** What a pipeline that draws is like; what is not said is as most are: triangles, seen from in front, solid, nearer wins. */
struct Pipe {
  VkPipelineLayout layout = VK_NULL_HANDLE;
  VkRenderPass pass = VK_NULL_HANDLE;
  uint32_t subpass = 0;
  VkShaderModule vertex = VK_NULL_HANDLE, fragment = VK_NULL_HANDLE;
  std::vector<VkVertexInputBindingDescription> runs;
  std::vector<VkVertexInputAttributeDescription> inputs;
  VkPrimitiveTopology topology = VK_PRIMITIVE_TOPOLOGY_TRIANGLE_LIST;
  VkCullModeFlags cull = VK_CULL_MODE_BACK_BIT;
  VkSampleCountFlagBits samples = VK_SAMPLE_COUNT_1_BIT;
  bool depth = true, writes = true, biased = false, clamps = false, covers = false;
  VkCompareOp nearer = VK_COMPARE_OP_GREATER_OR_EQUAL;
  /** One to a picture that is drawn into. */
  std::vector<VkPipelineColorBlendAttachmentState> blends;
  const VkSpecializationInfo* vertexSays = nullptr;
  const VkSpecializationInfo* fragmentSays = nullptr;

  static VkPipelineColorBlendAttachmentState solid(VkColorComponentFlags mask = 0xf) { VkPipelineColorBlendAttachmentState b{}; b.colorWriteMask = mask; return b; }
  /** What is see-through, its colour already less by as much as it lets through. */
  static VkPipelineColorBlendAttachmentState over() { auto b = solid(); b.blendEnable = VK_TRUE, b.srcColorBlendFactor = b.srcAlphaBlendFactor = VK_BLEND_FACTOR_ONE, b.dstColorBlendFactor = b.dstAlphaBlendFactor = VK_BLEND_FACTOR_ONE_MINUS_SRC_ALPHA; return b; }

  /** Whether what is seen through leaves the second picture alone (`independentBlend`): then its shader need say nothing of ink. Else it blends nothing over it, which costs as much as if it were something. */
  static bool spares(const Gpu& g) { return g.host.features.independentBlend; }
  /** What is see-through, where there is a second picture and where there is none. */
  static std::vector<VkPipelineColorBlendAttachmentState> through(const Gpu& g, bool ink) {
    std::vector<VkPipelineColorBlendAttachmentState> b{over()};
    if (ink) b.push_back(spares(g) ? solid(0) : over());
    return b;
  }

  VkPipeline make(Gpu& g) const {
    VkPipelineShaderStageCreateInfo s[2]{};
    s[0].sType = s[1].sType = VK_STRUCTURE_TYPE_PIPELINE_SHADER_STAGE_CREATE_INFO, s[0].stage = VK_SHADER_STAGE_VERTEX_BIT, s[1].stage = VK_SHADER_STAGE_FRAGMENT_BIT, s[0].module = vertex, s[1].module = fragment, s[0].pName = s[1].pName = "main", s[0].pSpecializationInfo = vertexSays, s[1].pSpecializationInfo = fragmentSays;
    VkPipelineVertexInputStateCreateInfo v{VK_STRUCTURE_TYPE_PIPELINE_VERTEX_INPUT_STATE_CREATE_INFO};
    v.vertexBindingDescriptionCount = (uint32_t)runs.size(), v.pVertexBindingDescriptions = runs.data(), v.vertexAttributeDescriptionCount = (uint32_t)inputs.size(), v.pVertexAttributeDescriptions = inputs.data();
    VkPipelineInputAssemblyStateCreateInfo a{VK_STRUCTURE_TYPE_PIPELINE_INPUT_ASSEMBLY_STATE_CREATE_INFO};
    a.topology = topology;
    VkPipelineViewportStateCreateInfo w{VK_STRUCTURE_TYPE_PIPELINE_VIEWPORT_STATE_CREATE_INFO};
    w.viewportCount = w.scissorCount = 1;
    VkPipelineRasterizationStateCreateInfo r{VK_STRUCTURE_TYPE_PIPELINE_RASTERIZATION_STATE_CREATE_INFO};
    r.cullMode = cull, r.frontFace = VK_FRONT_FACE_COUNTER_CLOCKWISE, r.lineWidth = 1, r.depthBiasEnable = biased, r.depthClampEnable = clamps && g.host.features.depthClamp;
    VkPipelineMultisampleStateCreateInfo m{VK_STRUCTURE_TYPE_PIPELINE_MULTISAMPLE_STATE_CREATE_INFO};
    m.rasterizationSamples = samples, m.alphaToCoverageEnable = covers;
    VkPipelineDepthStencilStateCreateInfo d{VK_STRUCTURE_TYPE_PIPELINE_DEPTH_STENCIL_STATE_CREATE_INFO};
    d.depthTestEnable = depth, d.depthWriteEnable = depth && writes, d.depthCompareOp = nearer;
    VkPipelineColorBlendStateCreateInfo b{VK_STRUCTURE_TYPE_PIPELINE_COLOR_BLEND_STATE_CREATE_INFO};
    b.attachmentCount = (uint32_t)blends.size(), b.pAttachments = blends.data();
    const VkDynamicState moving[3] = {VK_DYNAMIC_STATE_VIEWPORT, VK_DYNAMIC_STATE_SCISSOR, VK_DYNAMIC_STATE_DEPTH_BIAS};
    VkPipelineDynamicStateCreateInfo y{VK_STRUCTURE_TYPE_PIPELINE_DYNAMIC_STATE_CREATE_INFO};
    y.dynamicStateCount = biased ? 3 : 2, y.pDynamicStates = moving;
    VkGraphicsPipelineCreateInfo i{VK_STRUCTURE_TYPE_GRAPHICS_PIPELINE_CREATE_INFO};
    i.stageCount = fragment ? 2 : 1, i.pStages = s, i.pVertexInputState = &v, i.pInputAssemblyState = &a, i.pViewportState = &w, i.pRasterizationState = &r, i.pMultisampleState = &m, i.pDepthStencilState = &d, i.pColorBlendState = &b, i.pDynamicState = &y, i.layout = layout, i.renderPass = pass, i.subpass = subpass;
    VkPipeline p;
    check(g.vk.CreateGraphicsPipelines(g.host.device, g.host.cache, 1, &i, nullptr, &p), "a pipeline");
    return p;
  }
};

/** One large buffer of the card's, given out in stretches: what is drawn together lies together, and is bound once. It can be several side by side (`units` is the bytes a thing has in each), and a thing then has the same number in all of them. */
class Store {
 public:
  Store(Gpu& g, VkBufferUsageFlags usage, std::vector<uint32_t> units) : g_(g), usage_(usage | VK_BUFFER_USAGE_TRANSFER_DST_BIT | VK_BUFFER_USAGE_TRANSFER_SRC_BIT), units_(std::move(units)), all_(units_.size()), free_(std::make_shared<std::vector<Run>>()) {}
  ~Store() { for (Buffer& b : all_) g_.dropLater(b); }
  Store(const Store&) = delete;
  Store& operator=(const Store&) = delete;
  /** None before anything was taken. */
  VkBuffer buffer(size_t i = 0) const { return all_[i].buffer; }
  /** So many things in a row; the number of the first. The buffers may be other ones after this: what was in them is copied over by `cmd`. */
  uint32_t take(VkCommandBuffer cmd, uint32_t n) {
    auto& free = *free_;
    for (size_t k = 0; k < free.size(); k++) if (free[k].n >= n) {
      const uint32_t at = free[k].at;
      free[k].at += n, free[k].n -= n;
      if (!free[k].n) free.erase(free.begin() + k);
      return at;
    }
    grow(cmd, size_ + std::max({n, size_, (1u << 20) / units_[0]}));
    return take(cmd, n);
  }
  /** Makes room for so many things in all. Whoever knows how much there will be asks for it before there is anything: a store that grows takes twice the memory and has the card copy all it holds. */
  void room(VkCommandBuffer cmd, uint32_t n) { if (n > size_) grow(cmd, n); }
  void put(VkCommandBuffer cmd, uint32_t at, const void* from, uint32_t n, size_t i = 0) { g_.put(cmd, all_[i].buffer, (VkDeviceSize)at * units_[i], from, (VkDeviceSize)n * units_[i]); }
  /** A stretch that is no longer drawn; it is given out again when the card is done with it. */
  void give(uint32_t at, uint32_t n) { if (n) g_.later([f = free_, at, n] { back(*f, at, n); }); }
  /** Bytes there are, and how many of them hold something. */
  VkDeviceSize size() const { return size_ * unit(); }
  VkDeviceSize used() const { VkDeviceSize s = size_; for (const Run& r : *free_) s -= r.n; return s * unit(); }

 private:
  struct Run { uint32_t at, n; };
  Gpu& g_;
  VkBufferUsageFlags usage_;
  std::vector<uint32_t> units_;
  uint32_t size_ = 0;
  std::vector<Buffer> all_;
  /** (what is given back later may outlive the store) */
  std::shared_ptr<std::vector<Run>> free_;
  VkDeviceSize unit() const { VkDeviceSize s = 0; for (uint32_t u : units_) s += u; return s; }
  void grow(VkCommandBuffer cmd, uint32_t to) {
    // (what was put there a moment ago has to have arrived)
    if (size_) g_.barrier(cmd, VK_PIPELINE_STAGE_TRANSFER_BIT, VK_ACCESS_TRANSFER_WRITE_BIT, VK_PIPELINE_STAGE_TRANSFER_BIT, VK_ACCESS_TRANSFER_READ_BIT);
    for (size_t i = 0; i < units_.size(); i++) {
      const Buffer b = g_.buffer((VkDeviceSize)to * units_[i], usage_);
      if (all_[i]) {
        const VkBufferCopy c{0, 0, (VkDeviceSize)size_ * units_[i]};
        g_.vk.CmdCopyBuffer(cmd, all_[i].buffer, b.buffer, 1, &c), g_.dropLater(all_[i]);
      }
      all_[i] = b;
    }
    if (size_) g_.barrier(cmd, VK_PIPELINE_STAGE_TRANSFER_BIT, VK_ACCESS_TRANSFER_WRITE_BIT, VK_PIPELINE_STAGE_TRANSFER_BIT, VK_ACCESS_TRANSFER_WRITE_BIT);
    const uint32_t was = size_;
    size_ = to, back(*free_, was, to - was);
  }
  static void back(std::vector<Run>& free, uint32_t at, uint32_t n) {
    size_t k = 0;
    while (k < free.size() && free[k].at < at) k++;
    free.insert(free.begin() + k, {at, n});
    if (k + 1 < free.size() && free[k].at + free[k].n == free[k + 1].at) free[k].n += free[k + 1].n, free.erase(free.begin() + k + 1);
    if (k && free[k - 1].at + free[k - 1].n == free[k].at) free[k - 1].n += free[k].n, free.erase(free.begin() + k);
  }
};

}  // namespace v1_250d518d
}  // namespace flex
#endif  // FLEX_GPU_H
