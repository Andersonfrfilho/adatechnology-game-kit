import type { BenchChange, HostEvent } from '@adatechnology/game-contracts'
import { createMannequinRangeModule } from '@adatechnology/game-characters-three/testing'
import * as THREE from 'three'

import { createBodyGuns } from '../../src/fx/body-guns'
import { createBodyShields } from '../../src/fx/body-shields'

type Held = { weapon: string; ammo: number; capacity: number; reserve: number; reloading: boolean; safety: boolean; mode: string; attachments: [] }
type Avatar = { readonly root: THREE.Object3D; update(dt: number, state: object): void }

const held = (weapon: string): Held => ({ weapon, ammo: 15, capacity: 15, reserve: 99, reloading: false, safety: false, mode: 'semi', attachments: [] })

/** The module in a room that does only what the module asks of it: tools in two hands, a panel, frames. */
export const rangeRoom = (/** How far round the shield let go of has turned by the time it lies there. */ fallen = 0, cameraMode = 'third', { weapon = 'beretta_92fs', physics, disarm }: { readonly weapon?: string; /** What a gun let go of falls in; without it, it is on the floor at once. */ readonly physics?: object; readonly disarm?: object } = {}) => {
  let main = held(weapon), off: Held | null = null
  let yaw = -Math.PI, crouch = false
  let change: (change: BenchChange) => void = () => undefined
  let event: (event: HostEvent) => void = () => undefined
  let avatar: Avatar | null = null
  let heading: (() => { readonly yaw: number } | null) | null = null
  const frames: ((dt: number) => void)[] = []
  const resets: (() => void)[] = []
  const panel: Record<string, unknown> = {}
  const commands: object[] = []
  const taken: string[] = []
  const guns = createBodyGuns()
  /** Every gun made so far, whoever has it. */
  const made: { readonly weapon: string; readonly tool: NonNullable<ReturnType<typeof guns.create>>['tool'] }[] = []
  const module = createMannequinRangeModule({
    THREE,
    register: () => () => undefined,
    player: {
      guns: {
        ...guns,
        create(request: Parameters<typeof guns.create>[0]) {
          const gun = guns.create(request)
          if (gun) made.push({ weapon: request.weapon, tool: gun.tool })
          return gun
        },
      },
      ...(disarm ? { disarm } : {}),
      shields: createBodyShields,
      step({ away, distance }: { away: readonly number[]; distance: number }) {
        avatar!.root.position.x += away[0]! * distance
        avatar!.root.position.z += away[2]! * distance
      },
      wear: (body: Avatar | null) => void (avatar = body),
      heading: (asks: typeof heading) => void (heading = asks),
      turnView: (by: number) => void (yaw += by),
      take(id: string) {
        main = held(id)
        event({ type: 'tool', weapon: id } as HostEvent)
      },
      takeOff(id: string | null) {
        off = id ? held(id) : null
        event({ type: 'tool', weapon: id ?? '', hand: 'L' } as HostEvent)
        return true
      },
      reserve: (rounds: number, isOff: boolean) => void ((isOff ? off! : main).reserve = rounds),
    },
  } as unknown as Parameters<typeof createMannequinRangeModule>[0])
  const camera = new THREE.PerspectiveCamera()
  camera.rotation.y = -Math.PI
  const scene = new THREE.Scene()
  const host = {
    THREE, scene, camera, physics,
    tool: () => ({ ...main, offHand: off }),
    player: () => ({ yaw, position: [0, 0, 0], pitch: 0, cameraMode }),
    groundAt: () => 0,
    addObject(objectId: string) {
      const root = new THREE.Group()
      root.name = objectId
      scene.add(root)
      return {
        objectId, root,
        // flat on its front, thrown ahead when its top falls away: the room's physics does it
        letGo: () => void (root.position.set(root.position.x, 0.03, fallen === Math.PI ? 0.97 : root.position.z), root.quaternion.set(-0.5, 0.5, -0.5, 0.5).premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), fallen))),
        takeUp: () => void taken.push(objectId),
        remove: () => void root.removeFromParent(),
      }
    },
    on: (told: typeof event) => ((event = told), () => undefined),
    onFrame: (frame: (dt: number) => void) => (frames.push(frame), () => undefined),
    onReset: (told: () => void) => (resets.push(told), () => undefined),
    command: (command: object) => (commands.push(command), { ok: true }),
    bench: {
      onChange: (told: typeof change) => ((change = told), () => undefined),
      patch: (id: string, { value }: { value?: unknown }) => void (panel[id] = value),
      sheet: () => undefined,
    },
  }
  const detach = module.attach!(host as never) as () => void
  const run = (seconds: number, each?: () => void): void => {
    for (let left = seconds; left > 0; left -= 1 / 60) {
      for (const frame of frames) frame(1 / 60)
      avatar!.root.rotation.y = (heading?.()?.yaw ?? yaw) + Math.PI
      avatar!.update(1 / 60, { speed: 0, running: false, crouch, down: false, pitch: 0 })
      each?.()
    }
  }
  const drawn = (name: RegExp): number => {
    let count = 0
    avatar!.root.traverse((object) => void (count += name.test(object.name) ? 1 : 0))
    return count
  }
  return {
    /** The room's hard reset (a scenario from its seeded start): its tools are made anew. */
    reset: () => void resets.forEach((told) => told()),
    module, scene, panel, commands, taken, run, drawn, detach, made,
    tell: (told: object) => event(told as HostEvent),
    /** What the rule tells of the gun in the hands, and an event of it. */
    rule: (changes: Partial<Held>, told?: HostEvent) => {
      main = { ...main, ...changes }
      if (told) event(told)
    },
    set: (id: string, value: unknown) => change({ kind: 'control', id, value } as BenchChange),
    act: (id: string) => change({ kind: 'action', id } as BenchChange),
    hands: () => [main.weapon, off?.weapon ?? null],
    reserve: () => main.reserve,
    wears: () => avatar,
    yaw: () => yaw,
    /** The room's own crouch (C): the body lies down from it. */
    crouch: (on: boolean) => void (crouch = on),
  }
}
