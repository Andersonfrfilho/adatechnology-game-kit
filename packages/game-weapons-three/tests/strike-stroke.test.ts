/**
 * The stroke of a blow is a rigid swing (specs/golpe-na-mira-design.md §2.4): from the strike's start to the impact the grip turns about the pivot on a circle the body's trial
 * accepted at the impact, the striking part lands on the decided point exactly with the tool along the radius and its edge across the sweep, and its velocity there is the swing's
 * own (the edge leads, by construction, not by tuning). The wrist lag turns the tool back about the grip before the impact and is gone at it; a thrust drives the striking part
 * straight along the aim. The swing angle starts at rest and is fastest at the impact. Nothing is allocated per frame.
 */
import { describe, expect, it } from 'vitest'
import * as THREE from 'three'

import { MELEE_FAMILIES, sweepOf } from '@adatechnology/game-weapons'

import { createStrikeStroke, sweepInto, swingAngle } from '../src/fx/strike-stroke'
import type { StrikeAim } from '../src/fx/strike-stroke'

const PIVOT = new THREE.Vector3(0.2, 1.4, 0)
const POINT = new THREE.Vector3(0.1, 1.2, -0.85)
const AIM = POINT.clone().sub(new THREE.Vector3(0, 1.6, 0)).normalize()
const SWEEP = new THREE.Vector3(-0.7, -0.7, 0).normalize()
const STRIKE_LOCAL = new THREE.Vector3(0.6, 0, 0.02)
const GRIP_LOCAL = new THREE.Vector3(0.08, 0, 0)
const WIND_UP = 1.6
const FOLLOW = 0.8

const aimOf = (over: Partial<StrikeAim> = {}): StrikeAim => ({
  pivot: PIVOT, point: POINT, aim: AIM, sweep: SWEEP, path: 'arc', tilt: 0, windUp: WIND_UP, follow: FOLLOW, wristLag: 0, strikeLocal: STRIKE_LOCAL, gripLocal: GRIP_LOCAL, ...over,
})

/** Where the striking part is for a tool pose. */
const headOf = (pose: { grip: THREE.Vector3; quaternion: THREE.Quaternion }): THREE.Vector3 =>
  STRIKE_LOCAL.clone().sub(GRIP_LOCAL).applyQuaternion(pose.quaternion).add(pose.grip)

const poseOut = () => ({ grip: new THREE.Vector3(), quaternion: new THREE.Quaternion() })

