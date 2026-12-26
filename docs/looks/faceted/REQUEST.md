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

Two things in them are habits of painting and are not wanted: the dark frame round the edges, and the canvas grain that lies over the whole picture.

## What the look is

These rules are the same in all four libraries.

1. **Triangles you can see.** A surface is cut into triangles that a player sees as triangles at the distance a game is played from. As a guide for the length of an edge:

   | On | An edge is about |
   |---|---|
   | A person's body and clothes | 6 to 10 cm |
   | A face and the hands | 2 to 3 cm |
   | A thing a person carries | 3 to 6 cm |
   | A building, a cart, a rock, the trunk of a tree | 25 to 50 cm |
   | Ground and water near the camera | 0.5 to 1 m, and larger with distance, so that triangles stay about the same size on the screen |
   | The crown of a tree, a cloud, the sky | as large as keeps the shape |
   | An effect (a flame, smoke, a trail, a shield) | 5 to 30 cm, by the size of the effect |

2. **Flat shading.** One triangle has one direction for the light and one tone. Nothing is smoothed across an edge.
3. **Each triangle has its own tone.** It is the surface's colour, moved a little lighter or darker and a little warmer or colder, by up to about a tenth. The tone belongs to the triangle. It does not change with time, with the camera or with the pose.
4. **Irregular.** The triangles are not a regular grid. Neighbours differ in size and direction, as in the pictures.
5. **Angular outlines.** The edge of a thing against the sky shows its corners. A round thing is not round.
6. **No lines, no relief, no gloss.** No drawn outlines, no fine relief on a surface, no shine. What a surface is made of is told by its colours and by how its triangles lie.
7. **Brush strokes inside a triangle** are in the pictures and are the least important part. Add a faint grain inside each triangle only if it costs next to nothing. Never lay a filter over the whole screen: it would swim when the camera moves.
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
