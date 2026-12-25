#include "json.h"
#include <charconv>

namespace env {
namespace {
struct Parser {
  std::string_view s;
  std::size_t i = 0;
  int deep = 0;
  [[noreturn]] void wrong(const char* what) const { throw Refused("this is no JSON: " + Str(what) + " at letter " + std::to_string(i)); }
  void blank() { while (i < s.size() && (s[i] == ' ' || s[i] == '\n' || s[i] == '\r' || s[i] == '\t')) i++; }
  bool eat(char c) { blank(); if (i < s.size() && s[i] == c) return i++, true; return false; }
  uint32_t four() {
    if (i + 4 > s.size()) wrong("a letter told by its number breaks off");
    uint32_t n = 0;
    for (int k = 0; k < 4; k++) {
      const char c = s[i++];
      const int d = c >= '0' && c <= '9' ? c - '0' : (c | 32) >= 'a' && (c | 32) <= 'f' ? (c | 32) - 'a' + 10 : -1;
      if (d < 0) wrong("a letter told by its number has no such digit");
      n = n << 4 | static_cast<uint32_t>(d);
    }
    return n;
  }
  static void put(Str& out, uint32_t u) {
    const auto c = [&](uint32_t b) { out += static_cast<char>(b); };
    if (u < 0x80) c(u);
    else if (u < 0x800) c(0xc0 | u >> 6), c(0x80 | (u & 63));
    else if (u < 0x10000) c(0xe0 | u >> 12), c(0x80 | (u >> 6 & 63)), c(0x80 | (u & 63));
    else c(0xf0 | u >> 18), c(0x80 | (u >> 12 & 63)), c(0x80 | (u >> 6 & 63)), c(0x80 | (u & 63));
  }
  Str word() {
    Str out;
    for (;;) {
      if (i >= s.size()) wrong("a word has no end");
      const char c = s[i++];
      if (c == '"') return out;
      if (static_cast<unsigned char>(c) < 32) wrong("a word goes over the line");
      if (c != '\\') { out += c; continue; }
      if (i >= s.size()) wrong("a word has no end");
      switch (const char e = s[i++]; e) {
        case 'n': out += '\n'; break;
        case 't': out += '\t'; break;
        case 'r': out += '\r'; break;
        case 'b': out += '\b'; break;
        case 'f': out += '\f'; break;
        case 'u': {
          uint32_t u = four();
          if (u >= 0xd800 && u < 0xdc00 && s.substr(i, 2) == "\\u") {
            const std::size_t back = i;
            i += 2;
            const uint32_t low = four();
            if (low >= 0xdc00 && low < 0xe000) u = 0x10000 + ((u - 0xd800) << 10) + (low - 0xdc00);
            else i = back;
          }
          put(out, u);
          break;
        }
        case '"': case '\\': case '/': out += e; break;
        default: wrong("a word has a sign that means nothing");
      }
    }
  }
  Json value() {
    blank();
    if (i >= s.size()) wrong("something is missing");
    if (++deep > 400) wrong("it goes too deep");
    Json j;
    const char c = s[i];
    if (c == '{') {
      i++, j.kind = Json::Object;
      if (!eat('}')) do {
        blank();
        if (!eat('"')) wrong("a name is missing");
        Str name = word();
        if (!eat(':')) wrong("a `:` is missing");
        j.names[name] = value();
      } while (eat(',') || (eat('}') ? false : (wrong("a `}` is missing"), false)));
    } else if (c == '[') {
      i++, j.kind = Json::Array;
      if (!eat(']')) do j.list.push_back(value()); while (eat(',') || (eat(']') ? false : (wrong("a `]` is missing"), false)));
    } else if (c == '"') i++, j.kind = Json::Word, j.word = word();
    else if (s.substr(i, 4) == "true") i += 4, j.kind = Json::Truth, j.truth = true;
    else if (s.substr(i, 5) == "false") i += 5, j.kind = Json::Truth;
    else if (s.substr(i, 4) == "null") i += 4;
    else {
      const std::size_t from = i;
      while (i < s.size() && (std::string_view("+-.eE").find(s[i]) != std::string_view::npos || (s[i] >= '0' && s[i] <= '9'))) i++;
      if (from == i) wrong("nothing that can be told");
      j.kind = Json::Number;
#if defined(__cpp_lib_to_chars)
      const auto r = std::from_chars(s.data() + from, s.data() + i, j.number);
      if (r.ptr != s.data() + i) i = from, wrong("no number");
#else
      const Str n(s.substr(from, i - from));
      char* end = nullptr;
      j.number = std::strtod(n.c_str(), &end);
      if (end != n.c_str() + n.size()) i = from, wrong("no number");
#endif
    }
    deep--;
    return j;
  }
};
}  // namespace

Json parseJson(std::string_view text) {
  Parser p{text};
  Json j = p.value();
  p.blank();
  if (p.i < text.size()) p.wrong("there is more after its end");
  return j;
}
void quoted(Str& out, std::string_view s) {
  out += '"';
  for (const char c : s) {
    if (c == '"' || c == '\\') out += '\\', out += c;
    else if (c == '\n') out += "\\n";
    else if (c == '\t') out += "\\t";
    else if (c == '\r') out += "\\r";
    else if (c == '\b') out += "\\b";
    else if (c == '\f') out += "\\f";
    else if (static_cast<unsigned char>(c) < 32) out += "\\u" + hex(static_cast<unsigned char>(c), 4);
    else out += c;
  }
  out += '"';
}
Str toJson(const Json& j) {
  Str out;
  switch (j.kind) {
    case Json::Null: return "null";
    case Json::Truth: return j.truth ? "true" : "false";
    case Json::Number: return std::isfinite(j.number) ? text(j.number) : "null";
    case Json::Word: quoted(out, j.word); return out;
    case Json::Array: out += '['; for (const Json& v : j.list) { if (out.size() > 1) out += ','; out += toJson(v); } return out + "]";
    case Json::Object: out += '{'; for (const auto& [k, v] : j.names) { if (out.size() > 1) out += ','; quoted(out, k), out += ':', out += toJson(v); } return out + "}";
  }
  return out;
}

}  // namespace env
