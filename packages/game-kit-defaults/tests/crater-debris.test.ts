// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'

import { TERRAIN_PROFILES } from '@adatechnology/game-terrain'
import type { TerrainBlowResult, TerrainDebris } from '@adatechnology/game-terrain'
import { TERRAIN_PIECE_SHAPE } from '@adatechnology/game-terrain-three'
import { EXPLOSIONS, GROUND_PIECE_MAX_SIDE, hexToRgb } from '@adatechnology/game-vfx'
import type { Chunk, GroundDebris, RockMark } from '@adatechnology/game-vfx'

import { terrainDebrisAt } from '../src/world/effects'
import { makeWorld } from './world-helpers'

/**
 * The owner's blast on the ground (2026-12-02): the crater opened and big flat grey plates lay over it, hiding it, in no colour of the ground. A class guard: every ground
 * of the catalogue (water aside) under each kind of charge the room sets off on it, as the room does (the world's blast digs the terrain, the effects throw their pieces), and
 * after everything settles:
 *  - no piece of the ground is bigger than a clod (`GROUND_PIECE_MAX_SIDE`), or than a whole unit of a floor of units (a paver, a cobble);
 *  - every piece of the ground is in the colour of a layer the blast tore (in the shades the terrain draws its own pieces), and the casing of a bottle or a car in its own;
 *  - the rocks the effects lay on the crater's rim (marks) are pieces of the ground too: as small, in its colours, and counted in the cover;
 *  - the settled pieces cover at most `MAX_COVER` of the hole (the terrain's bowl, or the effects' crater mark where that is wider).
 */
const MAX_COVER = 0.05
const SETTLE_FRAMES = 300
const CELL = 0.02
const TONE: readonly [number, number] = [0.85 - 1e-6, 1.15 + 1e-6]

type Charge = { readonly id: string; readonly name: string; readonly energy: number; readonly tnt: number; readonly radius: number; readonly height: number; readonly direction?: readonly [number, number, number] }
/** As the arsenal sets them off (`game-weapons` explosives): a hand grenade, a launcher's grenade (the owner's blast) and a missile at the ground, a gas bottle on it, a car's tank under the body. */
const CHARGES: readonly Charge[] = [
  { id: 'm67', name: 'grenade', energy: 200000, tnt: 0.24, radius: 15, height: 0.05, direction: [0.6, -0.8, 0] },
  { id: 'm79_40mm', name: 'launcher grenade', energy: 102400, tnt: 0.045, radius: 12, height: 0.045, direction: [0.7, -0.7, 0] },
  { id: 'propane_p13', name: 'gas bottle', energy: 200000, tnt: 1.5, radius: 14, height: 0.2 },
  { id: 'car_fuel_tank', name: 'car', energy: 200000, tnt: 0.5, radius: 14, height: 0.6 },
  { id: 'at4_84mm', name: 'missile', energy: 200000, tnt: 0.7, radius: 16, height: 0.05, direction: [0.6, -0.8, 0] },
]
const GROUNDS = TERRAIN_PROFILES.filter((profile) => !profile.water)
/** Each blast's own stream (`ExplosionOptions.seed`): where its pieces go is drawn, so one draw proves little. */
const SEEDS = [1, 2, 3, 4, 5, 6]

/** Whether `color` is one of `layers` in a shade the terrain draws (each channel the same multiple of it). */
const isShadeOf = (color: readonly number[], layers: GroundDebris['colors']): boolean =>
  layers.some((layer) => {
    const ratios = layer.map((channel, index) => (channel > 1e-6 ? color[index]! / channel : undefined)).filter((ratio): ratio is number => ratio !== undefined)
    return ratios.length > 0 && ratios.every((ratio) => ratio >= TONE[0] && ratio <= TONE[1] && Math.abs(ratio - ratios[0]!) < 1e-6)
  })

/** A box the effects draw turned by Euler XYZ: a chunk, or a rock on the rim. */
type Box = Pick<Chunk, 'x' | 'y' | 'z' | 'sx' | 'sy' | 'sz' | 'rx' | 'ry' | 'rz'>

