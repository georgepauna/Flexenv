#include "../../sky/weather.h"
#include "../makes.h"

namespace env::test {
Given make_weather(const Asked& q) {
  const auto m = modelOf(q.at("request"));
  const int days = q.get<int>("days");
  const double every = q.get<double>("every");
  List<Weather> out;
  for (int i = 0; i < days; i++) out.push_back(sky::weatherAt(*m, i * every, (i * 5) % 24));
  return given(out);
}
}  // namespace env::test
