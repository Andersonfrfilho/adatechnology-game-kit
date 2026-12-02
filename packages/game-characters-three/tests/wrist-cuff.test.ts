import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createRng } from '@adatechnology/game-characters'
import { FIRST_PERSON_RIG, HAND_GROUP_BASIS, createFirstPersonArms, createPersonBuilder, createPlayerAvatar, wristAnglesOf, wristReachOf } from '../src'
import type { PersonSpec } from '../src'

// The hand comes out of the sleeve at the wrist: across the wrist's whole range (flexion, extension and the two deviations) the hand's surface never goes through the sleeve's. The palm
// reached up into the cuff, as wide as the sleeve's end there and twice as thick as a palm, on a joint 2 cm off the forearm's axis, and a bent wrist pushed it out through the cloth: skin
// and sleeve cut each other in teeth round the cuff (owner, 2026-12-01, third person close up, both hands on a gun). Every body of the kit wears the same hand.

const DEGREE = Math.PI / 180
/** The turns of the hand group tried, about its z and its x (degrees, every 10): those inside the wrist's range (`wristReachOf` at most 1) are measured, up to its edge. */
const BENDS: ReadonlyArray<readonly [number, number]> = Array.from({ length: 19 }, (_, i) => (i - 9) * 10).flatMap((z) => Array.from({ length: 9 }, (_, j) => (j - 4) * 10).map((x) => [z * DEGREE, x * DEGREE] as const))
/** How far one surface may go through the other, metres (a rounding of the faces). */
const THROUGH = 0.0005

type Arm = { readonly side: 'R' | 'L'; readonly forearm: THREE.Object3D; readonly hand: THREE.Object3D }

const poseBasis = (side: 'R' | 'L'): THREE.Quaternion => {
  const { x, y, z } = HAND_GROUP_BASIS[side]
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(...x), new THREE.Vector3(...y), new THREE.Vector3(...z)))
}

/** The sleeve (or the bare forearm) of a forearm: its mesh along the forearm's length, and its radius at a height of the forearm read from its own rings (the flat middle of its faces). */
const sleeveOf = (forearm: THREE.Object3D): { readonly top: number; readonly bottom: number; readonly radiusAt: (y: number) => number } => {
  const meshes = forearm.children.filter((child) => (child as THREE.Mesh).isMesh) as THREE.Mesh[]
  const extent = (mesh: THREE.Mesh): THREE.Box3 => {
    mesh.geometry.computeBoundingBox()
    return mesh.geometry.boundingBox!.clone().applyMatrix4(mesh.matrix)
  }
  const sleeve = meshes.reduce((best, mesh) => (extent(mesh).getSize(new THREE.Vector3()).y > extent(best).getSize(new THREE.Vector3()).y ? mesh : best))
  const rings = new Map<number, { radius: number; count: number }>()
  const position = sleeve.geometry.getAttribute('position')
  const vertex = new THREE.Vector3()
  for (let i = 0; i < position.count; i++) {
    vertex.fromBufferAttribute(position, i).applyMatrix4(sleeve.matrix)
    const key = Math.round(vertex.y * 1e4)
    const ring = rings.get(key) ?? { radius: 0, count: 0 }
    ring.radius = Math.max(ring.radius, Math.hypot(vertex.x, vertex.z))
    ring.count++
    rings.set(key, ring)
  }
  const sorted = [...rings.entries()].map(([key, ring]) => ({ y: key / 1e4, radius: ring.radius * Math.cos(Math.PI / Math.max(3, ring.count - 1)) })).sort((a, b) => a.y - b.y)
  const box = extent(sleeve)
  const radiusAt = (y: number): number => {
    const above = sorted.findIndex((ring) => ring.y >= y)
    if (above <= 0) return sorted[Math.max(0, above)]!.radius
    const a = sorted[above - 1]!
    const b = sorted[above]!
    return a.radius + ((b.radius - a.radius) * (y - a.y)) / Math.max(1e-9, b.y - a.y)
  }
  return { top: box.max.y, bottom: box.min.y, radiusAt }
}

