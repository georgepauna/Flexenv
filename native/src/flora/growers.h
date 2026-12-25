// Who makes the plants of each form.
#pragma once
#include "types.h"

namespace env {

/** The grower of a form, or null. */
const Grower* growerOf(std::string_view form);
/** A project's own, before the first place is made. */
void registerGrower(const Str& form, const Grower& g);

}  // namespace env
