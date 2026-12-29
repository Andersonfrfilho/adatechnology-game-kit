import { createMannequinGunner } from '@adatechnology/game-characters-three/testing'
import type { GunnerGun } from '@adatechnology/game-characters-three/testing'
import { LONG_GUNS } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { buildWeaponModelById } from '../src'
import { createBodyGuns } from '../src/fx/body-guns'
import { sightLineOf } from '../src/models/sight-line'
import { surfaceOf } from './support/connected-parts'

// The trigger hand on each stock of the 870 (spec 032, V1): the wrist of the one-piece stock held from behind and over it, the pistol grip as a pistol's, the index at the trigger on both.
const FRAME = 1 / 60
const STOCKS = { sporter: 'stock_870_sporter_walnut', pistol: 'stock_870_pistol_synthetic' } as const
/** Measured: the end of the index up to 4.1 mm from the trigger's face, the hand 0.1 mm and 0.2 degrees from where the gun asks for it, the working elbow 95 to 151 mm under its shoulder. Metres and radians. */
const INDEX_AT_TRIGGER = 0.006
const HAND_OFF = { metres: 0.001, radians: 0.035 }
const ELBOW_UNDER = 0.07
/** From the last joint of the thumb to the wood, metres: half a thumb and what is round it (24 mm measured). */
const THUMB_ON = 0.027
/** The least the middle joint of a finger round the grip is bent, degrees: the middle finger lay straight along the wrist, stopped by the rear of the guard. */
const FINGER_BENT = 40
/** Points of the skin this near as far from the joint are one rim, metres. */
const RIM = 1e-6
/** Half the thickness of the trigger, and how far its face is ahead of its pin, metres. */
const TRIGGER = { half: 0.012, face: 0.008, deep: 0.004 }

/** The line of the sights over the bore, metres, as it was before the front sight stood upright, and how far it may be from there. */
const FRONT_SIGHT = { up: 0.0558, off: 0.0006 }

const hold = (weapon: string, side: 'R' | 'L', sex: 'male' | 'female') => {
  const guns = createBodyGuns()
  const camera = new THREE.PerspectiveCamera()
  const gunner = createMannequinGunner({
    THREE,
    guns: { create: (request) => guns.create(request as Parameters<typeof guns.create>[0]) as unknown as GunnerGun, show: () => undefined, finishesOf: guns.finishesOf, regrips: guns.regrips, aim: () => 0 },
    player: () => ({ pitch: 0, yaw: 0, cameraMode: 'third', running: false, speed: 0, position: [0, 0, 0] }) as never,
    camera,
    side,
    settings: { sex, holster: 'waist', pouch: 'waist', vest: false, supportGrip: 'wrap', finishes: {} },
  })
  gunner.hold(weapon)
  const { root } = gunner.avatar
  const step = (frames: number): void => {
    for (let i = 0; i < frames; i++) {
      gunner.update(FRAME, false)
      root.rotation.y = Math.PI
      gunner.avatar.update(FRAME, { speed: 0, running: false, crouch: false, down: false, pitch: 0 })
      root.updateMatrixWorld(true)
      gunner.avatar.eye(camera.position)
    }
  }
  const read = () => {
    const { parts } = gunner.gun!.tool as unknown as { parts: Record<string, THREE.Object3D> }
    const gun = parts.pump!.parent!
    const joint = (id: string): THREE.Vector3 => root.getObjectByName(`${id}${side}`)!.getWorldPosition(new THREE.Vector3())
    /** In the gun's frame, z to the side of the hand. */
    const inGun = (point: THREE.Vector3): THREE.Vector3 => {
      const local = gun.worldToLocal(point)
      return side === 'L' ? local.setZ(-local.z) : local
    }
    // the end of the index: the middle of the rim of its last bone's skin farthest from its joint (24 points as far as one another: any one of them alone is 5 mm off to a side the rounding chose)
    const last = root.getObjectByName(`indexDIP${side}`)!, from = joint('indexDIP'), point = new THREE.Vector3(), rim = new Map<string, THREE.Vector3>()
    let far = 0
    last.traverse((node) => {
      const skin = (node as THREE.Mesh).geometry?.getAttribute('position') as THREE.BufferAttribute | undefined
      for (let i = 0; i < (skin?.count ?? 0); i++) {
        const away = point.fromBufferAttribute(skin!, i).applyMatrix4(node.matrixWorld).distanceTo(from)
        if (away < far - RIM) continue
        if (away > far + RIM) rim.clear()
        far = Math.max(far, away)
        rim.set(point.toArray().map((n) => n.toFixed(6)).join(), point.clone())
      }
    })
    const tip = [...rim.values()].reduce((sum, one) => sum.add(one), new THREE.Vector3()).divideScalar(rim.size)
    const at = inGun(tip), { x, y } = parts.trigger!.position
    const thumb = joint('thumbIP')
    let onWood = Infinity
    gun.traverseVisible((node) => {
      if (!(node as THREE.Mesh).isMesh || node.userData.solids === undefined || new THREE.Box3().setFromObject(node).distanceToPoint(thumb) > onWood) return
      for (const face of surfaceOf(node as THREE.Mesh).triangles) onWood = Math.min(onWood, face.closestPointToPoint(thumb, point).distanceTo(thumb))
    })
    return {
      index: Math.hypot(Math.max(0, Math.abs(at.x - x - TRIGGER.face) - TRIGGER.deep), at.y - y, Math.max(0, Math.abs(at.z) - TRIGGER.half)),
      across: ['middle', 'ring', 'little'].map((finger) => inGun(joint(`${finger}DIP`)).z),
      thumb: onWood,
      bent: ['middle', 'ring', 'little'].map((finger) => {
        const [knuckle, first, second] = ['MCP', 'PIP', 'DIP'].map((name) => joint(`${finger}${name}`)) as [THREE.Vector3, THREE.Vector3, THREE.Vector3]
        return (first.clone().sub(knuckle).angleTo(second.clone().sub(first)) * 180) / Math.PI
      }),
      wrist: inGun(joint('wrist')),
      elbow: joint('shoulder').y - joint('elbow').y,
      reach: { ...gunner.reach![side] },
      stock: gunner.gun!.tool.model,
    }
  }
  return { gunner, step, read }
}

