# How the C++ is written

The core by hand in C++20: `native/src/<folder>/<file>.h` and `.cpp` for each `src/<folder>/<file>.ts`, name for name and function for function, in the same order, so that a change in the one is found at once in the other. The TypeScript is the reference: what is made has to be the same to the last bit, and `native/port.py` says at once where it is not.

It is C++ as somebody would write it who knows the language: structs with typed members, plain functions, lambdas, `std::vector`. No value that may be anything, no imitation of JavaScript, nothing left out, no placeholder. The comments that say why come along, short ones too. It is written, not made by a script: only a table of plain values (biomes, species, colours) may be copied by one.

## Names

A name follows from the TypeScript alone, so that nobody has to look for it:

- **Namespaces** by folder: `src/*.ts`, `src/look` and whatever a `types.h` declares are `env` itself (`env::Land`, `env::Mesh`, `env::Species`, `env::lerp`). Everything else is in its folder's: `env::land::heightAt`, `sky`, `surface`, `rocks`, `flora`, `scatter`, `mesh`, `game`, `fields`, `catalogue` (its `places/` too), `planning`, `paint`. Under `flora` there are `flora::ground`, `flora::low` and `flora::trees`. What a file does not export is in an unnamed namespace. An `index.h` includes what `index.ts` exports from other files.
- **Functions, fields, constants, types**: the same name, letter for letter. Where C++ has the word for itself, `_` is put behind it: `long_`, `short_`, `int_`, `default_`, `new_`. (`FIELDS` leaves it off again.)
- **The types several folders share** are in `model.h`, `request.h`, `geom.h`, `land/types.h`, `sky/types.h`, `scatter/types.h`, `fields/types.h`, `game/types.h`, `flora/types.h`, `flora/registry.h`, `rocks/types.h`, `surface/types.h`, `mesh/types.h`, `mesh/build.h` (`Sink`, `ball`, `cross`, `unit`), `look/index.h`, `own.h`. Other types are declared in the header of the file that has them.
- **An interface** is a struct with the fields in the same order, so that it can be written `{.at = p, .radius = 3}`. A field that may be missing is `Opt<T>`; one that is there and may be null is `OrNull<T>`. Whatever ends up in a fingerprint (everything public that is given back) has `FIELDS(Name, a, b, …)` right below it in the same namespace.
- **A union by `kind`** is a `OneOf` of structs: `if (const auto* r = f.as<form::Range>())`, `forms.push_back(form::Hollow{.at = at, …})`, `w.as<work::Way>()`.
- **A union of words** is a `Str`. In a loop over many, compare once before it and keep a `bool` or an `int`.
- **A table or a constant that is not `constexpr`** is a function of the same name that gives a `const&` to a `static const` in it: `BIOMES()`, `LOOKS()`, `SURFACE_AT()`. Nothing that another file could read runs before `main`.
- **A name two files of one namespace export** with the same arguments: the later one goes into a namespace named after its file (`land::works::edgeOf`).
- **Options and results** go by `const T&` and by value. A function that is only asked during the call is `Call<double(int)>` (costs nothing to pass); one that is kept is `Fn<…>`. What is asked a million times (a raster read) is `inline` or a template in the header.
- **What throws** throws `Refused` (or `PlanError`) with the same words. A number put into words is `text(x)`.

## Lands and what is kept beside them

- A `Land` is asked as `const Land&` and handed on as `LandPtr`. Its lists are `Shared<T>`: finished, and one list to several lands. Make a `Floats h(n)`, fill it, then `land.height = std::move(h)`. `land.model->size` where TypeScript has `land.model.size`.
- **A `WeakMap`** by a land, a raster, a `Laid` or a model is a type of your own kept beside that thing: `land.side.keep<Index>([&] { return makeIndex(land); })`, `land.height.side().keep<Going>(…)`, `model.side…`. What is kept may point to the thing it is kept beside. A copy of a land begins with nothing beside it, so put things there when it is a `LandPtr` already. One type has one place: two caches need two types.
- **What is kept beside a thing must not own that thing**, or neither is ever freed. Beside a raster (`land.height.side()`, for all lands that differ in works alone) it often needs the land: keep a copy of the land whose raster does not count, `Land own = land; own.height = land.height.unowned();`, never a `LandPtr` and never a pointer to the land that happened to ask first (that one may go while another lives on). Beside a `Laid` keep a `const Laid*`.
- **A `Map` for the whole program** (plants, rocks, balls) is `static Once<Key, T> kept; return kept.of(key, [&] { … });`: any thread may ask. No other state outlives a call. Scratch arrays at the head of a file are locals.
- **What a thread keeps for itself** is a `Kept<T>` (`kept.h`), never a plain `thread_local` with a destructor: built by MinGW's GCC such a one breaks the heap when the thread ends. `test/ends.cpp` holds it to that.

