import { createDestruction } from '@adatechnology/game-destruction'
import type { PartSpec } from '@adatechnology/game-contracts'
import { engine } from '@adatechnology/game-floorplan'
import { describe, expect, it } from 'vitest'

import { houseOf, planOf, THREE } from './helpers/houses'

/** A piece of a roof's covering: a patch of tiles cut from a slope (`roof[_annex]_{a|b}_{bay}_{row}`, its tiles on another plane `_p<k>`) or a plane of a cover the plan has no panes for (an outbuilding's). */
const COVERING = /^(roof(_.+)?_[ab]_\d+_\d+(_p\d+)?|cover_plane:\d+)$/
/** The frame under a roof's covering: the structure's rafters, ridge and trusses and the timber the construction stages lay (rafters, purlins, hips, battens). */
const FRAME = /^(rafter|ridge|truss|roof_timber:|roof_batten:)/
/**
 * How far towards each corner of a plane's outline the shots land, as a share of the way from its middle. Close to the edges on purpose: a rafter and the
 * frame's timber run under the seams between bays, and the box round a sloping one stood out of the tiles there.
 */
const REACH = [0, 0.5, 0.97]

/**
 * Debt (only shrinks): shots, of both seeds, that still meet the structure's frame before the tiles. The structure frames one gable over the whole storey at its
 * own axis and pitch (`addRafters`, `ridge`, `addRidgePosts` in game-floorplan-structure), and the house draws its covers per room, hipped or gabled, at their own
 * pitch (`roofRects`): where the two differ (a hip end, a lower pitch, a cover over only part of the storey) a rafter or the ridge of the structure, which the house
 * does not draw, stands over the drawn tiles. The cure is the structure framing the roof the house draws (its hips, jack rafters and posts), not moving its
 * members one by one under the tiles: that leaves them resting on what they no longer touch. A house not listed owes nothing.
 */
const FRAME_OVER_TILES: Readonly<Record<string, number>> = {
  budget_semi_detached: 40, high_end_contemporary: 10468, mansion: 1582, mid_modern_single_storey: 204, mid_modern_townhouse: 116, single_storey_a: 224,
  townhouse: 92, market: 1692, pharmacy: 322, supermarket: 1468, drugstore: 284, gun_shop: 228, police_station: 720, emergency_room: 748, school: 2044,
  gas_station: 112, church: 1248, metalworks: 5872, farm: 128,
}
/**
 * The same debt seen from inside, a shot up through a hole in the ceiling (only shrinks): the structure's rafters, ridge and posts stand in the attic where the house
 * draws no timber, and a round that went through the slab's hole stops on them, short of the tiles.
 */
const FRAME_UNDER_TILES: Readonly<Record<string, number>> = {
  budget_semi_detached: 1128, farm: 1725, high_end_contemporary: 1945, mansion: 1532, mid_modern_single_storey: 1670, mid_modern_townhouse: 1990, single_storey_a: 1543,
  townhouse: 1434,
}
// mid_modern_townhouse 1986 -> 1990 (owner approved): with every door at least 0.8 m the attic's water pipe changed its way and no longer stood under rafter_b_7 and
// rafter_b_8 (x 7.48, z 7.84 to 9.00), where it stopped 4 shots; the structure's frame and the tiles are the same. The cure is the structure framing the roof the house draws.
/** How far under a patch's tiles a shot from inside starts (metres: under the ceiling of a storey), and how many drawn things it may pass on its way up. */
const BELOW_FROM = 3
const BELOW_HITS = 24
/** A slab a storey's ceiling is (the hole the shot from inside goes through). */
const CEILING = /^slab_/
/** The parts of the structure's frame the debt is about; every other piece of the frame (the timber the house draws) is under the tiles everywhere. */
const STRUCTURE_FRAME = /^(rafter|ridge)/

// a tower (5 floors and up) is the same storey again: left out for the time it takes
const roofTemplates = (): string[] => {
  planOf('single_storey_a', 1)
  return (engine.listTemplates() as unknown as readonly { id: string; floorRange?: readonly number[] }[]).filter((t) => (t.floorRange?.[0] ?? 1) < 5).map((t) => t.id)
}

