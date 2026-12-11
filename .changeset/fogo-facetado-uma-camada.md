---
'@adatechnology/game-vfx': patch
'@adatechnology/game-vfx-three': minor
'@adatechnology/game-kit-defaults': minor
---

Every fire draws its flames and smoke in the one puff layer, the Lab's faceted 3D standard: the lasting fires (hearth, campfire, burning parts, cars, a molotov's burning stain) no longer go to a second soft see-through layer (`vfx-puffs-soft`). Removed `Puff.soft`, `LASTING_SMOKE_OPACITY` and `VfxRendererOptions.lastingSmokeOpacity`; the lasting fire keeps its flames and light sized by what burns.

The look of that layer is configured by `VfxRendererOptions.puffLook` (`PuffLook`: `flameOpacity`, `smokeOpacity`, `writesDepth`, `detail`; default the Lab's opaque faceted look) and `KitWorldOptions.fireLook`; the preset `LIGHT_SMOKE` gives the light translucent smoke of checklist 10.16.
