# A new look: big flat triangles ("faceted")

Written 2026-12-26 for a session that works on the branch `look/faceted`. The same request, with its own pictures, went to the four libraries that draw one game together: Flexoid (people), Flexitect (buildings), Flexenv (land) and Flexvis (effects). The part "What the look is" has the same words in all four, so that what they draw fits together.

## What is wanted

The library's owner saw the pictures in `references/` and wants a game to look like them. In the owner's words:

> All the images show pretty big triangles, with flat shading on the models, and even the visual fx have them. I love it and i want it.

So the triangles are the point. Everything is built from triangles that are big enough to be seen as triangles, and each triangle is one flat patch of colour.

The owner also expects it to be faster: "that should improve performance also, for a double win". Fewer and bigger triangles, and simpler surfaces, should cost less than today's looks. That is an aim, not a rule: a look that is a little slower is still accepted if it looks right. Report the numbers either way.

## The pictures

`references/` holds eight pictures. `anchor-a.jpg` and `anchor-b.jpg` are the two pictures the owner first liked. The six others were painted in their style for this library.

They are paintings from a picture service. They are a target for the eye. Do not use them, or parts of them, as textures. The look is made by rules, like everything else in the library.

Two things in them are habits of painting and are not wanted: the dark frame round the edges, and the canvas grain that lies over the whole picture. (The second no longer holds: see [the correction of 26 December](#correction-of-26-december).)

## What the look is

These rules are the same in all four libraries.

1. **Triangles you can see.** A surface is cut into triangles that a player sees as triangles at the distance a game is played from. As a guide for the length of an edge:

   | On | An edge is about |
   |---|---|
   | A person's body and clothes | 6 to 10 cm |
   | A face and the hands | 2 to 3 cm |
   | A thing a person carries | 3 to 6 cm |
   | A building, a cart, a rock, the trunk of a tree | 25 to 50 cm |
   | Ground and water near the camera ([corrected](#correction-of-26-december): 3% of the distance, not under 12 cm) | 0.5 to 1 m, and larger with distance, so that triangles stay about the same size on the screen |
   | The crown of a tree, a cloud, the sky | as large as keeps the shape |
   | An effect (a flame, smoke, a trail, a shield) | 5 to 30 cm, by the size of the effect |

2. **Flat shading.** One triangle has one direction for the light and one tone. Nothing is smoothed across an edge.
3. **Each triangle has its own tone.** It is the surface's colour, moved a little lighter or darker and a little warmer or colder, by up to about a tenth. The tone belongs to the triangle. It does not change with time, with the camera or with the pose.
4. **Irregular.** The triangles are not a regular grid. Neighbours differ in size and direction, as in the pictures.
5. **Angular outlines.** The edge of a thing against the sky shows its corners. A round thing is not round.
6. **No lines, no relief, no gloss.** No drawn outlines, no fine relief on a surface, no shine. What a surface is made of is told by its colours and by how its triangles lie.
7. **Brush strokes inside a triangle** are in the pictures and are the least important part. Add a faint grain inside each triangle only if it costs next to nothing. Never lay a filter over the whole screen: it would swim when the camera moves. (No longer the least important: see [the correction](#correction-of-26-december).)
8. **Light.** The pictures have one warm light and one cold one: fire and night, or sun and sky. The look takes the light the scene gives it. It should stand up in plain daylight as well as by a fire at night; half of the pictures are in daylight for that reason.
9. **A look of its own, beside the ones there are.** Its name is `faceted` in all four libraries. Every look that exists today stays as it is, to the last pixel: other projects use it.

## How to work

- **The branch.** Work only on `look/faceted`. Commit each step and push the branch. Never push to `main`: another session works there at the same time. Take `main` into the branch when you need something from it.
- **The renderer.** Use whichever of the library's renderers runs where you work and gives you pictures you can look at. The game that asks draws with the C++ renderer on Vulkan, so the look is needed there in the end. Without a graphics card, try Vulkan in software first (Mesa's lavapipe). If that does not work, build and see the look in the other renderer, write the C++ side as well, and say which is which.
- **Say what you saw.** For every part, write whether you saw it drawn, and with which renderer, or only wrote it. Nobody has measured anything on a handheld from where you work; do not guess such numbers.
- **Files the libraries share.** Some files are the same in all four libraries (the shared `flex` folder, where the library has one). Do not change them on this branch: three other sessions are doing the same work in the other libraries at this moment. Write what the look needs from them into `docs/looks/faceted/SHARED.md`.
- **Tests.** The library's tests pass on the branch before you call a step done, and the pictures of the looks that exist do not change.
- **This repository's own rules** in `CLAUDE.md` hold, as always.

## What to hand over

1. **A first picture, early.** The subject of reference 1, drawn by the library in the new look, beside the reference. Put it in `docs/looks/faceted/results/` and push. One honest picture after a short time is worth more than a finished look after a long one.
2. Then the rest of the list below, each with a picture.
3. **`docs/looks/faceted/REPORT.md`**, kept up to date: what is done, what you saw drawn and where, what is only written, the numbers, and what is still open.
4. **The numbers:** triangles for the same subject in today's default look and in `faceted`, and the time to draw it where you can measure one.

## For this library: land, water and sky

The six pictures: (1) rolling hills with fields, a road and single trees, in daylight; (2) the edge of an old forest with boulders and ferns; (3) a river with a pebble shore, a jetty and willows; (4) a hill with gravestones and a bare tree at night, with mist and a moon; (5) mountains in snow over a frozen lake; (6) flat fields at dusk under a storm, with rain in the distance.

What to make, in this order:

1. **One place in the new look**, hills with a road and a few trees like picture 1: ground, grass, a tree, the sky with clouds. This is the first picture.
2. **Ground:** grass, earth, a road, pebbles, rock, snow. Grass is patches and a few flat shards, not thousands of blades.
3. **Trees and plants:** a crown is a few dozen flat pieces, a trunk shows its corners, ferns and reeds are single flat shards.
4. **Rocks and cliffs,** as in pictures 2 and 5.
5. **Water:** a surface of flat triangles that takes the sky's colours, with a shore, as in picture 3.
6. **The sky:** it is faceted too, with clouds as flat pieces, the sun and the moon, by day, at dusk and at night.
7. **Weather and seasons:** mist, rain, a storm, snow on the ground, as in pictures 4, 5 and 6.
8. **Every kind of place the library can already make** comes out in the new look from the same description. Say which are not done.
9. **Near and far:** triangles grow with distance so that they stay about the same size on the screen, and the step from one size to the next is not seen as a jump.

The ground is what a handheld spends most of its frame on. If the new look can make it cheaper, that is the larger half of the "double win" the owner hopes for.

## Correction of 26 December

As it was sent on 26 December by the session that directs the four libraries, after the owner had seen the pictures at e78a460. Where it differs from what stands above, it holds.

The owner has seen the pictures of look/faceted at e78a460 and says the look is not there yet: the triangles are too large and too plain. This note directs the next round, and it corrects two lines of REQUEST.md.

The owner's words: "But something is missing in the faceted looks. In the images, triangles still have some texture on them, and some noise. And the triangles in the world are smaller, I think. You analyze the differences and prompt the sessions to direct them, until you're happy with the results." So from now on I compare every push with the paintings and tell you what is still off. Your last round (water, slopes, shade, the hours) was taken up well and the owner saw it.

I enlarged pieces of the paintings and of your pictures side by side and measured both halves of each sheet. What I found, in order of weight:

1. **Size.** In the paintings a triangle spans 2 to 3% of the picture's width almost everywhere: ground near and far, crowns, rocks, water. In the sky it is 4 to 6%. Nothing is larger than about 7%. In yours (1-hills-and-road.jpg) the ground and the road near the eye are 10 to 20% of the width, the sky 12 to 20%, the pieces of a crown 5 to 8%.
   This replaces the row "Ground and water near the camera: 0.5 to 1 m" of the table. The new aim: an edge is about 3% of its distance from the eye (12 cm at 4 m, 30 cm at 10 m, 3 m at 100 m), and not smaller than about 12 cm. Same for water. Sky and clouds: about 5% of the width.
2. **Crowns.** In the painting a crown is one closed, crumpled surface: triangles that share their edges, lit on one side and shaded on the other, with gentle steps between neighbours. Yours is loose pointed shards that cross each other, and neighbours jump from near black to bright green. Please make crowns and bushes closed faceted hulls of small triangles (a few loose leaves at the rim are fine). Clouds likewise: in the paintings they are part of the sky's net with soft tones and a shaded underside in facets; yours are plain white solids.
3. **Tone between neighbours.** In the paintings neighbours differ all the time but gently: the median step in lightness is about 12 of 255, and the colour wanders a little warmer and cooler. Under that jitter the large shape of light and shade stays smooth. In yours the steps are 14 to 18 and there are far fewer of them.
4. **Inside a triangle.** REQUEST.md calls brush strokes "the least important part" and says the canvas grain is not wanted. That was my misreading; the owner wants it. Enlarged, each triangle in the paintings has: (a) a slow change of lightness from one side to the other, about 5 to 8% of full, in a direction of its own; (b) a fine grain of streaks, like dry paint brushed one way, 1 to 3% of full, the way differing from triangle to triangle; (c) often a thin lighter or darker line along an edge, like a crease in paper. My measure of grain (spread of lightness inside 5x5 pixels after a 9x9 blur is taken away, median over the picture) gives 3 to 7 for the paintings and 1 to 3 for yours, and yours comes from small plants, not from the triangles.
   The rules for it: it belongs to the triangle and moves with the surface, never with the screen. Still no filter over the whole screen and no dark frame. It must not flicker: no finer than about two pixels at 1080p, and gone where a triangle is smaller than about 20 pixels.
5. **Shape.** Triangles about as long as wide (longest edge at most about twice the shortest), irregular, no rows.

A means you may use, your choice: where a surface is nearly flat (ground, water, sky, a rock face), cut the small facets in the shader instead of in the mesh. An irregular net of triangles anchored to the world, each with its own tone and a slightly tilted normal, nested so that a triangle splits into smaller ones whose tones start at the parent's tone and drift apart as they come nearer. That gives small triangles at no more vertices and with no jump. The grain can come from the same triangle number. If you find something better, do that.

What I need back:
- The six sheets again (painting left, library right), and for each one enlarged piece of a quarter of the width from both halves, so that triangles can be compared at the same scale.
- In REPORT.md: the three numbers for each sheet (triangle size as % of width, median step between neighbours, grain), and what a frame costs before and after in your software renderer. The ground is still where a handheld spends most; if small facets in the shader cost more than a little, say so and say what size is free.
- Add this note to REQUEST.md on the branch as "Correction of 26 December", so that the request and the work agree.

The same numbers for tone and grain go to the other three libraries, so that a person, a house and the ground match in one picture. The local session of this library is checking e78a460 on a real card now; I pass you what it finds. Keep working on the branch only.
