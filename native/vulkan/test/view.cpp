// Draws a place without a window, writes the picture and says how long it took: what the renderer is looked at with, on a desk and
// on a phone. `view out.png [--place hills/3] [--world fantasy] [--wide 256] [--size 960x600] [--eye x,z] [--up 1.7] [--way 200] [--tilt -12] [--to x,z] [--fov 55]
// [--day 196] [--hour 10] [--weather clear] [--hard 0.6] [--wind 8] [--time 0] [--clear 3] [--going x,y,z] [--heavens twins] [--look real] [--quality medium] [--shadow 0] [--plain] [--flat] [--still] [--check] [--frames 60] [--card 0] [--run] [--fly 40] [--round 3] [--bare] [--samples 4] [--things 0] [--grass 0] [--thick 0.5] [--counts] [--fine 60] [--close 47] [--own]`
// `--own`: the view makes the land itself, and is asked how high it is wherever another land of the same place is asked.
// `--works file.json`: with these works on it; `--later`: they are built once all is there, and the picture is taken when that is there too; `--undo`: and then they are taken away again; `--fell metres`: once all is there, the trees so near the eye are felled; `--stir`: they come and go, and a tree with them, in every
// second frame of a flight (`--fly`), and stand at its end. The picture is that of a place
// that had them, or had them not, from the beginning.
// `--wide`: metres along a side of the place; `--bare`: all but the ground, so that the time of a frame with it less that of one without is what it costs.
// `--lamp x,z,up,reach,strength,flicker`: a lamp of the frame, so high over ground or water; `--slab x,z,half as wide,r,g,b`: a slab of the buildings' material on the ground, to hold the light there to; `--person x,z`: somebody of three boxes who stands there and treads the grass. Either as often as wanted.
// `--frost`, `--snow`: how much frost there is, 0 to 1, and metres of snow. `--print paw,x,z,way,metres`: a print of that kind; `--track paw,x,z,way,metres,24`: so many of them, as something that size walks; `--lain x,z,way`: where somebody lay. Each as often as wanted.
// `--hard`: how hard it falls, 0 to 1; `--wind`: m/s of a wind that blows the way the eye looks; `--time`: what the clock says; `--clear`: metres before the eye with little of what falls in them; `--going`: how the eye goes, by which drops are drawn out.
// `--counts`: what the card's driver says of each pipeline it makes (instructions, registers), where it can.
// `--things`, `--grass`, `--thick`: `ViewOptions` has them: how far what stands on the land is drawn, how far grass, and how thick.
// `--land`: ground, water and sky without what stands on it, in a look that has its plants; `--face moon`: the eye looks where that stands; `--fire 1,5,1`: a fire so many metres to the right, ahead and up.
// `--flat`: no shade in corners; `--still`: an eye that does not get used to the light; `--run`: the waves go on; `--fly`: and the eye goes so many metres a second. `--film 24`: the last so many frames of a flight are written as well, `out-00.png` and so on, to count in them what flickers; `--round`: the eye goes round what it looks to, so many degrees from one frame to the next. The eye stands `up` metres over what is under it; it looks to a place, or a way in degrees from north, clockwise, and up.
#include "../flexenv_view.h"
#include "slab.h"
#include <cstring>
#include <chrono>
#include <cstdio>
#include <cstdlib>
#include <fstream>
#include <iterator>
#include <mutex>
#include <string>
#include <thread>
#ifdef _WIN32
#ifndef NOMINMAX
#define NOMINMAX
#endif
#include <windows.h>
#undef near
#undef far
#else
#include <dlfcn.h>
#endif
using namespace flex;
using Clock = std::chrono::steady_clock;
static double ms(Clock::time_point a, Clock::time_point b = Clock::now()) { return std::chrono::duration<double, std::milli>(b - a).count(); }

static void png(const char* name, const uint8_t* from, uint32_t w, uint32_t h) {
  // (taken out in one piece: byte by byte the memory of a card is read a hundred times as slowly)
  const std::vector<uint8_t> rgba(from, from + (size_t)w * h * 4);
  FILE* f = std::fopen(name, "wb");
  if (!f) { std::fprintf(stderr, "%s cannot be written\n", name); std::exit(1); }
  static uint32_t T[256];
  for (uint32_t i = 0; i < 256; i++) { uint32_t c = i; for (int k = 0; k < 8; k++) c = c & 1 ? 0xedb88320u ^ c >> 1 : c >> 1; T[i] = c; }
  const auto part = [&](const char* id, const std::vector<uint8_t>& d) {
    const auto four = [&](uint32_t v) { for (int s = 24; s >= 0; s -= 8) std::fputc(v >> s & 255, f); };
    uint32_t c = ~0u;
    four((uint32_t)d.size());
    for (int i = 0; i < 4; i++) c = T[(c ^ (uint8_t)id[i]) & 255] ^ c >> 8;
    for (uint8_t b : d) c = T[(c ^ b) & 255] ^ c >> 8;
    std::fwrite(id, 1, 4, f), std::fwrite(d.data(), 1, d.size(), f), four(~c);
  };
  std::fwrite("\x89PNG\r\n\x1a\n", 1, 8, f);
  part("IHDR", {(uint8_t)(w >> 24), (uint8_t)(w >> 16), (uint8_t)(w >> 8), (uint8_t)w, (uint8_t)(h >> 24), (uint8_t)(h >> 16), (uint8_t)(h >> 8), (uint8_t)h, 8, 2, 0, 0, 0});
  std::vector<uint8_t> raw, z{0x78, 1};
  for (uint32_t y = 0; y < h; y++) { raw.push_back(0); for (uint32_t x = 0; x < w; x++) for (int c = 0; c < 3; c++) raw.push_back(rgba[(y * w + x) * 4 + c]); }
  uint32_t a = 1, b = 0;
  for (uint8_t v : raw) a = (a + v) % 65521, b = (b + a) % 65521;
  for (size_t i = 0; i < raw.size(); i += 65535) {
    const uint32_t n = (uint32_t)std::min<size_t>(65535, raw.size() - i);
    for (uint8_t v : {(uint8_t)(i + n == raw.size()), (uint8_t)n, (uint8_t)(n >> 8), (uint8_t)~n, (uint8_t)(~n >> 8)}) z.push_back(v);
    z.insert(z.end(), raw.begin() + (ptrdiff_t)i, raw.begin() + (ptrdiff_t)(i + n));
  }
  for (uint32_t v : {b, a}) z.push_back((uint8_t)(v >> 8)), z.push_back((uint8_t)v);
  part("IDAT", z), part("IEND", {}), std::fclose(f);
}

