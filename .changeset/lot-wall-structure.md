---
'@adatechnology/game-floorplan-structure': minor
---

The lot's wall (and the base of its railing) is confined masonry in `buildStructure`: parts `lot_ground_beam_*`, `lot_wall_*`, `lot_bond_beam_*` and `lot_column_*`, pillars at every end, corner and gate side and at most every `LOT_WALL_PILLAR_SPACING` (3 m). The validator holds a wall to the pillar spacing its part declares. `StructureOptions.lotWalls` turns it off; the generated plans carry it only with the `lotWalls: true` option until game-floorplan-three draws it from these parts.
