---
'@adatechnology/game-vfx': patch
---

A small flame (a lighter's, 1.5 cm wide) is drawn as the same faceted puffs as a big fire, proportioned: its puffs take the wind in proportion to their size (they lay the flame down sideways at the Lab's 0.4), are born as many as `1 / glow` (capped, `SMALL_FLAME_MAX_DENSITY`) so they overlap into one flame, and cool to a dark ember, not a smoke-coloured lump, when the fire declares no smoke. A full fire is born as before.
