import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { HAND_FIST } from '@adatechnology/game-contracts'
import type { HandPose, HandTargets } from '@adatechnology/game-contracts'

import { ATTACK_CLIPS } from '@adatechnology/game-characters-people'

import { HAND_GROUP_BASIS, RICH_HEIGHT_NORM, createPlayerAvatar, type ReachView } from '../src'

// Hand targets the weapons module of game-weapons-three gives the room (world space), scaled to the normalised 1.80 m body (Spec 012 R1).
const EYE = new THREE.Vector3(0, 1.7 * RICH_HEIGHT_NORM, 0)
const scalePose = (p: HandPose): HandPose => ({
  position: [p.position[0] * RICH_HEIGHT_NORM, p.position[1] * RICH_HEIGHT_NORM, p.position[2] * RICH_HEIGHT_NORM],
  quaternion: p.quaternion,
})
const HOLDS: Record<string, HandTargets> = {
  glock_17: {
    R: scalePose({ position: [0.1255, 1.5236, -0.4301], quaternion: [0.4024, 0.4024, -0.5814, 0.5814] }),
    L: scalePose({ position: [0.0745, 1.4843, -0.4153], quaternion: [-0.5814, 0.5814, 0.4024, 0.4024] }),
  },
  shotgun_pump_12: {
    R: scalePose({ position: [0.214, 1.4634, -0.4806], quaternion: [0.4197, 0.4197, -0.5691, 0.5691] }),
    L: scalePose({ position: [0.2, 1.47, -0.666], quaternion: [1, 0, 0, 0] }),
  },
  axe: { R: scalePose({ position: [0.2, 1.5015, -0.2362], quaternion: [0.7071, 0.7071, 0, 0] }), L: null },
}

/** The same hold with the look turned up (positive) or down about the eye, as the weapon follows the camera. */
const pitched = (targets: HandTargets, pitch: number): HandTargets => {
  const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), pitch)
  const pose = (hand: HandPose | null | undefined): HandPose | null => {
    if (!hand) return null
    const position = new THREE.Vector3(...hand.position).sub(EYE).applyQuaternion(turn).add(EYE)
    const quaternion = new THREE.Quaternion(...hand.quaternion).premultiply(turn)
    return { position: [position.x, position.y, position.z], quaternion: [quaternion.x, quaternion.y, quaternion.z, quaternion.w] }
  }
  return { R: pose(targets.R), L: pose(targets.L) }
}

const standing = (): ReturnType<typeof createPlayerAvatar> => {
  const avatar = createPlayerAvatar(THREE, { cascade: false })
  avatar.root.rotation.set(0, Math.PI, 0) // as the room turns it: the body's front is +z, the look -z
  return avatar
}
const handGroup = (avatar: ReturnType<typeof createPlayerAvatar>, side: 'R' | 'L'): THREE.Object3D =>
  ((side === 'R' ? avatar.rig.arms[1]! : avatar.rig.arms[0]!).el as unknown as THREE.Object3D).getObjectByName(`hand_group_${side}`)!
const elbowBend = (avatar: ReturnType<typeof createPlayerAvatar>, side: 'R' | 'L'): number => -(side === 'R' ? avatar.rig.arms[1]! : avatar.rig.arms[0]!).el.rotation.x
const palmMiss = (avatar: ReturnType<typeof createPlayerAvatar>, side: 'R' | 'L', pose: HandPose): number =>
  handGroup(avatar, side).localToWorld(new THREE.Vector3(0, -0.042, 0)).distanceTo(new THREE.Vector3(...pose.position))

