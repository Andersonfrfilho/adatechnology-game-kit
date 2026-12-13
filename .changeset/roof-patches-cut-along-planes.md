---
'@adatechnology/game-floorplan-three': minor
---

Each roof patch is one thin slab on the roof plane its tiles are drawn on. The house records, for every patch cut from a slope, the polygon of each drawn plane its tiles lie on (`BuildContext.roofPortions`); a patch a hip or a valley crosses keeps its id on the plane with the most of its tiles, and its tiles on each other plane become a patch of their own (`<id>_p<k>`, `ROOF_PORTION`), weighing its share of the tiles by area and resting on the frames under it that held the patch (`HouseStructurePart.outline` gives its plan). In the destruction world each one is a `prism` laid on its plane, as thick as the covering: no patch is more than the 7 cm of its tiles thick any more (up to 28 cm next to a hip before), and a ray, a blast or a fragment meets the roof on the tiles, never over the next plane past a hip. The rain cover takes the prisms' tops.
