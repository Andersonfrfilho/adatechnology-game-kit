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
 * Since debris still on its first way through the air holds nothing that comes across it (`pileUnder`, 2026-12-01; found on case 13, a wardrobe, once MDF and
 * plywood give by their frame: a chip stood on each scrap it flew over, 30 cm up): 2 no longer rises. Only the 24 cases the suite runs were measured again.
 */
export const KNOWN: Readonly<Record<string, string>> = {
  10: 'rise · gas_cylinder',
  18: 'rise · kitchen_cabinet',
  22: 'floating · pool_small',
  23: 'rise · planter_bed_small',
  33: 'rise · queen_bed',
  34: 'rise · wardrobe',
  41: 'rise · console_table',
  47: 'floating · pool_medium',
  53: 'rise · bbq_simple',
  56: 'floating · stove_4burner',
  68: 'rise · shower',
  69: 'rise · garden_bed',
  78: 'rise · planter_bed',
  79: 'floating · outdoor_pot',
  83: 'rise · blinds',
  102: 'floating · floor_plant',
  124: 'rise · tool_shelf',
  129: 'floating · single_bed',
  130: 'floating · water_tank',
  146: 'rise · outbuilding',
  156: 'floating · sofa_xl',
  158: 'floating+rise · sauna',
  160: 'rise · outbuilding',
  161: 'rise · trash_bin',
  170: 'rise · kitchen_cabinet_small',
  176: 'rise · car',
  184: 'rise · tv_unit_large',
  190: 'unsettled · pool_medium',
  192: 'floating+rise · sofa_l',
}
