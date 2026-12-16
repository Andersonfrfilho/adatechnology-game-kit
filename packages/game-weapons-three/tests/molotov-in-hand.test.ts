import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createArsenal } from '@adatechnology/game-weapons'
import { SUSTAINED_FIRE_EFFECT } from '@adatechnology/game-contracts'
import type { EffectRequest, EffectSink, HostLiquid, HostTool } from '@adatechnology/game-contracts'

import { createBoxFx } from '../src/box-fx'
import { buildExplosiveModel } from '../src'
import { MOLOTOV_PARTS } from '../src/models/explosives'

// The rag of a molotov burns with the SDK's fire (owner, 2026-12-11): it catches when the lighting is done and burns on the rag's tip until the bottle leaves the hand. The gallery
// drew it as a fixed orange cone over the neck, lit or not.

const arsenal = createArsenal({ seed: 1 })

const sinkSpy = (): { sink: EffectSink; played: EffectRequest[]; stopped: number[] } => {
  const played: EffectRequest[] = []
  const stopped: number[] = []
  const sink: EffectSink = {
    play: (request) => {
      played.push(request)
      return played.length
    },
    stop: (handle) => {
      stopped.push(handle)
    },
  }
  return { sink, played, stopped }
}

const tool = (): HostTool => ({ weapon: 'molotov', ammo: 3, capacity: 3, reloading: false }) as HostTool

describe('the rag of a molotov in the hand', () => {
  it('is drawn without a flame: no orange cone over the neck, a wick mark at the rag tip', () => {
    const model = buildExplosiveModel(THREE, 'molotov')!
    expect(model.getObjectByName('wick'), 'the wick mark').toBeDefined()
    const flames: string[] = []
    model.traverse((node) => {
      if ((node as THREE.Mesh).isMesh && (node.userData as { flame?: unknown }).flame) flames.push(node.name)
    })
    expect(flames).toEqual([])
  })

  it('burns with the SDK fire from its catching to the throw, on the rag tip', () => {
    const scene = new THREE.Scene()
    const { sink, played, stopped } = sinkSpy()
    const box = createBoxFx({ THREE, scene, camera: new THREE.PerspectiveCamera(), arsenal, groundAt: () => 0, tool, effects: sink })
    box.handle({ type: 'tool', weapon: 'molotov' } as never, tool())
    box.update(1 / 60)
    box.handle({ type: 'cook', weapon: 'molotov', phase: 'light', fuse: 1.2 }, tool())
    box.update(1 / 60)
    expect(played, 'nothing burns while it is being lit').toEqual([])
    box.handle({ type: 'cook', weapon: 'molotov', phase: 'start', fuse: 12 }, tool())
    box.update(1 / 60)
    expect(played.map((request) => request.effect)).toEqual([SUSTAINED_FIRE_EFFECT])
    const wick = box.heldObject()!.getObjectByName('wick')!.getWorldPosition(new THREE.Vector3())
    const at = played[0]!.track?.()?.point ?? played[0]!.point
    expect(new THREE.Vector3(...at).distanceTo(wick), 'on the rag tip').toBeLessThan(0.005)
    box.update(1 / 60)
    expect(played.length, 'one fire, kept').toBe(1)
    box.handle({ type: 'cook', weapon: 'molotov', phase: 'throw', fuse: 10 }, tool())
    box.update(1 / 60)
    expect(stopped.length, 'out as it leaves the hand').toBe(1)
  })

  it('takes its width from the explosive, and a grenade cooking lights nothing', () => {
    const { sink, played } = sinkSpy()
    const grenade = (): HostTool => ({ weapon: 'm67', ammo: 3, capacity: 3, reloading: false }) as HostTool
    const box = createBoxFx({ THREE, scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), arsenal, groundAt: () => 0, tool: grenade, effects: sink })
    box.handle({ type: 'tool', weapon: 'm67' } as never, grenade())
    box.update(1 / 60)
    box.handle({ type: 'cook', weapon: 'm67', phase: 'start', fuse: 4 }, grenade())
    box.update(1 / 60)
    expect(played).toEqual([])
    const molotov = createBoxFx({ THREE, scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), arsenal, groundAt: () => 0, tool, effects: sink })
    molotov.handle({ type: 'tool', weapon: 'molotov' } as never, tool())
    molotov.update(1 / 60)
    molotov.handle({ type: 'cook', weapon: 'molotov', phase: 'start', fuse: 12 }, tool())
    molotov.update(1 / 60)
    const flame = arsenal.explosives.get('molotov')!.ignition!.flame
    expect(played[0]?.values?.['radius'] ?? Number.NaN).toBeCloseTo(flame / 2, 6)
  })
})

