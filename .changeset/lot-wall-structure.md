---
'@adatechnology/game-floorplan-structure': minor
---

The lot's wall (and the base of its railing) is confined masonry in `buildStructure`: parts `lot_ground_beam_*`, `lot_wall_*`, `lot_bond_beam_*` and `lot_column_*`, pillars at every end, corner and gate side and at most every `LOT_WALL_PILLAR_SPACING` (3 m). The validator holds a wall to the pillar spacing its part declares. `StructureOptions.lotWalls` turns it off; the generated plans carry it only with the `lotWalls: true` option until game-floorplan-three draws it from these parts. Under each pillar there is a bored pile (`lot_pile_*`, `LOT_PILE_TABLE` by wall height, an estimate by Broms' method and not a norm) which the validator demands; a wall higher than 2.8 m is refused. At the corners the two sides share a face, not a volume, and the wall stops at the house's pillars.
