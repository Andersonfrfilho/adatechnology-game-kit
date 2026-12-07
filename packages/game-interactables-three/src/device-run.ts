/**
 * What a running device does to its object's drawing and sound (`DeviceSpec.turns`, `DeviceSpec.hum`): the part it turns (a washing machine's drum) goes round its axis
 * while the device runs and is powered, speeding up and running down as a motor does, and its hum loops at the object, rising and fading the same way. A part the
 * destruction took away or let loose is left alone; the hum stops with the drawing.
 */
import type { AudioSink, LoopHandle } from '@adatechnology/game-contracts'
import type { ObjectControlsState, ObjectSpec, Vec3 } from '@adatechnology/game-interactables'

import type { ThreeLib, ThreeNS } from './types'

export interface DeviceRunOptions {
  readonly spec: ObjectSpec
  readonly root: ThreeNS.Object3D
  readonly partNode: (part: string) => ThreeNS.Object3D | undefined
  readonly audio: () => AudioSink | null | undefined
}

export interface DeviceRun {
  update(state: ObjectControlsState, dt: number): void
  dispose(): void
}

/** Seconds a motor takes to come up to speed or run down (the time constant of both): the drum and the hum follow it. */
export const SPIN_UP_SECONDS = 1.2
/** Below this share of its speed a stopped device is still: the drum stops turning and the hum is let go. */
const STILL = 0.002

/** A part some running device turns; more than one device may turn it (a washer's wash and its spin-dry turn the same drum): their speeds add. */
interface Turning {
  /** Radians a second of each device that turns it, when the device is up to speed. */
  readonly by: Map<string, number>
  readonly node: ThreeNS.Object3D
  /** The part's node as it was drawn: its parent then and its pose there. A part moved to another parent (let loose) is no longer turned. */
  readonly parent: ThreeNS.Object3D | null
  readonly rest: ThreeNS.Quaternion
  readonly axis: ThreeNS.Vector3
  angle: number
}

interface Humming {
  readonly device: string
  readonly sound: string
  handle: LoopHandle | null
}

const axisOf = (axis: Vec3 | undefined): Vec3 => axis ?? [0, 1, 0]

export function createDeviceRun(THREE: ThreeLib, options: DeviceRunOptions): DeviceRun {
  const { spec } = options
  const parts = new Map((spec.parts ?? []).map((part) => [part.id, part]))
  const turning = new Map<string, Turning>()
  for (const device of spec.devices ?? []) {
    const part = device.turns ? parts.get(device.turns.part) : undefined
    const node = part && part.motion.kind === 'spin' ? options.partNode(part.id) : undefined
    if (!device.turns || !part || !node) continue
    const [x, y, z] = axisOf(part.motion.axis)
    let t = turning.get(part.id)
    if (!t) turning.set(part.id, (t = { by: new Map(), node, parent: node.parent, rest: node.quaternion.clone(), axis: new THREE.Vector3(x, y, z).normalize(), angle: 0 }))
    t.by.set(device.id, (device.turns.rpm / 60) * Math.PI * 2)
  }
  const humming: Humming[] = (spec.devices ?? []).flatMap((device) => (device.hum ? [{ device: device.id, sound: device.hum, handle: null }] : []))
  /** How far each device is up to speed, 0 still to 1 running. */
  const speed = new Map<string, number>()
  const turn = new THREE.Quaternion()
  const at = new THREE.Vector3()

  const stopHum = (h: Humming): void => {
    h.handle?.stop()
    h.handle = null
  }

  return {
    update(state, dt) {
      const running = new Set(state.running ?? [])
      const follow = 1 - Math.exp(-Math.max(0, dt) / SPIN_UP_SECONDS)
      for (const device of spec.devices ?? []) {
        const now = speed.get(device.id) ?? 0
        const next = now + ((running.has(device.id) ? 1 : 0) - now) * follow
        speed.set(device.id, next < STILL && !running.has(device.id) ? 0 : next)
      }
      for (const t of turning.values()) {
        let radiansPerSecond = 0
        for (const [device, full] of t.by) radiansPerSecond += full * (speed.get(device) ?? 0)
        if (radiansPerSecond === 0 || t.node.parent !== t.parent) continue
        t.angle = (t.angle + radiansPerSecond * dt) % (Math.PI * 2)
        t.node.quaternion.copy(t.rest).multiply(turn.setFromAxisAngle(t.axis, t.angle))
      }
      const audio = options.audio()
      options.root.getWorldPosition(at)
      for (const h of humming) {
        const share = speed.get(h.device) ?? 0
        if (share === 0 || !audio?.loop) {
          stopHum(h)
          continue
        }
        h.handle ??= audio.loop(h.sound, { position: [at.x, at.y, at.z] })
        h.handle.set({ volume: share, position: [at.x, at.y, at.z] })
      }
    },
    dispose() {
      for (const h of humming) stopHum(h)
    },
  }
}