/** The world direction of each local axis of a box turned by Euler XYZ (as the effects draw a chunk). */
const axesOf = (chunk: Box): number[][] => {
  const cx = Math.cos(chunk.rx), sx = Math.sin(chunk.rx), cy = Math.cos(chunk.ry), sy = Math.sin(chunk.ry), cz = Math.cos(chunk.rz), sz = Math.sin(chunk.rz)
  return [
    [cy * cz, sx * sy * cz + cx * sz, sx * sz - cx * sy * cz],
    [-cy * sz, cx * cz - sx * sy * sz, cx * sy * sz + sx * cz],
    [sy, -sx * cy, cx * cy],
  ]
}

/** Whether the upright line through (x, z) passes through the turned box of a chunk: the point is under it, seen from above. */
const chunkCovers = (chunk: Box, axes: number[][], x: number, z: number): boolean => {
  const half = [chunk.sx / 2, chunk.sy / 2, chunk.sz / 2]
  let low = -Infinity
  let high = Infinity
  for (let axis = 0; axis < 3; axis++) {
    const [ax, ay, az] = axes[axis]!
    const at = (x - chunk.x) * ax! + -chunk.y * ay! + (z - chunk.z) * az!
    if (Math.abs(ay!) < 1e-9) {
      if (Math.abs(at) > half[axis]!) return false
      continue
    }
    const a = (-half[axis]! - at) / ay!
    const b = (half[axis]! - at) / ay!
    low = Math.max(low, Math.min(a, b))
    high = Math.min(high, Math.max(a, b))
  }
  return low <= high
}

/** Half the widest side a terrain piece is drawn with, seen from above. */
const pieceReach = (piece: TerrainDebris): number => piece.radius * Math.max(TERRAIN_PIECE_SHAPE[piece.kind][0], TERRAIN_PIECE_SHAPE[piece.kind][2])
const pieceSide = (piece: TerrainDebris): number => 2 * piece.radius * Math.max(...TERRAIN_PIECE_SHAPE[piece.kind])

