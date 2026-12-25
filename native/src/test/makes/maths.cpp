#include "../../maths.h"
#include "../makes.h"

namespace env::test {
Given make_maths(const Asked& q) {
  using F = double (*)(const List<double>&);
  static const std::map<Str, F> MATHS{
    {"acos", [](const List<double>& n) { return acos(n[0]); }}, {"asin", [](const List<double>& n) { return asin(n[0]); }}, {"atan", [](const List<double>& n) { return atan(n[0]); }}, {"atan2", [](const List<double>& n) { return atan2(n[0], n[1]); }},
    {"cos", [](const List<double>& n) { return cos(n[0]); }}, {"exp", [](const List<double>& n) { return exp(n[0]); }}, {"len", [](const List<double>& n) { return len(n[0], n[1], n.size() > 2 ? n[2] : 0); }}, {"log", [](const List<double>& n) { return log(n[0]); }},
    {"pow", [](const List<double>& n) { return pow(n[0], n[1]); }}, {"sin", [](const List<double>& n) { return sin(n[0]); }}, {"smax", [](const List<double>& n) { return smax(n[0], n[1], n[2]); }}, {"smin", [](const List<double>& n) { return smin(n[0], n[1], n[2]); }},
    {"smooth", [](const List<double>& n) { return smooth(n[0], n[1], n[2]); }}, {"smoother", [](const List<double>& n) { return smoother(n[0], n[1], n[2]); }}, {"tan", [](const List<double>& n) { return tan(n[0]); }},
  };
  const auto at = q.ask.find("at") ? q.get<List<List<double>>>("at") : drawn(q.get<double>("seed"), q.get<int>("count"), q.get<List<V2>>("within"));
  return given(map(at, MATHS.at(q.get<Str>("fn"))));
}
}  // namespace env::test
