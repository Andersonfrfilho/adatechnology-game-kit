---
'@adatechnology/game-floorplan-structure': minor
'@adatechnology/game-floorplan-three': patch
---

A roof patch is its own slice of the slope, with the weight of its tiles. Each patch cut from a pitched roof spans only its row in height (`StructurePart.slope`: the axis it rises along, the way and the pitch) and weighs its area along the slope times the covering's weight (`RoofCoveringDef.weight`, kg/m², and `thickness`, new in `ROOF_COVERINGS`: colonial tiles 55 kg/m², where a 1.5 x 0.6 m patch weighed 686 kg as a box from the eave to the ridge). `toDestructibleSpec` makes it a thin box tilted with the slope. The house lays each patch on the covers it draws (`roofHeightAt`: their own eave, pitch and hips), so a ray, a rocket or a fragment meets the roof on the tiles instead of up to 3 m over them, and a PG-7V on the tiles breaks the patches around it.
