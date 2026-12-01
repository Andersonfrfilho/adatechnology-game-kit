---
'@adatechnology/game-destruction': minor
---

MDF and plywood say how stiff they are (`MaterialDef.elastic`: MDF 3.0 GPa and 0.8 GPa in shear, EN 12369-1; plywood 6.96 GPa, Wood Handbook table 12-1, and 0.44 GPa in shear, EN 12369-2), so wardrobes, dressers, bookcases and the rest of the board furniture that loses a foot settle as their frame gives (`assemblyFlex`, spec 023) and no longer by the old nudge rule. The frame's stiffness matrix is now kept sparse and only the rows of the feet are factored again as the feet that hold are searched: the largest furniture of the catalogue went from 207 ms to under 20 ms a call.
