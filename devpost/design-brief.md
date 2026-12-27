---
status: built
---

# Design brief: Sunpatch

## The one spatial moment
You stand in your room and take hold of a small glowing sun. Pull it sideways and the day passes; lift it and winter turns to summer. The sunlight from your windows moves over your real floor, table and chair with your hand. You set a plant down in the December light, lift the sun to June, and the light has left that spot.

## Why it belongs on glasses
- Uses: draws in the world, and shares your view.
- Why it's better than the phone or laptop version: the answer is a place in your own room, at real size. A phone app can tell you the sun is at 18 degrees; it can't let you stand next to the light and see that it reaches the armchair.

## Product or overlay
- Type: overlay. It adds light to a real room.
- What the real version would sense: the room's shape (depth, used already), where the windows are, which way they face (compass) and how far north you are.
- Stand-in for the preview: the three windows of the simulated "Sunlit Room" are measured by hand and entered once. They face south, in Munich.

## Where things live
- Where the user is looking during the main task: down into the room, about 2 m ahead.
- Windows: three, each 95 x 195 cm, 37 cm above the floor, 174 cm apart, on the right-hand wall.
- Sunlight: on whatever is there. The depth sensor gives the shape of the room; each point asks through which part of which window its sunlight comes. So light bends over the sofa and the table, and furniture throws a soft shadow.
- Sky dial: a little sky about 55 cm ahead and 55 cm below eye level, so the hand stays low and the room stays in view behind it. Thin lines show the sun's path in December, March and June.
- Plant: a pot that stands on the floor or on a table, about 1.6 m from the windows at the start.
- Hours of sun: a ring around the pot, one mark for each part of the day, with one line of text above the plant.

## Hands and input
- Move the sun: pinch and drag it. Left and right is the time of day, up and down is the season. It can only go where the sun really goes, and it stays where you let go. This is the only control.
- Move the plant: pinch and drag it. It stands on the surface under it.
- Both targets have a grab area larger than what you see, and grow a little when aimed at.
- Voice: none.

## When things show
- At the start, a December day goes by in twelve seconds, then the sun climbs to June and comes back. Taking hold of anything ends this at once.
- "Pull the sun": below the sun after the opening, until the sun has been held once. Then never again.
- Sunlight: whenever the sun would shine in. At night there is none.
- Time and month: next to the sun, only while you hold it and for two seconds after.
- Hours of sun: while you look at the plant. They count again with every move of the sun or the plant.
- Light shafts from the windows: faint, only while the sun is being dragged.

## Done criteria
Checked on 26 December 2026 in Lens Studio 5.26, preview "Sunlit Room".

| # | What must be true | How it was checked | Result |
|---|---|---|---|
| 1 | Dragging the sun sideways changes the time and moves the light through the room | hand simulated in the preview, pictures compared | passes |
| 2 | At noon the light reaches 6.9 m into the room in December and 1.1 m in June | calculation, tested in `test/` | passes |
| 3 | In December the plant at its first place, 1.6 m from the windows, shows 4 h of sun | preview log | passes |
| 4 | With the sun lifted to June it shows "No sun" there | preview log | passes |
| 5 | Light lies on the sofa, table and armchair, and they shade what is behind them | preview pictures | passes |
| 6 | The plant can be moved, stands on the table top, and its hours change (3 h 55 min there) | hand simulated in the preview | passes |
| 7 | "Pull the sun" goes away for good once the sun has been held | hand simulated in the preview | passes |

There are no LEAF scenarios. The arithmetic has its own tests (`node --test test/*.mjs`).

## Out of scope
- Finding the windows by itself, clouds, trees and buildings opposite, saving the room.

## Risks and open questions
- Finding real windows and the compass direction can't be shown in the preview: feel unproven.
- Hours are for a clear sky and use sun time, not clock time. They count the windows but not the shade of furniture.
- A bright room makes added light harder to see: feel unproven.
- The preview runs at 8 to 15 frames a second on the Mac it was built on. Speed on the glasses is unknown.

## After the build: judge it
This part is for you, after CLAD finishes.

1. **Does it work?** Ask your agent which LEAF tests passed and which done criteria have no test.
2. **Walk around it.** Open the preview in Interactive Preview. Use WASD to move, Q and E to go down and up, and right-drag (or hold Shift) to look around. Clicking acts as a pinch. Stand where a user would and look at the task.
3. **Ask the three questions.**
   - Does it use what I'm looking at?
   - Does it put something in my space, where it belongs?
   - Does it free my hands or let me keep my eyes up?
   - Would it be just as good on a phone? If so, what would make it need the glasses?
4. **Check comfort.**
   - Everything I need is in view while I do the task. Nothing sits at the edges, behind me, or stuck to my face.
   - Every control is within reach of someone standing there.
   - Text reads easily from where I stand. No dark UI disappearing.
   - Things show when needed and get out of the way.
5. **Label what you know.** Write "logic proven" next to anything the tests and preview show working, and "feel unproven" next to anything only real glasses could tell you (comfort over time, real hand tracking, real recognition).
6. **Fix with design notes, not code.** Tell your agent what to change in design terms, for example: "Move the step card 15 cm lower and next to the pan. Make the Next button twice as big. Re-run the tests." If a fix takes under a minute, like nudging a panel, do it yourself in the scene.
7. **Submit.** Record a video under 3 minutes of your Lens in the preview, public on YouTube. Make your repo public with your Lens Studio project and this `devpost/` folder. Details are on the hackathon site: https://learn-specs.devpost.com/resources
