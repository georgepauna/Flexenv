// What falls from the sky or drifts through the air of the view (flexenv_view.cpp): rain with its splashes, snow, hail, dust, ash, spores and embers, and what floats in water.
//
// Cards go with the eye in a box that wraps round it, and the shaders say where in it each of them is (src/three/fall.ts, src/paint/fall.ts). That follows from the state and from where the eye is, never from
// what was drawn before: the same moment has the same flakes. A small map of the ground near by, made by a thread of the view's, tells where they land and which roof keeps them off.
#pragma once
#include "flexenv_things.h"

namespace flexenv {

class FallView {
 public:
  FallView(flex::Gpu& gpu, flex::Stage& stage, const std::string& look, std::function<void(double near, ThingsView::Make)> ask);
  ~FallView();
  FallView(const FallView&) = delete;
  FallView& operator=(const FallView&) = delete;
  void wish(kit::Wishes& wishes, const flex::Target& target);
  void dropPipes();
  /** The land is another. */
  void change() { version_++; }
  /** Metres to what a picture is of, before which there is to be little; and how the eye itself goes, m/s. */
  void tell(float clear, flex::V3 goes) { clear_ = clear, going_ = goes; }
  /** `calls`: draws a frame of this machine may take; `foam`: the picture of foam. */
  void prepare(VkCommandBuffer cmd, double place, const State& state, const Moment& now, double calls, VkImageView foam);
  /** All of it, after everything else that is seen through. How many calls that took, and triangles. */
  std::array<uint32_t, 2> draw(VkCommandBuffer cmd);
  /** Whether the map of the ground is still to come. */
  uint32_t coming() const { return wants_ ? 1 : 0; }

 private:
  /** Where a map is of, how wide its points are, and of which land. */
  struct Patch { double x = 0, z = 0, cell = 0; int version = -1; bool operator==(const Patch&) const = default; };
  flex::Gpu& gpu;
  flex::Stage& stage;
  std::string look_;
  std::function<void(double, ThingsView::Make)> ask_;
  /** Three to a slot: of what falls, of splashes and of sheets. */
  kit::Sets sets_;
  VkPipelineLayout pipes_ = VK_NULL_HANDLE;
  VkSampler round_ = VK_NULL_HANDLE, points_ = VK_NULL_HANDLE;
  std::array<VkPipeline, 3> by_{};
  flex::Buffer seeds_;
  flex::Image patch_;
  float patchAt_[4] = {0, 0, 0, 0};
  Patch is_, asked_;
  bool wants_ = false;
  int version_ = 0;
  float clear_ = 0;
  flex::V3 going_{};
  /** How many of each are drawn. */
  std::array<uint32_t, 3> many_{};

  void chart(double x, double z, double cell);
};

}  // namespace flexenv
