// The look of flat triangles, drawn with Vulkan: ground, sky and what stands there. It has nothing of the pictures, the mixing and the relief of the other looks: a frame
// asks the shader of a pixel for one look into the shadow maps, and everything else is worked out once a triangle. `View` hands its calls on to this where the look is such a one.
#pragma once
#include "flexenv_view.h"
#include "makers.h"

namespace flexenv {

class Facets {
 public:
  Facets(flex::Gpu& gpu, flex::Stage& stage, const flex::Target& target, const std::string& model, const MadePtr& made, const ViewOptions& options);
  ~Facets();
  Facets(const Facets&) = delete;
  Facets& operator=(const Facets&) = delete;
  void target(const flex::Target& target);
  Answer<Dirty> change(Makers::Change c);
  void light(flex::Frame& frame, const State& state);
  void prepare(VkCommandBuffer cmd);
  /** What throws shadows into a map: between `stage.shadeBegin` and `stage.shadeEnd`. */
  void shade(VkCommandBuffer cmd, int map);
  void draw(VkCommandBuffer cmd);
  void waters(VkCommandBuffer cmd);
  void falls(VkCommandBuffer cmd);
  Marks& marks();

  double place = 0;
  /** The land as this thread has it, once it is made. */
  MadePtr mine;
  Drawing told;

 private:
  struct Inside;
  std::unique_ptr<Inside> in;
};

}  // namespace flexenv
