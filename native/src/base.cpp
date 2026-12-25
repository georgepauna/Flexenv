#include "base.h"
#include <charconv>

namespace env {

Str text(double x) {
  if (x != x) return "NaN";
  if (x == 0) return "0";
  if (x < 0) return "-" + text(-x);
  if (x == INF) return "Infinity";
  // the fewest digits that say it, then laid out as JavaScript lays them out
  char b[40];
  const char* end = std::to_chars(b, b + sizeof b, x, std::chars_format::scientific).ptr;
  const char* e = std::find(static_cast<const char*>(b), end, 'e');
  Str digits;
  for (const char* c = b; c < e; c++) if (*c != '.') digits += *c;
  int n = 0;
  for (const char* c = e + 2; c < end; c++) n = n * 10 + (*c - '0');
  n = (e[1] == '-' ? -n : n) + 1;
  const int k = static_cast<int>(digits.size());
  if (k <= n && n <= 21) return digits + Str(static_cast<std::size_t>(n - k), '0');
  if (0 < n && n <= 21) return digits.substr(0, static_cast<std::size_t>(n)) + "." + digits.substr(static_cast<std::size_t>(n));
  if (-6 < n && n <= 0) return "0." + Str(static_cast<std::size_t>(-n), '0') + digits;
  return digits.substr(0, 1) + (k > 1 ? "." + digits.substr(1) : "") + "e" + (n > 0 ? "+" : "-") + std::to_string(std::abs(n - 1));
}
Str hex(uint32_t n, int wide) {
  Str s;
  do s.insert(s.begin(), "0123456789abcdef"[n & 15]), n >>= 4; while (n);
  while (static_cast<int>(s.size()) < wide) s.insert(s.begin(), '0');
  return s;
}
int parseHex(std::string_view s) {
  int n = 0;
  for (const char c : s) {
    const int d = c >= '0' && c <= '9' ? c - '0' : c >= 'a' && c <= 'f' ? c - 'a' + 10 : c >= 'A' && c <= 'F' ? c - 'A' + 10 : -1;
    if (d < 0) break;
    n = n * 16 + d;
  }
  return n;
}

}  // namespace env
