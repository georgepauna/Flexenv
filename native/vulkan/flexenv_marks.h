// What a game has pressed into the frost and the snow: prints and patches, as long as it lists them. It keeps the masks that say how each kind is shaped, and the picture of plain numbers by which a shader finds
// those that lie where it is (marks.ts reads both). For the view alone; a game calls `View::prints`, `View::patches` and `View::shape`.
#pragma once
#include "flexenv_kit.h"
#include "flexenv_view.h"

namespace flexenv {

class Marks {
 public:
  /** `flat`: for the look of flat triangles, whose prints have few sides and sharp edges. */
  Marks(flex::Gpu& gpu, bool flat);
  ~Marks();
  Marks(const Marks&) = delete;
  Marks& operator=(const Marks&) = delete;
  void prints(const std::vector<Print>& all);
  void patches(const std::vector<Patch>& all);
  void shape(const std::string& name, uint32_t wide, uint32_t high, const uint8_t* mask);
  /** Sends what is new, outside of any pass. */
  void prepare(VkCommandBuffer cmd);
  bool any() const { return !lies_.empty(); }
  /** Whether something is pressed into a stretch of ground, by its two corners. */
  bool in(float x0, float z0, float x1, float z1) const;

  /** The two pictures, and what they are looked at with. */
  VkImageView list() const { return list_.view; }
  VkImageView masks() const { return masks_.view; }
  VkSampler points = VK_NULL_HANDLE, smooth = VK_NULL_HANDLE;

 private:
  /** One mask, as its layer has it; `outline`: of a patch, as its game told it. */
  struct Mask { std::string name; Patch patch; std::vector<uint8_t> own; uint32_t wide = 0, high = 0; bool used = false, sent = false; };
  struct Lies { float x, z, toX, toZ, side, layer, deep, mirror; };
  /** The layer of a kind of print, less than 0 for none of that name. */
  int layerOf(const std::string& name);
  void lay();

  flex::Gpu& gpu;
  bool flat_, changed_ = true, begun_ = false;
  flex::Image list_, masks_;
  std::vector<Mask> kinds_;
  std::vector<Print> prints_;
  std::vector<Patch> patches_;
  std::vector<Lies> lies_;
  std::vector<float> told_;
  /** Squares of 16 m that have something of it in them, thrown on so many places. */
  std::array<bool, 1024> about_{};
};

}  // namespace flexenv