describe('the stroke of a blow', () => {
  it('lands the striking part on the decided point, the tool along the radius and its edge across the sweep', () => {
    const stroke = createStrikeStroke(THREE)
    stroke.aimAt(aimOf())
    const pose = stroke.at(0, poseOut())
    expect(headOf(pose).distanceTo(POINT)).toBeLessThan(1e-6)
    const along = new THREE.Vector3(1, 0, 0).applyQuaternion(pose.quaternion)
    expect(along.dot(POINT.clone().sub(PIVOT).normalize())).toBeGreaterThan(1 - 1e-6)
    const edge = new THREE.Vector3(0, 0, 1).applyQuaternion(pose.quaternion)
    const across = SWEEP.clone().addScaledVector(along, -SWEEP.dot(along)).normalize()
    expect(edge.dot(across)).toBeGreaterThan(1 - 1e-6)
  })

  it('swings the grip on the circle the trial accepted: nothing stretches', () => {
    const stroke = createStrikeStroke(THREE)
    stroke.aimAt(aimOf({ wristLag: 1.2 }))
    const radius = stroke.at(0, poseOut()).grip.distanceTo(PIVOT)
    for (let theta = WIND_UP; theta >= -FOLLOW; theta -= 0.1) expect(stroke.at(theta, poseOut()).grip.distanceTo(PIVOT), `θ ${theta.toFixed(1)}`).toBeCloseTo(radius, 6)
  })

  it('the edge leads into the impact: the striking part moves along the edge', () => {
    const stroke = createStrikeStroke(THREE)
    stroke.aimAt(aimOf({ wristLag: 1.2 }))
    const step = 1e-4
    const before = headOf(stroke.at(step, poseOut()))
    const after = headOf(stroke.at(-step, poseOut()))
    const velocity = after.sub(before).normalize()
    const edge = new THREE.Vector3(0, 0, 1).applyQuaternion(stroke.at(0, poseOut()).quaternion)
    expect(velocity.dot(edge)).toBeGreaterThan(0.99)
  })

  it('the tool turns through the whole swing angle and the grip through all of it but the wrist lag (the contract measures both so: attack-strokes-measured)', () => {
    const plain = createStrikeStroke(THREE)
    plain.aimAt(aimOf())
    const lagged = createStrikeStroke(THREE)
    lagged.aimAt(aimOf({ wristLag: 1.2 }))
    const atImpact = lagged.at(0, poseOut())
    const start = { plain: plain.at(WIND_UP, poseOut()), lagged: lagged.at(WIND_UP, poseOut()) }
    expect(start.lagged.quaternion.angleTo(atImpact.quaternion), 'the tool turned the swing angle').toBeCloseTo(WIND_UP, 5)
    expect(start.lagged.quaternion.angleTo(start.plain.quaternion), 'as the tool with no lag').toBeLessThan(1e-6)
    const swept = start.lagged.grip.clone().sub(PIVOT).angleTo(atImpact.grip.clone().sub(PIVOT))
    expect(swept, 'the grip swept the swing angle less the lag').toBeCloseTo(WIND_UP - 1.2, 5)
    expect(atImpact.quaternion.angleTo(plain.at(0, poseOut()).quaternion)).toBeLessThan(1e-6)
  })

  it('the edge leads the striking part over the whole strike, from its start to the impact (edge-forward measures that chord), for every arc of the families that cuts with an edge', () => {
    for (const family of MELEE_FAMILIES) {
      for (const attack of family.attacks) {
        // a blunt head has no edge to lead with: at the impact it moves along the swing (the test above); its whole strike may sweep from behind the shoulder
        if (attack.stroke.path !== 'arc' || attack.with !== 'edge') continue
        // the grip at a grown arm's reach from the pivot, the striking part from a short blade's to a long haft's length beyond it
        for (const lever of [0.12, 0.3, 0.6, 0.8]) {
          const strike = new THREE.Vector3(GRIP_LOCAL.x + lever, 0, 0)
          const stroke = createStrikeStroke(THREE)
          stroke.aimAt(aimOf({ windUp: attack.stroke.windUpTurn, follow: attack.stroke.followTurn, wristLag: attack.stroke.wristLag, strikeLocal: strike }))
          const head = (pose: { grip: THREE.Vector3; quaternion: THREE.Quaternion }): THREE.Vector3 => strike.clone().sub(GRIP_LOCAL).applyQuaternion(pose.quaternion).add(pose.grip)
          const impact = stroke.at(0, poseOut())
          const way = head(impact).sub(head(stroke.at(attack.stroke.windUpTurn, poseOut()))).normalize()
          const edge = new THREE.Vector3(0, 0, 1).applyQuaternion(impact.quaternion)
          expect(edge.dot(way), `${family.id}/${attack.id}, ${lever} m beyond the grip`).toBeGreaterThan(0.5)
        }
      }
    }
  })

  it('takes the turn the arm gives at the impact about the striking point, and swings so the turned edge leads', () => {
    const stroke = createStrikeStroke(THREE)
    const armTurn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0.3, 0.8, -0.5).normalize(), 0.7)
    stroke.aimAt(aimOf({ wristLag: 1.2, armTurn }))
    const impact = stroke.at(0, poseOut())
    expect(headOf(impact).distanceTo(POINT), 'the striking part stays on the point').toBeLessThan(1e-6)
    const plain = createStrikeStroke(THREE)
    plain.aimAt(aimOf({ wristLag: 1.2 }))
    expect(impact.quaternion.angleTo(plain.at(0, poseOut()).quaternion.clone().premultiply(armTurn)), 'turned as the arm gives').toBeLessThan(1e-6)
    const edge = new THREE.Vector3(0, 0, 1).applyQuaternion(impact.quaternion)
    const radial = POINT.clone().sub(PIVOT).normalize()
    const velocity = headOf(stroke.at(-1e-4, poseOut())).sub(headOf(stroke.at(1e-4, poseOut()))).normalize()
    expect(velocity.dot(edge), 'the edge leads as far as it stands across the radius').toBeCloseTo(Math.sqrt(1 - edge.dot(radial) ** 2), 3)
  })

  it('a thrust drives the striking part straight along the aim', () => {
    const stroke = createStrikeStroke(THREE)
    stroke.aimAt(aimOf({ path: 'thrust', windUp: 0.15, follow: 0.03 }))
    const atImpact = stroke.at(0, poseOut())
    expect(headOf(atImpact).distanceTo(POINT)).toBeLessThan(1e-6)
    expect(new THREE.Vector3(1, 0, 0).applyQuaternion(atImpact.quaternion).dot(AIM)).toBeGreaterThan(1 - 1e-6)
    const drawn = headOf(stroke.at(0.15, poseOut()))
    expect(drawn.distanceTo(POINT.clone().addScaledVector(AIM, -0.15))).toBeLessThan(1e-6)
    expect(stroke.at(0.15, poseOut()).quaternion.angleTo(atImpact.quaternion)).toBeLessThan(1e-6)
  })

  it('the swing starts at rest and is fastest at the impact, then carries on to the follow-through', () => {
    expect(swingAngle(WIND_UP, FOLLOW, 'strike', 0)).toBe(WIND_UP)
    expect(swingAngle(WIND_UP, FOLLOW, 'strike', 1)).toBe(0)
    expect(swingAngle(WIND_UP, FOLLOW, 'follow', 1)).toBe(-FOLLOW)
    const speed = (at: number): number => Math.abs(swingAngle(WIND_UP, FOLLOW, 'strike', at + 1e-4) - swingAngle(WIND_UP, FOLLOW, 'strike', at)) / 1e-4
    expect(speed(0)).toBeLessThan(0.01)
    for (let at = 0.1; at < 0.99; at += 0.1) expect(speed(at + 0.05), `${at.toFixed(1)}`).toBeGreaterThan(speed(at))
  })

  it('sweeps across the view the way the family does, mirrored for a left hand, tilted with the aim', () => {
    const share = { right: -0.7, up: -0.7 }
    const level = new THREE.Vector3(0.6, 0, -0.8)
    const got = sweepInto(share, level, false, new THREE.Vector3())
    expect(got.toArray().map((x) => Number(x.toFixed(6)))).toEqual(sweepOf('slash', [0.6, 0, -0.8])!.map((x) => Number(x.toFixed(6))))
    const left = sweepInto(share, level, true, new THREE.Vector3())
    expect(left.y).toBeCloseTo(got.y, 6)
    expect(left.x).toBeCloseTo(-got.x, 6)
    const down = new THREE.Vector3(0, -0.6, -0.8)
    expect(sweepInto({ right: 0, up: 1 }, down, false, new THREE.Vector3()).dot(down)).toBeCloseTo(0, 6)
  })

  it('allocates nothing per frame', () => {
    let made = 0
    class CountedVector3 extends THREE.Vector3 { constructor(x?: number, y?: number, z?: number) { super(x, y, z); made++ } }
    class CountedQuaternion extends THREE.Quaternion { constructor(x?: number, y?: number, z?: number, w?: number) { super(x, y, z, w); made++ } }
    const counted = { ...THREE, Vector3: CountedVector3, Quaternion: CountedQuaternion } as unknown as typeof THREE
    const stroke = createStrikeStroke(counted)
    const out = poseOut()
    stroke.aimAt(aimOf({ wristLag: 1.2 }))
    made = 0
    for (let frame = 0; frame < 200; frame++) {
      stroke.aimAt(aimOf({ wristLag: 1.2 }))
      stroke.at(swingAngle(WIND_UP, FOLLOW, 'strike', frame / 200), out)
    }
    expect(made).toBe(0)
  })
})