describe('the fuel in a molotov', () => {
  const holdSpy = (): { hold: (object: THREE.Object3D, liquid: HostLiquid) => () => void; held: { object: THREE.Object3D; liquid: HostLiquid }[]; dropped: number[] } => {
    const held: { object: THREE.Object3D; liquid: HostLiquid }[] = []
    const dropped: number[] = []
    return {
      held,
      dropped,
      hold: (object, liquid) => {
        const index = held.push({ object, liquid }) - 1
        return () => dropped.push(index)
      },
    }
  }

  it('fills its bottle in the hand: the explosive\'s fuel, stoppered, in the body of the bottle, upright with it', () => {
    const spy = holdSpy()
    const box = createBoxFx({ THREE, scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), arsenal, groundAt: () => 0, tool, holdLiquid: spy.hold })
    box.handle({ type: 'tool', weapon: 'molotov' } as never, tool())
    box.update(1 / 60)
    const contents = arsenal.explosives.get('molotov')!.contents!
    expect(spy.held).toHaveLength(1)
    const { object, liquid } = spy.held[0]!
    expect(liquid.container).toMatchObject({ liquid: contents.liquid, liters: contents.liters, closed: true, shape: { kind: 'cylinder', radius: MOLOTOV_PARTS.inside.radius, height: MOLOTOV_PARTS.inside.height } })
    expect(liquid.container.capacity).toBeGreaterThan(contents.liters)
    expect(box.heldObject()!.getObjectById(object.id), 'drawn in the bottle in the hand').toBeDefined()
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(object.getWorldQuaternion(new THREE.Quaternion()))
    expect(up.y, 'the bottle stands, so the fuel lies at its bottom').toBeGreaterThan(Math.cos(Math.PI / 4))
    box.unequip()
    expect(spy.dropped).toEqual([0])
  })

  it('a grenade holds no liquid', () => {
    const spy = holdSpy()
    const grenade = (): HostTool => ({ weapon: 'm67', ammo: 3, capacity: 3, reloading: false }) as HostTool
    const box = createBoxFx({ THREE, scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), arsenal, groundAt: () => 0, tool: grenade, holdLiquid: spy.hold })
    box.handle({ type: 'tool', weapon: 'm67' } as never, grenade())
    box.update(1 / 60)
    expect(spy.held).toEqual([])
  })
})

