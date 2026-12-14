---
'@adatechnology/game-floorplan-structure': minor
'@adatechnology/game-floorplan-three': minor
---

The lot's wall is drawn from the structure's `lot_*` parts and the generated plans carry it by default (`lotWalls: false` turns it off; the Visor's scene never has it): pillars, brick stretches, ground and bond beams, piles and a coping that falls with its bond beam; paths stop at it; shards, wire and grilles are pieces of their own held by it, so a bullet meets them and they come down with it. The walking body is stopped by each stretch and pillar only while it stands. `game-floorplan-structure` exports `isLotPart`; the validator now asks the pile to come up to the pillar's foot and takes the narrow bearing of a bond beam only where the lot's wall meets another.
