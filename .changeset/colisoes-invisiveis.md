---
'@adatechnology/game-floorplan-three': patch
---

Nothing invisible collides in a house. A wall the destruction cut stops the walking body only where it still stands (`houseSolids` asks `breach.standing`, as the horde's grid does). What the view does not show (`House.show`: lot off, roof off, floors over the one seen) is no longer in the destruction world, so no round or rocket meets a hidden pole, wire grid, roof or upper floor; it comes back when shown. Changing what is shown in an active house lays its object again, so the damage on it is undone. `HouseDestruction.view` is new.
