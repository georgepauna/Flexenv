# What a frame may cost

Measured on a real graphics card with `npm run measure`, and what each quality may take from now on. The tool reads the first table of this page and marks every row that takes more.

## The budgets

The most a frame may cost in any of the six places and six looks below, 1920 × 1080, standing still with everything there, **on the card this was measured with**:

| Quality | card ms | processor ms | draws | triangles, millions |
|---|---|---|---|---|
| `phone` | 2.5 | 2.5 | 150 | 0.8 |
| `low` | 4.5 | 4.5 | 250 | 1.1 |
| `medium` | 7.5 | 7 | 350 | 1.4 |
| `high` | 12 | 9 | 500 | 2.4 |
| `ultra` | 17 | 12 | 900 | 4.5 |

- They are what the dearest place took when they were set and about a fifth more, for a card changes its pace as it warms. A change that goes over one of them needs a reason, or something else has to become cheaper.
- A frame at 60 in a second has 16.7 ms, and card and processor work side by side: `high` leaves a game some 5 ms of this card, `medium` 9. `ultra` alone comes near to filling the frame and is for pictures, or for a stronger card.
- Draws and triangles are the same on every machine, times are not. A game on another card measures there: `npm run measure -- places --only high`.
- `Quality.calls` in `src/three/types.ts` is another thing: what batches are sized to, and far more than is drawn.

## What was measured

A laptop's GeForce RTX 4080 held to 80 W, in Chromium by way of Direct3D 11, in December 2026. One card, and a strong one: what a weaker one or a telephone does was **not** measured, and a telephone's works in another way, so its times cannot be reckoned from these. The views are those of the sheets `places-valleys`, `places-shores` and their like, on a fair summer morning. Every number is the middle one of 120 frames.

**Places**, in the look `natural`: ms of the card / ms of the processor.

| | `phone` | `low` | `medium` | `high` | `ultra` |
|---|---|---|---|---|---|
| jungle | 2.0 / 1.8 | 3.3 / 3.3 | 5.6 / 4.5 | 8.7 / 5.8 | 13.6 / 7.4 |
| river | 2.0 / 1.7 | 3.8 / 3.9 | 6.0 / 5.1 | 10.0 / 6.8 | 14.2 / 8.9 |
| savanna | 1.8 / 1.1 | 2.6 / 2.7 | 4.1 / 3.0 | 5.7 / 5.2 | 10.0 / 6.0 |
| fjord | 1.4 / 1.9 | 2.5 / 3.5 | 3.5 / 4.7 | 5.4 / 6.3 | 9.7 / 9.3 |
| island | 1.5 / 1.5 | 2.6 / 3.7 | 3.7 / 5.7 | 6.7 / 6.8 | 12.1 / 9.3 |
| canyon | 1.9 / 1.4 | 3.0 / 2.6 | 4.1 / 4.3 | 6.0 / 6.0 | 12.0 / 9.8 |

**Looks**: ms of the card.

| | jungle, `medium` | jungle, `high` | river, `medium` | river, `high` |
|---|---|---|---|---|
| `real` | 5.1 | 7.5 | 5.7 | 9.1 |
| `natural` | 5.6 | 8.7 | 6.0 | 10.0 |
| `painted` | 5.8 | 7.4 | 6.5 | 8.7 |
| `ink` | 6.0 | 7.3 | 6.3 | 8.5 |
| `toon` | 4.4 | 4.4 | 3.1 | 5.7 |
| `lowpoly` | 2.7 | 3.7 | 2.5 | 3.7 |

**Larger pictures**: ms of the card. The processor's work is the same.

| | 1920 × 1080 | 2560 × 1440 | 3840 × 2160 |
|---|---|---|---|
| jungle, `medium` | 5.6 | 8.3 | 14.7 |
| jungle, `high` | 8.7 | 11.3 | 18.8 |
| jungle, `ultra` | 13.6 | 16.9 | 27.9 |
| island, `medium` | 3.7 | 6.4 | 11.7 |
| island, `high` | 6.7 | 10.4 | 17.5 |
| island, `ultra` | 12.1 | 16.1 | 25.5 |

