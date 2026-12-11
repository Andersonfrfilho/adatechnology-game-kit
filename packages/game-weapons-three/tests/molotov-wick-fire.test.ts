import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createArsenal } from '@adatechnology/game-weapons'
import { SUSTAINED_FIRE_EFFECT } from '@adatechnology/game-contracts'
import type { EffectRequest, EffectSink, HostTool } from '@adatechnology/game-contracts'

import { createBoxFx } from '../src/box-fx'
import { buildExplosiveModel } from '../src'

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
})