describe('third-person reach: shoulder, elbow and wrist to the tool in the hands', () => {
  for (const [weapon, hold] of Object.entries(HOLDS)) {
    for (const pitch of [-0.3, 0, 0.3]) {
      it(`${weapon} at pitch ${pitch}: each palm on its grip, the elbow bent`, () => {
        const avatar = standing()
        const targets = pitched(hold, pitch)
        avatar.update(1 / 60, { armed: weapon !== 'axe', pitch: -pitch })
        avatar.reach(targets)
        avatar.root.updateMatrixWorld(true)
        for (const side of ['R', 'L'] as const) {
          const pose = targets[side]
          if (!pose) continue
          expect(palmMiss(avatar, side, pose)).toBeLessThan(0.025) // within half a palm
          expect(elbowBend(avatar, side)).toBeGreaterThan(0.3)
          expect(elbowBend(avatar, side)).toBeLessThan(2.51)
        }
      })
    }
  }

  it('a hold out of the arm\'s range (the look far up or down) stops each joint at its limit, never a locked elbow', () => {
    for (const [weapon, hold] of Object.entries(HOLDS)) {
      for (const pitch of [-0.6, 0.6]) {
        const avatar = standing()
        avatar.update(1 / 60, { armed: weapon !== 'axe', pitch: -pitch })
        avatar.reach(pitched(hold, pitch))
        for (const side of ['R', 'L'] as const) {
          if (!hold[side]) continue
          expect(elbowBend(avatar, side)).toBeGreaterThanOrEqual(0.12 - 1e-9)
          expect(elbowBend(avatar, side)).toBeLessThanOrEqual(2.5 + 1e-9)
        }
      }
    }
  })

  it('the support arm of a shotgun no longer locks straight, the chest turns it forward', () => {
    const avatar = standing()
    avatar.update(1 / 60, { armed: true, pitch: 0 })
    const straight = elbowBend(avatar, 'L')
    avatar.reach(HOLDS.shotgun_pump_12!)
    expect(straight).toBeLessThan(0.15)
    expect(elbowBend(avatar, 'L')).toBeGreaterThan(0.4)
    expect(avatar.rig.upper.rotation.y).toBeLessThan(-0.1)
  })

  it('the next update gets back the pose it gave, and null, a strike or a fall leave the arms alone', () => {
    const avatar = standing()
    avatar.update(1 / 60, { armed: true, pitch: 0 })
    const posed = avatar.rig.arms.map((arm) => arm.el.rotation.x)
    const chest = avatar.rig.upper.rotation.y
    avatar.reach(HOLDS.shotgun_pump_12!)
    avatar.update(0, { armed: true, pitch: 0 })
    expect(avatar.rig.arms.map((arm) => arm.el.rotation.x)).toEqual(posed)
    expect(avatar.rig.upper.rotation.y).toBe(chest)
    avatar.reach(null)
    expect(avatar.rig.arms.map((arm) => arm.el.rotation.x)).toEqual(posed)
    avatar.play(ATTACK_CLIPS.find((clip) => clip.id === 'punch_right')!)
    avatar.update(1 / 60, { armed: true, pitch: 0 })
    const striking = avatar.rig.arms.map((arm) => arm.el.rotation.x)
    avatar.reach(HOLDS.shotgun_pump_12!)
    expect(avatar.rig.arms.map((arm) => arm.el.rotation.x)).toEqual(striking)
  })
})

