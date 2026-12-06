import type { BuilderContext, Builder, PropItem, PropsApi } from '../types'

/**
 * A swimming pool as it is built: a concrete box dug into the ground (a 20 cm slab and 20 cm walls), lined with tile, a coping round the edge on the deck,
 * the water 12 cm under the coping and a stainless ladder hung on the front wall to get out by. Metres, in the pool's frame: the origin is the middle of the
 * water's footprint at the level of the ground, +z the front.
 */
export const POOL = {
  /** Water depth over the floor's tiles. */
  waterDepth: 1.4,
  /** From the top of the coping down to the water. */
  freeboard: 0.16,
  copingThickness: 0.04,
  /** How far the coping juts over the water. */
  copingLip: 0.03,
  /** How far the coping reaches onto the deck past the walls: it covers the edge of the cut in the ground (the terrain's lip, up to two of its 10 cm cells). */
  copingDeck: 0.25,
  wall: 0.2,
  tile: 0.02,
  slab: 0.2,
} as const

/** The ladder out of the pool, in the pool's frame: two rails over the coping into the water and treads between them. */
export interface PoolLadder {
  /** x of the middle between the rails. */
  readonly x: number
  readonly halfWidth: number
  /** z of the rails in the water (held off the wall) and of the posts set in the deck. */
  readonly railZ: number
  readonly postZ: number
  /** Height of the handrail's bend over the coping. */
  readonly top: number
  /** Height of the rails' feet against the wall. */
  readonly bottom: number
  /** Height of the top of each tread, lowest first. */
  readonly rungs: readonly number[]
  /** Depth (z) of a tread, from the rails toward the middle of the pool. */
  readonly treadDepth: number
  /** Where the climber stands on the floor at the foot of the ladder, and on the deck once out. */
  readonly foot: readonly [number, number, number]
  readonly exit: readonly [number, number, number]
}

export interface PoolLayout {
  readonly w: number
  readonly d: number
  /** Height of the water's surface, of the floor's tiles and of the bottom of the slab (the bottom of the cut). */
  readonly water: number
  readonly floor: number
  readonly bottom: number
  readonly copingTop: number
  /** The cut in the ground under the pool, in plan: the outside of its walls. */
  readonly pit: readonly [number, number, number, number]
  readonly ladder: PoolLadder
}

const TREAD_STEP = 0.28

/** Where every part of a pool of `w` by `d` metres of water goes. Pure. */
export function poolLayout(w: number, d: number): PoolLayout {
  const copingTop = POOL.copingThickness
  const water = copingTop - POOL.freeboard
  const floor = water - POOL.waterDepth
  const bottom = floor - POOL.tile - POOL.slab
  const outX = w / 2 + POOL.tile + POOL.wall
  const outZ = d / 2 + POOL.tile + POOL.wall
  // the treads go down from a step under the coping to a step above the floor: a tread every 28 cm
  const rungs: number[] = []
  for (let y = copingTop - TREAD_STEP - 0.04; y > floor + TREAD_STEP; y -= TREAD_STEP) rungs.unshift(Math.round(y * 1000) / 1000)
  const x = w / 2 - Math.min(0.9, w / 4)
  const railZ = d / 2 - 0.12
  const postZ = d / 2 + 0.14
  return {
    w,
    d,
    water,
    floor,
    bottom,
    copingTop,
    pit: [-outX, -outZ, outX, outZ],
    ladder: {
      x,
      halfWidth: 0.25,
      railZ,
      postZ,
      top: copingTop + 0.85,
      bottom: floor + 0.2,
      rungs,
      treadDepth: 0.08,
      foot: [x, floor, railZ - 0.5],
      exit: [x, copingTop, d / 2 + POOL.wall + POOL.copingDeck + 0.45],
    },
  }
}

const COPING = 0xe8e4da
const CONCRETE = 0x9a9890
const TILE_WALL = 0x7cc4dc
const STEEL = 0xc8ccd0

/** The coping round the edge: two long pieces the whole length and two short ones between them, jutting over the water and onto the deck. */
function drawCoping(K: ReturnType<BuilderContext['kit']>, layout: PoolLayout, color: number): void {
  const { w, d } = layout
  const inX = w / 2 - POOL.copingLip
  const inZ = d / 2 - POOL.copingLip
  const width = POOL.copingLip + POOL.tile + POOL.wall + POOL.copingDeck
  const t = POOL.copingThickness
  for (const s of [-1, 1]) K.box('plain', 0, 0, s * (inZ + width / 2), 2 * (inX + width), t, width, color)
  for (const s of [-1, 1]) K.box('plain', s * (inX + width / 2), 0, 0, width, t, 2 * inZ, color)
}