static VKAPI_ATTR VkBool32 VKAPI_CALL says(VkDebugUtilsMessageSeverityFlagBitsEXT, VkDebugUtilsMessageTypeFlagsEXT, const VkDebugUtilsMessengerCallbackDataEXT* d, void* n) {
  // (a shader may tell the next more than that one asks for: the layer itself calls it no mistake)
  if (std::strstr(d->pMessage, "This is not invalid")) return VK_FALSE;
  if (++*(int*)n <= 12) std::fprintf(stderr, "%s\n", d->pMessage);
  return VK_FALSE;
}

/** Stands between the renderer and the driver where pipelines are made, and prints what the driver tells of them. */
namespace counted {
static PFN_vkGetInstanceProcAddr get;
static PFN_vkGetDeviceProcAddr from;
static PFN_vkCreateGraphicsPipelines make;
static VKAPI_ATTR VkResult VKAPI_CALL made(VkDevice d, VkPipelineCache c, uint32_t n, const VkGraphicsPipelineCreateInfo* i, const VkAllocationCallbacks* a, VkPipeline* o) {
  std::vector<VkGraphicsPipelineCreateInfo> l(i, i + n);
  for (auto& one : l) one.flags |= VK_PIPELINE_CREATE_CAPTURE_STATISTICS_BIT_KHR;
  const auto t = Clock::now();
  const VkResult r = make(d, c, n, l.data(), a, o);
  static int number = 0;
  static std::mutex one;
  const std::lock_guard<std::mutex> alone(one);
  for (uint32_t k = 0; r == VK_SUCCESS && k < n; k++) {
    std::printf("pipeline %d", number++);
    // (they come as they are done, and are known by what is told them)
    if (const auto* s = i[k].pStages[i[k].stageCount - 1].pSpecializationInfo) for (uint32_t e = 0; e < s->mapEntryCount; e++) if (const auto& m = s->pMapEntries[e]; m.constantID >= 18) std::printf("%s%u:%d", e && s->pMapEntries[e - 1].constantID >= 18 ? " " : ", told ", m.constantID, *(const int32_t*)((const char*)s->pData + m.offset));
    std::printf(", with %u inputs, made in %.0f ms\n", i[k].pVertexInputState->vertexAttributeDescriptionCount, ms(t));
    const auto parts = (PFN_vkGetPipelineExecutablePropertiesKHR)from(d, "vkGetPipelineExecutablePropertiesKHR");
    const auto numbers = (PFN_vkGetPipelineExecutableStatisticsKHR)from(d, "vkGetPipelineExecutableStatisticsKHR");
    VkPipelineInfoKHR pi{VK_STRUCTURE_TYPE_PIPELINE_INFO_KHR, nullptr, o[k]};
    uint32_t many = 0;
    parts(d, &pi, &many, nullptr);
    std::vector<VkPipelineExecutablePropertiesKHR> p(many, {VK_STRUCTURE_TYPE_PIPELINE_EXECUTABLE_PROPERTIES_KHR});
    parts(d, &pi, &many, p.data());
    for (uint32_t e = 0; e < many; e++) {
      VkPipelineExecutableInfoKHR ei{VK_STRUCTURE_TYPE_PIPELINE_EXECUTABLE_INFO_KHR, nullptr, o[k], e};
      uint32_t m = 0;
      numbers(d, &ei, &m, nullptr);
      std::vector<VkPipelineExecutableStatisticKHR> s(m, {VK_STRUCTURE_TYPE_PIPELINE_EXECUTABLE_STATISTIC_KHR});
      numbers(d, &ei, &m, s.data()), std::printf("  %s:", p[e].name);
      for (const auto& v : s) std::printf(" %s %.0f,", v.name, v.format == VK_PIPELINE_EXECUTABLE_STATISTIC_FORMAT_FLOAT64_KHR ? v.value.f64 : (double)v.value.u64);
      std::printf("\n");
    }
  }
  return r;
}
static VKAPI_ATTR PFN_vkVoidFunction VKAPI_CALL ofDevice(VkDevice d, const char* name) {
  const auto f = from(d, name);
  return std::string(name) == "vkCreateGraphicsPipelines" ? make = (PFN_vkCreateGraphicsPipelines)f, (PFN_vkVoidFunction)made : f;
}
static VKAPI_ATTR PFN_vkVoidFunction VKAPI_CALL ofInstance(VkInstance i, const char* name) {
  const auto f = get(i, name);
  return std::string(name) == "vkGetDeviceProcAddr" ? from = (PFN_vkGetDeviceProcAddr)f, (PFN_vkVoidFunction)ofDevice : f;
}
}  // namespace counted

