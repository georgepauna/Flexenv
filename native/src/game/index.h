// What a game is given once of a place, and what it asks of it as it runs: what stops a body and what it stands on, where
// one can build and how one gets there, what is worth a name, what is seen from where.
#pragma once
#include "bodies.h"
#include "colliders.h"
#include "footing.h"
#include "heightfield.h"
#include "marks.h"
#include "path.h"
#include "prepare.h"
#include "rays.h"
#include "reach.h"
#include "route.h"
#include "sites.h"
#include "types.h"

namespace env::game {

/** What a game is given once of a place, as plain data: what a map shows and what is worth a name. Asked again after a change, it costs only what changed. */
GameData derive(const Land& land);

}  // namespace env::game
