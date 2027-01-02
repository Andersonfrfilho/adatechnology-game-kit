import type * as THREE_NS from 'three'

import { markKitOrigin } from '@adatechnology/game-contracts'
import type { CartridgeDims } from '@adatechnology/game-weapons'

import { buildRound } from './cartridge'
import { chamberAngleOf } from './cylinder-turn'
import type { CylinderWay } from './cylinder-turn'
import type { CartridgeShape } from './cartridge'
import type { ModelKit } from './kit'

/** The loader's body behind the rims and the knob behind that, metres. */
const BODY = { long: 0.013, over: 0.0022, lip: 0.0015 } as const
const KNOB = { long: 0.015, radius: 0.0085 } as const

export interface SpeedLoader {
  readonly group: THREE_NS.Group
  /** The rounds in it, by chamber: hidden once they are in the cylinder. */
  readonly rounds: readonly THREE_NS.Object3D[]
  /** Its outside: the radius of the body, how far it goes behind the rims, how far the rounds stand ahead of them. */
  readonly radius: number
  readonly behind: number
  readonly ahead: number
}

/** A speed loader with its rounds: along x, the rims at the origin, the bullets ahead, the first round over the axis as the first chamber of the cylinder is. */
export const buildSpeedLoader = (kit: ModelKit, spec: { readonly chambers: number; /** How far the chambers are from the axis, metres. */ readonly ring: number; /** The way the cylinder it fills turns. */ readonly way: CylinderWay; readonly dims: CartridgeDims; readonly shape: CartridgeShape }): SpeedLoader => {
  const { M, cylinderX } = kit
  const { chambers, ring, way, dims, shape } = spec
  const group = markKitOrigin(kit.group(), { owner: 'game-weapons-three', kind: 'ammunition', id: 'speed_loader' })
  const radius = ring + dims.caseDiameter / 2000 + BODY.over
  cylinderX(group, radius, BODY.long, M.dark, -BODY.long / 2 - 0.0004, 0, 0, 28)
  cylinderX(group, radius - BODY.lip, 0.003, M.metal, -BODY.long - 0.0019, 0, 0, 28)
  cylinderX(group, KNOB.radius, KNOB.long, M.metal, -BODY.long - 0.0034 - KNOB.long / 2, 0, 0, 20)
  const rounds = Array.from({ length: chambers }, (_, index) => {
    const angle = chamberAngleOf(chambers, index, way)
    const round = buildRound(kit, dims, shape).group
    round.position.set(0, Math.cos(angle) * ring, Math.sin(angle) * ring)
    group.add(round)
    return round
  })
  return { group, rounds, radius, behind: BODY.long + KNOB.long + 0.0034, ahead: dims.overallLength / 1000 }
}
