import { LONG_GUNS } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'

import { LONG_GUN_TIMES } from '../src/fx/long-gun-handling'
import { scene } from './support/long-gun-scene'

vi.setConfig({ testTimeout: 120_000 })

// Reviewer of anatomy, 2026-12-31: looked over and into its chamber, the ejection port was edge-on to the eye or turned from it, from its own eyes and from outside.
const FRAMES = 60
/**
 * The least the line from the eye to the port rises from the face the port is in, degrees. Measured with the forend drawn back to look (0.3 of its stroke), from a hand's length off: under 20 the edge of the port hides
 * the round from above, and from 25 up there is brass in sight from every side the eye may be on, 23 square millimetres of it at the least.
 */
const INTO_THE_PORT = 25
/** The same for the other side of the receiver, which is only looked at and not into: at 15 it is seen at a quarter of its height. */
const ONTO_THE_SIDE = 15
/** The lens the room draws the gun in the hands with (`first-person-layer.ts`), on a wide screen, and how far from the middle of the picture to its edge the port may be. */
const LENS = { degrees: 72, aspect: 16 / 9 }
const IN_PICTURE = 0.8
/**
 * The same for a left-hander looking it over from its own eyes: still whole in the picture, near its lower edge. Measured up to 0.945 on 2027-01-01 (a man with a Mossberg 590): higher up, the toe of the butt goes 9 mm into
 * a woman's chest on the way to the other side. Only goes down.
 */
const IN_PICTURE_LEFT = 0.95
/** The most a joint goes in a frame: the bend of a wrist, degrees, and an elbow from its shoulder, metres. */
const WRIST_STEP = 25, ELBOW_STEP = 0.06
const DEGREES = 180 / Math.PI

const cases = Object.keys(LONG_GUNS).flatMap((weapon) => (['R', 'L'] as const).flatMap((side) => (['male', 'female'] as const).flatMap((sex) => (['third', 'first'] as const).flatMap((view) => [false, true].map((vest) => ({ weapon, side, sex, view, vest }))))))

describe('what a long gun is turned to the eyes for is in sight of them', () => {
  it.each(cases)('$weapon $side $sex, $view person, vest $vest: the port checked, both sides looked over, no joint leaping', ({ weapon, side, sex, view, vest }) => {
    const { gunner, step, joint, model, part } = scene(weapon, side, view, sex, undefined, vest)
    const { root } = gunner.avatar
    const eye = new THREE.Vector3()
    /** How far over a face of the gun, `half` from its middle plane on that side, the eye is from the middle of the port. */
    const over = (outward: 1 | -1): number => {
      gunner.avatar.eye(eye)
      const gun = part('pump').parent!, port = gun.worldToLocal(part('eject').getWorldPosition(new THREE.Vector3())), from = gun.worldToLocal(eye.clone())
      return Math.atan2(outward * from.z - Math.abs(port.z), Math.hypot(from.x - port.x, from.y - port.y)) * DEGREES
    }
    const lens = new THREE.PerspectiveCamera(LENS.degrees, LENS.aspect)
    const offMiddle = (): number => {
      lens.position.copy(eye)
      lens.updateMatrixWorld(true)
      const { x, y } = part('eject').getWorldPosition(new THREE.Vector3()).project(lens)
      return Math.max(Math.abs(x), Math.abs(y))
    }
    /** Whether any of the brass in the chamber is in sight, past the gun and the body. */
    const seesBrass = (): boolean => {
      const round = model().getObjectByName('chambered-round')!, ray = new THREE.Raycaster(), at = new THREE.Vector3()
      const isOf = (node: THREE.Object3D | null): boolean => node !== null && (node === round || isOf(node.parent))
      const isDrawn = (node: THREE.Object3D | null): boolean => node === null || (node.visible && isDrawn(node.parent))
      const spots: THREE.Vector3[] = []
      round.traverseVisible((node) => {
        const drawn = (node as THREE.Mesh).geometry?.getAttribute('position')
        for (let i = 0; i < (drawn?.count ?? 0); i += 3) spots.push(node.localToWorld(at.fromBufferAttribute(drawn as THREE.BufferAttribute, i)).clone())
      })
      return spots.some((spot) => {
        ray.set(eye, at.copy(spot).sub(eye).normalize())
        return isOf(ray.intersectObjects([model(), root], true).find(({ object, distance }) => distance > 0.05 && isDrawn(object))?.object ?? null)
      })
    }
    const bend = (arm: string): THREE.Quaternion => root.getObjectByName(`elbow${arm}`)!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(root.getObjectByName(`wrist${arm}`)!.getWorldQuaternion(new THREE.Quaternion()))
    const elbow = (arm: string): THREE.Vector3 => joint(`elbow${arm}`).sub(joint(`shoulder${arm}`))
    const arms = (): { bend: THREE.Quaternion; elbow: THREE.Vector3 }[] => ['R', 'L'].map((arm) => ({ bend: bend(arm), elbow: elbow(arm) }))
    let last = arms()
    const play = (gesture: 'check' | 'inspect', looks: (seconds: number, at: string) => void): void => {
      expect(gunner.act(gesture)).toBe(true)
      for (let frame = 1; frame < 400 && gunner.gun!.tool.action; frame++) {
        step()
        const now = arms(), at = `${gesture} ${frame}`
        now.forEach((arm, i) => {
          expect(arm.bend.angleTo(last[i]!.bend) * DEGREES, `a wrist leaps, ${at}`).toBeLessThan(WRIST_STEP)
          expect(arm.elbow.distanceTo(last[i]!.elbow), `an elbow leaps, ${at}`).toBeLessThan(ELBOW_STEP)
        })
        last = now
        looks(frame / FRAMES, at)
      }
      step(20)
      last = arms()
    }
    const seesInto = (at: string, most = IN_PICTURE): void => {
      expect(over(1), `the eye over the face of the port, ${at}`).toBeGreaterThan(INTO_THE_PORT)
      if (view === 'first') expect(offMiddle(), `the port at the edge of the picture, ${at}`).toBeLessThan(most)
    }
    const { check, inspect } = LONG_GUN_TIMES
    let brass = false
    play('check', (seconds, at) => {
      if (seconds > check.there + 0.1 && seconds < check.leave) seesInto(at)
      if (!brass && seconds > check.open + 0.05 && seconds < check.shut) brass = seesBrass()
    })
    expect(brass, 'the round in the chamber in sight').toBe(true)
    play('inspect', (seconds, at) => {
      if (seconds > inspect.first + 0.1 && seconds < inspect.hold) seesInto(at, side === 'L' ? IN_PICTURE_LEFT : IN_PICTURE)
      if (seconds > inspect.second + 0.1 && seconds < inspect.leave) expect(over(-1), `the eye over the other side of the receiver, ${at}`).toBeGreaterThan(ONTO_THE_SIDE)
    })
    gunner.dispose()
  })
})