/** The 870 has both stocks; every other gun is held by its own. */
const HELD = [...(Object.keys(STOCKS) as (keyof typeof STOCKS)[]).map((stock) => ({ weapon: 'remington_870', stock: STOCKS[stock] as string | null })), ...Object.keys(LONG_GUNS).filter((id) => id !== 'remington_870').map((weapon) => ({ weapon, stock: null }))]

describe('the trigger hand on the stock of a long gun', () => {
  const cases = HELD.flatMap((held) => (['R', 'L'] as const).flatMap((side) => (['male', 'female'] as const).map((sex) => ({ ...held, side, sex }))))
  it.each(cases)('$weapon $stock, $side $sex: the index at the trigger, the fingers round it, the elbow down', ({ weapon, stock, side, sex }) => {
    const { gunner, step, read } = hold(weapon, side, sex)
    if (stock) gunner.fitted([{ id: stock, mount: 'stock' }])
    step(60)
    const seen = read()
    expect(seen.index, 'the index off the trigger').toBeLessThan(INDEX_AT_TRIGGER)
    for (const z of seen.across) expect(z, 'the ends of the other fingers past the middle of the grip').toBeLessThan(0)
    for (const bent of seen.bent) expect(bent, 'each of them bent round it, none straight along it').toBeGreaterThan(FINGER_BENT)
    expect(seen.reach.positionError).toBeLessThan(HAND_OFF.metres)
    expect(seen.reach.angleError).toBeLessThan(HAND_OFF.radians)
    expect(seen.elbow, 'the elbow under the shoulder').toBeGreaterThan(ELBOW_UNDER)
    expect(seen.thumb, 'the thumb on it').toBeLessThan(THUMB_ON)
    gunner.dispose()
  })

  it('the hand goes to the other grip as the stock is changed, and back', () => {
    const { gunner, step, read } = hold('remington_870', 'R', 'male')
    step(30)
    const first = read()
    gunner.fitted([{ id: STOCKS.pistol, mount: 'stock' }])
    step(30)
    const other = read()
    // on the wrist of the stock the hand lies farther back than round a grip under the receiver
    expect(other.wrist.x - first.wrist.x).toBeGreaterThan(0.03)
    gunner.fitted([{ id: STOCKS.sporter, mount: 'stock' }])
    step(30)
    expect(read().wrist.distanceTo(first.wrist)).toBeLessThan(0.002)
    gunner.dispose()
  })
})

describe('the measures of the 870', () => {
  it.each([{ grip: 'sporter', finish: 'walnut' }, { grip: 'pistol', finish: 'synthetic' }] as const)('$grip: the trigger is a length of pull ahead of the butt, the sights where they were', (stock) => {
    const model = buildWeaponModelById(THREE, 'remington_870', { stock })!
    model.root.updateMatrixWorld(true)
    const { x } = model.inner.worldToLocal(model.parts.trigger!.getWorldPosition(new THREE.Vector3()))
    // 14 in from the pad to the trigger (Gun Tests' measure of a Wingmaster; the shops list 14 to 14.25 in)
    expect(Math.abs(x + TRIGGER.face - 0.3556)).toBeLessThan(0.008)
    expect(Math.abs(sightLineOf(THREE, model, {} as never).front.y - FRONT_SIGHT.up)).toBeLessThan(FRONT_SIGHT.off)
  })
})