describe('reach seen from the body\'s own eyes (view)', () => {
  const eyes = (): THREE.PerspectiveCamera => {
    const camera = new THREE.PerspectiveCamera()
    camera.position.copy(EYE)
    camera.updateMatrixWorld(true)
    return camera
  }
  const far = (x: number, z: number): HandTargets => ({
    R: { position: [-x, 1.45, z], quaternion: [0.4024, 0.4024, -0.5814, 0.5814] },
    L: { position: [x, 1.45, z], quaternion: [-0.5814, 0.5814, 0.4024, 0.4024] },
  })
  const reached = (targets: HandTargets, view?: ReachView | null): ReturnType<typeof createPlayerAvatar> => {
    const avatar = standing()
    avatar.update(1 / 60, { armed: true, pitch: 0 })
    avatar.reach(targets, view)
    avatar.root.updateMatrixWorld(true)
    return avatar
  }
  const handDepth = (avatar: ReturnType<typeof createPlayerAvatar>, side: 'R' | 'L'): number =>
    -handGroup(avatar, side).localToWorld(new THREE.Vector3(0, -0.042, 0)).z

  it('a hand far out in front keeps the elbow bent past the reach bend instead of straightening', () => {
    const targets = far(0.15, -1.1)
    const free = reached(targets)
    const viewed = reached(targets, { camera: eyes() })
    for (const [side, bend] of [['R', 1.35], ['L', 0.95]] as const) {
      expect(elbowBend(free, side)).toBeLessThan(bend - 0.1)
      expect(elbowBend(viewed, side)).toBeGreaterThanOrEqual(bend - 0.02)
    }
    expect(handDepth(viewed, 'R')).toBeLessThan(handDepth(free, 'R') + 1e-9) // the hand stops short of the target
  })

  it('the bend is configurable', () => {
    const avatar = reached(far(0.15, -1.1), { camera: eyes(), reachBend: [0.6, 0.6] })
    expect(elbowBend(avatar, 'R')).toBeGreaterThanOrEqual(0.58)
    expect(elbowBend(avatar, 'R')).toBeLessThan(1.2)
  })

  it('a hand behind a wall stays its reach and a margin in front of it', () => {
    const wall = 0.3
    const contact = (_o: number[], _d: number[], max: number): number | null => (wall <= max ? wall : null)
    const targets = far(0.15, -0.8)
    const free = reached(targets, { camera: eyes() })
    const kept = reached(targets, { camera: eyes(), keepOutside: { contact: contact as never } })
    expect(handDepth(free, 'R')).toBeGreaterThan(wall + 0.05)
    expect(handDepth(kept, 'R')).toBeLessThan(wall - 0.005 + 0.01)
    expect(handDepth(kept, 'R')).toBeGreaterThan(0.2)
    const wider = reached(targets, { camera: eyes(), keepOutside: { contact: contact as never, margin: 0.05 } })
    expect(handDepth(wider, 'R')).toBeLessThan(handDepth(kept, 'R') - 0.03)
  })

  it('a hand pulled back by a wall at 0.1 m stops at 0.12 m from the eye, never nearer', () => {
    const targets: HandTargets = { R: { position: [-0.15, 1.45, -0.6], quaternion: [0.4024, 0.4024, -0.5814, 0.5814] }, L: null }
    const contact = (): number | null => 0.1
    const loose = reached(targets, { camera: eyes() })
    const kept = reached(targets, { camera: eyes(), keepOutside: { contact: contact as never } })
    expect(handDepth(loose, 'R')).toBeGreaterThan(0.4)
    expect(handDepth(kept, 'R')).toBeGreaterThan(0.1)
    expect(handDepth(kept, 'R')).toBeLessThan(0.16)
    const nearest = reached(targets, { camera: eyes(), keepOutside: { contact: contact as never, nearest: 0.3 } })
    expect(handDepth(nearest, 'R')).toBeGreaterThan(0.27)
  })

  it('without a view nothing changes', () => {
    const targets = far(0.15, -1.1)
    const plain = reached(targets)
    for (const view of [undefined, null]) {
      const same = reached(targets, view)
      expect(same.rig.arms.map((arm) => [(arm.g as unknown as THREE.Object3D).quaternion.toArray(), arm.el.rotation.x])).toEqual(plain.rig.arms.map((arm) => [(arm.g as unknown as THREE.Object3D).quaternion.toArray(), arm.el.rotation.x]))
      expect(same.rig.upper.rotation.y).toBe(plain.rig.upper.rotation.y)
    }
  })
})

describe('third-person reach: the fingers close around what the tool asks for', () => {
  const curl = (avatar: ReturnType<typeof createPlayerAvatar>, side: 'R' | 'L'): number => {
    let total = 0
    handGroup(avatar, side).traverse((node) => {
      if (node.name !== `hand_group_${side}`) total += Math.abs(node.rotation.z)
    })
    return total
  }

  it('a hand with a grip of 0.9 closes more than the open hand, and the one with none stays open', () => {
    const avatar = standing()
    avatar.update(1 / 60, { speed: 0, running: false, crouch: false, down: false, armed: false, pitch: 0 })
    const open = curl(avatar, 'R')
    const openLeft = curl(avatar, 'L')
    const hold: HandTargets = { R: HOLDS.axe!.R, L: { position: [0.15, 1.5, -0.3], quaternion: [0.7071, 0.7071, 0, 0] }, grip: 0.9, gripL: 0.9 }
    avatar.reach(hold)
    expect(curl(avatar, 'R')).toBeGreaterThan(open * 4)
    expect(curl(avatar, 'L')).toBeGreaterThan(openLeft * 4)
    avatar.update(1 / 60, { speed: 0, running: false, crouch: false, down: false, armed: false, pitch: 0 })
    avatar.reach({ R: HOLDS.axe!.R, L: null, grip: 0.9 })
    expect(curl(avatar, 'R')).toBeGreaterThan(open * 4)
    expect(curl(avatar, 'L')).toBeLessThan(openLeft * 2)
  })
})


