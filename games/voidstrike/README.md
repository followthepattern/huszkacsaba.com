# Voidstrike

Run `npm ci` and `npm run build` inside `games/voidstrike`. Open **index.html** in a browser with WebGL 2 and select **Play**. The build includes all artwork, audio synthesis, code and fonts. It works offline without an install or server.

Select **Maps** on the main menu, choose an arena, then press **Play**. The browser remembers your choice. You can also open a link to select a map directly.

- [Sky Circuit](https://playvoidstrike.vercel.app/?map=sky) spans 169 × 169 units with 25 floating decks, 16 bridges and 48 jump pads. Follow the numbered stations to the outer circuit or launch from a corner deck toward the hub.
- [Ember Keep](https://playvoidstrike.vercel.app/?map=keep) spans 120 × 136 units. Cross the courtyards between the watchtowers or ride one of 18 jump pads up to the two gallery loops. Watch for 12 lava channels below.

Race four local bots to 15 frags. Your score is blue and the top bot's score is orange. Your laser has infinite shots. Choose **Settings → Opponents → Practice targets** to play without return fire.

Spot Vex by the red V-shaped visor, Nova by the amber lens, Jett by the blue fins and Echo by the violet crest. The four suits share the same hitboxes.

Everyone starts with 100 HP. A body hit costs 50 HP and a headshot eliminates the target immediately. When you take a hit, the health counter ticks down and a red strip shows how much you lost. An amber bar means one more hit will eliminate you.

Finishing a bot with a body hit triggers a cyan shockwave and a low confirmation tone. A headshot has a gold double ring, an animated medal and a metallic double strike. Both count as one frag. Turn off **Camera motion** to disable the camera roll on death and the movement of the medal.

| Action | Desktop |
| --- | --- |
| Move | W A S D |
| Look | Mouse or arrow keys |
| Fire | Left click or F, hold for repeat fire |
| Zoom | Hold right click |
| Jump | Space, hold to chain jumps |
| Scoreboard | Hold Tab |
| Pause | Esc or P |
| Skip flyover | Click or press a movement key |

On a phone, drag anywhere on the left half to move. Hold the drag to keep running and lift to stop. Drag on the right half to look around or tap it to fire at the crosshair. You can use both thumbs at once. The two circles show where your fingers are, and you can start a gesture outside them. Tap the double arrows to jump or hold them to keep hopping.

Mobile starts at 86° and desktop at 100°. You can change this in Settings. Touch gestures never change the field of view.

## Development

Edit the code in `src/`. Run `npm run build` after edits to regenerate `index.html`. The optional `npm start` command builds and serves that file on the loopback interface on port 4173.

The game has its own Vercel project. Its root directory is `games/voidstrike` and its build serves only `dist/index.html`. The gallery links to the game without importing its dependencies. Each visitor plays a separate match against local bots.

- `npm test` exercises physics, bot behavior, shot detection and match rules.
- `npm run check:browser` runs the standalone file in Chrome with desktop and emulated touch controls.
- `npm run check:audio` renders the four shot outcomes in Chrome and checks levels, cue differences and muting.
- `npm run check:round` runs a full match and tests replay. It can take a couple of minutes.
  To run it in Ember Keep, use `GAME_URL="file://$PWD/index.html?map=keep" npm run check:round`.

Three.js and Chakra Petch license notices are included in the HTML. See [the artwork notes](assets/art.md) for the original background prompts.
