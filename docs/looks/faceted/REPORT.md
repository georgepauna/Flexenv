# The look `faceted`: how far it is

Branch `look/faceted`. The request is [REQUEST.md](REQUEST.md); what is wanted of shared files is in [SHARED.md](SHARED.md).

Everything called *seen* below was drawn by the C++ renderer on Vulkan, in software (llvmpipe, 4 cores, no graphics card), and looked at.

**On a graphics card** it was drawn twice by another session on a PC, as it stood at e78a460 and at 054f05b; what that found stands under [On a card](#on-a-card). 88870a5 and b647588 are being measured there; what has changed since b647588 (the [third judgement](#the-third-judgement)) has been seen on no card. Nothing has run on a handheld. It is ready to be measured there, in the C++ renderer on Vulkan. In three.js it is not ready: its ground, water and sky there are still those of the other looks.

![Reference 1 and the same subject drawn](results/1-hills-and-road.jpg)

Left the painting, right the library: place `hills/1`, world `medieval`, works from [results/road.py](results/road.py). Every triangle on the right comes from the library's rules. Below, a quarter of the width of each, four times as large.

```bash
npm run native        # builds the core, the renderer and `view`
python3 docs/looks/faceted/results/road.py > road.json
native/build/bin/view road.png --place hills/1 --world medieval --look faceted --works road.json --eye -272,-152 --way 112.5 --up 1.8 --tilt 3 --hour 17 --weather fair --size 1536x1024 --frames 17
```

(`--frames 17`: the picture has an eye that gets used to the light, and with fewer frames how far it had got went by how busy the machine was. The pictures here up to e78a460 were drawn with one to three.)

### The correction of 26 December

What was asked ([REQUEST.md](REQUEST.md#correction-of-26-december)), and what is there now:

(As it was at 054f05b; what has changed since stands [below](#the-first-judgement).)

- **Size.** A triangle of ground, water, rock or crown is about 2.8 % of its distance from the eye, never under about 10 cm; of sky and cloud about 5 % of the picture's width. Edges 12 cm long at the least were asked: they are 10 cm times 1.2 on the average.
- **Crowns and bushes** are closed, crumpled skins, with a few loose leaves near by. **Clouds** are skins of the same net as the sky, grey below, and thin out at the rim.
- **Tone** goes from triangle to triangle by a tone and a warmth of its own, and the light over them is smooth.
- **Inside a triangle** it goes slowly from light to dark one way, has streaks brushed one way, and on some of its edges a crease. All that lies on the surface.
- **Shape.** Irregular, about as long as wide also where one looks flat along the ground. Rows were found and mended on the way: all ways of laying the cloth were turned about the middle of the world, so that who stood there saw one piece of it again and again side by side, on ice and on the sea.

The three numbers, by [results/measure.py](results/measure.py), a measure of my own after what the note says of its: how far apart edges are (mean, % of the width), the median step in lightness from one triangle to the next, and the grain (spread of lightness in 5 x 5 pixels, what is smooth over 9 x 9 taken off), both of 255. 88870a5 is after the [first judgement](#the-first-judgement), b647588 after the second, *now* after the [second](#the-second-judgement).

| Sheet | Size: painting | 88870a5 | b647588 | now | Step: painting | 88870a5 | b647588 | now | Grain: painting | 88870a5 | b647588 | now |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 hills and road | 2.3 | 2.7 | 2.6 | **2.6** | 13.6 | 15.6 | 16.6 | **16.3** | 6.4 | 4.0 | 5.0 | **4.9** |
| 2 forest edge | 2.4 | 2.7 | 2.6 | **2.6** | 11.0 | 13.5 | 14.3 | **13.9** | 4.4 | 3.7 | 4.2 | **4.1** |
| 3 river and shore | 2.3 | 2.9 | 2.6 | **2.8** | 13.5 | 11.5 | 14.3 | **11.3** | 5.8 | 3.0 | 4.2 | **3.2** |
| 4 hill by night | 2.8 | 3.6 | 2.8 | **2.8** | 8.6 | 8.2 | 9.1 | **9.1** | 3.1 | 1.7 | 2.4 | **2.4** |
| 5 mountains in snow | 2.4 | 2.5 | 2.4 | **2.4** | 14.9 | 12.5 | 13.7 | **12.2** | 5.6 | 3.9 | 4.7 | **4.1** |
| 6 storm over fields | 2.9 | 2.9 | 2.8 | **3.0** | 8.9 | 9.4 | 9.5 | **11.5** | 3.2 | 2.7 | 3.0 | **2.9** |

Light on the average, of 255: ours 101, 50, 59, 45, 98, 49; the paintings 82, 31, 62, 25, 67, 27 (they have a frame of shade), and a step grows with the light it is a part of. Still off: in 1 and 2 leaves stand against deep shade harder than in the paintings, near ground is a little less flat than theirs, and in 6 the blades of the crop differ more from one another (13.0 in the field alone, the painting 9.7; the sky alone 10.3 and 8.0).

### The light is that of the other looks

Asked for ahead of everything else: the same place, hour and weather (`hills/3`, 17:00, fair) was a bright, sunny meadow in `real` and a dusky scene here. It is one scene now, cut into triangles:

![Noon, 17:00, dusk and midnight: "real" left, "faceted" right](results/by-name.jpg)

**The cause was not an eye with too few frames to get used to the light.** At the quality those pictures are drawn at there is no such eye, and where there is one it opens at once and by one law for both looks. It was what I had painted in to get near the dark frames of the paintings. All of that is out:

- the look's own numbers: brightness 1 where `real` has 1.35, more contrast and colour, a lighter and bluer shade; they are those of `real` now;
- the light of the sky by day was cut to 0.5, 0.65 and 0.8 of its red, green and blue, and a shade turned blue: that made the crowns black and blue;
- under the sun the light of a surface was raised to the power 1.5, which took 40 % of it from level ground under a low sun;
- crowns were darkened by a quarter and once more with distance, and none had light come through it; the sky was deepened overhead; the two greens of a meadow had a mean under 1; water had a third of its own colour and mirrored too much of the sky where one looks down into it; a fire painted all in orange.

What is instead: the light of the other looks, term for term (`shine` in `facet_texts.ts`). A crown lets light through and has no deeper shade than leaves have. Grass turns to a low sun. Water has the colour, the bed, the mirror and the breakers of the other looks, by their numbers. The paintings give the size, the step and the grain and no longer the exposure.

**The clouds** were a dozen heaps of my own. They are gone (as is `cloudFacets`, in both languages). There is one sky over a place now: each triangle of the dome looks up, at its middle, the two sheets of clouds that `SkyView` paints for all looks, and is cloud or sky. They stand in the same places, cover as much, and go by and change in step. Water mirrors the same.

How many times as light as `real` the look is, by [results/light.py](results/light.py) (mean lightness as shown, of the sky, of the plants, of the ground, and of the whole picture), `hills/3`, quality `low`:

| | noon, clear | noon, fair | 17:00 | dusk, 20:12 | midnight | 15:00, storm | noon, overcast |
|---|---|---|---|---|---|---|---|
| sky, as it was | 0.84 | 0.74 | 0.75 | 0.96 | 0.56 | 0.85 | 0.97 |
| **sky, now** | 1.00 | 1.00 | 1.00 | 1.02 | 0.97 | 1.05 | 1.08 |
| plants, as they were | 0.54 | 0.55 | 0.45 | 0.65 | 0.83 | 0.64 | 0.61 |
| **plants, now** | 0.94 | 0.96 | 0.98 | 1.00 | 1.22 | 1.07 | 1.10 |
| ground, as it was | 0.75 | 0.73 | 0.51 | 0.75 | 0.73 | 0.45 | 0.65 |
| **ground, now** | 0.98 | 0.98 | 0.96 | 0.98 | 1.08 | 0.90 | 1.01 |
| all, as it was | 0.78 | 0.72 | 0.64 | 0.88 | 0.64 | 0.73 | 0.84 |
| **all, now** | 0.99 | 0.99 | 0.99 | 1.01 | 1.03 | 1.01 | 1.05 |

Looking with the light behind (`--way 80`) and into it (`--way 260`), at noon, 17:00 and midnight: sky 0.98 to 1.01, plants 0.93 to 1.05, ground 0.93 to 1.08; the plants with the moon behind the viewer 1.25.

Other country, at noon, 17:00 or dusk, and storm or night:

| | sky | plants | ground or water | all |
|---|---|---|---|---|
| `falls/2`, a river in a wood | 0.95 to 1.02 | 0.72 to 0.86 | 0.90 to 1.00 (was up to 2.1) | 0.89 to 0.93 |
| `range/5`, snow | 1.02 to 1.05 | 0.81 to 0.91 | 0.97 to 1.10 | 0.93 to 0.97 |
| `moor/4` | 1.01 to 1.02 | 0.86 to 0.92 | 1.01 to 1.07 | 0.99 to 1.01 |
| `plains/2`, fields | 1.00 to 1.01 | 0.90 to 0.98 | 0.95 to 1.16 | 0.97 to 1.06 |
| `coast/2`, sea and beach | 0.98 to 1.01 | 0.88 to 0.90 | 0.84 to 1.08 (was 0.64 to 0.72) | 0.91 to 1.00 |

What is farther off than a tenth, and why: *plants in moonlight* (`hills/3`) are 46 where `real` has 38, eight steps of 255. *Willows and poplars by the river* are darker because in `real` the bright sky shows between their leaves and is counted with them; a crown here is a closed skin. *The sea in a storm* has its breakers in rows and fewer of them. By a fire there is no number: `real` with a lamp gives no picture in software within four minutes, neither with this branch nor before it; the light of a fire is now the formula of the other looks, and was looked at in this look alone.

### The third judgement

Of b647588, by the same session; what it named, and what is there now. All of it was seen drawn.

1. **Water was too loud: calm.** What a triangle has for itself (its tone, how it leans, how light it is) now grows with how much the water moves: next to nothing on a pond, all of it in rapids and in a storm. What is mirrored lies in broad bands, by waves ten to thirty metres long that many triangles share; the wood behind a bank stands in the water as one shape, dark, or gold where the sun is on it. White is only where water breaks: rapids, falls, a shore with waves, crests in a storm; besides, a few flashes towards the sun. The step from triangle to triangle on sheet 3 went from 14.3 to 11.3.
2. **A shut sky was one flat sheet: made anew.** It is one ceiling in masses that the wind draws out: dark bellies, paler rolls, light on the side of each that is turned to the sun. Where it is thin towards a low sun, that burns through. Its edge has no cut: a triangle is open and the next is not, and what hangs just over it has its light. It is drawn by the dome alone. Before, heaps of cloud were drawn one before the other until they shut the sky, and between two of them was the hole.
3. **Far ground seen flat was bars: calm.** They were not triangles but what the bars were painted with: puddles some steps wide, the ups and downs of the ground, and facets of the mesh, all drawn together by the angle. Where it is seen flatter than about 1 in 4 these fade, and what is left are a few broad tones of ground and sky. In the enlarged piece of sheet 6 triangles there are still two to three times as wide as high, but side by side they differ little.
4. **A field of crop, and reeds**, are lighter and darker by patches some ten metres wide, and their tips catch a light that comes from the side, in gold, blade by blade; the feet stay dark. Not where snow lies. Under the storm of sheet 6, whose light comes through cloud, that gold is faint: more beige than the painting's.
5. **Small ones.** Splinters of bushes are two thirds as long and as wide as they are long, and fewer (28, 9 and 6 by distance; there were 44, 12 and 8). From some way off the crown of a tree and the skins of a bush go down before their stems, so there is no ball on a stick; and there they are darker and bluer, the dark between light fields. The shaded side of a cloud by day is darker and bluer.

**What it costs**, in software, b647588 and now in turn, ms a frame (960 x 640, `medium`, world `medieval`; the least of four runs each, for the machine is not alone and that can only add):

| | ground pass: b647588 | now | whole frame: b647588 | now |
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

| | 88870a5 | b647588 | now |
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

**`discard`** (asked for in a second note): the shaders of ground, water, sky, clouds, falls, rain, rocks and plants have none. That was read from the compiled shaders. It stands in one separate shader, and in its twin for shadows, for a plant that has shed some of its leaves or is about to. Since this round only those kinds are drawn with it which shed something at that time of the year; before, all plants and rocks were, from autumn to spring.

## Parts

| # | Part | State |
|---|---|---|
| 1 | One place like picture 1 | Seen. Against the painting: the boughs of the oak are hidden, the greens are fresher, and there is one valley where the painting has ridge behind ridge, so the blue of far hills hardly comes in |
| 2 | Ground | Seen: grass, road, field, earth, sand, heath, snow, bare rock, blades of grass. The mesh under it is a net of loose triangles that double with distance; what is seen as triangles is a cloth laid over it. Where an edge of the mesh falls more than 1.3 times its width it is folded, so that a cliff is broken rock and no streaks, and from about a hundred metres on every slope is. Two surfaces meet in teeth, triangle by triangle. Meadows go from gold to dark green a field at a time. Bare ground in the rain mirrors the sky in puddles some steps wide. Between two tiles the sky shone through at single pixels (8 of them in a picture of 1536 x 1024 of `plains/2` with a low sun behind, as many at e78a460); now 2 are left there that look the same, and it was not found out whether they are such holes. Not looked at: pebbles |
| 3 | Trees and plants | Seen: broadleaves, conifers near and far, bushes, heather, reeds, bananas, bamboo, flowers, wheat. The crown of a broadleaf is one closed, crumpled skin over all its lumps, whose triangles share their edges, with a few loose leaves near by (110, then 34, far off none); a bush is a few such skins with short, wide splinters standing out of them, and its blossom small ones; from some way off both reach down before their stems; what never grows over a metre is an open tuft. Crowns in plates (acacia, cedar) are several skins, columns and tiers of a conifer what they were. A tree that sheds its leaves stands in winter with its boughs, up to sixty of them near by. Far off, what has its leaves to the ground stands without a stem. Not every species was looked at. That each is whole and within its triangles is tested. No willow with hanging points was seen yet |
| 4 | Rocks and cliffs | Seen: loose stones, a dry-stone wall (each stone with a tone of its own), cliffs, spires, an arch. Not drawn: a forest path between boulders as in picture 2 |
| 5 | Water | Seen: lake, river, sea with beach, frozen lake, foam, falls with what splashes at their foot, streaks where a river runs fast. The triangles of a fall stand still, and light and dark run down them as fast as water falls. Each triangle takes the colour of what it mirrors: sky, cloud, or land and trees, whose height in eight directions it is told; a bank with the sun on it lies on the water as gold. One tone a triangle, worked out in the pixels. Water leans with waves that many triangles share, and each by itself only as much as the water moves: when each leaned much, white, blue and black lay side by side as a chequer. White is where it breaks and nowhere else. Ice is bare and blue in patches, with drifts of snow between. White caps lie on the crests of waves. The running was looked at in pictures of three moments, the waves in six, half a second apart. Written, not looked at: a fall hung with ice. **Not made:** rings of rain, the view from under water. Not looked at: a shore of pebbles |
| 6 | Sky | Seen: dome by day, dusk and night, clouds (over the lowest ground of a place: over a lake among mountains they had lain in the valley), stars, sun low, moon with a halo, northern lights. The dome's triangles are about 3 % of the picture's width overhead and near the horizon alike. A cloud is one closed skin with the sky's net on it, warm where the sun is on it, blue-grey below, and ragged at its rim. A shut sky is one ceiling in masses, dark bellies and paler rolls between them, and burns towards a low sun where it is thin; no cloud stands before it, and its dome is twice as fine each way. Written, not looked at: other heavens |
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

What only the sky lights loses its warmth: in all six paintings the darkest tone has two to four times as much blue as red, and so it has here since (it was a black green). What the sun or a fire lights keeps its own colour. The paintings are still darker at their edges (they have a frame of shade, which was not wanted).

The places were chosen for their subjects: `hills/1` with a road, `highlands/7`, `falls/2`, `moor/4` on 13 November, `range/5` on 10 January, `plains/2` in a storm. None has a path between boulders (2), willows (3), gravestones or a bare tree on the hill (4), or a peak as steep as that of 5.

### Weather and hour

![The same meadow at 9, 12, 15, 17:30, 19 and 22 o'clock](results/hours.jpg)

How strong light stands against shade is half the look and half the hour that a game sets. Two views (`downs/2`, `hills/3`) were drawn at seven hours in three weathers, and how much of the picture is how light was compared with painting 1 (mean difference in steps of 255, lower is nearer):

| Sun over the horizon | 47° (9:00) | 67° (12:00) | 47° (15:00) | 32° (16:30) | 22° (17:30) | 14° (18:18) | 7° (19:00) |
|---|---|---|---|---|---|---|---|
| `clear` | 29 | 37 | 33 | 13 | **9** | 14 | 22 |
| `fair` | 32 | 35 | 21 | 15 | **11** | 21 | 20 |
| `cloudy` | 28 | 26 | 15 | 15 | **12** | 16 | 19 |

So a game that wants the paintings by day sets the sun about 20 to 30 degrees high (in the summer of these places half past four to half past five) and `clear` or `fair`. At noon it stays brighter and more even than the paintings. Within the look the shade is now deeper by day, and a face turned from the sun loses its light sooner.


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

**With everything on the land**, since `main` draws plants for the other looks: `hills/3` at 17 h as [a game asks for it by name](SHARED.md), 640 x 400, quality `low`, in software:

| Look | Triangles | Draw calls | Shadows, ms | Ground and what stands on it, ms | Whole frame, ms | On the card, MB | All there after, s |
|---|---|---|---|---|---|---|---|
| `real` | 833,919 | 293 | 19.9 | 318.8 | 338.9 | 410 | 38.7 |
| **`faceted`** | **92,732** | **16** | **10.2** | **79.3** | **87.7** | **96** | **2.7** |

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

*Since then* (smaller triangles, paint in a channel of its own, the sky lit triangle by triangle; both builds in turn, two runs each): the ground pass takes 2 to 6 % longer than with the cloth of 054f05b, the whole frame 0 to 5 %, with plants the same.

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

So with all its plants it costs about half of `real` without any. The shadows take 0.01 to 0.03 ms there: they are dear in software only. (Numbers that stood here before, 1.29 ms and the like, were taken while the card ran at a part of its clock.)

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

**That nothing else changed** was tried by drawing the ends of four flights with lists that are kept and with lists that are made anew in every frame: the same number of triangles each time, and no more points differ than between two runs of the same program. Trees felled at run time and the four seasons were looked at as well. On the way two faults were mended: the shadows were drawn with an offset in depth that was never set (nothing here, anything on a card), and two runs drew plants in slightly different tones, by the order in which their shapes had come (3.5 % of the points; now 0.2 %).

**Two faults of that change, mended since** (what was measured or drawn with 31305e7 may have them):

- *Plants missing far off.* How far to look for plants follows from how tall the tallest is, and when a taller shape came that was worked out again only up to 64 frames later. A picture could be called whole before: four of six runs of picture 1 had 63,000 triangles instead of 267,000.
- *Lists that stayed old.* When a finer shape came out more than 5 % larger than the coarse one before it, the lists of all plots counted as old, not only those of plots where it stands, and some six of them were made anew in a frame. In a dense place of 3,600 plots (`highlands/7`) that took hundreds of frames. Each kind now says for itself when it changed, and a plot too far off for anything in it to be seen is passed over: all is there after 48 frames, where 85 to over 300 went by, and at 960 x 640 it never came to an end in two minutes.

The table was measured again after that and holds, within 0.1 ms standing and 0.4 ms flying. The densest place tried, `highlands/7` with no world built in it (450,000 triangles), takes 1.3 ms standing and 2.9 ms flying.

## To check on a card

```bash
npm run native
./native/build/bin/view a.png --place hills/3 --world medieval --look faceted --size 1280x800 --frames 120
./native/build/bin/view b.png --place hills/3 --world medieval --look faceted --size 1280x800 --frames 120 --land
./native/build/bin/view c.png --place hills/3 --world medieval --look real --size 1280x800 --frames 120
```

`--land` leaves plants and rocks out, which the other looks do not draw in this renderer: **b** beside **c** is the ground alone, **a** is the whole look. The line `card` says what each pass took. Worth a look there and not possible here: what the processor of that machine now takes to look round, standing and with `--fly 40`, beside 054f05b; and all of it on a handheld.

## How it is made

- **Core** (`src/facet/` and, the same in C++, `native/src/facet/`; 778 fingerprints hold the two to each other): meshes of loose triangles that carry what is smooth, and the cloth.
  - Meshes: an uneven net for ground and water in tiles whose triangles double in size with distance, folded where it is steep; a dome; heaps of cloud; falls; plants and rocks as closed skins. Each corner says how the land faces there, what lies there and in what colour, now and on the next level.
  - The cloth (`shards.ts`): an uneven net of 400 points that repeats for ever, as a picture of 1024 x 1024. Each of its triangles has a tone, a little warmth or coolness, a slope from light to dark one way (about 7 %), and apart from these its paint: short dabs across one another, and here and there a crease. Every pixel of it says besides where the middle of its triangle is.
- **Renderer** (`native/vulkan/facets.cpp`, texts in `facet_texts.ts`): light, snow and wet are worked out at the corners of the mesh. The vertex shader lays the cloth over each surface, so that a triangle is about 1.65 % of its distance from the eye and never under about 5 cm, and about as long as wide on the picture however flat one looks at it (up to 32 times). The pixel shader reads the cloth and takes the light and the shadow not where it is but at the middle of its triangle: so a triangle is one patch. Water and clouds have a pixel shader of their own (`wet`, `heap`), which work out for the middle of a triangle what it mirrors, or whether it is cloud, and how light it is.
  - It lies on the surface and not on the screen: when the eye turns nothing moves, and when it goes on, the cloth goes over into one of twice or half the size, by a slow blend.
  - It is read through its smaller pictures, so that the dabs are gone where a triangle is small. None is finer than about two pixels.
- **`discard`** stands in one shader only, for plants that shed their leaves ([above](#the-correction-of-26-december)).

## Open

- **The other looks**, after `main` (689491f) was taken in with its plants, its sky and its newer shared files. Of the 2,957 fingerprints that `main` has, all are here and one is another: the list of looks, which has a new name in it. `src/three`, `src/sky`, `src/paint`, `native/vulkan/flex` and the compiled shaders of the other looks are `main`'s byte for byte. `main` and this branch, each built here, drew ten scenes in `real` and `natural` with everything on them (day, dusk with grass trodden down, rain, snow, storm, night with a moon, dunes under clouds that are marched through, at `low`; a canyon at `medium`), and the ten pictures are the same byte for byte. All tests passed (902), and the C++ core gives all 3,735 fingerprints. **Not done here:** anything on a graphics card; the qualities `high` and `ultra`; a lamp by night in `real`, which took `main` itself longer than its three minutes in software (before `main` had plants it was drawn, and was the same); the looks that only three.js draws, whose code is `main`'s.
- In three.js `faceted` is still drawn by the parts of the other looks: its plants and rocks are its own (their new closed crowns as well), its ground, water and sky are not, and it has no cloth: its triangles are as large there as they were, and plain.
- Seen from under water nothing is different.
- Falls are cut once, when a place is begun: works that are dug under one while a game runs do not change it.
- In winter a broadleaf near by has boughs and no twigs; from its third shape on it is a haze of twigs, half of it air, and its trunk.
- The validation layers of Vulkan (`view --check`; rain, snow by night, a storm, with trees felled meanwhile) find one thing, in every look and also in `real`: it is in the shared part ([SHARED.md](SHARED.md)). What they had found in this look, rain drawn with what was bound for another layout, is mended.