describe('the elbow goes round to keep the hand on its grip, smoothly', () => {
  // the hand's turn as the arm left it: the hand group's world turn in the HandPose frame (arm-reach.ts `handFrame`)
  const GROUP_TO_POSE = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, -1, 0), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, -1)))
  const drawnTurn = (avatar: ReturnType<typeof createPlayerAvatar>): THREE.Quaternion => handGroup(avatar, 'R').getWorldQuaternion(new THREE.Quaternion()).multiply(GROUP_TO_POSE)
  // a pistol held at the body's own shoulder, as game-weapons-three's BODY_HOLD places it: its grip toward the middle of the chest, a little low, at the reach of bent arms
  const pistolAtShoulder = (avatar: ReturnType<typeof createPlayerAvatar>, pitch = 0): HandPose => {
    avatar.root.updateMatrixWorld(true)
    const shoulder = (avatar.rig.arms[1]!.g as unknown as THREE.Object3D).getWorldPosition(new THREE.Vector3())
    const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), pitch)
    const grip = new THREE.Vector3(-0.15, -0.04, -0.42).applyQuaternion(turn).add(shoulder)
    const quaternion = new THREE.Quaternion(...HOLDS.glock_17!.R!.quaternion).premultiply(turn)
    return { position: [grip.x, grip.y, grip.z], quaternion: [quaternion.x, quaternion.y, quaternion.z, quaternion.w] }
  }

  it('keeps the pistol grip\'s turn (thumb up, the back of the hand out) where the default elbow left the hand turned off it', () => {
    const avatar = standing()
    let target: HandPose | null = null
    for (let frame = 0; frame < 10; frame++) {
      avatar.update(1 / 60, { armed: true, pitch: 0 })
      target = pistolAtShoulder(avatar)
      avatar.reach({ R: target, L: null })
    }
    avatar.root.updateMatrixWorld(true)
    expect(drawnTurn(avatar).angleTo(new THREE.Quaternion(...target!.quaternion))).toBeLessThan(15 * (Math.PI / 180))
  })

  it('a hand that moves a little moves the elbow and the hand a little: no jump from one frame to the next as the hold sweeps up and down', () => {
    const avatar = standing()
    let previous: { elbow: THREE.Vector3; turn: THREE.Quaternion } | null = null
    let worstElbow = 0
    let worstTurn = 0
    for (let frame = 0; frame <= 120; frame++) {
      const pitch = -0.5 + frame / 120
      avatar.update(1 / 60, { armed: true, pitch: -pitch })
      avatar.reach({ R: pistolAtShoulder(avatar, pitch), L: null })
      avatar.root.updateMatrixWorld(true)
      const elbow = (avatar.rig.arms[1]!.el as unknown as THREE.Object3D).getWorldPosition(new THREE.Vector3())
      const turn = drawnTurn(avatar)
      if (previous) {
        worstElbow = Math.max(worstElbow, elbow.distanceTo(previous.elbow))
        worstTurn = Math.max(worstTurn, turn.angleTo(previous.turn))
      }
      previous = { elbow, turn }
    }
    // the look sweeps 1 rad over 120 frames (0.5° a frame): the elbow moves under 2 cm and the hand under 3° a frame
    expect(worstElbow).toBeLessThan(0.02)
    expect(worstTurn).toBeLessThan(3 * (Math.PI / 180))
  })
})

