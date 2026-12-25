#include "thing.h"

namespace env::surface {
namespace {
/** Lines that run up a trunk, part and meet again: 0 in the furrow, 1 on the ridge. */
Floats furrows(Sheet& s, std::string_view name, double every, double tall, const Floats& bend, double by) {
  const Floats a = s.noise(name, every, 1, 0.5, tall);
  Floats out(s.count);
  const double k = every / s.px;
  for (int j = 0, i = 0; j < s.n; j++) for (int p = 0; p < s.n; p++, i++) {
    const double q = bend[i] * by / s.px, v = s.at(a, p + q, j), w = s.at(a, p + q + 1, j) - s.at(a, p + q - 1, j), u = s.at(a, p + q, j + 1) - s.at(a, p + q, j - 1);
    // how far it is to where the noise is nothing, in widths of a ridge: so that a furrow is as wide wherever it runs
    out[i] = min(1, abs(v) / (sqrt(w * w + u * u) * 0.5 * k + 0.12) * 1.6);
  }
  return out;
}
void spots(Sheet& s, const Str& name, double every, const V2& size, const Row& colors, double much) {
  const Floats rag = s.noise(name + "rag", size[1], 3, 0.6), &g = s.grain();
  s.scatter(name, every, [&](double x, double y, Rng& r) {
    if (r() < 0.4) return;
    const double q = r.range(size[0], size[1]);
    const Rgb c = near(r, colors, 0.06);
    s.spot(x, y, q * 1.6, [&](int i, double dx, double dy) { s.over(i, clamp((1 - sqrt(dx * dx + dy * dy) / q - rag[i] * 0.8) * 4) * much * (0.8 + 0.2 * g[i]), c, 1 + g[i] * 0.06); });
  });
}

void bark(Sheet& s) {
  const Floats bend = s.noise("bend", 0.2, 3), a = s.noise("swell", 0.3, 4), f1 = furrows(s, "one", 0.075, 0.5, bend, 0.03), f2 = furrows(s, "two", 0.04, 0.17, bend, 0.022), fibre = s.noise("fibre", 0.012, 3, 0.7, 0.1), scale = s.flakes("scale", 0.032, {.tall = 0.06, .tip = 0.6, .cup = -0.4, .bend = {&bend, &a, 0.02}}), &g = s.grain();
  for (int i = 0; i < s.count; i++) {
    // ridges with rough scales on them, and between them furrows that part and meet
    const double deep = smooth(0.34, 0.02, f1[i]), side = smooth(0.2, 0.02, f2[i]) * (1 - deep), up = 1 - deep * 0.85 - side * 0.2;
    s.h[i] = up * 0.019 + scale[i] * 0.6 * (1 - deep * 0.7) + fibre[i] * 0.0022 + a[i] * 0.004;
    s.over(i, 1, mix({46, 35, 27}, mix({98, 79, 62}, {146, 127, 106}, clamp(0.42 + a[i] * 0.5 + fibre[i] * 0.45 + scale[i] * 26)), clamp(up * 1.02 + g[i] * 0.05)));
  }
  const Floats moss = s.noise("moss", 0.22, 4, 0.6);
  s.tint([&](int i) { return smooth(0.12, 0.5, moss[i]) * 0.32 * (0.8 + 0.2 * g[i]); }, {112, 118, 72});
  s.hollow = {0.007, 0.024}, s.bake = 0.5;
}
void pinebark(Sheet& s) {
  const Floats wx = s.noise("wx", 0.07, 3, 0.6), wy = s.noise("wy", 0.1, 3), a = s.noise("flake", 0.075, 3, 0.55, 0.16), b = s.noise("swell", 0.3, 3), &g = s.grain(), fibre = s.noise("fibre", 0.014, 2, 0.6, 0.07);
  const Cells c = s.cells("plate", 0.115, {.tall = 0.25, .loose = 0.95, .even = 2, .bend = {&wx, &wy, 0.03}});
  Rng r = s.rng("plate");
  Floats tone(c.count);
  for (F32& v : tone) v = r.range(-1, 1);
  for (int i = 0; i < s.count; i++) {
    // each plate is a heap of thin flakes, and where one has gone a redder one shows
    const double e = c.edge[i], in = clamp(e / 0.034), v = (a[i] * 0.95 + 0.5 + in * 0.55) * 4.5, step = floor(v), f = v - step, lip = smooth(0.22, 0, f), deep = smooth(0.012, 0.002, e), t = (((toInt(step * 5) % 7) + 7) % 7) / 6.0;
    s.h[i] = 0.005 + step * 0.0028 + in * 0.007 + f * 0.0008 + fibre[i] * 0.0007 - deep * 0.012 + g[i] * 0.0003;
    s.over(i, 1, lit(mix(mix({146, 92, 60}, {122, 86, 64}, t), {164, 132, 106}, clamp(0.3 + b[i] * 0.6 + tone[c.id[i]] * 0.22 + fibre[i] * 0.4)), 0.84 + 0.15 * in + g[i] * 0.05)), s.over(i, lip * 0.42, {84, 52, 36}), s.over(i, deep * 0.88, {44, 29, 21});
  }
  s.hollow = {0.006, 0.03}, s.bake = 0.5;
}
void birchbark(Sheet& s) {
  const Floats a = s.noise("swell", 0.3, 3), line = s.noise("line", 0.35, 3, 0.6, 0.02), fine = s.noise("fine", 0.05, 2, 0.6, 0.008), &g = s.grain();
  s.wash([&](int i) { return 0.62 + a[i] * 0.4 + line[i] * 0.25 + fine[i] * 0.1 + g[i] * 0.03; }, row({"#b0a595", "#cfc7b8", "#e2ddd1", "#f2efe7"}));
  s.raise([&](int i) { return a[i] * 0.002 + line[i] * 0.0012 + fine[i] * 0.0004; });
  // the pores: dashes that lie across
  const Row pores = row({"#4c4038", "#6a5a4e", "#3a312c"});
  s.scatter("pore", 0.036, [&](double x, double y, Rng& r) {
    if (r() < 0.3) return;
    double long_ = r.range(0.008, 0.04);
    if (r() < 0.12) long_ *= 2;
    const Rgb c = near(r, pores, 0.1);
    s.trace(x, y, long_, long_ * r.range(-0.03, 0.03), 0, 0.0028, 0.0022, [&](int i, double e, double, double t) {
      const double f = e * sqrt(4 * t * (1 - t));
      s.over(i, f * 0.8, c), s.h[i] += f * 0.0012;
    });
  });
  // where it peels: a curl, with the tan of the under side
  s.scatter("peel", 0.2, [&](double x, double y, Rng& r) {
    if (r() < 0.35) return;
    const double long_ = r.range(0.05, 0.16), tall = r.range(0.006, 0.02), way = r.range(0, 60), up = long_ * r.range(-0.05, 0.05), bend = r.range(-0.04, 0.04);
    s.trace(x, y, long_, up, bend, tall, tall * 0.6, [&](int i, double e, double across, double t) {
      const double f = e * smooth(0, 0.1, t) * smooth(1, 0.88, t) * (0.8 + 0.2 * SIN(t * 30 + way));
      s.over(i, f * smooth(1, 0.2, across + 0.3) * 0.7, {206, 168, 128}), s.over(i, f * smooth(0.4, 0.9, across) * 0.75, {92, 74, 60}), s.over(i, f * smooth(-0.4, -0.9, across) * 0.8, {248, 245, 238}), s.h[i] += f * 0.0035 * (0.5 - across * 0.5);
    });
  });
  // black where a bough was, and where the trunk has split
  const Floats rag = s.noise("scar", 0.02, 2);
  s.scatter("scar", 0.48, [&](double x, double y, Rng& r) {
    if (r() < 0.45) return;
    const double q = r.range(0.022, 0.055);
    s.spot(x, y, q * 2.4, [&](int i, double dx, double dy) {
      const double u = abs(dx) / (q * 1.7), v = dy / (q * 0.75), f = u + abs(v + u * u * 0.9) + rag[i] * 0.55, d = clamp((1 - f) * 2.4);
      s.over(i, d * 0.92, lit({44, 38, 34}, 1 + g[i] * 0.25)), s.h[i] += d * (0.002 + rag[i] * 0.003);
    });
  });
  s.hollow = {0.004, 0.02}, s.bake = 0.3;
}
void smoothbark(Sheet& s) {
  const Floats a = s.noise("swell", 0.4, 4), wave = s.noise("wave", 0.4, 2), line = s.noise("line", 0.3, 3, 0.6, 0.018), fine = s.noise("fine", 0.02, 3, 0.7), &g = s.grain();
  s.wash([&](int i) { return 0.5 + a[i] * 0.55 + line[i] * 0.22 + fine[i] * 0.14 + g[i] * 0.04; }, row({"#5f594f", "#777064", "#8c8578", "#a59e90"}));
  s.raise([&](int i) { return a[i] * 0.005 + line[i] * 0.0016 + fine[i] * 0.0006 + smooth(0.2, 0.6, abs(wave[i])) * 0.001; });
  const Floats lich = s.noise("lichen", 0.13, 4, 0.6), green = s.noise("green", 0.25, 4, 0.6);
  s.tint([&](int i) { return smooth(0.14, 0.24, lich[i]) * 0.42 * (0.85 + 0.15 * g[i]); }, {160, 158, 146}), s.tint([&](int i) { return smooth(0.1, 0.5, green[i]) * 0.4; }, {112, 120, 88});
  // wrinkles where it was pressed, like those of an elephant's knee
  s.scatter("fold", 0.13, [&](double x, double y, Rng& r) {
    if (r() < 0.45) return;
    const double long_ = r.range(0.05, 0.16), k = r.range(-0.1, 0.1);
    s.trace(x, y, long_, long_ * r.range(-0.06, 0.06), k, 0.005, 0.003, [&](int i, double e, double across, double t) {
      const double f = e * 4 * t * (1 - t);
      s.over(i, f * 0.42 * (1 - abs(across)), {70, 64, 56}), s.h[i] -= f * 0.0014 * (1 - abs(across));
    });
  });
  s.scatter("eye", 0.6, [&](double x, double y, Rng& r) {
    const double q = r.range(0.02, 0.04);
    s.spot(x, y, q * 2.2, [&](int i, double dx, double dy) {
      const double f = sqrt((dx * dx) / 2.4 + dy * dy) / q, ring = f * 4 - floor(f * 4), d = smooth(1.5, 0.9, f);
      s.over(i, d * 0.45 * (ring < 0.4 ? 1 : 0.35), {72, 64, 55}), s.h[i] += d * (0.004 * (1 - abs(f - 0.8)) - (ring < 0.4 ? 0.0014 : 0));
    });
  });
  s.hollow = {0.006, 0.03}, s.bake = 0.35;
}
void palmbark(Sheet& s) {
  const int n = s.n, lines = max(2, toInt(round(s.metres / 0.092)));
  const Floats wave = s.noise("wave", 0.4, 2), rag = s.noise("rag", 0.05, 3, 0.6), fibre = s.noise("fibre", 0.008, 3, 0.75, 0.09), a = s.noise("swell", 0.3, 3), &g = s.grain();
  Rng r = s.rng("ring");
  Floats tone(lines);
  for (F32& v : tone) v = r.range(-1, 1);
  for (int j = 0, i = 0; j < n; j++) for (int p = 0; p < n; p++, i++) {
    // each ring is what was left of a leaf: it stands out at its upper edge, and is torn there
    const double t = ((j + 0.5) / n) * lines + wave[i] * 0.45 + rag[i] * 0.16, q = floor(t), f = t - q, out = f * f * smooth(1, 0.9, f), seam = smooth(0.12, 0, f);
    s.h[i] = out * 0.013 + fibre[i] * 0.0024 + a[i] * 0.003 + g[i] * 0.0003;
    s.over(i, 1, mix(mix({88, 70, 50}, {158, 138, 108}, clamp(0.3 + f * 0.45 + fibre[i] * 0.6 + a[i] * 0.3 + tone[((toInt(q) % lines) + lines) % lines] * 0.12)), {52, 40, 30}, seam * 0.8));
  }
  s.hollow = {0.006, 0.026}, s.bake = 0.5;
}
void deadwood(Sheet& s) {
  const int n = s.n;
  const Floats bend = s.noise("bend", 0.5, 2, 0.5, 0.8), &g = s.grain();
  Rng r = s.rng("knot");
  struct Knot { double x, y, q; };
  List<Knot> knots;
  for (int q = 0; q < 3; q++) knots.push_back({((q + r.range(0.2, 0.8)) / 3) * s.metres, r() * s.metres, r.range(0.016, 0.034)});
  // the grain flows round knots
  Floats sx(s.count), gr(s.count), wd(s.count);
  for (const Knot& k : knots) s.spot(k.x, k.y, k.q * 7, [&](int i, double dx, double dy) {
    const double f = (dx * dx) / (k.q * k.q) + (dy * dy) / (k.q * k.q * 7);
    sx[i] -= (dx / k.q) * k.q * 0.85 * (1 / (1 + f * f));
  });
  const Floats raw = s.noise("grain", 0.014, 3, 0.8, 0.45), wide = s.noise("wide", 0.07, 2, 0.5, 0.7), a = s.noise("swell", 0.35, 3);
  for (int j = 0, i = 0; j < n; j++) for (int p = 0; p < n; p++, i++) {
    const double q = p + (sx[i] + bend[i] * 0.03) / s.px;
    gr[i] = s.at(raw, q, j), wd[i] = s.at(wide, q, j);
  }
  s.wash([&](int i) { return 0.5 + gr[i] * 0.62 + wd[i] * 0.3 + a[i] * 0.25 + g[i] * 0.04; }, row({"#5a5046", "#857a6b", "#a3988a", "#beb5a7"}));
  s.raise([&](int i) { return gr[i] * 0.0032 + wd[i] * 0.005 + a[i] * 0.004; });
  for (const Knot& k : knots) s.spot(k.x, k.y, k.q * 2.4, [&](int i, double dx, double dy) {
    const double f = sqrt(dx * dx + (dy * dy) / 1.9) / k.q, ring = f * 5 + a[i] - floor(f * 5 + a[i]), d = smooth(1.15, 0.8, f);
    s.over(i, d * 0.7, lit({94, 76, 60}, 0.75 + ring * 0.5)), s.h[i] += d * 0.003 - (f < 0.3 ? 0.004 : 0);
  });
  // it splits as it dries, along the grain
  s.scatter("split", 0.115, [&](double x, double y, Rng& r) {
    if (r() < 0.35) return;
    const double long_ = r.range(0.08, 0.42), w = r.range(0.0025, 0.008), lean = long_ * r.range(-0.04, 0.04), bow = r.range(-0.02, 0.02);
    s.trace(x, y, lean, long_, bow, w, w * 0.4, [&](int i, double e, double across, double t) {
      const double f = e * sqrt(4 * t * (1 - t)) * (1 - across * across * 0.4);
      s.over(i, f * 0.88, {44, 37, 31}), s.h[i] -= f * w * 1.3;
    });
  });
  s.hollow = {0.004, 0.018}, s.bake = 0.4;
}
void bamboo(Sheet& s) {
  const int n = s.n, many = max(1, toInt(round(s.metres / 0.4)));
  const Floats line = s.noise("line", 0.012, 3, 0.6, 0.5), a = s.noise("swell", 0.25, 3), &g = s.grain();
  s.wash([&](int i) { return 0.5 + line[i] * 0.3 + a[i] * 0.55; }, row({"#5f7434", "#76903e", "#8da552", "#a9b566"}));
  for (int j = 0, i = 0; j < n; j++) for (int p = 0; p < n; p++, i++) {
    const double f = ((j + 0.5) / n) * many, d = (f - round(f)) / many * s.metres, ring = smooth(0.013, 0.004, abs(d)), under = smooth(0.0, 0.004, -d) * smooth(-0.045, -0.006, d), lip = smooth(0.0035, 0.001, abs(d + 0.006));
    s.h[i] = line[i] * 0.0005 + ring * 0.0055 - lip * 0.003 + g[i] * 0.0001, s.over(i, under * 0.6, {214, 216, 186}), s.over(i, ring * 0.45, {150, 140, 88}), s.over(i, lip * 0.75, {74, 62, 38});
    s.k[i] = 0.42 + under * 0.4;
  }
  spots(s, "stain", 0.05, {0.002, 0.006}, row({"#4c4a26", "#6a5f34"}), 0.55);
  s.hollow = {0.005, 0.02}, s.bake = 0.3;
}
void succulent(Sheet& s) {
  const Floats a = s.noise("swell", 0.25, 3), fine = s.noise("fine", 0.012, 2, 0.7), &g = s.grain();
  const double every = s.metres / max(2, round(s.metres / 0.1));
  s.wash([&](int i) { return 0.5 + a[i] * 0.55 + fine[i] * 0.16 + g[i] * 0.03; }, row({"#435e35", "#567444", "#6c8c56", "#8ca874"}));
  s.raise([&](int i) { return a[i] * 0.004 + fine[i] * 0.0006; });
  // cushions of thorns, set in rows that slant as they do on a pad
  Rng r = s.rng("thorn");
  const int m = toInt(round(s.metres / every));
  for (int j = 0; j < m * 2; j++) for (int i = 0; i < m; i++) {
    const double x = (i + (j % 2) * 0.5) * every + r.range(-0.006, 0.006), y = (j * every) / 2 + r.range(-0.006, 0.006), q = 0.0085;
    s.spot(x, y, 0.036, [&](int w, double dx, double dy) {
      const double f = sqrt(dx * dx + dy * dy), up = smooth(0.036, 0.004, f), d = smooth(q, q * 0.4, f);
      s.h[w] += up * 0.005, s.over(w, up * 0.18, {150, 178, 122}), s.over(w, d * 0.9, {208, 194, 156}, 0.9 + g[w] * 0.12), s.h[w] += d * 0.002;
    });
    for (int t = 0; t < 7; t++) {
      const double b = (t / 7.0) * TAU + r(), long_ = r.range(0.014, 0.034);
      s.blade({x, y, COS(b) * long_, SIN(b) * long_, 0, 0.0021, 0.3, 0.012, 0.017, {120, 96, 66}, {238, 226, 196}, 0});
    }
  }
  for (F32& k : s.k) k = 0.6;
  s.hollow = {0.005, 0.022}, s.bake = 0.35;
}
void fungus(Sheet& s) {
  const Floats a = s.noise("swell", 0.4, 3), streak = s.noise("streak", 0.02, 3, 0.65, 0.4), &g = s.grain(), rag = s.noise("rag", 0.03, 2);
  s.wash([&](int i) { return 0.5 + a[i] * 0.5 + streak[i] * 0.4 + g[i] * 0.03; }, row({"#7a3a2a", "#984a35", "#b25f46", "#cc8460"}));
  s.raise([&](int i) { return a[i] * 0.006 + streak[i] * 0.0012; });
  for (int i = 0; i < s.count; i++) s.k[i] = 0.42 + streak[i] * 0.1;
  // what is left of the veil it came up in
  const Row warts = row({"#ead9ba", "#dcc6a2", "#f2e6cc"});
  s.scatter("wart", 0.135, [&](double x, double y, Rng& r) {
    if (r() < 0.22) return;
    const double q = r.range(0.012, 0.034);
    const Rgb c = near(r, warts, 0.05);
    s.spot(x, y, q * 1.5, [&](int i, double dx, double dy) {
      const double f = sqrt(dx * dx + dy * dy) / q + rag[i] * 0.5, e = clamp(((1 - f) * q) / s.px + 0.5);
      if (e > 0) s.over(i, e, c, 0.82 + 0.24 * sqrt(clamp(1 - f)) + g[i] * 0.05), s.h[i] += e * (0.003 + 0.006 * sqrt(clamp(1 - f))), s.k[i] += (0.85 - s.k[i]) * e;
    });
  });
  s.hollow = {0.006, 0.025}, s.bake = 0.35;
}
void leaves(Sheet& s) {
  s.wash([](int) { return 0; }, row({"#1c2a12", "#1c2a12"}));
  fallen(s, {.every = 0.052, .long_ = {0.06, 0.095}, .wide = {0.034, 0.05}, .forms = {0}, .colors = row({"#4a6a2c", "#5a7c36", "#3f5c26", "#688a40", "#74934a", "#52702f"}), .layers = 5, .curl = 0.3});
  for (F32& k : s.k) k = 0.62;
}
void braincoral(Sheet& s) {
  // one winding ridge, a fine line along its crest, and the green valley beside it
  const Floats maze = s.noise("maze", 0.085, 2, 0.25), a = s.noise("swell", 0.4, 2), &g = s.grain(), comb = s.noise("comb", 0.006, 2, 0.7);
  for (int i = 0; i < s.count; i++) {
    const double d = abs(maze[i]), up = smooth(0.02, 0.13, d), crest = smooth(0.22, 0.3, d);
    s.h[i] = up * 0.011 - crest * 0.003 + comb[i] * up * (1 - up) * 0.006 + g[i] * 0.0003, s.k[i] = 0.6 + 0.25 * up;
    s.over(i, 1, mix(mix({74, 86, 44}, {190, 148, 70}, clamp(up + comb[i] * 0.35 + a[i] * 0.2)), {226, 196, 128}, crest * 0.6), 1 + a[i] * 0.2 + g[i] * 0.05);
  }
  s.hollow = {0.006, 0.02}, s.bake = 0.5;
}
}  // namespace

const Named<Recipe>& THING() {
  static const Named<Recipe> all{{"bark", bark}, {"pinebark", pinebark}, {"birchbark", birchbark}, {"smoothbark", smoothbark}, {"palmbark", palmbark}, {"deadwood", deadwood}, {"bamboo", bamboo}, {"succulent", succulent}, {"fungus", fungus}, {"leaf", leaves}, {"braincoral", braincoral}};
  return all;
}

}  // namespace env::surface