/** How deep the hand's surface goes through the sleeve's, in the forearm's frame: the edges of the hand's triangles that pass from inside the sleeve to outside it through its wall. */
const throughSleeve = (arm: Arm): number => {
  const { top, bottom, radiusAt } = sleeveOf(arm.forearm)
  const outOf = (point: THREE.Vector3): number | null => (point.y > top || point.y < bottom ? null : Math.hypot(point.x, point.z) - radiusAt(point.y))
  let worst = 0
  arm.hand.updateWorldMatrix(true, true)
  const toForearm = arm.forearm.matrixWorld.clone().invert()
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const sample = new THREE.Vector3()
  arm.hand.traverse((node) => {
    const mesh = node as THREE.Mesh
    if (!mesh.isMesh || !mesh.visible) return
    const position = mesh.geometry.getAttribute('position')
    const index = mesh.geometry.getIndex()
    const count = index ? index.count : position.count
    const vertexAt = (k: number, out: THREE.Vector3): THREE.Vector3 => out.fromBufferAttribute(position, index ? index.getX(k) : k).applyMatrix4(mesh.matrixWorld).applyMatrix4(toForearm)
    for (let k = 0; k < count; k += 3) {
      for (const [p, q] of [[0, 1], [1, 2], [2, 0]] as const) {
        vertexAt(k + p, a)
        vertexAt(k + q, b)
        let inside = 0
        let outside = 0
        for (let t = 0; t <= 8; t++) {
          const out = outOf(sample.lerpVectors(a, b, t / 8))
          if (out === null) continue
          inside = Math.min(inside, out)
          outside = Math.max(outside, out)
        }
        if (inside < 0 && outside > 0) worst = Math.max(worst, Math.min(-inside, outside))
      }
    }
  })
  return worst
}

/** The deepest the hand goes through the sleeve over the wrist's range, and where. */
const worstOver = (arm: Arm): { excess: number; at: string; measured: number } => {
  const worst = { excess: 0, at: '', measured: 0 }
  for (const [z, x] of BENDS) {
    arm.hand.rotation.set(x, 0, z)
    arm.forearm.updateWorldMatrix(true, true)
    const along = new THREE.Vector3(0, -1, 0).transformDirection(arm.forearm.matrixWorld)
    const turn = arm.hand.getWorldQuaternion(new THREE.Quaternion()).multiply(poseBasis(arm.side))
    if (wristReachOf(wristAnglesOf(THREE, { forearm: along, hand: turn, side: arm.side })) > 1.0001) continue
    worst.measured++
    const excess = throughSleeve(arm)
    if (excess > worst.excess) Object.assign(worst, { excess, at: `the hand turned ${(z / DEGREE).toFixed(0)}° about z and ${(x / DEGREE).toFixed(0)}° about x` })
  }
  arm.hand.rotation.set(0, 0, 0)
  return worst
}

const playerArms = (heightMetres?: number): Arm[] => {
  const avatar = createPlayerAvatar(THREE, { cascade: false, ...(heightMetres === undefined ? {} : { heightMetres }) })
  return (['R', 'L'] as const).map((side) => {
    const forearm = (side === 'R' ? avatar.rig.arms[1]! : avatar.rig.arms[0]!).el as unknown as THREE.Object3D
    return { side, forearm, hand: forearm.getObjectByName(`hand_group_${side}`)! }
  })
}

const SLEEVES = ['long', 'short', 'tank'] as const
const personArms = (sleeve: (typeof SLEEVES)[number], fem: boolean): Arm[] => {
  const spec = { skin: 0xc49070, hair: { s: 'short', c: 0x222222 }, top: { c: 0x445566, sl: sleeve }, pants: { c: 0x333333 }, shoes: 0x111111, ...(fem ? { fem: true } : {}) } as unknown as PersonSpec
  const person = createPersonBuilder(THREE, { random: createRng(5), detail: 2, createCanvas: () => document.createElement('canvas') }).build(spec)
  person.root.updateWorldMatrix(true, true)
  // the person's arms: [0] at +x (its left), [1] at -x (its right)
  return person.arms.map((arm, index) => ({ side: index === 0 ? ('L' as const) : ('R' as const), forearm: arm.el as unknown as THREE.Object3D, hand: arm.hg as unknown as THREE.Object3D }))
}