int main(int argc, char** argv) {
  std::string out = argc > 1 ? argv[1] : "view.png", quality = "medium", place = "hills/3", look = "real", heavens, world, works;
  uint32_t W = 960, H = 600, which = ~0u;
  int frames = 60, shadow = -1, samples = 0, clouds = -1, film = 0;
  double x = 0, z = 0, up = 1.7, bearing = 0, tilt = 0, tx = 0, tz = 0, fly = 0, circle = 0, wide = 0, fine = 0, fell = 0;
  float fov = 55, close = 0;
  flexenv::ViewOptions options;
  bool validate = false, plain = false, hollows = true, still = false, land_ = false, to = false, tilted = false, run = false, bare = false, counts = false, own = false, later = false, undo = false, stir = false, lit = false;
  struct Stands { double x, z, up; Lamp lamp; };
  std::vector<Stands> stands;
  /** Slabs of what buildings are drawn with: the middle of the top and half as wide, and the colour. */
  struct Slab { float at[4], color[4]; };
  std::vector<Slab> slabs;
  std::string face;
  V3 fire{0, 4, 1};
  std::vector<std::array<float, 4>> trodden;
  double frost = -1, snow = -1;
  std::vector<flexenv::Print> prints;
  std::vector<flexenv::Patch> patches;
  /** How hard it falls, m/s of a wind that blows the way the eye looks, and what the clock says; metres before the eye that are kept clear of what falls, and how the eye goes. */
  double hard = -1, blows = -1, seconds = 0;
  float clears = 0;
  V3 going{};
  flexenv::Begins begins;
  begins.hour = 10, begins.weather = "clear";
  for (int i = 2; i < argc; i++) {
    const std::string k = argv[i];
    const char* v = i + 1 < argc ? argv[i + 1] : "";
    if (k == "--check") { validate = true; continue; }
    if (k == "--plain") { plain = true; continue; }
    if (k == "--run") { run = true; continue; }
    if (k == "--flat") { hollows = false; continue; }
    if (k == "--bare") { bare = true; continue; }
    if (k == "--counts") { counts = true; continue; }
    if (k == "--own") { own = true; continue; }
    if (k == "--later") { later = true; continue; }
    if (k == "--stir") { stir = true; continue; }
    if (k == "--undo") { later = undo = true; continue; }
    if (k == "--still") { still = true; continue; }
    if (k == "--land") { land_ = true; continue; }
    i++;
    if (k == "--quality") quality = v;
    else if (k == "--size") std::sscanf(v, "%ux%u", &W, &H);
    else if (k == "--frames") frames = std::atoi(v);
    else if (k == "--frost") frost = std::atof(v);
    else if (k == "--snow") snow = std::atof(v);
    else if (k == "--print" || k == "--track") {
      char kind[16] = "paw";
      double px = 0, pz = 0, to = 0, size = 0.3;
      int many = 1;
      std::sscanf(v, "%15[^,],%lf,%lf,%lf,%lf,%d", kind, &px, &pz, &to, &size, &many), to *= 3.14159265358979 / 180;
      // (a beast has two feet on a side, and sets the one behind nearly where the one before it was)
      const bool beast = kind[0] == 'p';
      const double step = size * (beast ? 2.6 : 2.4), aside = many > 1 ? size * (beast ? 0.7 : 0.38) : 0;
      for (int i = 0; i < many; i++) {
        const bool left = i % 2 == 0;
        const double on = step * i, by = (left ? -aside : aside) + size * 0.06 * std::sin(i * 2.4), turn = to + (left ? -0.09 : 0.09) + 0.05 * std::sin(i * 1.7);
        prints.push_back({px + std::sin(to) * on + std::cos(to) * by, pz - std::cos(to) * on + std::sin(to) * by, {std::sin(turn), -std::cos(turn)}, (float)size, kind, left});
      }
    }
    else if (k == "--lain") {
      double px = 0, pz = 0, to = 0;
      std::sscanf(v, "%lf,%lf,%lf", &px, &pz, &to), to *= 3.14159265358979 / 180;
      // (a head, shoulders, an arm thrown out, hips and legs, along the way it is told)
      static const double at[][2] = {{-0.12, 0.98}, {0.12, 0.98}, {0.14, 0.72}, {0.3, 0.66}, {0.74, 0.8}, {0.8, 0.68}, {0.34, 0.36}, {0.24, 0.0}, {0.3, -0.9}, {0.1, -0.95}, {0.0, -0.3}, {-0.16, -0.95}, {-0.36, -0.88}, {-0.25, 0.0}, {-0.38, 0.1}, {-0.32, 0.62}, {-0.14, 0.74}};
      flexenv::Patch p;
      for (const auto& a : at) p.outline.push_back({px + std::cos(to) * a[0] + std::sin(to) * a[1], pz + std::sin(to) * a[0] - std::cos(to) * a[1]});
      patches.push_back(p);
    }
    else if (k == "--hour") begins.hour = std::atof(v);
    else if (k == "--day") begins.day = std::atof(v);
    else if (k == "--weather") begins.weather = v;
    else if (k == "--look") look = v;
    else if (k == "--hard") hard = std::atof(v);
    else if (k == "--wind") blows = std::atof(v);
    else if (k == "--time") seconds = std::atof(v);
    else if (k == "--clear") clears = (float)std::atof(v);
    else if (k == "--going") std::sscanf(v, "%f,%f,%f", &going.x, &going.y, &going.z);
    else if (k == "--fov") fov = (float)std::atof(v);
    else if (k == "--shadow") shadow = std::atoi(v);
    else if (k == "--card") which = (uint32_t)std::atoi(v);
    else if (k == "--place") place = v;
    else if (k == "--heavens") heavens = v;
    else if (k == "--world") world = v;
    else if (k == "--works") { std::ifstream f(v); works.assign(std::istreambuf_iterator<char>(f), {}); }
    else if (k == "--fell") fell = std::atof(v), later = true;
    else if (k == "--wide") wide = std::atof(v);
    else if (k == "--fine") fine = std::atof(v);
    else if (k == "--samples") samples = std::atoi(v);
    else if (k == "--clouds") clouds = std::atoi(v);
    else if (k == "--things") options.things = (float)std::atof(v);
    else if (k == "--grass") options.grass = (float)std::atof(v);
    else if (k == "--thick") options.thick = (float)std::atof(v);
    else if (k == "--eye") std::sscanf(v, "%lf,%lf", &x, &z);
    else if (k == "--close") close = (float)std::atof(v);
    else if (k == "--up") up = std::atof(v);
    else if (k == "--face") face = v;
    else if (k == "--fire") std::sscanf(v, "%f,%f,%f", &fire.x, &fire.y, &fire.z), lit = true;
    else if (k == "--way") bearing = std::atof(v) * 3.14159265358979 / 180;
    else if (k == "--tilt") tilt = std::atof(v) * 3.14159265358979 / 180, tilted = true;
    else if (k == "--to") std::sscanf(v, "%lf,%lf", &tx, &tz), to = true;
    else if (k == "--lamp") {
      Stands l{0, 0, 1.2, {}};
      float bright = 6;
      l.lamp.reach = 12, std::sscanf(v, "%lf,%lf,%lf,%f,%f,%f", &l.x, &l.z, &l.up, &l.lamp.reach, &bright, &l.lamp.flicker), l.lamp.color = V3{1, 0.62f, 0.3f} * bright, stands.push_back(l);
    }
    else if (k == "--person") {
      // (two legs and what is over them, a metre of each)
      float px = 0, pz = 0;
      std::sscanf(v, "%f,%f", &px, &pz), trodden.push_back({px, pz, 0.6f, 0.3f});
      for (const float s : {-0.11f, 0.11f}) slabs.push_back({{px + s, 0.85f, pz, 0.075f}, {0.03f, 0.035f, 0.06f, 1}});
      slabs.push_back({{px, 1.6f, pz, 0.2f}, {0.35f, 0.1f, 0.06f, 1}});
    }
    else if (k == "--slab") {
      Slab l{{0, 0, 0, 2}, {0.2f, 0.2f, 0.2f, 1}};
      std::sscanf(v, "%f,%f,%f,%f,%f,%f", &l.at[0], &l.at[2], &l.at[3], &l.color[0], &l.color[1], &l.color[2]), slabs.push_back(l);
    }
    else if (k == "--fly") fly = std::atof(v), run = true;
    else if (k == "--round") circle = std::atof(v) * 3.14159265358979 / 180, run = true;
    else if (k == "--film") film = std::atoi(v);
    else { std::fprintf(stderr, "what is %s?\n", k.c_str()); return 2; }
  }

  // ---- a device, as a game would make it
#ifdef _WIN32
  const auto get = (PFN_vkGetInstanceProcAddr)(void*)GetProcAddress(LoadLibraryA("vulkan-1.dll"), "vkGetInstanceProcAddr");
#else
  const auto get = (PFN_vkGetInstanceProcAddr)dlsym(dlopen("libvulkan.so", RTLD_NOW), "vkGetInstanceProcAddr");
#endif
  VkApplicationInfo app{VK_STRUCTURE_TYPE_APPLICATION_INFO};
  app.apiVersion = VK_API_VERSION_1_1;
  VkInstanceCreateInfo ii{VK_STRUCTURE_TYPE_INSTANCE_CREATE_INFO};
  const char *layer = "VK_LAYER_KHRONOS_validation", *debug = VK_EXT_DEBUG_UTILS_EXTENSION_NAME;
  const VkValidationFeatureEnableEXT more[] = {VK_VALIDATION_FEATURE_ENABLE_SYNCHRONIZATION_VALIDATION_EXT};
  VkValidationFeaturesEXT vf{VK_STRUCTURE_TYPE_VALIDATION_FEATURES_EXT};
  vf.enabledValidationFeatureCount = 1, vf.pEnabledValidationFeatures = more;
  ii.pApplicationInfo = &app;
  if (validate) ii.pNext = &vf, ii.enabledLayerCount = 1, ii.ppEnabledLayerNames = &layer, ii.enabledExtensionCount = 1, ii.ppEnabledExtensionNames = &debug;
  VkInstance instance;
  check(((PFN_vkCreateInstance)get(nullptr, "vkCreateInstance"))(&ii, nullptr, &instance), "an instance");
#define I(n) const auto n = (PFN_##n)get(instance, #n)
  I(vkEnumeratePhysicalDevices); I(vkGetPhysicalDeviceProperties); I(vkGetPhysicalDeviceFeatures); I(vkCreateDevice); I(vkGetDeviceProcAddr);
  int wrong = 0, unlike = 0;
  if (validate) {
    VkDebugUtilsMessengerCreateInfoEXT m{VK_STRUCTURE_TYPE_DEBUG_UTILS_MESSENGER_CREATE_INFO_EXT};
    m.messageSeverity = VK_DEBUG_UTILS_MESSAGE_SEVERITY_WARNING_BIT_EXT | VK_DEBUG_UTILS_MESSAGE_SEVERITY_ERROR_BIT_EXT, m.messageType = VK_DEBUG_UTILS_MESSAGE_TYPE_VALIDATION_BIT_EXT | VK_DEBUG_UTILS_MESSAGE_TYPE_PERFORMANCE_BIT_EXT, m.pfnUserCallback = says, m.pUserData = &wrong;
    VkDebugUtilsMessengerEXT x;
    I(vkCreateDebugUtilsMessengerEXT);
    vkCreateDebugUtilsMessengerEXT(instance, &m, nullptr, &x);
  }
  uint32_t n = 8;
  VkPhysicalDevice cards[8];
  vkEnumeratePhysicalDevices(instance, &n, cards);
  uint32_t best = 0;
  for (uint32_t i = 0; i < n; i++) { VkPhysicalDeviceProperties p; vkGetPhysicalDeviceProperties(cards[i], &p); if (p.deviceType == VK_PHYSICAL_DEVICE_TYPE_DISCRETE_GPU) best = i; }
  if (which < n) best = which;
  VkPhysicalDeviceFeatures has, use{};
  vkGetPhysicalDeviceFeatures(cards[best], &has);
  use.samplerAnisotropy = has.samplerAnisotropy, use.multiDrawIndirect = has.multiDrawIndirect, use.drawIndirectFirstInstance = has.drawIndirectFirstInstance, use.depthClamp = has.depthClamp, use.textureCompressionBC = has.textureCompressionBC, use.textureCompressionETC2 = has.textureCompressionETC2;
  const float one = 1;
  VkDeviceQueueCreateInfo qi{VK_STRUCTURE_TYPE_DEVICE_QUEUE_CREATE_INFO};
  qi.queueCount = 1, qi.pQueuePriorities = &one;
  VkDeviceCreateInfo di{VK_STRUCTURE_TYPE_DEVICE_CREATE_INFO};
  di.queueCreateInfoCount = 1, di.pQueueCreateInfos = &qi, di.pEnabledFeatures = &use;
  VkPhysicalDevicePipelineExecutablePropertiesFeaturesKHR tells{VK_STRUCTURE_TYPE_PHYSICAL_DEVICE_PIPELINE_EXECUTABLE_PROPERTIES_FEATURES_KHR, nullptr, VK_TRUE};
  const char* extra = VK_KHR_PIPELINE_EXECUTABLE_PROPERTIES_EXTENSION_NAME;
  if (counts) di.pNext = &tells, di.enabledExtensionCount = 1, di.ppEnabledExtensionNames = &extra;
  Host host;
  check(vkCreateDevice(cards[best], &di, nullptr, &host.device), "a device");
  host.instance = instance, host.card = cards[best], host.get = get, host.features = use;
  if (counts) counted::get = get, host.get = counted::ofInstance;
#define D(n) const auto n = (PFN_##n)vkGetDeviceProcAddr(host.device, #n)
  D(vkGetDeviceQueue); D(vkCreateCommandPool); D(vkAllocateCommandBuffers); D(vkBeginCommandBuffer); D(vkEndCommandBuffer); D(vkQueueSubmit); D(vkCreateFence); D(vkWaitForFences); D(vkResetFences); D(vkDeviceWaitIdle); D(vkCreateQueryPool); D(vkCmdResetQueryPool); D(vkCmdWriteTimestamp); D(vkGetQueryPoolResults); D(vkCmdCopyImageToBuffer);
  VkQueue queue;
  vkGetDeviceQueue(host.device, 0, 0, &queue);

  Quality q = qualityOf(levelOf(quality.c_str()));
  if (plain) q.finish = false;
  if (shadow >= 0) q.shadow = shadow;
  if (samples > 0) q.samples = samples;
  const auto t0 = Clock::now();
  flexenv::Asked asked;
  asked.place = place.substr(0, place.find('/')), asked.seed = std::atof(place.c_str() + place.find('/') + 1);
  if (!heavens.empty()) asked.heavens = heavens;
  if (!world.empty()) asked.world = world;
  if (wide > 0) asked.size = wide;
  if (!works.empty() && !later && !stir) asked.works = works;
  const auto planned = flexenv::planned(asked);
  if (!planned) { std::fprintf(stderr, "%s\n", planned.why.c_str()); return 1; }
  std::printf("planned in %.0f ms\n", ms(t0));
  V3 eye, at;
  // (one who asks how high the ground is makes the land, and the view takes it over; with --own the view makes one for itself)
  const auto began = Clock::now();
  const auto held = flexenv::hold(planned->model, true);
  if (!held) { std::fprintf(stderr, "%s\n", held.why.c_str()); return 1; }
  std::printf("land made in %.0f ms\n", ms(began));
  {
    const double y = *flexenv::heightOver(*held, x, z) + up;
    eye = {(float)x, (float)y, (float)z};
    if (to) at = {(float)tx, (float)(tilted ? y + std::tan(tilt) * std::hypot(tx - x, tz - z) : *flexenv::heightOver(*held, tx, tz)), (float)tz};
    else at = {(float)(x + std::sin(bearing)), (float)(y + std::tan(tilt)), (float)(z - std::cos(bearing))};
    // (over water it is the water that a lamp stands over)
    const auto top = [&](double px, double pz) { const auto w = flexenv::waterAt(*held, px, pz); return std::max(*flexenv::heightOver(*held, px, pz), w && *w ? (*w)->level : -1e9); };
    for (Stands& l : stands) l.lamp.at = {(float)l.x, (float)(top(l.x, l.z) + l.up), (float)l.z};
    // (a slab lies on the highest of what is under it)
    for (Slab& l : slabs) { double y = -1e9; for (int k = 0; k < 441; k++) y = std::max(y, top(l.at[0] + (k % 21 * 0.1 - 1) * l.at[3], l.at[2] + (k / 21 * 0.1 - 1) * l.at[3])); l.at[1] += (float)y + 0.03f; }
  }
  {
  Gpu gpu(host);
  Stage stage(gpu, q);
  options.look = look, options.fine = (float)fine, options.clouds = clouds;
  if (land_) options.things = options.grass = 0;
  // (the finish is there before the view that is drawn into it)
  Look finishing;
  try { finishing = flexenv::View::finish(planned->model, look); } catch (const std::exception& e) { std::fprintf(stderr, "%s\n", e.what()); return 1; }
  if (!hollows) finishing.hollows = 0;
  if (still) finishing.opens = -1;
  // ---- the picture: four samples a pixel, brought together into one that is read back
  VkAttachmentDescription a[3]{};
  const VkFormat COLOR = VK_FORMAT_R8G8B8A8_SRGB, DEPTH = VK_FORMAT_D32_SFLOAT;
  // (with a finish the many samples are the finish's, and this pass is only what a game shows)
  const bool finished = !plain && Finish::wanted(q, finishing);
  const VkSampleCountFlagBits S = (VkSampleCountFlagBits)q.samples;
  a[0].format = a[2].format = COLOR, a[1].format = DEPTH, a[0].samples = a[1].samples = S, a[2].samples = VK_SAMPLE_COUNT_1_BIT;
  for (auto& x : a) x.loadOp = VK_ATTACHMENT_LOAD_OP_CLEAR, x.storeOp = VK_ATTACHMENT_STORE_OP_DONT_CARE, x.stencilLoadOp = VK_ATTACHMENT_LOAD_OP_DONT_CARE, x.stencilStoreOp = VK_ATTACHMENT_STORE_OP_DONT_CARE, x.finalLayout = VK_IMAGE_LAYOUT_COLOR_ATTACHMENT_OPTIMAL;
  a[1].finalLayout = VK_IMAGE_LAYOUT_DEPTH_STENCIL_ATTACHMENT_OPTIMAL, a[2].loadOp = VK_ATTACHMENT_LOAD_OP_DONT_CARE, a[2].storeOp = VK_ATTACHMENT_STORE_OP_STORE, a[2].finalLayout = VK_IMAGE_LAYOUT_TRANSFER_SRC_OPTIMAL;
  const VkAttachmentReference c0{0, VK_IMAGE_LAYOUT_COLOR_ATTACHMENT_OPTIMAL}, c1{1, VK_IMAGE_LAYOUT_DEPTH_STENCIL_ATTACHMENT_OPTIMAL}, c2{2, VK_IMAGE_LAYOUT_COLOR_ATTACHMENT_OPTIMAL};
  VkSubpassDescription sub{};
  sub.pipelineBindPoint = VK_PIPELINE_BIND_POINT_GRAPHICS, sub.colorAttachmentCount = 1, sub.pColorAttachments = &c0, sub.pDepthStencilAttachment = &c1, sub.pResolveAttachments = &c2;
  VkSubpassDependency dep[2]{};
  const VkPipelineStageFlags into = VK_PIPELINE_STAGE_COLOR_ATTACHMENT_OUTPUT_BIT | VK_PIPELINE_STAGE_EARLY_FRAGMENT_TESTS_BIT | VK_PIPELINE_STAGE_LATE_FRAGMENT_TESTS_BIT;
  const VkAccessFlags wrote = VK_ACCESS_COLOR_ATTACHMENT_WRITE_BIT | VK_ACCESS_DEPTH_STENCIL_ATTACHMENT_WRITE_BIT;
  dep[0] = {VK_SUBPASS_EXTERNAL, 0, into | VK_PIPELINE_STAGE_TRANSFER_BIT, into, wrote | VK_ACCESS_TRANSFER_READ_BIT, wrote | VK_ACCESS_COLOR_ATTACHMENT_READ_BIT | VK_ACCESS_DEPTH_STENCIL_ATTACHMENT_READ_BIT, 0};
  dep[1] = {0, VK_SUBPASS_EXTERNAL, VK_PIPELINE_STAGE_COLOR_ATTACHMENT_OUTPUT_BIT, VK_PIPELINE_STAGE_TRANSFER_BIT, VK_ACCESS_COLOR_ATTACHMENT_WRITE_BIT, VK_ACCESS_TRANSFER_READ_BIT, 0};
  VkRenderPassCreateInfo pi{VK_STRUCTURE_TYPE_RENDER_PASS_CREATE_INFO};
  pi.attachmentCount = 3, pi.pAttachments = a, pi.subpassCount = 1, pi.pSubpasses = &sub, pi.dependencyCount = 2, pi.pDependencies = dep;
  VkRenderPass pass;
  check(gpu.vk.CreateRenderPass(host.device, &pi, nullptr, &pass), "a pass");
  ImageWish w;
  w.width = W, w.height = H, w.format = COLOR, w.samples = S, w.usage = VK_IMAGE_USAGE_COLOR_ATTACHMENT_BIT | VK_IMAGE_USAGE_TRANSIENT_ATTACHMENT_BIT;
  Image many = gpu.image(w, Where::within);
  w.format = DEPTH, w.usage = VK_IMAGE_USAGE_DEPTH_STENCIL_ATTACHMENT_BIT | VK_IMAGE_USAGE_TRANSIENT_ATTACHMENT_BIT, w.aspect = VK_IMAGE_ASPECT_DEPTH_BIT;
  Image depth = gpu.image(w, Where::within);
  w.format = COLOR, w.samples = VK_SAMPLE_COUNT_1_BIT, w.usage = VK_IMAGE_USAGE_COLOR_ATTACHMENT_BIT | VK_IMAGE_USAGE_TRANSFER_SRC_BIT, w.aspect = VK_IMAGE_ASPECT_COLOR_BIT;
  Image picture = gpu.image(w);
  const VkImageView views[3] = {many.view, depth.view, picture.view};
  VkFramebufferCreateInfo fi{VK_STRUCTURE_TYPE_FRAMEBUFFER_CREATE_INFO};
  fi.renderPass = pass, fi.attachmentCount = 3, fi.pAttachments = views, fi.width = W, fi.height = H, fi.layers = 1;
  VkFramebuffer frame;
  check(gpu.vk.CreateFramebuffer(host.device, &fi, nullptr, &frame), "a framebuffer");
  Buffer back = gpu.buffer((VkDeviceSize)W * H * 4, VK_BUFFER_USAGE_TRANSFER_DST_BIT, Where::sent);

  VkRenderPass shown = VK_NULL_HANDLE;
  VkFramebuffer shownInto = VK_NULL_HANDLE;
  std::unique_ptr<Finish> finish;
  if (finished) {
    VkAttachmentDescription o = a[2];
    const VkAttachmentReference c{0, VK_IMAGE_LAYOUT_COLOR_ATTACHMENT_OPTIMAL};
    VkSubpassDescription s{};
    s.pipelineBindPoint = VK_PIPELINE_BIND_POINT_GRAPHICS, s.colorAttachmentCount = 1, s.pColorAttachments = &c;
    VkRenderPassCreateInfo i = pi;
    i.attachmentCount = 1, i.pAttachments = &o, i.pSubpasses = &s;
    check(gpu.vk.CreateRenderPass(host.device, &i, nullptr, &shown), "a pass to show");
    VkFramebufferCreateInfo k = fi;
    k.renderPass = shown, k.attachmentCount = 1, k.pAttachments = &picture.view;
    check(gpu.vk.CreateFramebuffer(host.device, &k, nullptr, &shownInto), "a framebuffer");
    finish = std::make_unique<Finish>(stage, finishing, W, H, Target{shown, 0, VK_SAMPLE_COUNT_1_BIT}, COLOR);
  }
  const Target target = finished ? finish->target() : Target{pass, 0, S};

  std::vector<double> cpu[2], card, parts[6], whole;
  {
    const auto t1 = Clock::now();
    const std::unique_ptr<flexenv::View> view = own ? std::make_unique<flexenv::View>(gpu, stage, target, planned->model, options) : std::make_unique<flexenv::View>(gpu, stage, target, *flexenv::made(*held), options);
    flexenv::View& land = *view;
    std::printf("pipelines %.0f ms\n", ms(t1));
    const auto first = flexenv::stateAt(land.place(), begins);
    if (!first) { std::fprintf(stderr, "%s\n", first.why.c_str()); std::_Exit(1); }
    flexenv::State now = *first;
    now.time = seconds;
    if (frost >= 0) now.frost = frost;
    if (snow >= 0) now.snow = snow;
    land.prints(prints), land.patches(patches);
    if (hard >= 0) now.weather.hard = hard;
    if (blows >= 0) now.wind = flexenv::StateWind{{std::sin(bearing), -std::cos(bearing)}, blows};
    Frame f;
    if (!face.empty()) {
      const auto up_ = flexenv::moment(land.place(), now, look, 0, flexenv::Eye{{eye.x, eye.y, eye.z}, {}}, 14);
      for (const auto& b : up_->overhead.bodies) if (b.kind == face) {
        std::printf("the %s stands %.0f degrees high, %.0f percent full\n", b.kind.c_str(), std::asin(b.to[1]) * 57.2958, b.full * 100);
        // (from the eye level with it, unless it is told how far up to look)
        const double flat = std::hypot(b.to[0], b.to[2]);
        bearing = std::atan2(b.to[0], -b.to[2]), at = {(float)(eye.x + std::sin(bearing)), (float)(eye.y + (tilted ? std::tan(tilt) : std::min(b.to[1] / flat, 1.2))), (float)(eye.z - std::cos(bearing))};
        break;
      }
    }
    f.width = (float)W, f.height = (float)H, f.near_ = 0.1f, f.far_ = 40000, f.close = close, f.projection = lens(fov * 3.14159265f / 180, (float)W / (float)H, f.near_, f.far_), f.look = &finishing;
    std::vector<Lamp> lamps;
    for (const Stands& l : stands) lamps.push_back(l.lamp);
    // (a fire so many metres to the right and ahead, and so high over what stands under it)
    if (lit) {
      Lamp l;
      l.at = V3{(float)(eye.x + std::cos(bearing) * fire.x + std::sin(bearing) * fire.y), 0, (float)(eye.z + std::sin(bearing) * fire.x - std::cos(bearing) * fire.y)}, l.at.y = (float)*flexenv::heightOver(*held, l.at.x, l.at.z) + fire.z, l.reach = 16, l.color = V3{2.2f, 0.9f, 0.24f}, l.flicker = 0.3f;
      lamps.push_back(l);
    }
    f.lamps = lamps.data(), f.lampCount = (uint32_t)lamps.size();

    VkPipelineLayout slabLies = VK_NULL_HANDLE;
    VkPipeline slabPipe = VK_NULL_HANDLE;
    if (!slabs.empty()) {
      const struct { VkBool32 maps, straight; int32_t taps; } known{stage.maps() > 0, target.straight, q.taps};
      const VkSpecializationMapEntry in[3] = {{0, 0, 4}, {1, 4, 4}, {2, 8, 4}};
      const VkSpecializationInfo info{3, in, sizeof known, &known};
      const VkShaderModule v = gpu.shader(SPV(slab_vert)), p = target.ink ? gpu.shader(SPV(slab_ink_frag)) : gpu.shader(SPV(slab_frag));
      Pipe is;
      is.layout = slabLies = gpu.pipes({stage.layout}, sizeof(Slab), VK_SHADER_STAGE_VERTEX_BIT | VK_SHADER_STAGE_FRAGMENT_BIT), is.pass = target.pass, is.subpass = target.subpass, is.samples = target.samples, is.cull = VK_CULL_MODE_NONE;
      is.vertex = v, is.fragment = p, is.vertexSays = is.fragmentSays = &info, is.blends.assign(target.ink ? 2 : 1, Pipe::solid()), slabPipe = is.make(gpu);
      gpu.vk.DestroyShaderModule(host.device, v, nullptr), gpu.vk.DestroyShaderModule(host.device, p, nullptr);
    }

    // ---- frames, two on their way at once
    VkCommandPoolCreateInfo ci{VK_STRUCTURE_TYPE_COMMAND_POOL_CREATE_INFO};
    ci.flags = VK_COMMAND_POOL_CREATE_RESET_COMMAND_BUFFER_BIT;
    VkCommandPool cp;
    vkCreateCommandPool(host.device, &ci, nullptr, &cp);
    VkCommandBufferAllocateInfo ai{VK_STRUCTURE_TYPE_COMMAND_BUFFER_ALLOCATE_INFO};
    ai.commandPool = cp, ai.commandBufferCount = 2;
    VkCommandBuffer cmds[2];
    vkAllocateCommandBuffers(host.device, &ai, cmds);
    VkFence fences[2];
    VkFenceCreateInfo fc{VK_STRUCTURE_TYPE_FENCE_CREATE_INFO};
    fc.flags = VK_FENCE_CREATE_SIGNALED_BIT;
    for (auto& x : fences) vkCreateFence(host.device, &fc, nullptr, &x);
    VkQueryPoolCreateInfo qp{VK_STRUCTURE_TYPE_QUERY_POOL_CREATE_INFO};
    qp.queryType = VK_QUERY_TYPE_TIMESTAMP, qp.queryCount = 14;
    VkQueryPool times;
    vkCreateQueryPool(host.device, &qp, nullptr, &times);
    int left = frames, all = 0;
    auto last = Clock::now();
    double ready = 0, landed = 0, longest = 0;
    // (what is still to be done to the land, and since when it is done)
    std::vector<std::string> next;
    if (later) next = undo ? std::vector<std::string>{"[]", works} : std::vector<std::string>{works};
    if (fell > 0) next = {"fell"};
    Clock::time_point since;
    bool building = false;
    // (a flight ends some frames before the last, and waits there until all is seen)
    const auto flies = [&] { return (fly > 0 || circle != 0) && left < frames && left > 8; };
    for (; left > 0; all++) {
      const uint32_t s = (uint32_t)all % 2;
      vkWaitForFences(host.device, 1, &fences[s], VK_TRUE, ~0ull), vkResetFences(host.device, 1, &fences[s]);
      if (left < frames - 4) whole.push_back(ms(last));
      last = Clock::now();
      if (left < frames - 2) { uint64_t v[7]; if (vkGetQueryPoolResults(host.device, times, s * 7, 7, sizeof v, v, 8, VK_QUERY_RESULT_64_BIT) == VK_SUCCESS) { const double t = gpu.card.limits.timestampPeriod / 1e6; card.push_back((double)(v[4] - v[0]) * t), parts[4].push_back((double)(v[5] - v[1]) * t), parts[0].push_back((double)(v[2] - v[5]) * t), parts[1].push_back((double)(v[3] - v[2]) * t), parts[2].push_back((double)(v[4] - v[6]) * t), parts[5].push_back((double)(v[6] - v[3]) * t), parts[3].push_back((double)(v[1] - v[0]) * t); } }
      VkCommandBuffer cmd = cmds[s];
      VkCommandBufferBeginInfo bi{VK_STRUCTURE_TYPE_COMMAND_BUFFER_BEGIN_INFO};
      vkBeginCommandBuffer(cmd, &bi), vkCmdResetQueryPool(cmd, times, s * 7, 7);
      const auto c0t = Clock::now();
      gpu.begin(s);
      if (fly > 0 || circle != 0 ? flies() : left < frames && run) now = *flexenv::later(land.place(), now, 1.0 / 60, {});
      if (stir && flies() && all % 2) {
        const bool on = left < 12 || all % 4 == 1;
        const auto a = land.setWorks(on ? works : "[]");
        const auto b = land.setGone(on ? std::vector<flexenv::AskedGone>{} : std::vector<flexenv::AskedGone>{{"trees", {x, z}}});
        if (!a || !b) { std::fprintf(stderr, "%s%s\n", a.why.c_str(), b.why.c_str()); std::_Exit(1); }
      }
      if (flies() && circle != 0) { const float c = (float)std::cos(circle), s_ = (float)std::sin(circle); const V3 o = eye - at; eye = at + V3{o.x * c - o.z * s_, o.y, o.x * s_ + o.z * c}; }
      if (flies()) { const V3 on = normal(V3{at.x - eye.x, 0, at.z - eye.z}) * (float)(fly / 60); eye = eye + on, at = at + on; }
      f.slot = s, f.view = looking(eye, at);
      const auto stamp = [&](uint32_t k, VkPipelineStageFlagBits when = VK_PIPELINE_STAGE_BOTTOM_OF_PIPE_BIT) { vkCmdWriteTimestamp(cmd, when, times, s * 7 + k); };
      stamp(0, VK_PIPELINE_STAGE_TOP_OF_PIPE_BIT);
      land.light(f, now);
      // (the finish has an eye that gets used to the light in its own time, and until all was there it looked into the dark. The last two are of the time that was asked for: of the far shadow maps each is drawn in one of them)
      if (left > std::max(frames - 16, 2)) f.time += 0.5 * (frames - left);
      stage.begin(cmd, f), land.tread(trodden), land.air(clears, going), land.prepare(cmd);
      if (!landed && land.ready()) landed = ms(t1);
      const auto c1t = Clock::now();
      stamp(1);
      if (!bare) for (int k = 0; k < stage.maps(); k++) if (stage.due(k)) stage.shadeBegin(cmd, k), land.shade(cmd, k), stage.shadeEnd(cmd, k);
      stamp(5);
      VkClearValue clear[3]{};
      VkRenderPassBeginInfo rb{VK_STRUCTURE_TYPE_RENDER_PASS_BEGIN_INFO};
      rb.renderPass = pass, rb.framebuffer = frame, rb.renderArea = {{0, 0}, {W, H}}, rb.clearValueCount = 3, rb.pClearValues = clear;
      if (finished) finish->begin(cmd);
      else gpu.vk.CmdBeginRenderPass(cmd, &rb, VK_SUBPASS_CONTENTS_INLINE);
      const VkViewport vp{0, 0, (float)W, (float)H, 0, 1};
      const VkRect2D sc{{0, 0}, {W, H}};
      gpu.vk.CmdSetViewport(cmd, 0, 1, &vp), gpu.vk.CmdSetScissor(cmd, 0, 1, &sc);
      if (!bare) land.draw(cmd);
      if (slabPipe) {
        const VkDescriptorSet set = stage.set();
        gpu.vk.CmdBindPipeline(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, slabPipe), gpu.vk.CmdBindDescriptorSets(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, slabLies, 0, 1, &set, 0, nullptr);
        for (const Slab& l : slabs) gpu.vk.CmdPushConstants(cmd, slabLies, VK_SHADER_STAGE_VERTEX_BIT | VK_SHADER_STAGE_FRAGMENT_BIT, 0, sizeof l, &l), gpu.vk.CmdDraw(cmd, 30, 1, 0, 0);
      }
      stamp(2), land.waters(cmd), stamp(3), land.falls(cmd), stamp(6);
      if (finished) {
        finish->end(cmd);
        rb.renderPass = shown, rb.framebuffer = shownInto, rb.clearValueCount = 0;
        gpu.vk.CmdBeginRenderPass(cmd, &rb, VK_SUBPASS_CONTENTS_INLINE), gpu.vk.CmdSetViewport(cmd, 0, 1, &vp), gpu.vk.CmdSetScissor(cmd, 0, 1, &sc);
        finish->draw(cmd);
      }
      gpu.vk.CmdEndRenderPass(cmd);
      stamp(4);
      const bool films = flies() && left <= 8 + film;
      if (left == 1 || films) {
        const VkBufferImageCopy c{0, 0, 0, {VK_IMAGE_ASPECT_COLOR_BIT, 0, 0, 1}, {}, {W, H, 1}};
        vkCmdCopyImageToBuffer(cmd, picture.image, VK_IMAGE_LAYOUT_TRANSFER_SRC_OPTIMAL, back.buffer, 1, &c);
        gpu.barrier(cmd, VK_PIPELINE_STAGE_TRANSFER_BIT, VK_ACCESS_TRANSFER_WRITE_BIT, VK_PIPELINE_STAGE_HOST_BIT, VK_ACCESS_HOST_READ_BIT);
      }
      vkEndCommandBuffer(cmd);
      if (left < frames) cpu[0].push_back(ms(c0t, c1t)), cpu[1].push_back(ms(c1t));
      VkSubmitInfo su{VK_STRUCTURE_TYPE_SUBMIT_INFO};
      su.commandBufferCount = 1, su.pCommandBuffers = &cmd;
      check(vkQueueSubmit(queue, 1, &su, fences[s]), "a frame");
      if (building) longest = std::max(longest, ms(c0t));
      if (films) vkDeviceWaitIdle(host.device), png((out.substr(0, out.rfind('.')) + "-" + std::to_string((film > 100 ? 1000 : 100) + 8 + film - left).substr(1) + ".png").c_str(), back.memory.at, W, H);
      const flexenv::Drawing& d = land.drawing();
      if (building && !d.coming && !d.painting) std::printf("  all of it seen after %.0f ms; the longest frame meanwhile took the processor %.2f ms\n", ms(since), longest), building = false;
      if (!building && !next.empty() && !d.coming && !d.painting && land.ready()) {
        since = Clock::now(), building = true, longest = 0;
        std::vector<flexenv::AskedGone> gone;
        if (fell > 0) for (const auto& t : *flexenv::thingsNear(*held, x, z, fell, {"trees"})) gone.push_back({t.layer, {t.at[0], t.at[2]}});
        const auto changed = fell > 0 ? land.setGone(gone) : land.setWorks(next.back());
        if (!changed) { std::fprintf(stderr, "%s\n", changed.why.c_str()); std::_Exit(1); }
        const double took = ms(since);
        // (the land beside it that it is held to goes the same way)
        if (fell > 0) (void)flexenv::setGone(*held, gone), std::printf("%zu trees ", gone.size());
        else (void)flexenv::setWorks(*held, next.back());
        std::printf("%s in %.2f ms\n", fell > 0 ? "felled" : next.back() == "[]" ? "taken away" : "built", took), next.pop_back();
        continue;
      }
      if (d.stopped) { std::fprintf(stderr, "%s\n", d.why.c_str()); std::_Exit(1); }
      // (one who flies on is always on the way to something)
      if ((!d.coming && !d.painting) || flies()) { if (left == frames) ready = ms(t1); left--; }
      else if (ms(t1) > 120000) { std::fprintf(stderr, "it never got ready: %u tiles and %u pictures are still to come. %s\n", d.coming, d.painting, d.why.c_str()); std::_Exit(1); }
      else std::this_thread::sleep_for(std::chrono::milliseconds(2));
    }
    check(vkDeviceWaitIdle(host.device), "waiting");
    if (slabPipe) gpu.vk.DestroyPipeline(host.device, slabPipe, nullptr), gpu.vk.DestroyPipelineLayout(host.device, slabLies, nullptr);
    const auto mid = [](std::vector<double> v) { if (v.empty()) return 0.0; std::sort(v.begin(), v.end()); return v[v.size() / 2]; };
    std::printf("%s, %s, %ux%u: all there after %.0f ms and %d frames\n", gpu.card.deviceName, quality.c_str(), W, H, ready, all - frames);
    const flexenv::Drawing& d = land.drawing();
    std::printf("a frame takes %.2f ms by the clock\n", mid(whole));
    if (own) {
      const auto t = Clock::now();
      (void)flexenv::heightOver(land.place(), x, z);
      const double first = ms(t);
      const flexenv::Facts is = *flexenv::facts(*held);
      int other = 0;
      for (int k = 0; k < 10000; k++) { const double px = (k * 0.7548777 - std::floor(k * 0.7548777) - 0.5) * is.size[0], pz = (k * 0.5698403 - std::floor(k * 0.5698403) - 0.5) * is.size[1]; const auto a = flexenv::heightOver(land.place(), px, pz), b = flexenv::heightOver(*held, px, pz); other += !a || *a != *b; }
      std::printf("the view's land was there after %.0f ms; the first height asked of it took %.1f ms; of 10000 %d are other than those of a land of its own\n", landed, first, other);
      unlike = other;
    }
    std::printf("card %.3f ms (painted beforehand %.3f, at most %.3f, shadows %.3f, ground and what stands on it %.3f, sky and water %.3f, what falls %.3f, finish %.3f), processor %.3f ms to look round (at most %.3f) and %.3f to record\n", mid(card), mid(parts[3]), parts[3].empty() ? 0 : *std::max_element(parts[3].begin(), parts[3].end()), mid(parts[4]), mid(parts[0]), mid(parts[1]), mid(parts[5]), mid(parts[2]), mid(cpu[0]), cpu[0].empty() ? 0 : *std::max_element(cpu[0].begin(), cpu[0].end()), mid(cpu[1]));
    std::printf("%u tiles and %u sheets of water; %u draws of %u triangles; meshes %.1f MB, surfaces %.1f MB, all of it %.1f MB%s%s\n", d.tiles, d.sheets, d.draws, d.triangles, d.meshes / 1e6, d.surfaces / 1e6, gpu.taken() / 1e6, d.why.empty() ? "" : "; could not be made: ", d.why.c_str());
    png(out.c_str(), back.memory.at, W, H);
  }
  }
  if (validate) std::printf("%d complaints of the validation layer\n", wrong);
  return wrong ? 3 : unlike ? 4 : 0;
}
