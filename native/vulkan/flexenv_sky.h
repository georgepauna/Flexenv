// The sky of the view (flexenv_view.cpp): clear air by day and by night, stars, suns, moons and planets, clouds, and the small picture of all that which water mirrors.
//
// Marching through clouds is dear, so the whole sky is painted into a picture beforehand, a strip of it in each frame, and moved with the wind and
// the eye between two paintings; where the quality has steps to spare, what the eye sees of them is marched anew in each frame at half its size
// (src/three/clouds.ts says it for the browser, and has the shaders). What is painted follows from the moment alone: a state that is jumped to, or that stands still, has its whole sky painted at once.
#pragma once
#include "flexenv_kit.h"

namespace flexenv {

class SkyView {
 public:
  /** `steps` that a ray takes through the clouds the eye sees; 0 to paint them on the sky alone, less than 0 for as many as go with the quality. */
  /** `alone`: it paints the clouds of the whole sky for one who draws the sky otherwise (facets.cpp), and nothing else: `wish`, `take`, `prepare` and `seen`. */
  SkyView(flex::Gpu& gpu, flex::Stage& stage, int steps, bool alone = false);
  ~SkyView();
  SkyView(const SkyView&) = delete;
  SkyView& operator=(const SkyView&) = delete;
  void wish(kit::Wishes& wishes, const flex::Target& target);
  void dropPipes();
  /** Takes what the sky is drawn from. */
  void take(VkCommandBuffer cmd, const SkyPictures& pictures);
  /** Tells the shaders of a moment and paints what is due of it. `none`: a picture of nothing; `clouds`: the map of where they are, or nothing yet; `changed`: water has to mirror another sky by now. */
  void prepare(VkCommandBuffer cmd, const State& state, const Moment& now, VkImageView none, VkImageView clouds, bool changed);
  /** All of it, behind what is drawn already. How many calls that took, and triangles. */
  std::array<uint32_t, 2> draw(VkCommandBuffer cmd);
  /** The painted clouds, the last and the one before it: how far each has gone since, in kilometres, and how much of the last is seen; nothing where there are none. */
  struct Seen { VkImageView was = VK_NULL_HANDLE, is = VK_NULL_HANDLE; std::array<double, 2> wasGone{}, isGone{}; float mix = 1; bool there = false; };
  const Seen& seen() const { return shows_; }
  /** By which they are looked at: they go on round the sky, and end overhead. */
  VkSampler turning() const { return turning_; }
  /** What water mirrors. */
  const kit::Painted& mirror() const { return mirror_; }

 private:
  /** The clouds of the whole sky: round it across, and up it by the root of the height. How far they had gone when it was painted, and where the eye was. */
  struct Sheet : kit::Painted { std::array<double, 2> drift{}; flex::V3 eye; };
  flex::Gpu& gpu;
  flex::Stage& stage;
  bool only_;
  int asked_, steps_ = 0, slices_ = 0;
  Seen shows_;
  kit::Sets sets_;
  VkPipelineLayout pipes_ = VK_NULL_HANDLE;
  VkRenderPass strips_ = VK_NULL_HANDLE, whole_ = VK_NULL_HANDLE;
  VkSampler round_ = VK_NULL_HANDLE, turning_ = VK_NULL_HANDLE, edge_ = VK_NULL_HANDLE;
  VkPipeline day_ = VK_NULL_HANDLE, night_ = VK_NULL_HANDLE, stars_ = VK_NULL_HANDLE, bodies_[4]{}, layer_ = VK_NULL_HANDLE, painter_ = VK_NULL_HANDLE, own_ = VK_NULL_HANDLE, mirrors_ = VK_NULL_HANDLE;
  flex::Buffer dome_, field_;
  uint32_t many_ = 0;
  flex::Image veil_;
  /** A picture that has depth, which the shared `Gpu` has none of: it is looked after here. */
  struct { VkImage image = VK_NULL_HANDLE; VkDeviceMemory memory = VK_NULL_HANDLE; VkImageView view = VK_NULL_HANDLE; } block_;
  Sheet sheets_[3];
  /** Which of them is the one before the last; then come the last and the one that is being painted. `alone`: the last was painted at once, and the one before it is another sky. */
  int turn_ = 0;
  bool fresh_ = true, alone_ = true;
  int strip_;
  std::vector<double> last_, before_;
  double clock_ = -1, mirrored_ = -1e9;
  kit::Painted view_, mirror_;
  std::vector<double> seen_;
  struct Row { float at[4], right[4], up[4], tint[4], lamp[4]; };
  std::vector<std::pair<int, Row>> shown_;
  bool dark_ = false, starry_ = false, cloudy_ = false;

  void wishPainter(kit::Wishes& wishes);
  Sheet& sheet(int k) { return sheets_[(turn_ + k) % 3]; }
  std::array<double, 2> gone(const Sheet& s, const std::array<double, 2>& drift) const;
};

}  // namespace flexenv
