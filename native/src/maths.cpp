#include "maths.h"

namespace env {
namespace {
constexpr double PIO2_HI = 1.5707963267341256, PIO2_LO = 6.077100506506192e-11;
double kSin(double x) {
  const double z = x * x;
  return x + x * z * (-0.16666666666666632 + z * (0.00833333333332249 + z * (-0.0001984126982985795 + z * (2.7557313707070068e-6 + z * (-2.5050760253406863e-8 + z * 1.58969099521155e-10)))));
}
double kCos(double x) {
  const double z = x * x;
  return 1 - 0.5 * z + z * z * (0.0416666666666666 + z * (-0.001388888888887411 + z * (2.480158728947673e-5 + z * (-2.7557314351390663e-7 + z * (2.087572321298175e-9 + z * -1.1359647557788195e-11)))));
}
/** The quarter of the turn a number lies in, 0 to 3, and in `r` what is left of it. */
int quarter(double x, double& r) {
  const double n = round(x / 1.5707963267948966);
  r = x - n * PIO2_HI - n * PIO2_LO;
  if (n > -2e9 && n < 2e9) return static_cast<int>(n) & 3;
  const double q = mod(mod(n, 4) + 4, 4);
  return q == 0 ? 0 : q == 1 ? 1 : q == 2 ? 2 : 3;
}

constexpr double LN2 = 0.6931471805599453, LN2_HI = 0.6931471803691238, LN2_LO = 1.9082149292705877e-10;
constexpr auto TWO = [] {
  std::array<double, 2100> t{};
  double v = 1;
  for (int i = 0; i <= 1023; i++) t[1074 + i] = v, v *= i < 1023 ? 2 : 1;
  v = 0.5;
  for (int i = 1; i <= 1074; i++, v /= 2) t[1074 - i] = v;
  return t;
}();
}  // namespace

double sin(double x) {
  double r;
  const int q = quarter(x, r);
  return q == 0 ? kSin(r) : q == 1 ? kCos(r) : q == 2 ? -kSin(r) : -kCos(r);
}
double cos(double x) {
  double r;
  const int q = quarter(x, r);
  return q == 0 ? kCos(r) : q == 1 ? -kSin(r) : q == 2 ? -kCos(r) : kSin(r);
}
double exp(double x) {
  if (x > 709) return INF;
  if (x < -744) return 0;
  if (x != x) return NaN;
  const double k = round(x / LN2), r = x - k * LN2_HI - k * LN2_LO;
  double s = 1;
  for (int i = 13; i > 0; i--) s = 1 + (r * s) / i;
  return s * TWO[1074 + static_cast<int>(k)];
}
double log(double x) {
  if (!(x > 0)) return x == 0 ? -INF : NaN;
  if (x == INF) return x;
  // the power of two just under it
  int k = std::ilogb(x);
  double m = x / TWO[1074 + k];
  if (m > 1.4142135623730951) m /= 2, k++;
  const double f = (m - 1) / (m + 1), z = f * f;
  double s = 0;
  for (int i = 19; i > 0; i -= 2) s = 1.0 / i + z * s;
  return k * LN2_HI + (2 * f * s + k * LN2_LO);
}
double pow(double x, double y) {
  if (y == 0) return 1;
  if (y == 1) return x;
  if (y == 2) return x * x;
  if (y == 0.5) return std::sqrt(x);
  return x <= 0 ? (x == 0 ? (y > 0 ? 0 : INF) : NaN) : exp(y * log(x));
}
double atan(double x) {
  if (x < 0) return -atan(-x);
  if (x > 1) return PI / 2 - atan(1 / x);
  // twice halved, so that the series is short
  const double a = x / (1 + std::sqrt(1 + x * x)), b = a / (1 + std::sqrt(1 + a * a)), z = b * b;
  double s = 0;
  for (int i = 23; i > 0; i -= 2) s = 1.0 / i - z * s;
  return 4 * b * s;
}
double atan2(double y, double x) {
  if (x == 0 && y == 0) return 0;
  if (std::fabs(x) >= std::fabs(y)) return atan(y / x) + (x < 0 ? (y >= 0 ? PI : -PI) : 0);
  return (y > 0 ? PI / 2 : -PI / 2) - atan(x / y);
}

}  // namespace env
