import type * as THREE_NS from 'three'
import { SMOKE_COLOR_OF_CAUSE, SmokeCause, SustainedFires } from '@adatechnology/game-contracts'
import type { EffectPose, EffectSink, HostEvent } from '@adatechnology/game-contracts'

/**
 * The flame of a burning rag (a molotov's): the SDK's lasting fire (`volumetric_fire`, the one every burning part gives off), as wide as the rag's tip and smoking as cloth
 * burns. The team's molotov drew it 3 cm across with flames of 8 to 14 cm (W798-818, `wick`): the fire's size is the rag's.
 */
export const WICK_FIRE = {
  /** Across, metres: the tip of the rag that burns. */
  size: 0.06,
  /** Puffs of soot a second the flame gives off itself, grey as burning cloth's (`fabric`'s smoke in game-destruction). */
  ownSmoke: 0.6,
} as const

export type WickFire = {
  /** A cook event of the tool in the hands: the rag catches at `start`, and goes out as the tool leaves the hand (`throw`, `burst`) or is let go unlit (`out`). */
  handle(event: HostEvent): void
  /** Keeps the fire on the rag of `model` (its `wick` mark) while it burns; nothing without one. Called once a frame, after the tool is placed. */
  update(model: THREE_NS.Object3D | null): void
  /** Puts it out (the tool leaves the hands). */
  out(): void
  /** Whether the rag in the hand burns now. */
  readonly burning: boolean
}

export function createWickFire(THREE: typeof THREE_NS, effects: () => EffectSink | undefined): WickFire {
  const fires = new SustainedFires(effects)
  const at = new THREE.Vector3()
  const pose: { point: [number, number, number] } = { point: [0, 0, 0] }
  let wick: THREE_NS.Object3D | null = null
  let burning = false
  const track = (): EffectPose | null => {
    if (!burning || !wick) return null
    wick.getWorldPosition(at)
    pose.point[0] = at.x
    pose.point[1] = at.y
    pose.point[2] = at.z
    return pose
  }
  const source = { key: 'wick', kind: 'fire' as const, pos: pose.point, size: WICK_FIRE.size, intensity: 1, smokeCause: SmokeCause.FIRE, smokeColor: SMOKE_COLOR_OF_CAUSE[SmokeCause.FIRE], ownSmoke: WICK_FIRE.ownSmoke, track }
  const out = (): void => {
    burning = false
    fires.clear()
  }
  return {
    get burning() {
      return burning
    },
    handle(event) {
      if (event.type !== 'cook') return
      if (event.phase === 'start') burning = true
      else if (event.phase !== 'light') out()
    },
    update(model) {
      wick = model?.getObjectByName('wick') ?? null
      fires.begin()
      if (burning && wick && track()) fires.burn(source)
      fires.settle()
    },
    out,
  }
}
