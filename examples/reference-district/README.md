# reference-district

The example a game copies (spec 011): a cut of a city (centre, river, popular quarter) built only through the public API of the kit.

- `data/*.json`: the plan (`game-urban` city plan), the site (lots, props, horde zones, `missing`) and the scripts. `src/game/main.ts` reads the first two.
- `src/game/main.ts`: `startDistrict(THREE, options)`. One `createKitWorld` call, then `assemble/*` puts each piece in through its owner package: streets and blocks (`game-urban`), a house on every lot (`game-floorplan`), vehicles and props, the horde (`game-crowd`), the weather, the player and the camera.
- Loading: the page opens on the kit's loading card (`createLoading` of `game-kit-defaults/world`; `build.mjs` writes the same card as static markup so it paints before the bundle runs), and `startDistrict` steps it (`src/game/loading.ts`: world, streets and networks, houses, horde, warm-up) until the world is assembled and warmed; `loading: false` shows none, `loading: { title, working, steps }` other texts.
- Leaks and covers (`src/game/assemble/leaks.ts`): a crater that breaks a pipe opens a `game-fluids` tap at the break (water sprays up, sewage runs, the drainage only when it rains), finite; a main that breaks cuts the water to the houses downstream (`leaks.dryLots`); a cover thrown off leaves its shaft open in the ground and flies as a cast iron piece of the destruction world. `leaks.events` lists what happened.
- `src/test/`: what only validates and measures (scenario by `?cena=tipico|pior|caos`, `?camera=third|first`, the `window.__district` probe). `src/game` never imports it (layer rule `scene-not-testing-*`).
- Warning boxes: the yellow wire boxes with a label ("dono: ... tarefa T3.x", `src/game/missing.ts`) mark the pieces of the cut not built yet (decision N1). They show by default; `?avisos=0` hides them.
- Run: `pnpm check:district` (builds, unit tests, opens the page and writes prints in `shots/`; GPU, never CI). Keys: WASD walk, shift run, V swaps the camera, click takes the mouse.
- HUD and death screen: `src/game/assemble/hud.ts` puts `@adatechnology/game-player/hud` over the view (vitals, the scenario's name, the crosshair in the first person; the body holds no weapon, so none is shown). When the body dies the death screen offers "Reiniciar cena" (Enter or R: `src/game/session.ts` disposes the district and builds it again from the same options, no reload) and "Voltar ao início" (the body back at its start, the world as it is). `?lang=en` writes it in English.

## Known limits

- The nav grid of the horde and the player holds each building at its own footprint (the gaps between buildings are open) and each house **as its own walls**: the ground-floor walls, lot walls, fences, doors and gates of `game-floorplan-three` (`createHouseNavObstacles`), bound by `game-crowd` (`bindNavObstacles`). A zombie walks round a wall, comes in through an open door or gate or a hole a blast left, and hits a closed door until it breaks (the house then shows it open). Windows stay wall (a broken window is not a way in yet), the cars parked in a lot and the furniture are not in the grid, and the player cannot open a door here (no interaction wired, L1/L6).
- Parked vehicles are scenery (lite build, no body in the world); the nav grid blocks them.
- A `missing` entry is a warning box with no collision and no physics; it goes when its task puts the real piece in.
