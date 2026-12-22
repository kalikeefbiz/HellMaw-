# HellMaw

Sci-fi alien invasion action for the browser, built for iPhone first. You drive HellMaw, a four-armed tank mecha, through open battlefields against swarms that come from every direction, then fight the godly mechas behind them.

## What is here
**The Red Divide**: an open quarry basin. Destroy three hives in any order while the threat level climbs, then bring down The Archon. Three difficulty tiers.

| | Phone | Desktop |
|---|---|---|
| Drive | left thumb | WASD |
| Aim | right thumb, or drag from Fire | mouse |
| Fire | hold Fire | left mouse or F |
| Boost (dodges attacks, crushes crawlers) | Boost | Shift or Space |
| Salvo / Repair / Maw | buttons | Q / R / E |

## Run it
```sh
npm install
npm run dev      # http://localhost:8080
npm run build    # writes dist/, a static site
```
Add `?debug` to the URL to expose `window.__g`.

## Code
- `core.js` renderer, haze, lights, final grade, automatic quality steps
- `world.js` the basin: terrain, sky, set dressing, collisions
- `rig.js` HellMaw's body, tracks and arms (from the first build)
- `foes.js` crawlers, brutes, flyers, hives
- `archon.js` the first boss, kitbashed from existing models until it has its own concept art
- `fx.js` beams, lightning, fire, smoke, the Maw dome
- `main.js` driving, lock-on, weapons, camera, run flow
- `hud.js`, `sound.js` overlay, and synthesised audio and score

Models are Meshy builds of Keith's concept art, carried over from the BlackHouse `hellmaw-game` branch.