/** Points of the top face of a covering's slab in the house's space: its middle, and the way to each corner and to the middle of each side. */
const shotsAt = (part: PartSpec): THREE.Vector3[] => {
  if (part.shape.kind !== 'prism') return []
  const { outline, height } = part.shape
  const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(...(part.rotation ?? [0, 0, 0]), 'XYZ'))
  const centre = new THREE.Vector3(...part.position)
  const marks = outline.flatMap((corner, k) => {
    const next = outline[(k + 1) % outline.length]!
    return [corner, [(corner[0] + next[0]) / 2, (corner[1] + next[1]) / 2] as const]
  })
  return marks.flatMap(([x, z]) => REACH.map((share) => new THREE.Vector3(x * share, height / 2, z * share).applyQuaternion(turn).add(centre)))
}

describe('a shot from straight above, or from inside through a hole in the ceiling, meets the tiles of a roof before the structure\'s frame (every house of the catalogue and its outbuilding, a gable and a hipped seed)', () => {
  for (const template of roofTemplates()) {
    it(template, () => {
      const missed: string[] = []
      const under: string[] = []
      let shots = 0
      for (const seed of [1, 2]) {
        const world = createDestruction({ seed: 3 })
        const { house } = houseOf(planOf(template, seed), { destruction: world }, { quality: 'game', terrain: false, constructionStages: true })
        house.destruction.activate()
        const coverings = house.destruction.spec!.parts.filter((part) => COVERING.test(part.id))
        for (const part of coverings) {
          for (const at of shotsAt(part)) {
            shots++
            const hit = world.raycast([at.x, at.y + 30, at.z], [0, -1, 0], 60, { body: true })
            // (what else is drawn over the tiles there, a cap, a gutter or another cover's tiles, is met first rightly)
            if (!hit || !FRAME.test(hit.part)) continue
            missed.push(`seed ${seed} over ${part.id} at (${at.x.toFixed(2)}, ${at.y.toFixed(2)}, ${at.z.toFixed(2)}): ${hit ? `${hit.part} at ${hit.point[1].toFixed(2)}` : 'nothing'}`)
          }
          // from inside, through a hole in the ceiling: what is under the slab and the slab itself are let through (the hole); the first thing past it is what
          // the shot meets in the attic, and that may be the tiles or the timber the house draws there, never the structure's frame, which nobody sees there
          for (const at of shotsAt(part)) {
            const passed: { object: string; part: string }[] = []
            let holed = false
            for (let k = 0; k < BELOW_HITS; k++) {
              const hit = world.raycast([at.x, at.y - BELOW_FROM, at.z], [0, 1, 0], BELOW_FROM + 0.5, { body: true, ignoreParts: passed })
              if (!hit) break
              if (holed) { if (STRUCTURE_FRAME.test(hit.part)) under.push(`seed ${seed} under ${part.id}: ${hit.part}`); break }
              if (CEILING.test(hit.part)) holed = true
              passed.push({ object: hit.object, part: hit.part })
            }
          }
        }
        house.dispose()
      }
      // a house with a pitched roof is shot all over it; a flat-roofed one (a slab) has no covering to shoot
      const owed = missed.filter((shot) => STRUCTURE_FRAME.test(shot.slice(shot.indexOf('): ') + 3)))
      expect(missed.filter((shot) => !owed.includes(shot)), `${missed.length} of ${shots} shots`).toEqual([])
      expect(owed.length, `${template}: ${owed.length} of ${shots} shots meet the structure's frame first (the debt only shrinks)`).toBeLessThanOrEqual(FRAME_OVER_TILES[template] ?? 0)
      expect(under.length, `${template}: ${under.length} of ${shots} shots from inside meet the structure's frame before the tiles (the debt only shrinks)`).toBeLessThanOrEqual(FRAME_UNDER_TILES[template] ?? 0)
    }, 600000)
  }
})
