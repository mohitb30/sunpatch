# Sunpatch

**Pull the sun. Watch the light cross your room.**

Sunpatch is a Lens for SPECS. A small sun floats in front of you. Pull it sideways and the day goes by. Lift it and December turns into June. The sunlight from your windows moves over your real floor, sofa and table as you pull. Put a plant down, and it tells you how many hours of sun that spot gets.

In the sample room, a plant 1.6 m from the windows gets about 4 hours of sun in December and none in June.

**[Watch the video (65 seconds)](https://youtu.be/zC_y0w3E74g)**

## Try it
1. Open `Base Template.esproj` in Lens Studio 5.26 or newer.
2. Choose the preview scene **Sunlit Room**. The Lens knows where that room's three windows are.
3. Wait for the opening (twelve seconds) or take hold of the sun straight away. A mouse click works as a pinch.
4. Drag the sun left, right, up and down. Drag the plant onto the table.

For another room, set the `WindowAnchor` object below the middle of your window, facing into the room, and enter the window's size, direction and latitude on the `Sunpatch` object.

## How it works
- **The sun is real.** Its place comes from latitude, season and time of day (`SunMath.ts`). The dial only lets it go where it can go.
- **The light lies on the real room.** The depth sensor gives the shape of what is in front of you. Each point works out through which part of which window its sunlight would come, and uses that as its place in a picture of window light (`SunpatchRoom.ts`).
- **Furniture throws shadows.** A height map of the room grows as you look around. Each point looks towards the sun over that map.
- **No camera picture is used or kept.** The Lens works with distances only.

| Script | What it owns |
|---|---|
| `SunMath.ts` | the sun, the windows, hours of light, the dial |
| `SunpatchShapes.ts`, `SunpatchMesh.ts` | the plant, the ring, the light shafts, the sun |
| `SunpatchRoom.ts` | depth, sunlight on surfaces, shadows, height map |
| `SunpatchMain.ts` | hands, opening, what shows when |
| `SunpatchLabelsUI.ts` | the few words |

## Tests
`node --test test/*.mjs` (Node 22.18 or newer). They cover the sun's height over Munich, day length, where light falls, the hours of sun, the dial and the shapes.

## What is not proven
This was built and tested in Lens Studio's preview, not on glasses. Window places are entered by hand. Hours assume a clear sky, use sun time, and leave out the shade of furniture, trees and buildings.

## Licence and packages
The scripts and textures of Sunpatch are under the MIT licence. The files in `Packages/` are Snap's own Lens Studio packages and keep their own terms; two of them (`AiPreviewAgent…`) were only used for testing in the preview.

## Planning
The design brief, with the checks and their results, is in [`devpost/design-brief.md`](devpost/design-brief.md).

Built for "Learn AR with SPECS". The code was written with Claude.
