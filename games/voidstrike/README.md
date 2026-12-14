# Voidstrike

Run `npm ci` and `npm run build` inside `games/voidstrike`. Open **index.html** in a browser with WebGL 2 and select **Play**. The build includes all artwork, audio synthesis, code and fonts. It works offline without an install or server.

**Sky Circuit** is an original space arena with nine decks, twelve jump pads and four local bots. Race to 15 frags. Your score is blue and the top bot's score is orange. Your laser has infinite shots. Choose **Settings → Opponents → Practice targets** to play without return fire.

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

On a phone, drag the cyan left stick to move. Drag the orange right stick to aim and hold it off-center to keep turning. Release it and tap it once to fire. The left stick stays active while you aim or shoot. Tap the double arrows to jump or hold them to keep hopping.

Tap the magnifier to zoom in and tap it again to return to the normal view. Mobile starts at 86° and desktop at 100°. You can change this in Settings. Touches outside the controls have no effect during play.

## Development

Edit the code in `src/`. Run `npm run build` after edits to regenerate `index.html`. The optional `npm start` command builds and serves that file on the loopback interface on port 4173.

The game has its own Vercel project. Its root directory is `games/voidstrike` and its build serves only `dist/index.html`. The gallery links to the game without importing its dependencies. Each visitor plays a separate match against local bots.

- `npm test` exercises physics, bot behavior, shot detection and match rules.
- `npm run check:browser` runs the standalone file in Chrome with desktop and emulated touch controls.
- `npm run check:audio` renders the four shot outcomes in Chrome and checks levels, cue differences and muting.
- `npm run check:round` runs a full match and tests replay. It can take a couple of minutes.

Three.js and Chakra Petch license notices are included in the HTML. See [the artwork notes](assets/art.md) for the original background prompts.
