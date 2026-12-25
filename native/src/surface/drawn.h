// Two manners that say what a ground is with a few marks: `ink`, a pen on flat colour, as a comic is drawn: outlines that swell and thin,
// hatching on the side away from the light, and much left bare; and `flat`, plain colour with a few large soft shapes in a tone beside its
// own. Both are drawn from one list of what each surface is made up of.
#pragma once
#include "sheet.h"

namespace env::surface {

void drawn(const Str& id, Sheet& s, bool inked);

}  // namespace env::surface