describe('the hand comes out of the sleeve at the wrist, in every body', () => {
  const bodies: Array<[string, () => Arm[]]> = [
    ['the player (1.80 m)', () => playerArms()],
    ['the player at 1.60 m', () => playerArms(1.6)],
    ...SLEEVES.flatMap((sleeve) => [false, true].map((fem): [string, () => Arm[]] => [`a person, ${sleeve} sleeves${fem ? ', a woman' : ''}`, () => personArms(sleeve, fem)])),
  ]
  it.each(bodies)("%s: across the wrist's range the hand's surface never goes through the sleeve's", (_, arms) => {
    for (const arm of arms()) {
      const worst = worstOver(arm)
      expect(worst.measured, `${arm.side} hand: poses inside the range were measured`).toBeGreaterThan(30)
      expect(worst.excess, `${arm.side} hand goes ${(worst.excess * 1000).toFixed(1)} mm through the sleeve at ${worst.at}`).toBeLessThan(THROUGH)
    }
  })

  it('the player wears long sleeves (its cuff is cloth against skin)', () => {
    expect(createPlayerAvatar(THREE, { cascade: false }).colors.longSleeves).toBe(true)
  })

  it("first person: across the wrist's range the hand's surface never goes through the cuff's or the forearm's", () => {
    const arms = createFirstPersonArms(THREE)
    const camera = new THREE.Object3D()
    camera.updateMatrixWorld(true)
    // the cuff and the forearm of the sleeve: cylinders standing on their base (local y from 0 up its length), the cuff the one as wide at both ends
    const segments = (): THREE.Mesh[] => {
      const found: THREE.Mesh[] = []
      arms.root.traverse((node) => {
        const mesh = node as THREE.Mesh
        if (!mesh.isMesh || !mesh.visible || mesh.geometry.type !== 'CylinderGeometry' || mesh.userData['length'] === undefined) return
        const params = (mesh.geometry as THREE.CylinderGeometry).parameters
        // the forearm (from the elbow's radius to the wrist's) and the cuff (the cuff's radius both ends)
        if (params.radiusTop === FIRST_PERSON_RIG.radius.wrist || params.radiusTop === FIRST_PERSON_RIG.radius.cuff) found.push(mesh)
      })
      return found
    }
    const handRoots = (): THREE.Object3D[] => {
      const found: THREE.Object3D[] = []
      arms.root.traverse((node) => {
        if (node.getObjectByName('first-person-wrist-joint') && node.children.some((child) => child.name === 'first-person-wrist-joint')) found.push(node)
      })
      return found
    }
    let measured = 0
    let worst = { depth: 0, at: '' }
    const target = new THREE.Quaternion()
    for (const yaw of [-60, -30, 0, 30, 60]) for (const pitch of [-60, -30, 0, 30, 60]) for (const roll of [-60, 0, 60]) {
      target.setFromEuler(new THREE.Euler(roll * DEGREE, yaw * DEGREE, pitch * DEGREE))
      const targets = { R: { position: [0.12, -0.28, -0.4] as [number, number, number], quaternion: [target.x, target.y, target.z, target.w] as [number, number, number, number] }, L: null, grip: 0.9, gripL: 0.5, scale: 1 }
      for (let i = 0; i < 120; i++) arms.update(1 / 120, { camera, targets, stance: 'hold' })
      const joints = arms.joints('R')
      const hand = arms.handPose('R')
      if (wristReachOf(wristAnglesOf(THREE, { forearm: joints.wrist.clone().sub(joints.elbow), hand: hand.quaternion, side: 'R' })) > 1.0001) continue
      measured++
      arms.root.updateWorldMatrix(true, true)
      const roots = handRoots()
      for (const segment of segments()) {
        const params = (segment.geometry as THREE.CylinderGeometry).parameters
        const toSegment = segment.matrixWorld.clone().invert()
        const outOf = (point: THREE.Vector3): number | null =>
          point.y < 0 || point.y > params.height ? null : Math.hypot(point.x, point.z) - (params.radiusBottom + ((params.radiusTop - params.radiusBottom) * point.y) / params.height) * Math.cos(Math.PI / params.radialSegments)
        // a hand against its own forearm and cuff: those that end at its wrist joint
        const end = new THREE.Vector3(0, params.height, 0).applyMatrix4(segment.matrixWorld)
        for (const root of roots.filter((hand) => hand.getObjectByName('first-person-wrist-joint')!.getWorldPosition(new THREE.Vector3()).distanceTo(end) < 0.02)) {
          root.traverse((node) => {
            const mesh = node as THREE.Mesh
            if (!mesh.isMesh) return
            const position = mesh.geometry.getAttribute('position')
            const index = mesh.geometry.getIndex()
            const count = index ? index.count : position.count
            const a = new THREE.Vector3()
            const b = new THREE.Vector3()
            const sample = new THREE.Vector3()
            const at = (k: number, out: THREE.Vector3): THREE.Vector3 => out.fromBufferAttribute(position, index ? index.getX(k) : k).applyMatrix4(mesh.matrixWorld).applyMatrix4(toSegment)
            for (let k = 0; k < count; k += 3) {
              for (const [p, q] of [[0, 1], [1, 2], [2, 0]] as const) {
                at(k + p, a)
                at(k + q, b)
                let inside = 0
                let outside = 0
                for (let t = 0; t <= 8; t++) {
                  const out = outOf(sample.lerpVectors(a, b, t / 8))
                  if (out === null) continue
                  inside = Math.min(inside, out)
                  outside = Math.max(outside, out)
                }
                const depth = inside < 0 && outside > 0 ? Math.min(-inside, outside) : 0
                if (depth > worst.depth) worst = { depth, at: `target turned yaw ${yaw}°, pitch ${pitch}°, roll ${roll}°, ${params.radiusTop === params.radiusBottom ? 'the cuff' : 'the forearm'}` }
              }
            }
          })
        }
      }
    }
    expect(measured, 'poses inside the range were measured').toBeGreaterThan(20)
    expect(worst.depth, `the hand goes ${(worst.depth * 1000).toFixed(1)} mm through ${worst.at}`).toBeLessThan(THROUGH)
  })
})