**Other hours and weathers**: jungle and river at `high`, at dusk, at night, in a storm and in snow, took 7.2 to 10.3 ms of the card, no more than a fair morning does. The river at dusk has the most draws, 477.

**Walking**, 5 m a second and looking about, at the pace of a screen with 60 frames in a second, `high`: in all six places, and in those hours and weathers, 6 of 4,695 frames came later than 25 ms after the one before, the longest after 0.2 s. The processor has 8 to 12 ms of work in a frame then, against 5 to 8 standing.

**Where it goes**: ms of the card.

| | jungle, `medium` | jungle, `high` | jungle, `ultra` | river, `high` | fjord, `high` |
|---|---|---|---|---|---|
| trees, bushes, grass | 2.4 | 4.4 | 6.6 | 6.7 | 1.6 |
| ground | 0.6 | 0.7 | 1.0 | 0.8 | 1.5 |
| the finish | 0.5 | 1.5 | 2.1 | 1.3 | 1.0 |
| shadows | 0.5 | 0.6 | 1.9 | 0.2 | 0.7 |
| pictures of what is far | 0.5 | 0.8 | 1.0 | 0.3 | 0.2 |
| water, sky, the rest | 0.4 | 0.5 | 0.6 | 0.6 | 0.7 |

## What was the worst, and what became of it

Leaves. They are cut out of cards, so a point behind ten of them was worked out ten times, and the ground under them once more: 11.3 of 19.7 ms in the jungle at `ultra`. three.js draws what is not see-through by which material was made first, which says nothing about what hides what. Now there is an order (`DRAWN` in `src/three/batches.ts`): what stands nearest, the near grass, the ground, what stands farther off, and the pictures of what is far.

The same scene with the old order and the new, by turns, four times each; ms of the card:

| | before | now | |
|---|---|---|---|
| jungle, `high` | 11.5 | 7.8 | −32 % |
| jungle, `ultra` | 21.3 | 16.6 | −22 % |
| river, `medium` | 8.0 | 6.8 | −16 % |
| river, `high` | 11.3 | 9.1 | −19 % |
| savanna, `high` | 7.5 | 6.0 | −19 % |
| canyon, `high` | 9.2 | 7.6 | −17 % |
| island, `high` | 7.3 | 6.6 | −9 % |
| fjord, `high` | 7.1 | 6.6 | −7 % |

Nothing is drawn less finely for it. In nine pictures compared point by point (six looks, `phone` to `high`, snow, night and storm) at most 18 points of two million were other than before, where two things lie at the same depth. No draw came on top.

Tried and left out:

- The ground last of all that is near: the same for a jungle, but an island became 2 % dearer than it had been, where trees stand behind ridges.
- Sorting the plants of a batch by how near they are: no difference that could be told from chance.
- The leaves' depth alone first, and their colour after: 0.7 ms less in the jungle, for 60 more draws and two shaders that must agree to the last bit.

## What is still dear

- **Until everything is there.** With twelve workers a place is whole after 6 to 25 s at `medium`, 10 to 33 at `high` (the jungle the longest) and 16 to 67 at `ultra` (the fjord), its shaders among them. Another look in the same place takes 1 to 14 s, but `ink` in the jungle 38 at `high`. The view can be used meanwhile.
- **The processor.** Nearly all of its time is three.js and the browser handing over draws, some 16 µs each; the view's own `update` is under 1 ms. Fewer draws are the only cure.
- **Leaves**, still half of a frame in a wood; and at 3840 × 2160 the finish, 6 ms and more at `high`.

## Measuring

`npm run measure -- [places] [looks] [sizes] [moments] [--split] [--walk 6] [--only jungle,high] [--json file]`

It needs `playwright` with its Chromium, as the sheets do, and a real card: it stops if the browser draws in software. `--split` tells what each part of the picture takes, `--walk` goes through the place for so many seconds and says which frames came late; what it says of the card then has the card's waits for the processor in it, and is no measure of its work. All of it with `--split` takes ten minutes.

- Let nothing else run. A row is marked BUSY when the processor had other work: a run beside another project's tests showed frames up to a third dearer than they are.
- The clock of a laptop's card goes up and down with its heat, and two runs differ by a tenth or more. To tell whether a change helps, compare old and new by turns in one scene, not two runs.