describe('the third-person reach makes nothing per frame (CLAUDE.md §15)', () => {
  it('reaching both hands to a gun, frame after frame, makes no Vector3 or Quaternion once warm', () => {
    const made = { vector: 0, quaternion: 0 }
    let counting = false
    let measuring = false
    class CountingVector extends THREE.Vector3 {
      constructor(...args: ConstructorParameters<typeof THREE.Vector3>) {
        super(...args)
        if (counting) made.vector++
      }
    }
    class CountingQuaternion extends THREE.Quaternion {
      constructor(...args: ConstructorParameters<typeof THREE.Quaternion>) {
        super(...args)
        if (counting) made.quaternion++
      }
    }
    const three = { ...THREE, Vector3: CountingVector, Quaternion: CountingQuaternion } as unknown as typeof THREE
    const avatar = createPlayerAvatar(three, { cascade: false })
    avatar.root.rotation.set(0, Math.PI, 0)
    const reachFrames = (frames: number): void => {
      for (let frame = 0; frame < frames; frame++) {
        avatar.update(1 / 60, { armed: true, pitch: 0 })
        const targets = pitched(HOLDS.shotgun_pump_12!, Math.sin(frame / 10) * 0.3)
        counting = measuring
        avatar.reach(targets)
        counting = false
      }
    }
    reachFrames(10)
    measuring = true
    reachFrames(30)
    expect(made).toEqual({ vector: 0, quaternion: 0 })
  })
})

describe('the forearm takes the hand\'s roll, the wrist only bends', () => {
  const elbowOf = (avatar: ReturnType<typeof createPlayerAvatar>, side: 'R' | 'L'): THREE.Vector3 =>
    ((side === 'R' ? avatar.rig.arms[1]! : avatar.rig.arms[0]!).el as unknown as THREE.Object3D).getWorldPosition(new THREE.Vector3())
  /** A hand's `HandPose` axes in its hand group (`HAND_GROUP_BASIS`): the group's world turn is the pose's times the inverse of this. */
  const poseAxes = (side: 'R' | 'L'): THREE.Quaternion => {
    const { x, y, z } = HAND_GROUP_BASIS[side]
    return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(...x), new THREE.Vector3(...y), new THREE.Vector3(...z)))
  }
  /** The right axe hold, or for the left hand its mirror image across the body's middle plane: the right hand group's turn mirrored, as the left hand is the right one's mirror. */
  const axeHold = (side: 'R' | 'L'): HandPose => {
    const right = HOLDS.axe!.R!
    if (side === 'R') return right
    const group = new THREE.Quaternion(...right.quaternion).multiply(poseAxes('R').invert())
    const left = new THREE.Quaternion(group.x, -group.y, -group.z, group.w).multiply(poseAxes('L'))
    return { position: [-right.position[0], right.position[1], right.position[2]], quaternion: [left.x, left.y, left.z, left.w] }
  }
  const reached = (side: 'R' | 'L', pose: HandPose): ReturnType<typeof createPlayerAvatar> => {
    const avatar = standing()
    for (let frame = 0; frame < 10; frame++) {
      avatar.update(1 / 60, { armed: false, pitch: 0 })
      avatar.reach({ R: side === 'R' ? pose : null, L: side === 'L' ? pose : null, working: side })
    }
    avatar.root.updateMatrixWorld(true)
    return avatar
  }

  for (const side of ['R', 'L'] as const) {
    it(`${side}: a grip turned 70 degrees about the forearm (pronation, supination) is reached within 1 cm, the hand turned with it`, () => {
      const held = axeHold(side)
      const before = reached(side, held)
      const axis = handGroup(before, side).getWorldPosition(new THREE.Vector3()).sub(elbowOf(before, side)).normalize()
      const turned = handGroup(before, side).getWorldQuaternion(new THREE.Quaternion())
      for (const roll of [70, -70]) {
        // the mirror image of a turn about the forearm is the opposite turn
        const about = new THREE.Quaternion().setFromAxisAngle(axis, ((side === 'R' ? roll : -roll) * Math.PI) / 180)
        const quaternion = new THREE.Quaternion(...held.quaternion).premultiply(about)
        const pose: HandPose = { position: held.position, quaternion: [quaternion.x, quaternion.y, quaternion.z, quaternion.w] }
        const after = reached(side, pose)
        expect(palmMiss(after, side, pose), `palm off the grip rolled ${roll}°`).toBeLessThan(0.01)
        const wanted = turned.clone().premultiply(about)
        expect(handGroup(after, side).getWorldQuaternion(new THREE.Quaternion()).angleTo(wanted), `hand off the turn rolled ${roll}°`).toBeLessThan((5 * Math.PI) / 180)
      }
    })
  }
})

