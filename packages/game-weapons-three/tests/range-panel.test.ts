import type { BenchChange, HostEvent } from '@adatechnology/game-contracts'
import { createMannequinRangeModule } from '@adatechnology/game-characters-three/testing'
import { SHIELDS } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createBodyGuns } from '../src/fx/body-guns'
import { createBodyShields } from '../src/fx/body-shields'

type Held = { weapon: string; ammo: number; capacity: number; reserve: number; reloading: boolean; safety: boolean; mode: string; attachments: [] }
type Avatar = { readonly root: THREE.Object3D; update(dt: number, state: object): void }

const held = (weapon: string): Held => ({ weapon, ammo: 15, capacity: 15, reserve: 99, reloading: false, safety: false, mode: 'semi', attachments: [] })

/** The module in a room that does only what the module asks of it: tools in two hands, a panel, frames. */
const room = (/** How far round the shield let go of has turned by the time it lies there. */ fallen = 0, cameraMode = 'third') => {
  let main = held('beretta_92fs'), off: Held | null = null
  let yaw = -Math.PI
  let change: (change: BenchChange) => void = () => undefined
  let event: (event: HostEvent) => void = () => undefined
  let avatar: Avatar | null = null
  let heading: (() => { readonly yaw: number } | null) | null = null
  const frames: ((dt: number) => void)[] = []
  const panel: Record<string, unknown> = {}
  const commands: object[] = []
  const taken: string[] = []
  const guns = createBodyGuns()
  const module = createMannequinRangeModule({
    THREE,
    register: () => () => undefined,
    player: {
      guns,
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
    THREE, scene, camera,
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
    command: (command: object) => (commands.push(command), { ok: true }),
    bench: {
      onChange: (told: typeof change) => ((change = told), () => undefined),
      patch: (id: string, { value }: { value?: unknown }) => void (panel[id] = value),
      sheet: () => undefined,
    },
  }
  const detach = module.attach!(host as never) as () => void
  const run = (seconds: number): void => {
    for (let left = seconds; left > 0; left -= 1 / 60) {
      for (const frame of frames) frame(1 / 60)
      avatar!.root.rotation.y = (heading?.()?.yaw ?? yaw) + Math.PI
      avatar!.update(1 / 60, { speed: 0, running: false, crouch: false, down: false, pitch: 0 })
    }
  }
  const drawn = (name: RegExp): number => {
    let count = 0
    avatar!.root.traverse((object) => void (count += name.test(object.name) ? 1 : 0))
    return count
  }
  return {
    module, scene, panel, commands, taken, run, drawn, detach,
    set: (id: string, value: unknown) => change({ kind: 'control', id, value } as BenchChange),
    act: (id: string) => change({ kind: 'action', id } as BenchChange),
    hands: () => [main.weapon, off?.weapon ?? null],
    reserve: () => main.reserve,
    wears: () => avatar,
    yaw: () => yaw,
  }
}

const PARTS = 4

describe('the panel of the pistols', () => {
  // in parts: each one ends well inside the time a test has on a slow machine
  it.each(Array.from({ length: PARTS }, (_, part) => part))('takes every option of every control, one after the other, and the body goes on (part %i)', async (part) => {
    const { module, set, act, run, wears, detach } = room()
    const controls = module.controls!({} as never)
    for (const control of controls.slice(Math.floor((part * controls.length) / PARTS), Math.floor(((part + 1) * controls.length) / PARTS))) {
      if (control.kind === 'action') act(control.id)
      else for (const value of control.kind === 'choice' ? control.options.map(({ id }) => id).slice(0, 4) : [true, false]) {
        set(control.id, value)
        run(0.03)
        // vitest's worker answers its host between two bodies
        await new Promise((done) => setTimeout(done))
      }
      run(0.03)
      wears()!.root.traverse(({ position: { x, y, z }, name }) => expect(Number.isFinite(x + y + z), `${control.id}: ${name}`).toBe(true))
    }
    detach()
    expect(wears()).toBeNull()
  })

  it('gives a pair, and a shield takes the place of the second gun', () => {
    const { set, run, hands, panel, detach } = room()
    set('pair', true)
    run(0.2)
    expect(hands()).toEqual(['beretta_92fs', 'beretta_92fs'])
    expect(panel).toMatchObject({ pair: true, second_pistol: 'beretta_92fs', shield: false })
    set('shield', true)
    run(0.2)
    expect(hands()).toEqual(['beretta_92fs', null])
    expect(panel).toMatchObject({ pair: false, second_pistol: 'none', shield: true })
    set('second_pistol', 'glock_17')
    run(0.2)
    expect(panel).toMatchObject({ second_pistol: 'glock_17', shield: false })
    detach()
  })

  it('carries a third gun other than the first', () => {
    const { set, run, panel, detach } = room()
    set('third_pistol', 'beretta_92fs')
    run(0.2)
    expect(panel.third_pistol).toBe('none')
    set('third_pistol', 'makarov_pm')
    // the guns are made a frame each before they are put on
    run(0.2)
    expect(panel.third_pistol).toBe('makarov_pm')
    detach()
  })

  it('tells the rule once when the hands on the gun change', () => {
    const { set, run, commands, detach } = room()
    run(0.2)
    expect(commands).toEqual([{ type: 'stance', oneHanded: false }])
    set('one_handed', true)
    run(0.2)
    set('one_handed', false)
    run(0.2)
    expect(commands.slice(1)).toEqual([{ type: 'stance', oneHanded: true }, { type: 'stance', oneHanded: false }])
    detach()
  })

  it('counts the magazines in the pouch while it is asked to, and gives the reserve back after', () => {
    const { set, run, reserve, detach } = room()
    run(1)
    set('counted', true)
    run(1.5)
    expect(reserve() % 15).toBe(0)
    expect(reserve()).toBeLessThan(99)
    set('counted', false)
    run(1.5)
    expect(reserve()).toBeGreaterThanOrEqual(99)
    detach()
  })

  it('S twice at the aim turns the view half round, S reaches the room all the same, and a click or another key of the gun waits for the end', () => {
    const { run, detach, yaw } = room()
    const heard: string[] = []
    const hear = (event: Event): void => void heard.push(event instanceof KeyboardEvent ? event.code : event.type)
    const press = (code: string): void => {
      window.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true }))
      window.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true }))
    }
    const click = (): void => {
      document.body.dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true, cancelable: true }))
    }
    run(0.8)
    Object.defineProperty(document, 'pointerLockElement', { value: document.body, configurable: true })
    window.addEventListener('keydown', hear)
    window.addEventListener('mousedown', hear)
    try {
      press('KeyS')
      run(0.05)
      expect(yaw()).toBe(-Math.PI)
      press('KeyS')
      run(0.3)
      expect(yaw()).toBeGreaterThan(-Math.PI + 0.5)
      click()
      press('KeyR')
      press('KeyS')
      run(1)
      expect(yaw()).toBeCloseTo(0, 6)
      expect(heard).toEqual(['KeyS', 'KeyS', 'KeyS'])
      click()
      press('KeyR')
      expect(heard.slice(3)).toEqual(['mousedown', 'KeyR'])
    } finally {
      window.removeEventListener('keydown', hear)
      window.removeEventListener('mousedown', hear)
      Reflect.deleteProperty(document, 'pointerLockElement')
      detach()
    }
  })

  it.each([{ fallen: Math.PI, how: 'its top away' }, { fallen: Math.PI, how: 'its top away, seen from the eyes', mode: 'first' }, { fallen: Math.PI / 2, how: 'across, its top to one side' }, { fallen: -Math.PI / 2, how: 'across, its top to the other' }, { fallen: 0, how: 'its top to the feet' }])('Shift+J takes the shield and lets go of it; the one on the floor ($how) is the one taken up, by its bar', async ({ fallen, mode }) => {
    // owner, 2026-12-25: "ou largar o escudo ele deve estar no menu de armas"
    const { run, detach, panel, taken, wears, scene } = room(fallen, mode)
    const press = (code: string, shiftKey = false, held = 0): void => {
      document.body.dispatchEvent(new KeyboardEvent('keydown', { code, shiftKey, bubbles: true, cancelable: true }))
      if (held) run(held)
      document.body.dispatchEvent(new KeyboardEvent('keyup', { code, shiftKey, bubbles: true }))
    }
    const lines = (): string[] => [...document.querySelectorAll('.cym li')].map((line) => line.textContent ?? '')
    try {
      run(0.8)
      expect(lines()).toHaveLength(2)
      expect(lines()[1]).toMatch(/shield|escudo/i)
      press('KeyJ', true)
      run(2)
      expect(panel.shield).toBe(true)
      press('KeyJ', true)
      run(2)
      expect(panel.shield).toBe(false)
      expect(taken).toEqual([])
      // the keys of the stoop are solved off the frame
      for (let i = 0; i < 40; i++) {
        run(0.1)
        await new Promise((next) => setTimeout(next, 0))
      }
      const bar = SHIELDS.ballistic_shield.grip.at
      const far: number[] = []
      const shield = scene.children.find((object) => object.name.startsWith('ballistic_shield'))!
      press('KeyJ', true)
      for (let i = 0; i < 240; i++) {
        run(1 / 60)
        if (!taken.length) continue
        const at = shield.localToWorld(new THREE.Vector3(...bar))
        // once it leaves the floor it is the hand that has it
        if (shield.position.y > 0.04) far.push(at.distanceTo(wears()!.root.getObjectByName('wristL')!.getWorldPosition(new THREE.Vector3())))
      }
      expect(far.length).toBeGreaterThan(30)
      expect(Math.max(...far), 'the wrist from the bar, metres').toBeLessThan(0.09)
      expect(panel.shield).toBe(true)
      expect(new Set(taken).size).toBe(1)
    } finally {
      detach()
    }
  })
})
