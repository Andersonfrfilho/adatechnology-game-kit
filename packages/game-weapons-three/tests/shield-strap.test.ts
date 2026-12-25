import { skeleton as pure } from '@adatechnology/game-characters'
import { createHeldRig, createLeanInto, createMannequin } from '@adatechnology/game-characters-three'
import { mannequinMeasuresOf, mannequinRowOf } from '@adatechnology/game-characters-three/testing'
import { SHIELDS, forArm } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createShieldInHand } from '../src'
import { forearmDepth } from '../src/models/shield'

// The shield hung from a fist alone (question of the owner, 2026-12-23): the forearm lies on a pad behind the panel, in a strap, and comes out of it only for the sling to take the shield.
const FRAME = 1 / 60
const shield = SHIELDS.ballistic_shield
/** How far off its pad the forearm may lie and still be in its strap, metres. */
const ON_PAD = 0.012
/** The most the elbow goes in a frame, metres: 4 m/s and a little. */
const JUMP = 0.07
/** The most the hand is off what it holds, metres. */
const OFF_BAR = 0.012

describe.each(['average_m', 'average_f'].flatMap((body) => (['L', 'R'] as const).map((side) => [body, side] as const)))('%s, shield on the %s arm', (body, side) => {
  const skeleton = pure.buildSkeleton(mannequinMeasuresOf(mannequinRowOf().find((entry) => entry.id === body)!))
  const make = () => {
    const held = createShieldInHand({ THREE, side })
    const rig = createHeldRig(skeleton, createMannequin(skeleton, { THREE }), held)
    const posed = pure.createPosedSkeleton(skeleton)
    const leanInto = createLeanInto(skeleton)
    const inShield = (joint: string): THREE.Vector3 =>
      new THREE.Vector3().fromArray(posed.position, skeleton.index.get(joint)! * 3).sub(held.placed.offset).applyQuaternion(held.placed.quaternion.clone().invert())
    const step = (): void => {
      held.update(FRAME)
      const pose = pure.createPose(skeleton)
      pure.poseSkeleton(skeleton, pose, posed, true)
      leanInto(pose, posed, held.lean)
      rig.apply(pose, posed, null, 0)
      pure.poseSkeleton(skeleton, pose, posed, false)
    }
    for (let i = 0; i < 60; i++) step()
    /** How far off the pad's depth the forearm is at the strap, and off its line. */
    const offPad = (): number => {
      const elbow = inShield(`elbow${side}`), wrist = inShield(`wrist${side}`)
      const line = new THREE.Vector3(0, Math.sin(shield.grip.lean), forArm(side, Math.cos(shield.grip.lean)))
      const strap = new THREE.Vector3(-forearmDepth(shield), shield.grip.at[1], forArm(side, shield.grip.at[2])).addScaledVector(line, -shield.forearm.along)
      return new THREE.Line3(elbow, wrist).closestPointToPoint(strap, true, new THREE.Vector3()).distanceTo(strap)
    }
    const flapTurn = (): number => {
      let most = 0
      held.model.traverse((part) => {
        if (part.name === 'forearm_strap') most = Math.max(most, Math.abs(part.rotation.z))
      })
      return most
    }
    return { held, rig, step, offPad, flapTurn, elbow: () => new THREE.Vector3().fromArray(posed.position, skeleton.index.get(`elbow${side}`)! * 3) }
  }

  it('has the forearm on the pad, the strap shut on it and the wrist straight', () => {
    const { rig, offPad, flapTurn } = make()
    expect(offPad()).toBeLessThan(ON_PAD)
    expect(flapTurn()).toBe(0)
    expect(rig.reach[side].positionError).toBeLessThan(0.003)
    expect(rig.reach[side].angleError).toBeLessThan(0.05)
  })

  it('strikes with the arm still strapped: the body takes the shield ahead', () => {
    const { held, step, offPad, flapTurn } = make()
    const from = held.placed.offset.z
    let most = 0
    expect(held.act('bash')).toBe(true)
    for (let i = 0; i < 40; i++) {
      step()
      most = Math.max(most, held.placed.offset.z - from)
      expect(offPad(), `frame ${i}`).toBeLessThan(ON_PAD)
      expect(flapTurn(), `frame ${i}`).toBe(0)
    }
    expect(most).toBeGreaterThan(shield.attacks[0]!.reach * 0.85)
    expect(Math.abs(held.placed.offset.z - from)).toBeLessThan(0.003)
  })

  it('comes out of the strap for the sling and back into it, the hand on the bar or on the sling all the way, with no jump', () => {
    const { held, rig, step, offPad, flapTurn, elbow } = make()
    let last = elbow()
    const until = (done: () => boolean, label: string): void => {
      for (let i = 0; i < 200 && !done(); i++) {
        step()
        const now = elbow()
        expect(now.distanceTo(last), `${label}, frame ${i}: the elbow`).toBeLessThan(JUMP)
        last = now
        if (held.keepsHand) expect(rig.reach[side].positionError, `${label}, frame ${i}: the hand`).toBeLessThan(OFF_BAR)
      }
      expect(done(), label).toBe(true)
    }
    expect(held.act('hang')).toBe(true)
    until(() => held.hung && !held.action, 'hung')
    expect(flapTurn()).toBeGreaterThan(1)
    expect(held.act('take')).toBe(true)
    until(() => !held.action, 'taken')
    for (let i = 0; i < 30; i++) step()
    expect(offPad()).toBeLessThan(ON_PAD)
    expect(flapTurn()).toBe(0)
  })
})