describe('a blast on the ground leaves its hole open (every ground x every charge)', () => {
  it('small pieces of the torn layers, around the hole and on its rim, covering little of it', async () => {
    const world = await makeWorld({ bounds: [-12, -12, 12, 12], blastPacing: false })
    const terrain = world.ground.terrain
    const failures: string[] = []
    let blasts = 0
    for (const charge of CHARGES) {
      const def = EXPLOSIONS[charge.id]!
      const casing = def.chunks.casing ? def.chunks.colors.map(hexToRgb) : []
      for (const profile of GROUNDS) for (const seed of SEEDS) {
        // 70 to 100 s of blasts on CI in one test: a turn for vitest's replies between them, or its 60 s timer fails the run (`yield-between-tests.ts` does it only between tests)
        await new Promise<void>((resolve) => setTimeout(resolve, 0))
        world.reset()
        terrain.setLayout({ surface: profile.id })
        const label = `${charge.name} (${charge.id}) on ${profile.id} seed ${seed}`
        const torn = terrainDebrisAt(terrain, 0, 0)
        if (!torn) {
          failures.push(`${label}: the ground says nothing of what it throws`)
          continue
        }
        let bowl: TerrainBlowResult | undefined
        const off = world.ground.on('blow', (result) => {
          if (!bowl || result.radius > bowl.radius) bowl = result
        })
        const y = terrain.heightAt(0, 0) + charge.height
        world.destruction.world.explode([0, y, 0], charge.energy, charge.radius, 'player', { charge: { tnt: charge.tnt } })
        // the room's pacer flashes before the world digs, a blast with no pacer digs first: what the ground throws is read in either order
        const tornBelow = terrainDebrisAt(terrain, 0, 0)?.colors ?? []
        world.effects.world.explosion(charge.id, [0, y, 0], { seed, ...(charge.direction ? { direction: charge.direction } : {}) })
        for (let frame = 0; frame < SETTLE_FRAMES; frame++) world.frame.scheduler.frame(1 / 60, { render: false, exact: true })
        off()
        blasts++
        const isLoose = terrain.material(profile.strata[0]!.material).reposeDegrees !== undefined
        const hole = Math.max(bowl?.radius ?? 0, isLoose ? (def.mark.crater ?? 0) : 0)
        // every piece is judged, settled or not: one still rolling is seen too, and one that never settles is a failure of its own
        const chunks = world.effects.world.pools().chunks.items
        const moving = chunks.filter((chunk) => !chunk.rest).length
        if (moving > 0) failures.push(`${label}: ${moving} pieces still moving ${SETTLE_FRAMES} frames after the blast`)
        const pieces = terrain.debris().filter((piece) => piece.atRest)
        const units = new Set(profile.strata.map((stratum) => stratum.material))

        for (const chunk of chunks) {
          if (isShadeOf(chunk.color, casing)) continue
          if (!isShadeOf(chunk.color, [...torn.colors, ...tornBelow])) failures.push(`${label}: a piece in [${chunk.color.map((c) => c.toFixed(3))}], no colour of the torn layers`)
          const side = Math.max(chunk.sx, chunk.sy, chunk.sz)
          if (side > GROUND_PIECE_MAX_SIDE + 1e-9) failures.push(`${label}: a piece of the ground ${side.toFixed(2)} m across`)
        }
        const rocks = world.effects.world.pools().marks.entries.filter((mark): mark is RockMark => mark.kind === 'rock')
        for (const rock of rocks) {
          if (!rock.rgb || !isShadeOf(rock.rgb, [...torn.colors, ...tornBelow])) failures.push(`${label}: a rim rock in #${rock.color.toString(16)}, no colour of the torn layers`)
          const side = Math.max(...rock.scale)
          if (side > GROUND_PIECE_MAX_SIDE + 1e-9) failures.push(`${label}: a rim rock ${side.toFixed(2)} m across`)
        }
        for (const piece of pieces) {
          if (!units.has(piece.material)) failures.push(`${label}: a terrain piece of ${piece.material}, no layer of the ground`)
          const unit = terrain.material(piece.material).units?.length ?? 0
          if (pieceSide(piece) > Math.max(GROUND_PIECE_MAX_SIDE, unit) + 1e-9) failures.push(`${label}: a terrain piece ${pieceSide(piece).toFixed(2)} m across`)
        }

        if (hole <= 0) continue
        const near = chunks.filter((chunk) => Math.hypot(chunk.x, chunk.z) < hole + Math.max(chunk.sx, chunk.sy, chunk.sz)).map((chunk): { chunk: Box; axes: number[][] } => ({ chunk, axes: axesOf(chunk) }))
        // a rim rock is a box like a chunk: its footprint from above
        const nearRocks = rocks
          .filter((rock) => Math.hypot(rock.x, rock.z) < hole + Math.max(...rock.scale))
          .map((rock) => {
            const chunk: Box = { x: rock.x, y: rock.y, z: rock.z, sx: rock.scale[0], sy: rock.scale[1], sz: rock.scale[2], rx: rock.rotation[0], ry: rock.rotation[1], rz: rock.rotation[2] }
            return { chunk, axes: axesOf(chunk) }
          })
        near.push(...nearRocks)
        const nearPieces = pieces.filter((piece) => Math.hypot(piece.position[0], piece.position[2]) < hole + pieceReach(piece))
        let cells = 0
        let covered = 0
        for (let x = -hole; x <= hole; x += CELL) {
          for (let z = -hole; z <= hole; z += CELL) {
            if (Math.hypot(x, z) > hole) continue
            cells++
            if (near.some(({ chunk, axes }) => chunkCovers(chunk, axes, x, z)) || nearPieces.some((piece) => Math.hypot(x - piece.position[0], z - piece.position[2]) < pieceReach(piece))) covered++
          }
        }
        const share = covered / cells
        if (share > MAX_COVER) failures.push(`${label}: the settled pieces cover ${(share * 100).toFixed(1)} % of the hole (r ${hole.toFixed(2)} m)`)
      }
    }
    expect(blasts).toBe(CHARGES.length * GROUNDS.length * SEEDS.length)
    expect(failures).toEqual([])
  }, 900000)
})
