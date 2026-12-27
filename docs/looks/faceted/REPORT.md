# The look `faceted`: how far it is

Branch `look/faceted`; `main` has it since 7fbba9e. The request is [REQUEST.md](REQUEST.md); what is wanted of shared files is in [SHARED.md](SHARED.md).

Everything called *seen* below was drawn by the C++ renderer on Vulkan, in software (llvmpipe, 4 cores, no graphics card), and looked at.

**On a graphics card** it was drawn twice by another session on a PC, as it stood at e78a460 and at 054f05b; what that found stands under [On a card](#on-a-card). Everything since then, which is nearly all that is seen today, was measured there again as it stood at 88870a5, and on a handheld when it came to `main` ([its times](../../NATIVE.md#the-look-faceted)); the pictures below are all from software. In three.js it is not ready: its ground, water and sky there are still those of the other looks.

## Where this stands

`main` has all of it, the meadow as light as in the other looks (c22d1be) too. Whoever goes on needs nothing but this repository.

**Done and seen drawn:** ground, water, falls, plants, rocks, sky, clouds, rain, snow, fire and night, in forty kinds of place ([part by part](#parts)); in the light of the other looks ([how near](#the-light-is-that-of-the-other-looks)). New since `main` took it in: [triangles that lie on the ground](#the-triangles-of-the-ground-lie-on-the-ground), [lit grass](#lit-grass-is-as-light-as-in-the-other-looks) and [boughs that show](#trees-show-their-boughs). The older looks are as they were. All 912 tests pass, and the C++ core gives all 3,826 fingerprints.

**Timed on a handheld:** the look, and the grass, c22d1be, beside the look without it: 0.0 to 0.2 ms more of the card at `phone` and `low` ([the numbers](../../NATIVE.md#the-look-faceted)). There are times of [a card](#on-a-card) too; of the shadow that trees throw on water since d324d85 there is no time from before beside it.

**Asked for and open**, in this order:

1. **Lit grass: what is left of it.** From above, with plants, it is within 1.06 of `real` at noon, 15:00 and 17:00. Where no sun shines it is still 1.09 to 1.22 (dusk, midnight, a shut sky), and bare turf with nothing growing on it is 1.09 to 1.30 seen slantwise. Why was not looked into. Next: `shine` in `facet_texts.ts` with the sun off, beside `real` under a shut sky, where nothing but the light of the sky is in play.
2. **The missing stretch of shade by the stream** is no fault of this look: [`real` draws another oak there](#the-stretch-of-shade-that-real-has). Nothing to do here. Whether `real` should stand in one tree for another where that changes the shade so much is a question for that look.
3. What nobody has asked for yet stands under [Open](#open): lightning, rings of rain on water, rain under roofs, banks of mist, the view from under water, the three.js view.

**Traps:**

- **One more output from the corners to the points of the ground, and a handheld loses its device.** It happened, and why is not known: "A second one" in [NATIVE.md](../../NATIVE.md). No new `out` in `LIT` of `facet_texts.ts` without a run on such a machine. `vShade.w` does two things since: under 0 it is a leaf, so nothing on the ground may bring it under 0.
- `facet_shaders.h` is made from `facet_texts.ts`: `npx tsx native/vulkan/shaders.ts facets`, then build. Where two branches meet in it, settle the texts and make it anew. No backtick may stand in the texts.
- **`real` at `low` draws few of the variants a kind of tree has**, and far off its first alone. So below trees and in their shade the two looks may differ though both are right. Compare light on open ground.
- **Light must be compared at many places**, hours and ways of looking: [results/lit.py](results/lit.py) does it at 45. The first table here was of one spot, said 0.96 to 0.99, and hid 1.31.
- Grass is lit by a way that leans to the sun, but the cloth is laid by the way the ground lies (`lying`). With the first in place of the second meadows are cut into bars.
- Pictures that are compared want `--frames 17` and `--still`. `view` gives up after 120 s: in software `real` with plants is ready in that time at `low` alone, and with no more than one large or two small ones at once; the sea in `real` at `medium` never.
- Times are worth nothing while anything else runs on the machine.
- A rule of the core is written twice, in `src/` and `native/src/`, and its numbers go with it in one commit.

**What cost the most time:** waiting for `real` in software, 20 to 75 s a picture and half an hour for the table of light, much of it twice since too many ran at once; causes that were written down from a calculation before they were looked at (the stretch of shade was worked out, rightly, from the oak that stands there, when the one that was drawn was another); and settling fine points of the cloth at one place that then looked otherwise at the next.

### The triangles of the ground lie on the ground

Asked for by a game whose camera goes round a hero: the ground changed its shapes as one turned. Now it is as if they were painted there. A spot has the same triangles, with the same edges and tones, from wherever one looks at it.

![One patch from four sides, 5 and 20 m off, before and now, and the same patch laid flat](results/ground-sides.jpg)

![A camera going round one who stands there, and a walk, before and now; below each the marked patch laid flat](results/ground-moving.jpg)

**What it was.** Three things went by the eye:

- The cloth was laid anew for every way of looking: as large as goes with the distance, turned to the line of sight and drawn out along it, up to 32 times. From 5 m off, two sides showed the same patch with nothing in common.
- Tones and paint faded with how far the eye went in a frame. A camera that goes round somebody moves the eye fast, so the ground went pale with every turn and came back when it stood still.
- What is seen flat was lit as if it were level, from 7 m on.

**What it is now** (`lain` and `painted` in `facet_texts.ts`):

- **One size near by**, about 19 cm a side, in the world and not on the picture. It lies along the ground, so seen flat it looks flat.
- **Farther off larger ones come through**, each size four times the one before, from 10 m on for the first. The small ones melt meanwhile, and each has the tone of the larger that its middle lies in. So nothing grows, slides or gives way to another before the eye. All goes by the distance alone.
- **It does not repeat.** The cloth comes round again every 3 m, which showed as rows. It is bent, slowly and never twice alike, and a part of each tone goes by the place in the world; that part is left out where a triangle is only a point or two high, for it would be grain there.
- **In flight** the smallest fade, where two of them and more go by in one frame. It counts what crosses the picture as well, so that turning pales nothing.
- **Light** goes over into that of level ground from 25 m to 90 m only.

**Counted** by laying the marked patch flat, from every picture, 1 for the same:

| How alike the patch is | before | now |
|---|---|---|
| between four sides, 5 m off | -0.02 to 0.11 | **0.68 to 0.81** |
| between four sides, 20 m off | -0.03 to 0.47 | **0.69 to 0.73** |
| after 30, 180 and 270 degrees round one who stands there | 0.24, 0.07, 0.14 | **0.93, 0.87, 0.87** |
| 5 m ahead, after 1.3 m of a walk | 0.30 | **0.95** |

What is missing to 1 is how sharp a picture is across and along the line of sight. The other looks are the same point by point, in 24 pictures of `real` and `natural`.

**What it costs** on a handheld: nothing. The card takes 0.1 to 0.2 ms less than before at `phone` and 0.3 to 0.5 at `low`, for near ground is read once where it was often read twice; the processor takes the same ([the numbers](../../NATIVE.md#the-look-faceted)).

**What was given up:**

- Near ground seen flat has triangles that are wider than high; it was asked for the other way round [once](#the-second-judgement), and both cannot be.
- Beyond some 10 to 40 m the edge of a shadow is smooth, no longer that of whole triangles: one after the other lets its pixels ask for themselves. Larger ones would jump.
- In flight at 40 m/s and 20 m up the count of [flicker.py](results/flicker.py) goes from 14 to 40 % in the lowest third, for it counts triangles that pass, and they have their full tones now. On the ground itself 0.9 % of it goes back and forth.

**Water, rocks and plants** are still laid by the eye, as they were.

### Lit grass is as light as in the other looks

Asked for after fb18796: lit ground within about 1.1 of `real` at each hour. Seen drawn.

![A meadow at noon, 15:00 and 17:00: "real", before, now](results/grass-meadow.jpg)

![From 14 m above, the same hours](results/grass-above.jpg)

![By the stream, the same hours](results/grass-stream.jpg)

How many times as light as `real` the whole picture is, plants and all, from above and looking 22° down from 2.2 m (`low`, clear), before and **now**, by [results/lit.py](results/lit.py):

| | from above | light behind | into the sun | sun on the right | sun on the left |
|---|---|---|---|---|---|
| `meadow/2`, noon | 1.10 **1.05** | 1.03 **1.01** | 0.99 **0.97** | 0.98 **0.96** | 1.06 **1.04** |
| 15:00 | 1.15 **1.05** | 1.02 **0.99** | 1.03 **1.00** | 1.01 **0.98** | 1.05 **1.01** |
| 17:00 | 1.24 **1.04** | 1.07 **1.01** | 1.01 **0.94** | 1.04 **0.99** | 1.07 **0.99** |
| `hills/3`, noon | 1.13 **1.06** | 1.07 **1.05** | 1.04 **1.01** | 1.02 **1.00** | 1.07 **1.03** |
| 15:00 | 1.20 **1.06** | 1.09 **1.06** | 1.09 **1.02** | 1.05 **1.00** | 1.08 **1.03** |
| 17:00 | 1.31 **1.06** | 1.10 **1.04** | 1.12 **0.99** | 1.14 **1.04** | 1.15 **1.07** |
| the stream, noon | 1.08 **1.03** | 1.02 **1.00** | 0.97 **0.94** | 1.05 **1.03** | 0.97 **0.94** |
| 15:00 | 1.12 **1.04** | 1.01 **0.99** | 0.99 **0.93** | 1.00 **0.95** | 0.94 **0.88** |
| 17:00 | 1.40 **1.21** | 1.43 **1.41** | 1.02 **0.91** | 1.03 **0.91** | 1.37 **1.27** |

The three that are still over 1.1 are the other oak: beside `real` made to draw the oaks that stand there, the stream at 17:00 is 1.03 from above (it was 1.19), 1.04, 0.84, 0.91 and 0.92. Into the sun it is too dark there: `real` has tall grass in that place that the light comes through, and here there is less of it.

**What it was.** All grass was turned towards the sun, however one looked at it; and `real` has hollows between its blades, from its pictures of grass, which were missing here (0.89 of the light of the sky reaches it on the whole and 0.92 of the sun's, measured from those pictures). Now both go by how steeply one looks down: along the ground one sees blades with the light in them, from above the turf between them. It is in the ground's shader alone.

Other light, `hills/3`, from above and across, before and **now**: dusk 1.31 **1.18** and 1.13 **1.09**, midnight 1.49 **1.16** and 1.34 **1.22**, a storm 1.23 **1.10** and 1.05 **1.01**, a shut sky 1.21 **1.13** and 1.13 **1.10**. Bare turf (`--land`), looking slantwise: 1.12 to 1.34 before, 1.09 to 1.30 now, most with the light behind.

**What it costs:** nothing I could tell. Software, 960 x 640, `low`, before and now in turn: bare land 79.3 to 79.9 ms and 79.4 to 79.9 (three runs each), the meadow 317.9 to 330.9 and 323.7 to 330.8 (five). Four places drawn twice give the same file, and `real` is the same byte for byte in the one scene tried.

### The stretch of shade that `real` has

By the stream (`hills/3`, `--eye 60,-110`, 17:00) `real` has a stretch of shade between the trunks and the water that is not here. I had called it a lack of this look. It is not.

![The two oaks by the stream at 17:00: "real", "real" made to draw the oaks that stand there, "faceted"](results/oak-stand-in.jpg)

The land says that two oaks of the fifth variant stand there, with a bare trunk of some eight metres. This look draws them. `real` at `low` keeps only the first variants of a kind (`variantsOf` in `src/paint/things.ts`, `batch` in `flexenv_things.cpp`), and its pictures of far trees are of the first alone: so it draws an oak whose crown hangs low, and that throws the shade. Made to draw every variant, for a trial, it has neither the low leaves nor the shade (middle). From high above only the far pictures throw shadows, and I could not make those show the right oak: there I go by the code and by the shade of both oaks worked out on level ground (27°: the first begins some 2 m from its trunk, the fifth at 18).

## The look in one picture

![Reference 1 and the same subject drawn](results/1-hills-and-road.jpg)

Left the painting, right the library: place `hills/1`, world `medieval`, works from [results/road.py](results/road.py). Every triangle on the right comes from the library's rules. Below, a quarter of the width of each, four times as large.

```bash
npm run native        # builds the core, the renderer and `view`
python3 docs/looks/faceted/results/road.py > road.json
native/build/bin/view road.png --place hills/1 --world medieval --look faceted --works road.json --eye -272,-152 --way 112.5 --up 1.8 --tilt 3 --hour 17 --weather fair --size 1536x1024 --frames 17
```

(`--frames 17`: the picture has an eye that gets used to the light, and with fewer frames how far it had got went by how busy the machine was. The pictures here up to e78a460 were drawn with one to three.) All pictures below are of 897f790 unless they say otherwise, so their lit grass is a little lighter than [it is now](#lit-grass-is-as-light-as-in-the-other-looks); `close.jpg` and `by-name.jpg` are of 35cef2b, which on land is the same.

### The correction of 26 December

What was asked ([REQUEST.md](REQUEST.md#correction-of-26-december)), and what is there now:

(As it was at 054f05b; what has changed since stands [below](#the-first-judgement), and the 5 % for the sky was a mistake of mine: [what it is](#the-judgement-of-41d841c).)

- **Size.** (Ground is [another matter](#the-triangles-of-the-ground-lie-on-the-ground) since.) A triangle of water, rock or crown is about 2.8 % of its distance from the eye, never under about 10 cm; of sky and cloud about 5 % of the picture's width. Edges 12 cm long at the least were asked: they are 10 cm times 1.2 on the average.
- **Crowns and bushes** are closed, crumpled skins, with a few loose leaves near by. **Clouds** are skins of the same net as the sky, grey below, and thin out at the rim.
- **Tone** goes from triangle to triangle by a tone and a warmth of its own, and the light over them is smooth.
- **Inside a triangle** it goes slowly from light to dark one way, has streaks brushed one way, and on some of its edges a crease. All that lies on the surface.
- **Shape.** Irregular; on water, rocks and crowns about as long as wide also where one looks flat along them. Rows were found and mended on the way: all ways of laying the cloth were turned about the middle of the world, so that who stood there saw one piece of it again and again side by side, on ice and on the sea.

The three numbers, by [results/measure.py](results/measure.py), a measure of my own after what the note says of its: how far apart edges are (mean, % of the width), the median step in lightness from one triangle to the next, and the grain (spread of lightness in 5 x 5 pixels, what is smooth over 9 x 9 taken off), both of 255. b647588 is after the [second judgement](#the-second-judgement), 8e5389a after the third, **35cef2b** is now, with the light of the other looks and with clouds of a net of their own.

| Sheet | Size: painting | b647588 | 8e5389a | 35cef2b | Step: painting | b647588 | 8e5389a | 35cef2b | Grain: painting | b647588 | 8e5389a | 35cef2b |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 hills and road | 2.3 | 2.6 | 2.6 | **2.6** | 13.6 | 16.6 | 16.3 | **15.7** | 6.4 | 5.0 | 4.9 | **5.1** |
| 2 forest edge | 2.4 | 2.6 | 2.6 | **2.5** | 11.0 | 14.3 | 13.9 | **18.3** | 4.4 | 4.2 | 4.1 | **5.7** |
| 3 river and shore | 2.3 | 2.6 | 2.8 | **2.4** | 13.5 | 14.3 | 11.3 | **13.8** | 5.8 | 4.2 | 3.2 | **4.7** |
| 4 hill by night | 2.8 | 2.8 | 2.8 | **3.1** | 8.6 | 9.1 | 9.1 | **12.3** | 3.1 | 2.4 | 2.4 | **2.6** |
| 5 mountains in snow | 2.4 | 2.4 | 2.4 | **2.4** | 14.9 | 13.7 | 12.2 | **13.8** | 5.6 | 4.7 | 4.1 | **4.8** |
| 6 storm over fields | 2.9 | 2.8 | 3.0 | **2.9** | 8.9 | 9.5 | 11.5 | **14.1** | 3.2 | 3.0 | 2.9 | **3.4** |

Size and grain are where the paintings have them, within a sixth and a quarter. **The step is too large in 2, 4 and 6 as it stands, and that is the light:** these three are 2.6 to 3.4 times as light as their paintings since the look has the light of `real`, and a triangle that is so many per cent lighter than the next is so many more steps of 255 lighter in a light picture. As a share of how light the picture is, the step is smaller than the paintings' in all six:

| Sheet | Light: painting | 35cef2b | Step as a share of it: painting | 35cef2b |
|---|---|---|---|---|
| 1 | 82 | 142 | 0.17 | **0.11** |
| 2 | 31 | 105 | 0.36 | **0.18** |
| 3 | 62 | 86 | 0.22 | **0.16** |
| 4 | 25 | 65 | 0.35 | **0.19** |
| 5 | 67 | 134 | 0.22 | **0.10** |
| 6 | 27 | 76 | 0.33 | **0.19** |

Where it is made, painting and c7ff693: in 2 the sky and trees 11.7 and 18.5, the ground 10.4 and 19.0; in 4 the sky 7.8 and 8.2, the land by the fire 9.1 and 16.4; in 6 the sky 7.7 and 10.3, the crop 9.6 and 17.3. So it is what stands on the ground, blades and heather in front of one another, and not the ground's own triangles. To bring the numbers of 2, 4 and 6 to the paintings' the tones would have to be halved, and then 1, 3 and 5 would be flat. It was judged to stay as it is.

### Far trees stand on the ground

Asked for on 28 December: on a white hill a far tree was a dark lump without a stem that seemed to float, and a flake close to the eye was as large as a hand.

![Before and now, at low and phone](results/far-trees.jpg)

- **The last shape of a tree is a crown on a stem** (`farFacets`): the crown begins where its leaves do, and three sides are its stem, as thick as it is and 3% of its height into the ground. A dead tree is a stem and two boughs. That is 17 triangles for 12, and 9 for a dead one.
- **What has its leaves near the ground lies on it with a broad foot**: bushes, ferns and clumps of sedge. They stood on a narrow end, or on a point. Low meadow grass is as it was, and so are plants with an odd build whose stem is a paint of its own (date palm, banana, joshua tree): they are one body down to the ground.
- **In winter a far crown is whole.** Half of its dozen triangles were left out for the haze of its twigs, which made wings of it.
- **Snow and frost lie on it as on many boughs that look up**, however steep the sides of the lump are, and what is white is lit by the white round it. Frost lies on the leaves of near trees too, higher than 1.75 m, or a tree would turn white as it changes its shape. Bare wood takes frost only near the ground, as before.
- **A flake of snow grows with its distance**: 1 cm from its middle to a corner at a metre, 3.4 cm at four. Ash, spores and hail are as they were.
- **On the handheld**, card, milliseconds at 1920 × 1080, before and now:

| | `low` | `phone` |
|---|---|---|
| a valley in frost | 15.2, **14.7** | 11.0, **10.3** |
| a moor in snow | 9.5, **9.5** | 7.8, **7.7** |
| a mountain side of woods in summer | 13.7, **14.3** | 11.6, **11.8** |

The processor takes the same. In winter it is quicker because a whole crown needs no `discard`; a big wood is dearer by its stems. (Timed before clumps of sedge and ferns had their broad foot, which is five triangles fewer each.)

### Trees show their boughs

A tree of this look was a ball on a stick: one closed skin of leaves went round all of the crown, down to its lowest leaf, and shut in the boughs that are drawn for the winter. Now one looks up into it and sees the trunk part.

![An oak from 30, 100, 140, 170 and 200 m, before and now](results/boughs-1.jpg)

![In a wood by a stream at noon, 15:00 and 17:00, before and now](results/boughs-2.jpg)

- **The skin goes round the upper lumps of the crown alone** (`openOf` in `flora/trees/foliage`), and its underside arches up by three tenths of its height (`roof` of `hull`).
- **A low lump that stands well out**, beyond 0.4 of the crown's radius, is a small clump of leaves of its own on its bough. One close round the trunk is left out: that is what hid the fork.
- **From afar as well:** the third shape is one skin over the upper lumps and the low ones that stand out, arched beneath, over a trunk that goes up into it. So an oak keeps its outline from 100 to 200 m. The last shape, of some 30 triangles, from 135 times its height on, is made from that one.
- **The shade is kept.** The tree throws the shadow of the closed shape (`PlantOptions::shade`; `FacetThing::open` tells the renderer). In the wood above the ground is 125, 60.5 and 86.8 of 255 at noon, 15:00 and 17:00, before and now. With the shadow of the open shape it was 75.6 at 15:00, with the closed one made 0.85 as large 64.3.
- **The low boughs bend at more points**, near by, for from 15 m they were pipes. A tree with fruit has no triangles to spare for that.
- The most triangles that a tree may have are what they were, and `tests/boughs.test.ts` holds every variant to them.

It is so for every tree with boughs. Weeping, tiered, columnar and flat crowns (willow, spruce, poplar, cypress, cedar) are as they were, and so are the other looks. The land does not change, nor what is said of a tree's height and width.

**What it costs** on a handheld: 0.2 to 0.3 ms more of the card at `phone` and 0.2 to 0.7 at `low`, most in a wood, and nothing of the processor ([the numbers](../../NATIVE.md#the-look-faceted)).

**Left as it is:** the crown's edge is smooth where the painting's is ragged with single leaves. In winter an oak has a few small low boughs fewer. In the three.js view, which has no second shape for shadows, such a tree throws the shadow of what is seen, so more sun falls under it there.

### Two faults found since b4587af

Both are mended in d324d85; 897f790 makes the first of them cheaper. They come after what was judged and touch files of this look alone. The look on land is as it was. Seen drawn.

![Water by a tree on its bank, before and now: from the bank at 15:00, "real" beside it, and from above at 17:00](results/water-shadow.jpg)

1. **Water took no shadow of a tree.** It knew the sun, the clouds and the hills, and never asked the shadow maps: the shadow of a tree crossed both banks of a stream and left the stream between them in the sun. Now it crosses the water, as in `real`: the bed, the foam and the flash of the sun are in it, triangle by triangle as on the ground. In this place (`hills/3`, `--eye 60,-110`, `low`) everything below the horizon was 1.16 times as light as `real` at 15:00 and is 0.97 now; at noon, 17:00 and midnight little changes. In such a shade one sees better what the water mirrors: crowns with the sun on them lie in it as a brown stripe, which the bright bed had drowned. Reeds and rushes have a shadow there too, of single triangles. (That `real` has more shade on the left bank, from above, is [another oak](#the-stretch-of-shade-that-real-has).)
   No shadow is there that nothing throws: without plants a stream (at 17:00 and 19:18), a lake, a river and the sea (at 16:00 and 19:18) are the same before and now, to the last point.
2. **Two runs give the same file: there was a fifth reason why they did not.** Tones fade by how far the eye goes from picture to picture. The first picture has none before it, and within ten metres of the origin it took the way from there for such a step. How much of that was left in the last picture went by how many had come between, which is another number in every run. The case that showed it is `coast/2` at 16:00, where one stands near the origin: 20,000 to 80,000 of 614,400 points differed between two runs, by 1 or 2 of 255. The [ten scenes](#the-judgement-of-04a8e1a) in which I had found none did not show it. Now the first picture counts as no movement, and twelve other places (`low`, 640 x 400, two runs each), `coast/2` among them, are the same to the last point.

**What the ask costs.** Each pixel of water that the sun reaches asks the shadow map now, as each pixel of ground does. The whole frame in software, 960 x 640, ms, the least of four runs (with plants: of three), all in turn:

| | b4587af | d324d85 | **now** (897f790) | `real` |
|---|---|---|---|---|
| nothing but sea (`coast/2`, looking out and down 30°), `low` | 100.0 | 113.2 | **107.2** | 359.7 |
| the same, `medium` | 111.6 | 123.8 | **118.2** | never ready |
| `coast/2`, half of it water, no plants, `low` | 88.3 | 95.9 | **92.0** | 461.7 |
| the same, `medium` | 102.8 | 109.8 | **105.5** | not tried |
| the stream of the picture above with all its plants, `low` | 251.9 | 253.7 | **253.9** | 1,080 |
| `falls/2` with all its plants, half of it water, `low` | 226.2 | 233.5 | **232.2** | 1,031 |

So a picture full of water takes **6 to 7 % longer** than it did, half full 3 to 4 %, and is still more than three times as fast as `real`. The map is read at one point instead of five (`says.taps` of the water's pipeline): five are there to soften an edge, and a triangle of water that asks once at its middle has none; the shadow looks the same. That took about half of the price away. Water farther off than shadows go (90 m at `low`, 180 at `medium`) does not read the map, nor does any while neither sun nor moon shines on it. On a handheld water with that shadow is timed (12.1 ms where `real` takes 31.3, half the picture water, at `low`: [its table](../../NATIVE.md#the-look-faceted)), but not beside what it was before. The first line of the table is the one to repeat for that:

```bash
native/build/bin/view sea.png --place coast/2 --land --look faceted --quality low --hour 16 --weather fair --tilt -30 --way 180 --eye 0,40 --size 1280x800 --frames 120
```

### The judgement of 04a8e1a

Three things were to change. What is there at 35cef2b; all of it was seen drawn.

![Sky before and now; a far shadow as it is, with a finer shadow map, without melting and pixel by pixel; then 41d841c left and now right: a hawthorn at noon and at midnight, a meadow, the edge of a shadow; last a hawthorn beside the same in "real"](results/close.jpg)

1. **Clouds at 3 %, the blue at 4.4.** Clouds have a net of their own now that lies before that of the blue, 1.47 times as fine (`CLOUDED` in `facet_texts.ts`). Laid out from the net and projected as sheet 1 is: the blue **4.4** (a tenth under 2.5, a tenth over 6.4), clouds **3.0** (1.7 and 4.4). Drawn over the picture, the lines of that net lie on the edges one sees, to some three pixels. In sheet 1 there is a heap with a head, a flank and a grey foot, and blue between it and the next. To have a number for that: in four places, looking up, how pale the sky is at each point goes with how pale it is there in `real` by 0.81 to 0.87 (1: the same everywhere), where it was 0.74 to 0.85. What it does not do: low over the horizon, where a heap is smaller than a triangle, heaps still run together into one pale band (`hills/3`, [below](#the-light-is-that-of-the-other-looks)).
   The faint hatching in clouds is gone. The cloth told each pixel how far it is to the middle of its triangle in steps of 0.8 of its own points, so that every pixel heard a slightly other place; it says so in whole points now, and all of a triangle ask at the same one.
2. **Two runs draw the same picture.** Eight scenes at `low` (hills, moor, a river, a dense wood, jungle, a storm, snow, rain) and two at `medium` with `--still`, three runs each, 960 x 640: **not one point differs**, where two runs of 04a8e1a differed in 60 to 200 of the 614,400 (`hills/3`, `low`), by up to 13 of 255. There were four causes (and [a fifth](#two-faults-found-since-b4587af), which none of the ten showed); the first three go by the order in which shapes are made, which is another in every run, the last by how long that took:
   - kinds of plants were drawn in the order in which they had come, and of two that are just as near the first is seen: they go by their names now;
   - how tall a kind is was told to the shader as a fraction behind a number that is counted as kinds come, and was rounded otherwise in each run;
   - a kind's height was taken over from a finer shape only when that was more than 5 % taller, so it hung on which came first;
   - the test program put its clock forward while it waited, and set it back for the last picture alone: a far shadow map that had been drawn one picture earlier had its plants swaying 7.5 seconds later. The last two are of the time asked for now. That is in `view` and in no game.

   Nor does it matter how one came there: a flight of 160 m to a place and standing there from the start give the same ground, plants and shadows. Only the clouds differ and the water that mirrors them, in `real` as well (its sky was looked at), for the two pictures of the sky that all looks share are painted by turns, and which moments they are of goes by when one began. **What to mind when pictures are compared:** with the eye that gets used to the light (`medium` and up) some 40 to 90 points (in a picture of 1536 x 1024 up to 130) differ by 1 of 255, by how many pictures went before; with `--still` none do. While the eye moves the tones go by how far it goes from one picture to the next, so a flight is the same only with the same number of pictures. And in a game a far shadow map is up to one picture old, in every look.
3. **The far shadow on flat ground: it is neither the melting nor the shadow map.** Tried on the enlarged piece of sheet 1, all four in the picture above: with a shadow map four times as fine the edge is the same; with no melting at all, so that every triangle asks as a whole, it is the same. It is smooth only when every pixel asks for itself. So it is the edge that goes by whole triangles, as it is meant to: they are 10 to 25 pixels wide there, and some have a side that lies level. Of the level pieces of that edge (8 pixels and more in one row, 138 in all) 107 are sides of such triangles, and 31 lie where the net is laid one way on one triangle of the mesh and another way on the next. I left it. The net laid anew for every pixel instead of every triangle of the mesh moves those 31 elsewhere and draws hard lines through the ground: tried, and out again. What would mend it is to let pixels ask for themselves from some distance on (`whole` in `cloth`), at the price of a smooth edge far off beside one of triangles near by.

**What it costs**, in software as below, 04a8e1a and 35cef2b in turn, the least of four runs, ms:

| | drawing, `low` | | whole frame, `low` | | drawing, `medium` | | whole frame, `medium` | |
|---|---|---|---|---|---|---|---|---|
| | 04a8e1a | 35cef2b | 04a8e1a | 35cef2b | 04a8e1a | 35cef2b | 04a8e1a | 35cef2b |
| nothing but sky with clouds (looking up 50°) | 28.8 | **27.4** | 33.0 | **30.8** | 30.6 | **30.7** | 52.5 | **52.9** |
| nothing but a shut sky | 20.3 | **23.0** | 24.5 | **26.3** | 23.4 | **22.4** | 46.0 | **42.0** |
| nothing but ground (looking down 45°) | 49.3 | **48.6** | 54.7 | **52.8** | 43.0 | **44.0** | 65.1 | **65.7** |
| `hills/3`, ground, water and sky | 67.9 | **63.1** | 72.9 | **67.3** | 64.5 | **65.1** | 85.0 | **88.0** |
| `coast/2`, the same, half of it water | 84.6 | **82.9** | 89.8 | **87.9** | 81.7 | **75.1** | 103.5 | **97.7** |
| `hills/3`, with plants | 127.9 | **133.9** | 140.2 | **147.4** | 192.5 | **181.7** | 228.9 | **225.2** |
| `meadow/2`, with plants | 258.5 | **246.3** | 281.3 | **270.4** | 357.5 | **349.0** | 408.7 | **409.0** |
| `plains/2`, with plants, the storm of sheet 6 | 125.3 | **121.8** | 133.5 | **131.8** | 167.0 | **161.0** | 204.6 | **194.7** |

So **it costs what it did**: whole frames differ by 9 % less to 7 % more, and that is about how much two measurements of one and the same program differ here. (The shut sky at `low` stands out with 13 % more drawing; nothing was changed in it, and in a measurement before this one it was 20.5 and 20.6.) The net of the clouds would have made an open sky a fifth dearer; each triangle asks for the clouds at two places instead of four, which changed their shapes by next to nothing (0.83 for 0.84 in the number above, the mean of the four places) and paid for it. These are times of software; those of a card and a handheld are measured elsewhere.

**Motion** (`hills/3`, `medium`, as counted [below](#the-first-judgement)) is the same to a hundredth of a per cent: the lowest third 3.76 % a frame walking over bare ground, 14.4 flying, 7.59 walking with plants; the sky 0.

### The judgement of 41d841c

What was sent back, and what was there at c7ff693. All of it was seen drawn; before and after stand in the lower rows of the [picture above](#the-judgement-of-04a8e1a).

1. **The six sheets** were drawn again, and so was every other picture here but the flight (and all of them once more since); the numbers stand above.
2. **White specks on crowns: weaker, not gone.** They were no fault of the light and no holes: the near tree is a hawthorn in blossom, and its blossom was a dozen small pointed pieces of white paint, each far lighter than any leaf. Now they lie flatter and have the leaf's own colour with a fifth of the blossom's in it (hawthorn and elder; roses and what blossoms in colour stay). Counted on that crown at 1536 x 1024, whose own triangles lie within 24 steps of its mean at noon and 15 at midnight (nine tenths of them): pieces more than 1.6 times as light as the crown were 5 at noon and 10 at midnight, and are 2 and 5; the lightest stood out by 143 and 109 and stands out by 90 and 57. So three or four are still beyond the crown's own step. And in `real` the same tree is paler as a whole in May, which it is not here: the blossom would better be a tint of the crown than pieces on it. Not done, for nothing was to change before this is judged.
3. **The sky.** My number of "about 5 %" was wrong. Laid out from the net itself and projected as the picture is (sheet 1, the mean of all edges in sight, % of the width): in open sky a piece had **2.5**, and wherever there was a cloud a net 2.4 times finer lay over it, with pieces of **1.0**. That was the sprinkle. At c7ff693 it was one net for sky and cloud, with **4.4** (a tenth is under 2.5, a tenth over 6.4: perspective draws them out towards the corners). Two exceptions: within some 15 degrees of the moon and 7 of the sun they are 1.9, for one large piece there would be a lamp; and a sky that is all cloud has 3.1, as the sky of painting 6 has, where 4.4 made it a few large plates. Where white meets blue the edge has teeth one pixel deep, for an edge inside a surface is not smoothed by the samples of a pixel. (At 4.4 for both, clouds had lost their shape and some were faintly hatched: [mended since](#the-judgement-of-04a8e1a), with a net of 3.0 for clouds.)
4. **Plants at midnight** are **1.14** times as light as in `real` (42 where that has 37, of 255), and were 1.22. Two things made it. A crown here is a closed skin and took the light of the whole sky, where leaves in `real` shut out a part of it from one another: some 1.3 times as much, which nobody sees by day under the sun, and all there is by night. That is mended: a crown's lower and inner side sees less sky, and far crowns a little less still. What is left is the moon: it stands low behind the viewer there, and far woods here are lit by it while the far woods of `real` are flat pictures that take less of it. With the eye turned by 80 degrees it is 1.20, by 260 degrees 1.03. That is the closed skin doing what it should.
5. **Whose fingerprints:** counted by [results/whose.py](results/whose.py), from `main` (689491f) to c7ff693: of its 2,957 fingerprints **2,956 are the same**; the one other is the table `LOOKS`, the list of all looks, which has a new line in it; **766 are new and all of this look**. From before the change of light (e867e5b) to c7ff693: 430 differ, 429 of this look and the same table, in which only this look's numbers changed; 12 are gone, the heaps of cloud. None is of another look.

And two faults that nobody had named, **mended**. The test program `view` crashed in every look when asked for fewer than five frames, for it looked for the longest of no times at all; that line is `main`'s too, and nothing but the test program has it. And at 41d841c all **meadows were cut into bars** and near ones partly not at all. I had turned the grass to the sun for its light, and laid the net of triangles by the same leaning direction, as if the ground leaned so. It is laid by the ground again.

**What it costs.** There is no card here: these are times of software (llvmpipe on 4 cores), 960 x 640, world `medieval`, ms, the least of four runs each with the three states in turn and nothing else running. "Drawing" is ground, what stands on it, sky and water; the rest of a frame is shadows and the finish.

| | drawing, `low`: 8e5389a | 41d841c | c7ff693 | drawing, `medium`: 8e5389a | 41d841c | c7ff693 |
|---|---|---|---|---|---|---|
| nothing but sky with clouds (looking up 50°) | 21.3 | 22.1 | **30.1** | 16.0 | 17.5 | **23.2** |
| nothing but a shut sky | 17.2 | 19.9 | **24.1** | 13.0 | 14.7 | **18.0** |
| nothing but ground (looking down 45°) | 43.7 | 42.1 | **49.5** | 30.8 | 30.8 | **33.6** |
| `hills/3`, ground, water and sky | 63.1 | 54.9 | **60.0** | 53.1 | 48.9 | **53.9** |
| `coast/2`, the same, half of it water | 70.1 | 68.1 | **65.7** | 71.0 | 64.7 | **63.8** |
| `hills/3`, with plants | 110.8 | 101.7 | **120.4** | 159.3 | 165.8 | **171.2** |
| `meadow/2`, with plants | 180.7 | 175.7 | **182.1** | 289.0 | 291.4 | **321.2** |
| `plains/2`, with plants, the storm of sheet 6 | 100.7 | 92.3 | **110.9** | 115.7 | 118.5 | **120.9** |

| whole frame | `low`: 8e5389a | 41d841c | c7ff693 | `medium`: 8e5389a | 41d841c | c7ff693 |
|---|---|---|---|---|---|---|
| `hills/3`, ground, water and sky | 68.0 | 59.8 | **64.6** | 72.2 | 67.3 | **73.3** |
| `coast/2`, the same | 73.6 | 72.5 | **70.3** | 90.6 | 84.6 | **83.4** |
| `hills/3`, with plants | 117.4 | 113.7 | **131.6** | 203.7 | 206.9 | **206.6** |
| `meadow/2`, with plants | 210.2 | 205.1 | **211.8** | 362.2 | 361.8 | **390.7** |
| `plains/2`, the storm | 106.9 | 100.5 | **118.3** | 150.4 | 152.1 | **154.4** |

So **this round costs more than it saves**, which it was not to do. Against 41d841c the sky takes a third longer (four askings of the clouds for one, eight at an edge) and the ground 9 to 18 % (at an edge the triangle beyond is looked for, and the shadow asked for twice). A whole frame with plants takes up to 18 % longer at `low` and up to 8 % at `medium`; against 8e5389a up to 12 % and 8 %. Only water is cheaper. What I would try first, once this is judged: clouds asked for once, at the middle, from a smaller picture of the sheet that is blurred as wide as a triangle; and the shadow asked for twice only where the two answers can differ, which is where the shadow map is not of one kind round them. What a card says of either is not known: there a pixel's looks into pictures weigh otherwise than here.

**Motion** (the lowest third of the picture, % a frame, as counted [below](#the-first-judgement), `hills/3`, 8e5389a and c7ff693): walking over bare ground 3.7 and **3.7**, with plants 7.4 and **7.7**; flying at 40 m a second over bare ground 11.1 and **14.4**, with plants 32.0 and **34.6**. The upper third is at 0.0 in all of them. So on foot nothing changed; in fast flight near ground is more restless. I take that to be the lighter picture, in which the same tones are more steps of 255 apart; that was not tried apart.

### The fourth judgement

Of 8e5389a, by the same session; what it named, and what is there at c7ff693. All of it was seen drawn.

1. **Crowns in shade by day** were near black and blue: the darkest quarter of the crowns behind the water of sheet 3 was 0.06 to 0.08 as light as the lightest, of the colour 2, 7, 7. Now it is **0.28 to 0.33**, of 24, 34, 9: green, and a little lighter than in the painting (0.21 to 0.24). The darkening with distance is gone at every hour; that crowns are dark against the light of a storm comes from the light itself.
2. **Black spikes** on crowns were loose leaves. There are none any more: some triangles of the skin rise to a point instead, and have its colour.
3. **Far ground seen flat** melts: beyond some 30 to 90 metres, where it is seen flatter than about 1 in 10, tones and what they ask for go over into two or three broad ones, and there are no level edges left in the enlarged piece of sheet 6. What is seen there of dark blocks is a low wall.
4. **The edge of a shadow** follows the triangles: one is in the shade or it is not, by its middle, so there are no square steps of the shadow map any more. The edge itself still has teeth of one pixel, as in the sky. Left over: where a shadow ends just at a triangle's middle, that one can show a weave of both. It was seen twice while this was made (once since middles are told in whole points, in one triangle of the trial with the finer shadow map [above](#the-judgement-of-04a8e1a)), and in none of the sheets as they are.
5. **The crop under the storm** has gold on the tips that look to the low sun, and green below. The dark upright band in its middle is a bare lane between two halves of the field: wet brown earth in the shade of the crop, with a puddle at its near end. It is there in every look.

### The light is that of the other looks

Asked for ahead of everything else: the same place, hour and weather (`hills/3`, 17:00, fair) was a bright, sunny meadow in `real` and a dusky scene here. It is one scene now, cut into triangles:

![Noon, 17:00, dusk and midnight: "real" left, "faceted" right](results/by-name.jpg)

**The cause was not an eye with too few frames to get used to the light.** At the quality those pictures are drawn at there is no such eye, and where there is one it opens at once and by one law for both looks. It was what I had painted in to get near the dark frames of the paintings. All of that is out:

- the look's own numbers: brightness 1 where `real` has 1.35, more contrast and colour, a lighter and bluer shade; they are those of `real` now;
- the light of the sky by day was cut to 0.5, 0.65 and 0.8 of its red, green and blue, and a shade turned blue: that made the crowns black and blue;
- under the sun the light of a surface was raised to the power 1.5, which took 40 % of it from level ground under a low sun;
- crowns were darkened by a quarter and once more with distance, and none had light come through it; the sky was deepened overhead; the two greens of a meadow had a mean under 1; water had a third of its own colour and mirrored too much of the sky where one looks down into it; a fire painted all in orange.

What is instead: the light of the other looks, term for term (`shine` in `facet_texts.ts`). A crown lets light through and has no deeper shade than leaves have. Grass turns to a low sun (seen from above it no longer does: [since then](#lit-grass-is-as-light-as-in-the-other-looks)). Water has the colour, the bed, the mirror and the breakers of the other looks, by their numbers. The paintings give the size, the step and the grain and no longer the exposure.

**The clouds** were a dozen heaps of my own. They are gone (as is `cloudFacets`, in both languages). There is one sky over a place now: each triangle of the dome looks up, at its middle, the two sheets of clouds that `SkyView` paints for all looks, and is cloud or sky. They stand in the same places, cover as much, and go by and change in step; a large heap can be told by its outline, small ones low over the horizon run together. Water mirrors the same.

How many times as light as `real` the look is, by [results/light.py](results/light.py) (mean lightness as shown, of the sky, of the plants, of the ground, and of the whole picture), `hills/3`, quality `low`; "as it was" is e867e5b, "now" 35cef2b. (Plants are measured without the two pixels beside the sky since: in `real` the sky shows between the leaves there and was counted with them. So these numbers are not those that stood here at 41d841c.)

| | noon, clear | noon, fair | 17:00 | dusk, 20:12 | midnight | 15:00, storm | noon, overcast |
|---|---|---|---|---|---|---|---|
| sky, as it was | 0.84 | 0.74 | 0.75 | 0.96 | 0.56 | 0.85 | 0.97 |
| **sky, now** | 1.00 | 1.00 | 1.01 | 1.02 | 0.97 | 1.05 | 1.07 |
| plants, as they were | 0.53 | 0.54 | 0.44 | 0.65 | 0.83 | 0.63 | 0.60 |
| **plants, now** | 0.92 | 0.93 | 0.97 | 0.87 | 1.14 | 0.98 | 1.00 |
| ground, as it was | 0.75 | 0.73 | 0.51 | 0.75 | 0.73 | 0.45 | 0.65 |
| **ground, now** | 0.98 | 0.99 | 0.96 | 0.99 | 1.08 | 0.91 | 1.01 |
| all, as it was | 0.78 | 0.72 | 0.64 | 0.88 | 0.64 | 0.73 | 0.84 |
| **all, now** | 0.98 | 0.99 | 0.99 | 1.00 | 1.02 | 1.01 | 1.05 |

Looking with the light behind (`--way 80`) and into it (`--way 260`), at noon, 17:00 and midnight: sky 0.99 to 1.02, plants 0.95 to 1.05, ground 0.94 to 1.09; the plants with the moon behind the viewer 1.20.

Other country, at noon, 17:00 or dusk, and storm or night:

| | sky | plants | ground or water | all |
|---|---|---|---|---|
| `falls/2`, a river in a wood | 0.93 to 1.02 | 0.70 to 0.86 | 0.90 to 1.00 (was up to 2.1) | 0.89 to 0.93 |
| `range/5`, snow | 1.01 to 1.04 | 0.80 to 0.90 | 0.97 to 1.10 | 0.92 to 0.97 |
| `moor/4` | 1.01 to 1.02 | 0.78 to 0.89 | 1.06 to 1.09 | 0.99 to 1.02 |
| `plains/2`, fields | 1.01 to 1.02 | 0.90 to 0.98 | 0.95 to 1.16 | 0.97 to 1.06 |
| `coast/2`, sea and beach | 0.97 to 1.01 | 0.87 to 0.90 | 0.84 to 1.08 (was 0.64 to 0.72) | 0.91 to 1.00 |

What is farther off than a tenth: *plants at dusk*, 0.70 by the river, 0.78 on the moor, 0.87 in the hills (6 to 14 steps of 255 darker). In part that is sky which still shows between the leaves of `real`; the rest I have not looked into. *Plants by the river by day*, 0.84 to 0.86, and *in snow*, 0.87 under a low sun and 0.80 at midnight. *Plants at midnight*, 1.14 ([why](#the-judgement-of-41d841c)). *The sea in a storm*, 0.84, has its breakers in rows and fewer of them. *The fields of `plains/2` at noon*, 1.16. By a fire there is no number: `real` with a lamp gives no picture in software within four minutes, neither with this branch nor before it; the light of a fire is now the formula of the other looks, and was looked at in this look alone.

### The third judgement

Of b647588, by the same session; what it named, and what 8e5389a had. All of it was seen drawn.

1. **Water was too loud: calm.** What a triangle has for itself (its tone, how it leans, how light it is) now grows with how much the water moves: next to nothing on a pond, all of it in rapids and in a storm. What is mirrored lies in broad bands, by waves ten to thirty metres long that many triangles share; the wood behind a bank stands in the water as one shape, dark, or gold where the sun is on it. White is only where water breaks: rapids, falls, a shore with waves, crests in a storm; besides, a few flashes towards the sun. The step from triangle to triangle on sheet 3 went from 14.3 to 11.3.
2. **A shut sky was one flat sheet: made anew.** It is one ceiling in masses that the wind draws out: dark bellies, paler rolls, light on the side of each that is turned to the sun. Where it is thin towards a low sun, that burns through. Its edge has no cut: a triangle is open and the next is not, and what hangs just over it has its light. It is drawn by the dome alone. Before, heaps of cloud were drawn one before the other until they shut the sky, and between two of them was the hole.
3. **Far ground seen flat was bars: calm.** They were not triangles but what the bars were painted with: puddles some steps wide, the ups and downs of the ground, and facets of the mesh, all drawn together by the angle. Where it is seen flatter than about 1 in 4 these fade, and what is left are a few broad tones of ground and sky. In the enlarged piece of sheet 6 triangles there are still two to three times as wide as high, but side by side they differ little.
4. **A field of crop, and reeds**, are lighter and darker by patches some ten metres wide, and their tips catch a light that comes from the side, in gold, blade by blade; the feet stay dark. Not where snow lies. Under the storm of sheet 6, whose light comes through cloud, that gold is faint: more beige than the painting's.
5. **Small ones.** Splinters of bushes are two thirds as long and as wide as they are long, and fewer (28, 9 and 6 by distance; there were 44, 12 and 8). From some way off the crown of a tree and the skins of a bush go down before their stems, so there is no ball on a stick; and there they are darker and bluer, the dark between light fields. The shaded side of a cloud by day is darker and bluer.

**What it cost**, in software, b647588 and 8e5389a in turn, ms a frame (960 x 640, `medium`, world `medieval`; the least of four runs each, for the machine is not alone and that can only add):

| | ground pass: b647588 | 8e5389a | whole frame: b647588 | 8e5389a |
|---|---|---|---|---|
| `hills/3`, ground, water and sky alone | 41 | **41** | 59 | **58** |
| `highlands/2`, the same | 47 | **48** | 65 | **65** |
| `coast/2`, the same, **half of it water** | 65 | **62** | 85 | **81** |
| `falls/2`, the same, a fast white river | 81 | **74** | 98 | **93** |
| `plains/2`, the same, **shut sky of a storm** | 62 | **39** | 81 | **58** |
| `ocean/1`, the same, a storm at sea | 98 | **65** | 119 | **87** |
| `hills/3`, with plants | 236 | **167** | 273 | **200** |
| `moor/3`, with plants | 139 | **117** | 185 | **163** |
| `meadow/2`, with plants | 361 | **316** | 424 | **380** |
| `falls/2`, with plants, half of it water | 224 | **198** | 255 | **226** |
| `plains/2`, with plants, the storm of sheet 6 | 216 | **137** | 254 | **173** |

*Water* throws fewer dice in a pixel. *The shut sky* saves more than a third of the ground pass, for no heaps lie before it. Its dome has four times the triangles (3,200) and is drawn only when the sky is shut: under an open one it would have cost 5 % for nothing. *With plants* the larger crowns had cost 6 %. What pays for that and more: until now everything that stands there was drawn from both sides. A body that is closed (all rocks, everything far off, trees from their third shape on) is now drawn from its outer side alone. Three pictures were held against the same with both sides: 0.001 to 0.006 % of the points differ. In shadow maps both sides stay, for there a few shadows were lost by it.

**Motion** (the lowest third of the picture, % a frame, as counted [below](#the-first-judgement)):

| | 88870a5 | b647588 | 8e5389a |
|---|---|---|---|
| walking by a wide water, `coast/2`, nothing on the land | 2.9 | 2.9 | **0.4** |
| walking by a pool with a wood round it, `falls/2` | 4.6 | 6.2 | **2.9** |
| walking over bare ground, `hills/3` | 4.8 | 3.7 | **3.7** |
| flying over it at 40 m a second | 11.3 | 12.0 | **11.1** |
| walking with plants | 8.7 | 7.5 | **7.4** |
| flying with plants | 32.0 | 32.3 | **32.0** |

### The second judgement

Of 88870a5, by the same session; what it named, and what b647588 had. All of it was seen drawn.

1. **Near ground seen flat was slivers: mended.** Two faults: triangles were meant to be twice as wide as high there, and the cloth was drawn out by whole doublings only from 2.8 times on, so that between 3 and 10 m before the eye it was not drawn out at all. Now they are meant to be as wide as high at every angle, up to 32 times. Counted on the path before the eye of sheet 1 (how many edges a line down the picture meets for one that a line across meets): painting 1.45, 88870a5 1.9, now **1.15**; in the enlarged piece 1.7, 2.1, **1.2**.
2. **Water has the sky in it: made anew.** What a triangle mirrors is worked out in its pixels, once for all of it, from where that triangle leans to: the sky, deeper in colour the higher it looks; a cloud; or what stands round the water, crown beside crown, dark, or gold where the sun is on it. One tone each, a little darker than the thing itself, and a few with more light. Before, this was worked out at the corners of the mesh, and lay on the water as smears. White water is told by the triangle too: one is foam and the next is not. It is not a mirror of what is drawn: the height of the banks in eight directions and how much of them is wood is all it knows.
3. **Clouds** have the net of the sky on them, taller heads, and four times as many triangles in their mesh. Each triangle is in the light, out of it or between; at the rim one is cloud and the next is sky, so that it ends ragged.
4. **Heather and low plants** that never grow over a metre (heather, bilberry, dwarf birch and willow) are open tufts of splinters that point up, 120, 44 and 15 by distance, with their wood in them, for some shed their leaves; higher bushes have splinters standing out of their skins, fewer and smaller ones a step back. Heather is duller. **By night** colour nearly goes. **A fire** takes the colour of what it falls on by 15 %, paints in orange, and not every triangle catches it alike: the dark is left between. Thin things are lit through.
5. **Small ones.** Trees far off stand on the ground without a stem, dark at the foot, so that many are one dark wood. The moon is nearly twice as wide, paler and cooler, with more light in the triangles round it.

And of the first judgement's five: a dry-stone wall is its stones, each of a tone of its own.

**What it cost**, in software, 88870a5 and b647588 in turn, two runs each, ms a frame (960 x 640, `medium`, world `medieval`):

| | ground pass: 88870a5 | b647588 | whole frame: 88870a5 | b647588 |
|---|---|---|---|---|
| `hills/3`, ground, water and sky alone | 56 | **58** | 81 | **82** |
| `highlands/2`, the same | 65 | **68** | 88 | **93** |
| `coast/2`, the same, half of it water | 62 | **75** | 85 | **97** |
| `falls/2`, the same, half of it a fast river, white | 76 | **92** | 98 | **113** |
| `hills/3`, with plants | 275 | **239** | 308 | **279** |
| `moor/3`, with plants | 167 | **171** | 211 | **217** |
| `meadow/2`, with plants | 415 | **403** | 460 | **452** |
| `falls/2`, with plants, half of it water | 205 | **230** | 241 | **263** |

Water is what costs more, by a fifth of the ground pass where it fills half of the picture; the rest is about the same, and less where many trees stand far off. It has no loop but for lamps, one look into the cloth (two where one size gives way to another), and no other picture.

**Motion**, counted as below (the lowest third, % a frame, 88870a5 and b647588: walking over bare ground 4.8 and **3.7**, flying 11.3 and 12.0, walking with plants 8.7 and **7.5**, walking by a wide water 2.9 and 2.9, by a pool with a wood round it 4.6 and **6.2**). Where a dark bank lies on near water it is more restless than it was, for there triangles side by side now differ much.

### The first judgement

Another session held the sheets of 054f05b against the paintings and named six points and one of motion. The first four and motion were done at 88870a5; five and six stand under the second judgement. (The grain in the table went down with the paint, which was asked for at half its strength.)

1. **Size of triangles on the ground: mended.** They looked twice as large as in the painting, for my number counted the creases and streaks inside a triangle as edges. Measured as asked, with slope, dabs and creases switched off and at the same contrast, in the enlarged quarter of sheet 1 (edges apart, % of the width of that quarter): painting **3.7**, 054f05b 5.6, 88870a5 **4.0**. A line across the quarter crosses about 50 edges, which is some 25 triangles, as in the painting. A triangle of the ground was then about 1.8 % of its distance from the eye, never under about 5 cm.
2. **Paint inside a triangle: made anew.** Fine, short dabs across one another like the threads of canvas, broken by dry patches; no line longer than about a fifth of the triangle, none in fans. It lies in a channel of its own (its spread is half of that of the tones), so that it can be thinned where it is not wanted. The slope from light to dark stayed.
3. **Sky: mended.** Its triangles are 1.8 times smaller, their tones carry it, creases are almost gone. Round the sun and the moon the triangles are smaller still and each is the lighter the nearer it lies; the pale disc is gone.
4. **Flat water and ice far off: mended.** What is seen more than sixteen times (since then 32) flatter than it is long goes calm: one quiet tone that follows the sky. The orange and blue lines on the ice came from elsewhere: each triangle of the mesh mirrored the sky at a lean of its own, and seen flat those were stripes. That lean goes with the angle too.

**Motion.** The paint fades with how far the ground goes past in a frame, the tones do so to a quarter. Counted by [results/flicker.py](results/flicker.py) in 24 frames of one flight (`view … --fly 1.5 --film 24`), `medium`, 960 x 600: how many of the points go one way and back again by more than 6 of 255 within two frames, % a frame, in software, so not to be held against the numbers from the card:

| | whole picture: 054f05b | 88870a5 | lowest third: 054f05b | 88870a5 |
|---|---|---|---|---|
| walking, ground alone (`hills/3`) | 1.9 | **1.6** | 5.5 | **4.8** |
| flying at 40 m/s, ground alone | 15.6 | **4.4** | 43.8 | **11.4** |
| walking, with plants | 3.3 | **3.3** | 8.9 | **8.7** |
| flying, with plants | 20.9 | **13.7** | 52.2 | **32.0** |
| walking among mountains (`range/1`) | 1.8 | **0.9** | 5.0 | **2.6** |

So walking over near ground is hardly better, and that is not the paint: with no paint at all it is 1.5, with neither paint nor tones 0.2. What is left are the triangles themselves, a new one at a point every few frames now that they are as small as in the painting. The old number of 0.2 belongs to triangles many times as large. Whoever wants it calmer pays with size or with contrast near by.

**What it costs.** In software the ground takes about twice as long as before, and the whole frame about 1.6 times ([Numbers](#numbers)). That is more than a little. **No size is free**: triangles half, twice and four times as large cost within 12 % of the same, because what costs is that every pixel looks into the cloth and asks for light and shadow at another place than its own, and not how many triangles there are. On a card the ground takes 1.3 times as long at `medium` and 2.2 times at `low`, and the whole look still about half as long as `real` ([On a card](#on-a-card)). On a handheld it is not known.

**`discard`** (asked for in a second note): the shaders of ground, water, sky, falls, rain, rocks and plants have none. That was read from the compiled shaders. It stands in one separate shader, and in its twin for shadows, for a plant that has shed some of its leaves or is about to. Since this round only those kinds are drawn with it which shed something at that time of the year; before, all plants and rocks were, from autumn to spring.

## Parts

| # | Part | State |
|---|---|---|
| 1 | One place like picture 1 | Seen. Against the painting: it is lighter, the greens are fresher, the clouds have a simpler outline, and there is one valley where the painting has ridge behind ridge, so the blue of far hills hardly comes in |
| 2 | Ground | Seen: grass, road, field, earth, sand, heath, snow, bare rock, blades of grass. The mesh under it is a net of loose triangles that double with distance; what is seen as triangles is a cloth laid over it. Where an edge of the mesh falls more than 1.3 times its width it is folded, so that a cliff is broken rock and no streaks, and from about a hundred metres on every slope is. Two surfaces meet in teeth, triangle by triangle. Meadows go from gold to dark green a field at a time. Bare ground in the rain mirrors the sky in puddles some steps wide. Between two tiles the sky shone through at single pixels (8 of them in a picture of 1536 x 1024 of `plains/2` with a low sun behind, as many at e78a460); now 2 are left there that look the same, and it was not found out whether they are such holes. Not looked at: pebbles |
| 3 | Trees and plants | Seen: broadleaves, conifers near and far, bushes, heather, reeds, bananas, bamboo, flowers, wheat. The crown of a broadleaf is one closed, crumpled skin over all its lumps, whose triangles share their edges, and near by some of them (54, then 17, far off none) rise to a point; a bush is a few such skins with short, wide splinters standing out of them, and its blossom small ones, of which white ones are only a paler leaf; from some way off both reach down before their stems; what never grows over a metre is an open tuft. Crowns in plates (acacia, cedar) are several skins, columns and tiers of a conifer what they were. A tree that sheds its leaves stands in winter with its boughs, up to sixty of them near by. Far off, what has its leaves to the ground stands without a stem. Not every species was looked at. That each is whole and within its triangles is tested. No willow with hanging points was seen yet |
| 4 | Rocks and cliffs | Seen: loose stones, a dry-stone wall (each stone with a tone of its own), cliffs, spires, an arch. Not drawn: a forest path between boulders as in picture 2 |
| 5 | Water | Seen: lake, river, sea with beach, frozen lake, foam, falls with what splashes at their foot, streaks where a river runs fast. The triangles of a fall stand still, and light and dark run down them as fast as water falls. Its colour, its bed, how much it mirrors and its breakers go by the numbers of the other looks. Each triangle takes the colour of what it mirrors: sky, cloud, or land and trees, whose height in eight directions it is told; a bank with the sun on it lies on the water as gold. One tone a triangle, worked out in the pixels. Water leans with waves that many triangles share, and each by itself only as much as the water moves: when each leaned much, white, blue and black lay side by side as a chequer. White is where it breaks and nowhere else. Ice is bare and blue in patches, with drifts of snow between. White caps lie on the crests of waves. The running was looked at in pictures of three moments, the waves in six, half a second apart. Written, not looked at: a fall hung with ice. **Not made:** rings of rain, the view from under water. Not looked at: a shore of pebbles |
| 6 | Sky | Seen: dome by day, dusk and night, clouds, stars, sun low, moon with a halo, northern lights. The edges of its triangles are 4.4 % of the picture's width on the average, 1.9 round a sun or a moon, 3.1 under a shut sky, and 3.0 those of clouds, which have a net of their own before that of the blue. Clouds are those of the other looks: a triangle looks up what cloud there is about its middle. A shut sky is one ceiling in masses, dark bellies and paler rolls between them, and burns towards a low sun where it is thin; its dome is twice as fine each way. Written, not looked at: other heavens |
| 7 | Weather and seasons | Seen: rain, falling snow, snow on ground and trees, bare trees, haze, mist, fog, curtains of rain far off, the light of a fire on ground, plants and water. Lamps light by the formula of the buildings' material that `main` has now for ground and water: held to a slab of that material under a lamp, at 1, 4 and 7 metres. Written, not looked at: hail, dust, ash, spores, embers. Mist is thicker low down than on a hill, but lies in no banks. **Not made:** lightning (no renderer on Vulkan has it); and rain also falls under roofs |
| 8 | Every kind of place | Each of the 40 was drawn and seen, one view of each (seed 1; of `savanna`, `delta` and `marsh` another, since the eye stood in a plant there). None is missing the look. Worlds were not gone through one by one |
| 9 | Near and far | Seen in motion, as pictures a step apart that a program compared with one another, and what differed most by eye; nobody has watched it run at speed. With the cloth: walking, 24 pictures 0.4 m apart in `hills/1` and 12 pictures 0.25 m apart over grass in `meadow/2`; flying, 24 pictures 9 m apart over a lake towards mountains in `range/1` ([as a loop](results/flight.gif)). Triangles stay where they are on the ground, and one size goes over into the next without a jump. Before it: 15 pictures 1.5 m apart in `meadow/2` and 24 pictures 10 m apart over bare ground in `canyon/1`, where slopes are folded. Two jumps of plants were found while walking and mended: a tree's next shape grew from its foot, as a small crown under the large one, and what is wide and low had a far shape with a pointed foot. Not looked at: driving, and turning quickly |
| | What changes while a game runs | Seen: a road and a wall built and taken away again, and 74 trees felled (`view --later`, `--undo`, `--fell 60`). Until the new ground is made, the old stays |
| | The view in three.js | **Not made for this look.** It takes the settings of the look with its old ground, water and sky |

### Beside the paintings

Each right half is a place of the library as its rules made it, not one that was built to be like the painting; only picture 1 was laid out for that.

![1](results/1-hills-and-road.jpg)
![2](results/2-forest-edge.jpg)
![3](results/3-river-and-shore.jpg)
![4](results/4-grave-hill-night.jpg)
![5](results/5-mountains-in-snow.jpg)
![6](results/6-storm-over-fields.jpg)

The paintings are darker, and most so at their edges (they have a frame of shade, which was not wanted); in all six the darkest tone has two to four times as much blue as red, which it had here for a while and has no more, for the light is that of the other looks.

The places were chosen for their subjects: `hills/1` with a road, `highlands/7`, `falls/2`, `moor/4` on 13 November, `range/5` on 10 January, `plains/2` in a storm. None has a path between boulders (2), willows (3), gravestones or a bare tree on the hill (4), or a peak as steep as that of 5.

### Weather and hour

![The same meadow at 9, 12, 15, 17:30, 19 and 22 o'clock](results/hours.jpg)

(This table is from before the light became that of `real`, and holds no longer: the paintings do not rule how light the look is now.) How strong light stands against shade is half the look and half the hour that a game sets. Two views (`downs/2`, `hills/3`) were drawn at seven hours in three weathers, and how much of the picture is how light was compared with painting 1 (mean difference in steps of 255, lower is nearer):

| Sun over the horizon | 47° (9:00) | 67° (12:00) | 47° (15:00) | 32° (16:30) | 22° (17:30) | 14° (18:18) | 7° (19:00) |
|---|---|---|---|---|---|---|---|
| `clear` | 29 | 37 | 33 | 13 | **9** | 14 | 22 |
| `fair` | 32 | 35 | 21 | 15 | **11** | 21 | 20 |
| `cloudy` | 28 | 26 | 15 | 15 | **12** | 16 | 19 |

So a game that wants to come near the paintings by day sets the sun about 20 to 30 degrees high (in the summer of these places half past four to half past five) and `clear` or `fair`; it will be lighter than they are.


![Storm with curtains of rain, a morning in mist, falling snow, northern lights, a wood in winter, rain](results/weather.jpg)
![Firelight: in a meadow, on water, at the edge of a wood, on a moor in mist](results/fire.jpg)
![Water: a fall 62 m wide and 20 m high from its pool and from above, a beach, a lake between spires](results/water.jpg)

### Mountains and steep ground

![Two sides of a lake among mountains](results/mountains.jpg)

![A volcano, the wall of a gorge, cliffs, a canyon](results/steep.jpg)

### Places

![Twenty kinds of place](results/places-1.jpg)
![Twenty more](results/places-2.jpg)

## Numbers

**With everything on the land**, since `main` draws plants for the other looks: `hills/3` at 17 h as [a game asks for it by name](SHARED.md), 640 x 400, quality `low`, in software, at c7ff693 (one run of `real`, the quickest of three of `faceted`):

| Look | Triangles | Draw calls | Shadows, ms | Ground and what stands on it, ms | Whole frame, ms | On the card, MB | All there after, s |
|---|---|---|---|---|---|---|---|
| `real` | 664,555 | 262 | 6.8 | 341.5 | 362.7 | 410 | 40.6 |
| **`faceted`** | **80,579** | **8** | **10.7** | **75.2** | **81.8** | **122** | **2.5** |

**Ground alone.** Ground, water and sky of the same place, eye and hour, drawn by the same renderer. (This was measured before that renderer drew plants for the other looks, so plants are left out of `faceted` here: `view --land`.) World `medieval`, 960 x 640, quality `medium`, in software (llvmpipe): these times say how the looks compare here, and nothing of a handheld. All were measured one after another in one go with nothing else running, `faceted` twice each (the mean is given), "before" by a build of e78a460.

| Place | Look | Triangles | Draw calls | Ground pass, ms | Whole frame, ms |
|---|---|---|---|---|---|
| `hills/3` | `real` | 197,836 | 42 | 247.6 | 276.4 |
| | `faceted` before | 18,240 | 5 | 21.7 | 44.4 |
| | **`faceted` now** | **16,232** | **5** | **46.1** | **68.9** |
| `highlands/2` | `real` | 251,458 | 38 | 318.8 | 348.7 |
| | `faceted` before | 22,793 | 5 | 25.4 | 48.1 |
| | **`faceted` now** | **20,792** | **5** | **56.6** | **79.4** |
| `coast/2` | `real` | 420,710 | 68 | 290.5 | 321.6 |
| | `faceted` before | 24,585 | 5 | 26.9 | 48.8 |
| | **`faceted` now** | **22,601** | **5** | **55.2** | **77.5** |
| `gorge/1` | `real` | 194,374 | 39 | 184.3 | 217.0 |
| | `faceted` before | 20,283 | 5 | 23.8 | 46.6 |
| | **`faceted` now** | **18,243** | **5** | **51.2** | **73.8** |
| `range/1` | `real` | 367,464 | 57 | 544.8 | 576.8 |
| | `faceted` before | 30,580 | 5 | 33.6 | 57.1 |
| | **`faceted` now** | **28,596** | **5** | **67.9** | **90.1** |

So the ground costs 2.0 to 2.2 times what it did and is still 3.6 to 8 times as fast as that of `real`; the whole frame costs about 1.6 times what it did and is 3 to 6 times as fast. About 19 ms of it are the finish, which is shared code ([SHARED.md](SHARED.md)). `natural` was not measured again; it took as long as `real`.

*Since then* (smaller triangles, paint in a channel of its own, the sky lit triangle by triangle; both builds in turn, two runs each): the ground pass takes 2 to 6 % longer than with the cloth of 054f05b, the whole frame 0 to 5 %, with plants the same. What the rounds after that cost stands with each of them, the newest [above](#the-judgement-of-04a8e1a).

With plants, rocks and shadows, before and now (one run each): `hills/3` 163 → 286 ms, `meadow/2` 272 → 424, `highlands/2` 80 → 129. 

By size of the picture (`hills/3`, ground pass): 480 x 320 11.1 → 20.7 ms, 960 x 640 21.7 → 46.1, 1920 x 1280 56.3 → 116.1.

By size of the triangles (ground pass, now): half as large 44.8 ms in `hills/3` and 64.4 in `range/1`; as they are 45.4 and 67.7; twice as large 43.5 and 63.9; four times 41.3 and 59.1.

The cloth is a picture of 1024 x 1024 with its smaller ones, 5.6 MB on the card, once for everything.

## On a card

Measured by another session on a PC with a graphics card, in two rounds, e78a460 (before the cloth) and 054f05b (with it) in turn; not seen here. `hills/3`, `medieval`, standing. Milliseconds of the card at full clock, in brackets the pass of the ground alone:

| | whole look: before | with the cloth | ground, water, sky (`--land`): before | with the cloth | `real`, which draws no plants there |
|---|---|---|---|---|---|
| 1280 x 800, `medium` | 0.30 (0.16) | **0.34** (0.20) | 0.19 (0.060) | **0.21** (0.079) | 0.69 |
| 1280 x 800, `low` | 0.17 (0.12) | **0.23** (0.18) | 0.073 (0.039) | **0.12** (0.083) | 0.40 |
| 1920 x 1080, `medium` | 0.51 (0.27) | **0.54** (0.34) | 0.33 (0.104) | **0.36** (0.138) | 0.72 |
| 1920 x 1080, `low` | 0.25 (0.19) | **0.36** (0.28) | 0.12 (0.062) | **0.20** (0.141) | 0.66 |

A third round, 88870a5 (light at the corners, the clouds of the other looks) beside 054f05b, 1920 x 1080, card / processor to look round:

| | 054f05b | 88870a5 |
|---|---|---|
| hills, `medium` | 0.55 to 0.90 / 1.72 | 0.72 to 0.80 / **0.36** |
| the same, flying | 0.62 / 1.75 | 0.77 / **0.72** |
| meadow, `medium` | 0.69 to 0.82 / 1.4 | 0.92 / **0.37** |
| the same, flying | 1.18 / 1.14 | 1.28 / **0.70** |
| hills, `low` | 0.36 / 0.96 | 0.41 / **0.18** |
| meadow, `low` | 0.49 / 1.04 | 0.60 / **0.18** |

In the first two rounds, with all its plants it costs about half of `real` without any. The shadows take 0.01 to 0.03 ms there: they are dear in software only. (Numbers that stood here before, 1.29 ms and the like, were taken while the card ran at a part of its clock.)

**In motion**, share of points that go one way and back by more than 6 of 255 within two frames, before and with the cloth: flying at 40 m/s over bare ground 0.40 % and 3.3 %, with plants 2.9 and 5.6, over mountains 0.39 and 0.90; walking 0.22 and 1.5, with plants 1.0 and 2.8. Far off it stays at 0 to 0.2 %: there it does not shimmer. What is new lies in the lowest third of the picture, where the paint near the eye goes past. Nothing jumps where one size goes over into the next.

### The processor

The same session found that the processor took 2 to 4 ms a frame for plants and rocks, where `real` takes 0.2. That is mended.

**What it was.** In every frame the renderer went over every plant within reach, some 107,000 in 770 plots, to choose the 9,000 that are seen, and then again over all of them for each shadow map. Most of the time went by waiting for the memory they lie in.

**What it is now.** Each plot keeps the list of what is to be seen of it, in which shape and from how far to how far, with a little more than that, and the list holds good until the eye has gone some metres (a twentieth of the way to the plot, 3 m at the least). How far a plant has grown out of one shape into the next is worked out on the card. Lists for shadows are kept the same way. What is left to do in a frame is to ask of some 600 lists what lies within the picture.

Milliseconds of this machine's processor (2.1 GHz) to look round, middle values of 300 frames, with a picture so small that drawing it in software does not get in the way:

| | standing: before | now | flying at 40 m/s: before | now | `real`, without plants |
|---|---|---|---|---|---|
| `hills/3` | 4.9 | **0.72** | 4.8 | **1.6** | 0.13 |
| `meadow/2` | 3.4 | **0.64** | 2.6 | **1.3** | 0.12 |
| `highlands/2` | 4.1 | **0.50** | 3.9 | **1.4** | 0.13 |
| `range/1` | 2.0 | **0.43** | 2.6 | **0.78** | 0.13 |
| `jungle/1` | 4.4 | **0.75** | 4.2 | **1.7** | 0.13 |

So it is a seventh of what it was, and not yet `real`'s. About 0.2 ms of what is left is copying what is seen into the card's memory, once for the picture and once for each shadow map. To have that gone the card would have to choose for itself, which this renderer has no means for yet.

**That nothing else changed** was tried by drawing the ends of four flights with lists that are kept and with lists that are made anew in every frame: the same number of triangles each time, and no more points differ than between two runs of the same program. Trees felled at run time and the four seasons were looked at as well. On the way two faults were mended: the shadows were drawn with an offset in depth that was never set (nothing here, anything on a card), and two runs drew plants in slightly different tones, by the order in which their shapes had come (3.5 % of the points; then 0.2 %, and [none since](#the-judgement-of-04a8e1a)).

**Two faults of that change, mended since** (what was measured or drawn with 31305e7 may have them):

- *Plants missing far off.* How far to look for plants follows from how tall the tallest is, and when a taller shape came that was worked out again only up to 64 frames later. A picture could be called whole before: four of six runs of picture 1 had 63,000 triangles instead of 267,000.
- *Lists that stayed old.* When a finer shape came out more than 5 % larger than the coarse one before it, the lists of all plots counted as old, not only those of plots where it stands, and some six of them were made anew in a frame. In a dense place of 3,600 plots (`highlands/7`) that took hundreds of frames. Each kind now says for itself when it changed, and a plot too far off for anything in it to be seen is passed over: all is there after 48 frames, where 85 to over 300 went by, and at 960 x 640 it never came to an end in two minutes.

The table was measured again after that and holds, within 0.1 ms standing and 0.4 ms flying. The densest place tried, `highlands/7` with no world built in it (450,000 triangles), takes 1.3 ms standing and 2.9 ms flying.

## To check on a card

(As it was asked at 054f05b. It has been done since, on [the card](#on-a-card) and on [a handheld](../../NATIVE.md#the-look-faceted); what is still to be timed stands [at the top](#where-this-stands).)

```bash
npm run native
./native/build/bin/view a.png --place hills/3 --world medieval --look faceted --size 1280x800 --frames 120
./native/build/bin/view b.png --place hills/3 --world medieval --look faceted --size 1280x800 --frames 120 --land
./native/build/bin/view c.png --place hills/3 --world medieval --look real --size 1280x800 --frames 120
```

`--land` leaves plants and rocks out, which the other looks do not draw in this renderer: **b** beside **c** is the ground alone, **a** is the whole look. The line `card` says what each pass took. Worth a look there and not possible here: what the processor of that machine now takes to look round, standing and with `--fly 40`, beside 054f05b; and all of it on a handheld.

## How it is made

- **Core** (`src/facet/` and, the same in C++, `native/src/facet/`; 766 fingerprints hold the two to each other): meshes of loose triangles that carry what is smooth, and the cloth.
  - Meshes: an uneven net for ground and water in tiles whose triangles double in size with distance, folded where it is steep; a dome; falls; plants and rocks as closed skins. Each corner says how the land faces there, what lies there and in what colour, now and on the next level.
  - The cloth (`shards.ts`): an uneven net of 400 points that repeats for ever, as a picture of 1024 x 1024. Each of its triangles has a tone, a little warmth or coolness, a slope from light to dark one way (about 7 %), and apart from these its paint: short dabs across one another, and here and there a crease. Every pixel of it says besides how many pixels it is from there to the middle of its triangle.
- **Renderer** (`native/vulkan/facets.cpp`, texts in `facet_texts.ts`): light, snow and wet are worked out at the corners of the mesh. The ground has it as [painted there](#the-triangles-of-the-ground-lie-on-the-ground). Over everything else the vertex shader lays the cloth so that a triangle is about 1.65 % of its distance from the eye and never under about 5 cm, and about as long as wide on the picture however flat one looks at it (up to 32 times). The pixel shader reads the cloth and takes the light and the shadow not where it is but at the middle of its triangle: so a triangle is one patch. Water and sky have a pixel shader of their own (`wet`, `plain`), which work out for the middle of a triangle what it mirrors, or what cloud there is. Clouds are a net of their own, finer than that of the blue behind them (`CLOUDED`). At an edge both triangles are asked (`beyond`), so that a shadow or a cloud ends on that edge.
  - It lies on the surface and not on the screen: when the eye turns nothing moves, and when it goes on, the cloth goes over into one of twice or half the size, by a slow blend.
  - It is read through its smaller pictures, so that the dabs are gone where a triangle is small. None is finer than about two pixels.
- **`discard`** stands in one shader only, for plants that shed their leaves ([above](#the-correction-of-26-december)).

## Open

- **Ground where no sun shines** is 1.09 to 1.22 times as light as in `real`, and bare turf seen slantwise 1.09 to 1.30: [numbers](#lit-grass-is-as-light-as-in-the-other-looks). The table under [the light](#the-light-is-that-of-the-other-looks) is of one spot, before the grass was changed.
- **The other looks**, after `main` (689491f) was taken in with its plants, its sky and its newer shared files. Of the 2,957 fingerprints that `main` has, all are here and one is another: the list of looks, which has a new name in it. `src/three`, `src/sky`, `src/paint`, `native/vulkan/flex` and the compiled shaders of the other looks are `main`'s byte for byte. `main` and this branch, each built here, drew ten scenes in `real` and `natural` with everything on them (day, dusk with grass trodden down, rain, snow, storm, night with a moon, dunes under clouds that are marched through, at `low`; a canyon at `medium`), and the ten pictures are the same byte for byte. All tests passed then, and do at 35cef2b (902), and the C++ core gives all 3,723 fingerprints (two differ from 04a8e1a, both of the cloth of this look). The ten pictures were drawn once more at 41d841c and were the same; since then only files of this look have changed, and the clock of the test program for its last two pictures; `hills/3` and `coast/2` in `real` at `low` are the same byte for byte at 04a8e1a and 35cef2b, and the ten were not drawn again. **Not done here:** anything on a graphics card; the qualities `high` and `ultra`; a lamp by night in `real`, which took `main` itself longer than its three minutes in software (before `main` had plants it was drawn, and was the same); the looks that only three.js draws, whose code is `main`'s.
- In three.js `faceted` is still drawn by the parts of the other looks: its plants and rocks are its own (their new closed crowns as well), its ground, water and sky are not, and it has no cloth: its triangles are as large there as they were, and plain.
- Seen from under water nothing is different.
- Falls are cut once, when a place is begun: works that are dug under one while a game runs do not change it.
- In winter a broadleaf near by has boughs and no twigs; from its third shape on it is a haze of twigs, half of it air, and its trunk.
- The validation layers of Vulkan (`view --check`; rain, snow by night, a storm, with trees felled meanwhile) find one thing, in every look and also in `real`: it is in the shared part ([SHARED.md](SHARED.md)). What they had found in this look, rain drawn with what was bound for another layout, is mended.
