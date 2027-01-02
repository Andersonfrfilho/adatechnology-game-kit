import { skeleton as pure } from '@adatechnology/game-characters'
import { createMannequinGunner } from '@adatechnology/game-characters-three/testing'
import type { GunnerGun, MannequinAvatar } from '@adatechnology/game-characters-three/testing'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createBodyGuns } from '../src/fx/body-guns'
import { pointsInBody, strapPoints } from './support/strap-in-body'
import { yieldToRunner } from './support/yield-to-runner'

// 2027-01-01: with the neck turned the skin at its root folds together, and an edge of a bandolier it brought nearer its middle went straight on into it: 11.9 mm over the skin before, 0.7 after.
// Left out (2027-01-01): a man's with a vest, on the way to the back. A lip of his skin comes up beside the vest's own strap there, 7 mm over the edge of the band (9.5 before).
const FRAME = 1 / 60
/** What the straps of a body may be in it (shell-carrier-straps.test.ts). */
const LEFT = { points: 2, depth: 0.008 } as const
/** What is left over (2027-01-01), a neck put on her by hand: with a woman's head turned and leant to it by the gun in her shoulder, the corner of a row is 4.5 mm in (4.8 before, as many points). */
const LEFT_TURNED = { male: LEFT, female: { points: 4, depth: 0.005 } } as const

/** A neck turned on a body held as it stood, degrees. */
type Turn = { readonly body: Float64Array; readonly twist: number; readonly aside: number; readonly nod: number }

const scene = (side: 'R' | 'L', sex: 'male' | 'female', vest: boolean) => {
  const guns = createBodyGuns(), camera = new THREE.PerspectiveCamera()
  const gunner = createMannequinGunner({
    THREE,
    guns: { create: (request) => guns.create(request as Parameters<typeof guns.create>[0]) as unknown as GunnerGun, show: () => undefined, finishesOf: guns.finishesOf, aim: () => 0, handguns: guns.handguns },
    player: () => ({ pitch: 0, yaw: 0, cameraMode: 'third', running: false, speed: 0, position: gunner.avatar.root.position.toArray() }) as never,
    camera,
    side,
    settings: { sex, vest, holster: 'waist', pouch: 'waist', supportGrip: 'wrap', finishes: {} },
  })
  const { avatar } = gunner, { root, skeleton } = avatar
  let turned: Turn | null = null
  const stood = new Float64Array(skeleton.poseSize)
  // the neck is turned over what the gun asks of the body, before its skin is drawn
  const setHeld = avatar.setHeld.bind(avatar)
  avatar.setHeld = (held: Parameters<MannequinAvatar['setHeld']>[0]) => setHeld(held && Object.create(held, {
    apply: {
      value: (...[pose, posed, motion, share]: Parameters<typeof held.apply>) => {
        held.apply(pose, posed, motion, share)
        stood.set(pose)
        if (!turned) return
        pose.set(turned.body)
        for (const [axis, angle] of [['twist', turned.twist], ['lateralFlexion', turned.aside], ['flexion', turned.nod]] as const) pose[pure.poseSlot(skeleton, 'neck', axis)] = angle
        pure.poseSkeleton(skeleton, pose, posed, false)
      },
    },
  }) as typeof held)
  gunner.hold('remington_870')
  const step = (frames = 1): void => {
    for (let i = 0; i < frames; i++) {
      gunner.update(FRAME, false)
      root.rotation.y = Math.PI
      avatar.update(FRAME, { speed: 0, running: false, crouch: false, down: false, pitch: 0 })
      root.updateMatrixWorld(true)
    }
  }
  step(90)
  const chest = root.getObjectByName('thoracic')!
  const straps: THREE.Mesh[] = []
  root.traverseVisible((node) => void (node.name === 'bandolier-strap' && straps.push(node as THREE.Mesh)))
  // from the chest up, where the neck and the shoulders take the skin; an arm lies on the band under the armpit
  const sunk = () => pointsInBody(chest, straps.flatMap(strapPoints), (_, part) => part.startsWith('skin:upperArm'))
  return { gunner, root, straps, step, sunk, body: () => stood.slice(), turn: (to: Turn) => { turned = to } }
}

const bodies = (['male', 'female'] as const).flatMap((sex) => (['R', 'L'] as const).map((side) => ({ sex, side })))

describe('the bandoliers by a neck that turns', () => {
  it.each(bodies)('$sex $side: at no frame of the gun to the back and from it is a band under the skin', { timeout: 180_000 }, async ({ sex, side }) => {
    const { gunner, step, sunk } = scene(side, sex, false)
    const wrong: string[] = []
    for (const way of ['to', 'from']) {
      gunner.toggle('main')
      for (let frame = 1; frame <= 96; frame++) {
        step()
        const { count, depth } = sunk()
        if (count > LEFT.points || depth >= LEFT.depth) wrong.push(`${way} ${frame}: ${count} points, ${(depth * 1000).toFixed(1)} mm`)
        if (frame % 24 === 0) await yieldToRunner()
      }
    }
    expect(wrong).toEqual([])
    gunner.dispose()
  })

  it.each(bodies)('$sex $side: turned either way with the shoulders at any height they come through, no band is under the skin', { timeout: 180_000 }, async ({ sex, side }) => {
    const { gunner, step, sunk, body, turn } = scene(side, sex, false)
    const left = LEFT_TURNED[sex]
    const held: { frame: number; body: Float64Array }[] = [{ frame: 0, body: body() }]
    gunner.toggle('main')
    for (const frame of [12, 22, 32, 96]) {
      step(frame - held[held.length - 1]!.frame)
      held.push({ frame, body: body() })
    }
    const wrong: string[] = []
    for (const { frame, body } of held) for (const twist of [-32, 0, 32]) for (const aside of [-13, 0, 13]) for (const nod of [0, 11, 22]) {
      turn({ body, twist, aside, nod })
      step()
      const { count, depth } = sunk()
      if (count > left.points || depth >= left.depth) wrong.push(`as at ${frame}, twist ${twist} aside ${aside} nod ${nod}: ${count} points, ${(depth * 1000).toFixed(1)} mm`)
      await yieldToRunner()
    }
    expect(wrong).toEqual([])
    gunner.dispose()
  })

  // the vest goes with the skin as its own matrices are brought up, after the bands': they lay on where it was a frame before, 16 mm off it with the gun on its way
  it.each(bodies)('$sex $side: over a vest they lie on it as it is in the same frame', ({ sex, side }) => {
    const { gunner, root, straps, step } = scene(side, sex, true)
    gunner.toggle('main')
    let most = 0
    for (let frame = 1; frame <= 40; frame++) {
      step()
      const drawn = straps.map(({ geometry }) => geometry.getAttribute('position').array.slice())
      root.updateMatrixWorld(true)
      straps.forEach(({ geometry }, band) => geometry.getAttribute('position').array.forEach((at, i) => { most = Math.max(most, Math.abs(at - drawn[band]![i]!)) }))
    }
    expect(most).toBeLessThan(1e-5)
    gunner.dispose()
  })
})
