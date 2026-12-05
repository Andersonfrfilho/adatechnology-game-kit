/**
 * The cases of `property-break.test.ts`'s default seed (20261128) that failed when it was written, by their index in the run: the invariants each breaks and the piece.
 * Debt that only goes down: a case fixed leaves the list (the test names it), a new kind of failure on a case, or a case failing anew, never enters it in the session
 * that wrote the code it breaks on. Found 2026-11-28 on main ccfbd5a04, 102 of 200:
 * - rise (97): debris of 10 cm to 0.75 m thrown 0.3 to 13 m up by a blow of 60 J to 4 kJ along the floor (sofa_3seat at its own size, a slash of 1 kJ: a piece of fabric
 *   16 x 14 x 2 cm leaves at about 10 m/s straight up);
 * - floating (10): what is left of the piece still and held by nothing;
 * - unsettled (3): debris that still moves 12 s after the last part broke, on pieces outside the settles debt.
 *
 * Since chips in a pile stand on the hull of what holds them (2026-11-28): 188 and 194 left, 3 and 18 no longer leave debris moving; 120 and 182 (rise) came in and 158
 * gained `floating`. The three were NOT looked into: the debris falls in another order, and which cases a blow throws up shifts with it. They are the owner's to accept.
 *
 * Since a fragment is born spinning by its reach (2026-11-28): 22 no longer rises (still `floating`).
 *
 * Fragments of a part a blow breaks fly along the blow (`thrownAlong`, 2026-11-29, owner's ok): 102 -> 30. Entered then, with the ok: 23, 33, 69, 78, 146, 160, 170 and
 * 184 (debris of 10 cm to 1.1 m rising 0.34 to 0.65 m, against the metres before) and 47 (pool_medium, something still in the air); 10 gained a rise, 190 swapped its rise
 * for debris still moving, 129, 130 and 156 kept only `floating`.
 *
 * Since furniture gives by its frame, a fall that is starting does not sleep and a cylinder on its side is not pushed as a balancing act (spec 023, 2026-11-30): 18 no
 * longer leaves something floating (still `rise`). Only the 24 cases the suite runs were measured again; the rest of the 200 were not.
 *
 * Since a plain body is the material the catalogue says (`FurnitureDef.material`, 2026-12-01): 23 (planter_bed_small, now concrete) no longer rises.
 *
 * Since a sleeping piece that loses a part wakes what lay on that part, and a piece born inside another is put apart alone (2026-12-01): 18 no longer rises and
 * 22 no longer leaves something floating.
 *
 * Since a fragment is lifted only onto a piece it was already in, not onto one it came to sideways (2026-12-01): 2 no longer rises.
 *
 * Since what a piece of furniture lets go when it loses a foot leaves out the floor's springs (2026-12-01, measured on all 200): 47, 56, 79, 102, 129 and 130 no
 * longer leave something floating, 83, 160 and 176 no longer rise, 190 settles and 192 neither floats nor rises. Of the 200, 18 cases not in this list fail (rises of
 * 0.3 to 0.7 m, and 158, the sauna, 5.8 m); they were not measured since 2026-11-29 and are not entered here.
 *
 * Since the floating check counts the debris lying in the scene as something to rest on (2026-12-01, measured on all 200): 156 (sofa_xl) and 158 (sauna) no longer
 * float (both still rise; the sauna's debris also keeps moving, a kind not entered here), 69 and 78 no longer rise. Nothing of the 200 floats now. 18 cases not in
 * this list fail, all rises of 0.30 to 0.75 m of small debris but 188 (unsettled); none is a desk, a hamper or a water tank (90, a fruit tree, is its crown,
 * a part of it in this run since the room lays the crown: 0.34 m).
 *
 * Since a fragment is lifted onto awake debris only where it is over that piece's face, a sliver meets the side of a chip higher than it as a wall and a wedged chip
 * stays held (2026-12-01, measured on all 200 on main 950fc0c, 30 failing before and 16 after, none new): 37, 41, 62, 68, 70, 109, 124, 145, 146, 153, 170, 171, 182
 * and 184 keep the invariants (`MENDED`; 69 and 78 already did on 950fc0c). 156 and 158 were measured as they fail on 950fc0c, before the change: 156 rises (a scrap of
 * 21 cm, 0.68 m) and 158 no longer rises but its debris still moves. 10 (the gas cylinder) stopped rising once the catalogue said its body is steel, not
 * the moulded plastic of the default (docs/checklist-ajustes.md §0 grupo E).
 *
 * Since the rise guard follows a point of the piece's body, not its box centre (which jumps when a part comes off: a table that loses its legs, 0.34 m to 0.65 m with nothing
 * moved), 51 (dining_table_small) keeps the invariants (`MENDED`). Of the 200, 55 (sauna: a strip 1 m long set 0.33 m up on the roof's edge), 90, 158 (the sauna), 188 and 197
 * fail `unsettled`/`rise` as measured on 2026-12-05; 55 and 158 only with the sauna this branch draws, the others also on main.
 *
 * Since a fragment on a ledge keeps the surface it came from (55), the rolling radius covers wheel-like compounds (188), a piece resting on a steep top by one corner is
 * not held by it (90, 197) and a pair born pinned goes to the engine (158) (2026-12-05, measured on all 200): nothing of the 200 fails; 55, 90, 158, 188 and 197 are `MENDED`.
 */
export const KNOWN: Readonly<Record<string, string>> = {}

/**
 * Cases of the default seed that failed when `KNOWN` was written and keep the invariants since (see above): `property-break.test.ts` runs each again, alone, so the
 * defect that made it fail cannot come back unseen (the suite itself runs only the first 24).
 */
export const MENDED: readonly number[] = [10, 37, 41, 51, 55, 62, 68, 70, 90, 109, 124, 145, 146, 153, 158, 170, 171, 182, 184, 188, 197]
