import type * as THREE_NS from 'three'
import { SMOKE_COLOR_OF_CAUSE, SmokeCause, SustainedFires } from '@adatechnology/game-contracts'
import type { EffectPose, EffectSink, HostEvent, SustainedSource } from '@adatechnology/game-contracts'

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

export type WickFireOptions = {
  readonly effects: () => EffectSink | undefined
  /** The fire on the rag of a weapon lit by hand (`ExplosiveDef.ignition`: its width and soot); undefined for one that is not. */
  readonly flameOf: (weapon: string) => { readonly flame: number; readonly smoke: number } | undefined
}

/**
 * The flame of a burning rag (a molotov's): the SDK's lasting fire (`volumetric_fire`, the one every burning part gives off), as wide as the rag's tip and smoking as cloth
 * burns, both from the explosive's data (`ExplosiveDef.ignition`).
 */
export function createWickFire(THREE: typeof THREE_NS, options: WickFireOptions): WickFire {
  const fires = new SustainedFires(options.effects)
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
  const source: { -readonly [K in keyof SustainedSource]: SustainedSource[K] } = { key: 'wick', kind: 'fire' as const, pos: pose.point, size: 0, intensity: 1, smokeCause: SmokeCause.FIRE, smokeColor: SMOKE_COLOR_OF_CAUSE[SmokeCause.FIRE], ownSmoke: 0, track }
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
      const flame = options.flameOf(event.weapon)
      if (event.phase === 'start' && flame !== undefined) {
        source.size = flame.flame
        source.ownSmoke = flame.smoke
        burning = true
      } else if (event.phase !== 'light') out()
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