/** The concrete box (slab and walls) and its tile lining: closed all round, the lining 2 cm inside the concrete. */
function drawShell(K: ReturnType<BuilderContext['kit']>, layout: PoolLayout): void {
  const { w, d, floor, bottom } = layout
  const lined = { x: w / 2 + POOL.tile, z: d / 2 + POOL.tile }
  const out = { x: lined.x + POOL.wall, z: lined.z + POOL.wall }
  const slabTop = bottom + POOL.slab
  K.box('plain', 0, bottom, 0, 2 * out.x, POOL.slab, 2 * out.z, CONCRETE)
  for (const s of [-1, 1]) K.box('plain', 0, slabTop, s * (lined.z + POOL.wall / 2), 2 * out.x, -slabTop, POOL.wall, CONCRETE)
  for (const s of [-1, 1]) K.box('plain', s * (lined.x + POOL.wall / 2), slabTop, 0, POOL.wall, -slabTop, 2 * lined.z, CONCRETE)
  // the tiles: the floor's between the walls' linings, the walls' from the slab up to the coping
  K.box('plain', 0, slabTop, 0, w, floor - slabTop, d, TILE_WALL)
  for (const s of [-1, 1]) K.box('plain', 0, slabTop, s * (d / 2 + POOL.tile / 2), 2 * lined.x, -slabTop, POOL.tile, TILE_WALL)
  for (const s of [-1, 1]) K.box('plain', s * (w / 2 + POOL.tile / 2), slabTop, 0, POOL.tile, -slabTop, d, TILE_WALL)
}

/** The stainless ladder: each rail a post set in the deck, a handrail over the coping and a leg down the wall into the water to a bumper on the wall; treads between. */
function drawLadder(K: ReturnType<BuilderContext['kit']>, layout: PoolLayout): void {
  const { ladder, copingTop, d } = layout
  const bar = 0.04
  for (const s of [-1, 1]) {
    const x = ladder.x + s * ladder.halfWidth
    // the post stands in a socket through the coping (its foot 10 cm into the deck), the handrail runs over the edge and the leg goes down to its bumper
    K.box('metal', x, copingTop - 0.1, ladder.postZ, bar, ladder.top - copingTop + 0.1, bar, STEEL)
    K.box('metal', x, ladder.top - bar, (ladder.railZ + ladder.postZ) / 2, bar, bar, ladder.postZ - ladder.railZ - bar, STEEL)
    K.box('metal', x, ladder.bottom, ladder.railZ, bar, ladder.top - ladder.bottom, bar, STEEL)
    K.box('plain', x, ladder.bottom, (ladder.railZ + bar / 2 + d / 2) / 2, 0.05, 0.06, d / 2 - ladder.railZ - bar / 2, 0x2a2a2a)
    K.cyl('metal', x, copingTop, ladder.postZ, 0.04, 0.006, STEEL)
  }
  for (const y of ladder.rungs) K.box('metal', ladder.x, y - 0.02, ladder.railZ + bar / 2 - ladder.treadDepth / 2, 2 * ladder.halfWidth - bar, 0.02, ladder.treadDepth, STEEL)
}

/** The pool as the team's Visor de casas 3D draws it (a flat slab on the floor): only for its scene's golden (`PropItem.visorScene`). */
function drawVisorPool(K: ReturnType<BuilderContext['kit']>, M: PropItem, a: PropsApi, cover: BuilderContext['cover']): void {
  const { w, d } = K.dim('pool')
  const t = 0.32
  const bo = K.color('exterior_floor', COPING)
  K.box('plain', 0, 0, -d / 2 - t / 2, w + 2 * t, 0.1, t, bo); K.box('plain', 0, 0, d / 2 + t / 2, w + 2 * t, 0.1, t, bo)
  for (const s of [-1, 1]) K.box('plain', s * (w / 2 + t / 2), 0, 0, t, 0.1, d, bo)
  cover(a, M, 'pool_tile', { w, d, y: 0.035, size: 1.0 })
  K.plane('water', 0, 0.075, 0, w, d, 0x8fd4ee, 0, -Math.PI / 2, 0)
  for (let i = 0; i < 3; i++) K.box('plain', w / 2 - 0.35, 0.035 + i * 0.01, d / 2 - 0.2 - i * 0.28, 0.7 - i * 0.05, 0.03, 0.26, 0xdfeef2)
  for (const s of [-1, 1]) { K.box('metal', -w / 4 + s * 0.2, 0, d / 2 + t * 0.6, 0.03, 0.85, 0.03, STEEL); K.box('metal', -w / 4 + s * 0.2, 0.85, d / 2 + t * 0.6 - 0.1, 0.03, 0.03, 0.22, STEEL); K.box('metal', -w / 4 + s * 0.2, 0.0, d / 2 - 0.25, 0.03, 0.88, 0.03, STEEL) }
  for (let i = 0; i < 3; i++) K.box('metal', -w / 4, 0.02, d / 2 - 0.08 - i * 0.07, 0.4, 0.015, 0.05, STEEL)
}

/** The builder of `pool`: the dug pool of `poolLayout` (the ground it sits in is cut by whoever lays it: `poolFixtures`). */
export function poolBuilder({ kit, cover }: Pick<BuilderContext, 'kit' | 'cover'>): Builder {
  return (M, a) => {
    const K = kit(M, a)
    if (M.visorScene) return drawVisorPool(K, M, a, cover)
    const { w, d } = K.dim('pool')
    const layout = poolLayout(w, d)
    drawShell(K, layout)
    drawCoping(K, layout, K.color('exterior_floor', COPING))
    cover(a, M, 'pool_tile', { w, d, y: layout.floor + 0.002, size: 1.0 })
    K.plane('water', 0, layout.water, 0, w, d, 0x8fd4ee, 0, -Math.PI / 2, 0)
    drawLadder(K, layout)
  }
}