describe('a support fist on a round shaft lets it turn inside: the roll its forearm cannot give', () => {
  // the left hand on a shaft across its fist (its HandPose z); the grip turned 140 degrees about the shaft, far past the forearm's 92
  const ROLL = (140 * Math.PI) / 180
  const grip: HandPose = { position: [-0.12 * RICH_HEIGHT_NORM, 1.3 * RICH_HEIGHT_NORM, -0.3 * RICH_HEIGHT_NORM], quaternion: [0.7071, 0.7071, 0, 0] }
  const turn = new THREE.Quaternion(...grip.quaternion)
  const along = new THREE.Vector3(0, 0, 1).applyQuaternion(turn)
  const palm = new THREE.Vector3(...grip.position)
  /** Where the shaft runs in a closed fist with this palm and turn (`HAND_FIST`). */
  const hollowOf = (at: THREE.Vector3, turned: THREE.Quaternion): THREE.Vector3 => new THREE.Vector3(HAND_FIST.along, -HAND_FIST.depth, 0).applyQuaternion(turned).add(at)
  const axis = new THREE.Line3(hollowOf(palm, turn).addScaledVector(along, -1), hollowOf(palm, turn).addScaledVector(along, 1))
  const about = new THREE.Quaternion().setFromAxisAngle(along, ROLL)
  const hollow = hollowOf(palm, turn)
  const rolledPalm = palm.clone().sub(hollow).applyQuaternion(about).add(hollow)
  const rolledTurn = turn.clone().premultiply(about)
  const rolled: HandPose = { position: [rolledPalm.x, rolledPalm.y, rolledPalm.z], quaternion: [rolledTurn.x, rolledTurn.y, rolledTurn.z, rolledTurn.w] }
  const shaft = (round: boolean): NonNullable<HandTargets['slideL']> => {
    const from = rolledPalm.clone().addScaledVector(along, 0.12)
    const to = rolledPalm.clone().addScaledVector(along, -0.12)
    return { from: [from.x, from.y, from.z], to: [to.x, to.y, to.z], ...(round ? { round: true } : {}) }
  }
  const { x, y, z } = HAND_GROUP_BASIS.L
  const groupToPose = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(...x), new THREE.Vector3(...y), new THREE.Vector3(...z)))
  /** The drawn left fist: how far the shaft's axis is from its hollow (0 with the shaft through the curled fingers), and how far its turn is from the one asked (radians). */
  const drawnFist = (round: boolean): { offShaft: number; offTurn: number; offGrip: number } => {
    const avatar = standing()
    for (let frame = 0; frame < 10; frame++) {
      avatar.update(1 / 60, { armed: false, pitch: 0 })
      avatar.reach({ R: null, L: rolled, slideL: shaft(round) })
    }
    avatar.root.updateMatrixWorld(true)
    const group = handGroup(avatar, 'L')
    const turned = group.getWorldQuaternion(new THREE.Quaternion()).multiply(groupToPose)
    const fist = hollowOf(group.localToWorld(new THREE.Vector3(0, -0.042, 0)), turned)
    const drawnPalm = group.localToWorld(new THREE.Vector3(0, -0.042, 0))
    return { offShaft: axis.closestPointToPoint(fist, false, new THREE.Vector3()).distanceTo(fist), offTurn: turned.angleTo(rolledTurn), offGrip: drawnPalm.distanceTo(rolledPalm) }
  }

  it('round: the fist turns on the shaft by all the forearm cannot give, the shaft through its hollow within 1 cm', () => {
    const fist = drawnFist(true)
    expect(fist.offShaft).toBeLessThan(0.01)
    // it went round the shaft by the whole shortfall: one turn by what lay about the shaft of the first one moved the palm 1.5 cm round it, all of it 4 cm
    expect(fist.offGrip).toBeGreaterThan(0.03)
  })

  it('flat or oval: the fist cannot spin in it, the forearm\'s range binds and the hand stays turned short of its grip', () => {
    const fist = drawnFist(false)
    expect(fist.offGrip, 'the palm went round the grip').toBeLessThan(0.005)
    expect(fist.offTurn).toBeGreaterThan((20 * Math.PI) / 180)
  })
})