describe('lighting the rag', () => {
  const light = (hand: 'R' | 'L'): { box: ReturnType<typeof createBoxFx>; played: EffectRequest[]; scene: THREE.Scene } => {
    const scene = new THREE.Scene()
    const { sink, played } = sinkSpy()
    const camera = new THREE.PerspectiveCamera()
    camera.position.set(0, 1.6, 0)
    const box = createBoxFx({ THREE, scene, camera, arsenal, groundAt: () => 0, tool, effects: sink, ...(hand === 'L' ? { leftHanded: true } : {}) })
    box.handle({ type: 'tool', weapon: 'molotov' } as never, tool())
    box.update(1 / 60)
    return { box, played, scene }
  }
  const lightingSeconds = arsenal.explosives.get('molotov')!.ignition!.seconds

  for (const hand of ['R', 'L'] as const) {
    const free = hand === 'R' ? 'L' : 'R'
    it(`the free hand (${free}) brings the arsenal's lighter under the rag, its flame catches, and it goes back down once the rag burns (bottle in ${hand})`, () => {
      const { box, played, scene } = light(hand)
      const before = box.handTargets()?.[free] ?? null
      box.handle({ type: 'cook', weapon: 'molotov', phase: 'light', fuse: lightingSeconds }, tool())
      // the room tells where the working hand ended, not the free one: the lighter goes where the free hand is asked to be
      for (let t = 0; t < lightingSeconds * 0.9; t += 1 / 60) box.update(1 / 60)
      const pose = box.handTargets()?.[free]
      const wick = box.heldObject()!.getObjectByName('wick')!.getWorldPosition(new THREE.Vector3())
      expect(pose, 'the free hand has a place').toBeTruthy()
      const palm = new THREE.Vector3(...pose!.position)
      expect(palm.distanceTo(wick), 'the hand at the rag, the lighter between them').toBeLessThan(0.15)
      expect(palm.y, 'under the rag').toBeLessThan(wick.y)
      const lighter = scene.getObjectByName('rag_lighter')
      expect(lighter?.visible, 'the lighter in that hand').toBe(true)
      expect(played.map((request) => request.effect), "the lighter's flame").toContain(SUSTAINED_FIRE_EFFECT)
      box.handle({ type: 'cook', weapon: 'molotov', phase: 'start', fuse: 12 }, tool())
      for (let t = 0; t < 0.5; t += 1 / 60) box.update(1 / 60)
      expect(box.handTargets()?.[free] ?? null, 'back to what it did before').toEqual(before)
      box.seat({} as never)
      expect(lighter?.visible).toBe(false)
    })
  }
})

// Owner, 2026-12-11: "ele ainda joga e fica um molotov na mão". The thrown bottle left the world's hand but the hand's model never did: a throwable stayed drawn in the hand
// after every throw, whatever was left in the stack (even none).
describe('a throwable leaves the hand with the throw', () => {
  const stackOf = (weapon: string, ammo: { n: number }): (() => HostTool) => () => ({ weapon, ammo: ammo.n, capacity: 3, reloading: false }) as HostTool
  it.each(['molotov', 'frag_grenade'])('%s: the hand is empty while the next is drawn, shows it after, and stays empty with none left', (weapon) => {
    const ammo = { n: 3 }
    const held = stackOf(weapon, ammo)
    const box = createBoxFx({ THREE, scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), arsenal, groundAt: () => 0, tool: held, effects: sinkSpy().sink })
    box.handle({ type: 'tool', weapon } as never, held())
    box.update(1 / 60)
    const model = (): THREE.Object3D => box.heldObject()!.children.find((child) => child.visible !== undefined)!
    expect(model().visible, 'drawn with three').toBe(true)
    ammo.n = 2
    box.update(1 / 60)
    expect(model().visible, 'the thrown one is not in the hand any more').toBe(false)
    for (let i = 0; i < Math.ceil(arsenal.rules.draw * 60) + 2; i++) box.update(1 / 60)
    expect(model().visible, 'the next one, once drawn').toBe(true)
    ammo.n = 1
    box.update(1 / 60)
    ammo.n = 0
    box.update(1 / 60)
    for (let i = 0; i < 120; i++) box.update(1 / 60)
    expect(model().visible, 'none left: the hand stays empty').toBe(false)
    ammo.n = 1
    box.update(1 / 60)
    expect(model().visible, 'a reload from nothing is drawn, not at once').toBe(false)
    for (let i = 0; i < Math.ceil(arsenal.rules.draw * 60) + 2; i++) box.update(1 / 60)
    expect(model().visible).toBe(true)
  })
})