## The same bits

- The same operations in the same order, with the same brackets. `a * b * c` is not `a * (b * c)`; `x / 2` may be `x * 0.5`, `x / 3` never `x * (1.0 / 3)`.
- **Numbers are `double`.** Counts and places in a list are `int`; where one is divided or multiplied into a fraction, write `double(i) / n`. An `int / int` that should have been a fraction is the commonest mistake there is (bytes too: `damp[k] / 255.0`): read each file once more for it alone. `Math.floor(x)` stays a `double` unless it is a place in a list.
- A `Float32Array` is `Floats`: its elements (`F32`) are floats that read as doubles, so `a[i] * b[i]` and `a[i] += x` are what JavaScript does. But `auto h = a[i]` is still such a float and rounds what is put in it: write `double h = a[i]`.
- `sin cos exp log pow atan2 sqrt floor round max min abs clamp` are those of `env` (`base.h`, `maths.h`), never `std::`. `max(a, b)` of two whole numbers is whole. `x || y` of numbers is `either(x, y)`, `Math.max(...list)` is `maxOf(list)`, `x | 0` is `toInt(x)`, `a % b` of doubles is `mod`. A number stored in a byte that may lie outside it: `toByte(x)`.
- **Seeds** are `uint32_t` (what `hash` gives) or a `double` (`model.seed`): `hash`, `stream`, `hash2`, `noise2` take any. `seed + i * 7919` may run over: that is right.
- `list.sort((a, b) => …)` is `sort(list, [](const auto& a, const auto& b) { return …; })`, with the same difference; never `std::sort`. A `Map`, a `Set` or an object is gone through in the order things were put in: `Named`, or a list beside an `unordered_map`.
- **C++ does not say in which order the arguments of a call are worked out.** Two calls that draw from one `Rng` go into two lines, or into braces (`P3{r(), r(), r()}` goes from left to right). An `Rng` goes by `Rng&`.
- A lambda that is kept takes what it needs by value (`[=]`); one that is only called may take it by reference (`[&]`).
- **For Clang 14**: no structured binding (`auto [x, z]`) that a lambda captures; write `const double x = p[0], z = p[1];`. No `emplace_back(a, b)` of a struct without a constructor: `push_back({a, b})`. A struct declared within another, with values its members begin with, cannot be an `Opt` of that other: declare it before. A template that is told its type by braces (`Numbers n{f}`) needs a line that says how.
- **Every file includes what it uses.** All of `all.h` is there anyway in the usual builds, so only one without it says what is missing: `-DCMAKE_DISABLE_PRECOMPILE_HEADERS=ON`.

## Working

```bash
python native/port.py cc flora/seen.cpp                   # compiles it alone: a few seconds
python native/port.py check plant plantOf --match oak     # builds what these kinds of tests/prints.json need and asks their cases
python native/port.py dump plant --match '"oak","variant":0'   # and says which number is the first that differs, and where
```

- `MAKES` in `tests/support/prints.ts` says what each kind of ask gives. Its C++ is `test/makes/<kind>.cpp`, a few lines each (look at `noise.cpp` and `table_LOOKS.cpp`): whoever adds a kind there adds it here.
- A change begins in the TypeScript, for that is what makes the prints: change it, look at what it makes, `npm run prints`, then the file of the same name here, in the same commit.
- The prints are a choice of all there is to ask. After a change to something large, ask both for a few hundred things more: other seeds, sizes, works, levels.
- What differs: `dump` first, then think. The first number that differs says which piece and where on it. To see inside a function, print the same number on both sides.
