/**
 * What a body does with a piece of furniture of the plans that has no household object of its own (CLAUDE.md §18: every action has a body animation): where it sits or
 * lies (`ItemSeat`, played by the host's seating), in the piece's own frame (x across its width, z across its depth, front at +z, y up from the floor). A type the house
 * turns into a household object (`TYPE_MAP` of game-floorplan-interactables) has the actions of that object; a type with nothing a body does with it in the real world
 * besides pushing it or picking it up says why in `PLAN_FURNITURE_WITHOUT_USE`, a list that only shrinks.
 */
import type { ItemSeat } from '@adatechnology/game-contracts'
import { saunaLayout } from '@adatechnology/game-props3d'

/** The size of the piece, metres. */
export type PieceSize = { readonly w: number; readonly d: number; readonly h: number }

/** The pelvis of a body lying on its back sits this far from the head end of what it lies on (an adult of 1.75 m, as the household beds), metres. */
const PELVIS_FROM_HEAD = 0.95
/** The seat of a garden swing over the ground, metres. */
const SWING_SEAT = 0.45
/** How far in front of the sauna's door the body walks in and out, metres. */
const SAUNA_DOORSTEP = 0.5
/** How deep a body sits in a soaking tub: the bottom of the tub over the floor, metres. */
const TUB_FLOOR = 0.12

export const PLAN_FURNITURE_SEATS: Readonly<Record<string, (size: PieceSize) => ItemSeat[]>> = {
  sun_lounger: ({ w, d, h }) => [{ id: 'lie', pose: 'lie', pos: [0, h, -d / 2 + PELVIS_FROM_HEAD], ry: 0, eye: 0.2, exit: [w / 2 + 0.5, 0, 0] }],
  swing: ({ d }) => [{ id: 'seat', pose: 'sit', pos: [0, SWING_SEAT, 0], ry: 0, exit: [0, 0, d / 2 + 0.6] }],
  soaking_tub: ({ d }) => [{ id: 'seat', pose: 'sit', pos: [0, TUB_FLOOR, -d / 6], ry: 0, exit: [0, 0, d / 2 + 0.5] }],
  // the bench is the sauna's lower one and the way in and out is its doorway: the body never crosses the front wall (props3d draws both, `saunaLayout`)
  sauna: ({ w, d }) => {
    const { doorwayX, benchTop, benchZ } = saunaLayout(w, d)
    return [{ id: 'bench', pose: 'sit', pos: [0, benchTop, benchZ], ry: 0, entry: [doorwayX, 0, d / 2 + SAUNA_DOORSTEP], exit: [doorwayX, 0, d / 2 + SAUNA_DOORSTEP] }]
  },
}

/** The seats of a plan type in its own frame, none when a body does not sit or lie on it. */
export const planFurnitureSeats = (type: string, size: PieceSize): ItemSeat[] => PLAN_FURNITURE_SEATS[type]?.(size) ?? []

/** What a hand opens on a plan piece (the drawer of a desk, the lid of a hamper): the house offers it as a target and the body pulls it (`HOUSE_GESTURES`). */
export type PlanHandPart = 'drawer' | 'lid' | 'door'

/** The plan types whose drawer or lid the house offers to the hand (`buildItem` of the house: `furnitureItem` for a drawer, `lidsInteractive` for a lid). */
export const PLAN_FURNITURE_HAND_PARTS: Readonly<Record<string, PlanHandPart>> = {
  desk: 'drawer',
  office_desk: 'drawer',
  office_desk_large: 'drawer',
  vanity_table: 'drawer',
  hamper: 'lid',
  water_tank: 'lid',
  sauna: 'door',
}

/**
 * Plan types a body does nothing with but push, pick up or break (with why), or whose use is another thread's (a car, a bookcase). Debt that only shrinks: a type that
 * gets a use leaves the list.
 */
export const PLAN_FURNITURE_WITHOUT_USE: Readonly<Record<string, string>> = {
  coffee_table: 'a table: things are put on it and it is pushed',
  coffee_table_round: 'a table: things are put on it and it is pushed',
  dining_table: 'a table: things are put on it and it is pushed',
  dining_table_small: 'a table: things are put on it and it is pushed',
  dining_table_round: 'a table: things are put on it and it is pushed',
  dining_table_large: 'a table: things are put on it and it is pushed',
  outdoor_table: 'a table: things are put on it and it is pushed',
  gourmet_table: 'a table: things are put on it and it is pushed',
  gourmet_table_small: 'a table: things are put on it and it is pushed',
  breakfast_bar: 'a counter: things are put on it',
  rug: 'lies on the floor: walked on and pushed',
  rug_small: 'lies on the floor: walked on and pushed',
  shelf_unit: 'a shelf: the bookcase spec',
  shelf_unit_small: 'a shelf: the bookcase spec',
  bookcase: 'the bookcase spec',
  laundry_shelf: 'a shelf: things are put on it',
  floor_mirror: 'looked into: no move of the body but standing in front of it',
  mirror: 'looked into: no move of the body but standing in front of it',
  picture_small: 'hangs on the wall: taken down by hand as any piece',
  picture_large: 'hangs on the wall: taken down by hand as any piece',
  crate: 'an open crate: things are put in it',
  car: 'the vehicles spec',
  car_small: 'the vehicles spec',
  motorcycle: 'riding is the vehicles spec',
  bicycle: 'riding is the vehicles spec',
  stairs: 'part of the plan: walked up and down',
  planter_bed: 'earth and plants: watered by pouring (the hand use pour)',
  planter_bed_small: 'earth and plants: watered by pouring (the hand use pour)',
  garden_bed: 'earth and plants: watered by pouring (the hand use pour)',
  tree_small: 'a tree: climbing has its own spec',
  tree_large: 'a tree: climbing has its own spec',
  palm_tree: 'a tree: climbing has its own spec',
  fruit_tree: 'its fruit is drawn in one piece: picking it has its own spec',
  shrub: 'a plant: cut with a blade, pushed through',
  outdoor_pot: 'a pot with a plant: watered by pouring',
  floor_plant: 'a pot with a plant: watered by pouring',
  table_plant: 'a pot with a plant: watered by pouring',
  hanging_plant: 'a pot with a plant: watered by pouring',
  outbuilding: 'a small building: entered through its door, as a house',
  pool: 'swimming has its own spec',
  pool_large: 'swimming has its own spec',
  pool_small: 'swimming has its own spec',
  pool_medium: 'swimming has its own spec',
  deck: 'a floor: walked on',
  pergola: 'a roof on posts: walked under',
  ac_condenser: 'runs with the unit inside: no control of its own',
  slide: 'sliding down has its own spec',
}
