import { createMannequinGunner } from '@adatechnology/game-characters-three/testing'
import type { GunnerGun } from '@adatechnology/game-characters-three/testing'
import { LONG_GUNS } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'

import { createBodyGuns } from '../src/fx/body-guns'
import { pointsInBody, strapPoints } from './support/strap-in-body'

vi.setConfig({ testTimeout: 240_000 })

// Owner, 2026-12-27 (D14): put on the back and brought from it, the gun was carried by an open hand, and its strap jumped from one side of the neck to the other.
const FRAME = 1 / 60
const WEAPON = Object.keys(LONG_GUNS)[0]!
/** Frames the way takes, some to spare, and the share of the way from which the gun is out of the hand (its fingers begin to open). */
const STOW = 70, DRAW = 80, SECONDS = { stow: 1.06, draw: 1.2 }, LEAVES = 0.6
/** The frame the hand has gone round from the trigger to where it carries the gun by. */
const ROUND = 16

/** The farthest the last joint of a finger that holds the gun may be from its surface, mm: its own half thickness is 9, and a finger laid on the forend or the trigger wrist at rest is up to 20. Going round the gun from the trigger to where it is carried by, the fingers loosen. */
const ON_GUN = 26, GOING_ROUND = 30
/** The same for the thumb, mm: at rest on the grip it is 24. */
const THUMB_ON_GUN = 30
/** The least the middle, ring and little fingers bend at their first two joints round what they carry, degrees; laid straight along it a finger bends none. */
const WRAPS = 60
/** The least the index is off the trigger, mm. */
const OFF_TRIGGER = 15
/** The bend of the middle joint of a finger at rest, degrees: neither straight nor a fist. */
const AT_REST = { least: 18, most: 45 }
/** The frames a hand has from letting go to being at rest. */
const OPENS_IN = 7

/** The farthest a point of the strap goes in a frame, mm: its ends go with the gun (`long-gun-sling-motion.test.ts`), and it goes in under the hanging arm, 10 cm thick, in one frame, not through it. */
const STRAP_GOES = 120, UNDER_ARM = 145
/** The deepest the strap may be in the body and in what is worn on it, mm: it brushed the edge of the plate carrier this much before. */
const STRAP_IN_BODY = 5, STRAP_IN_VEST = 16

interface Body { readonly sex: 'male' | 'female'; readonly side: 'R' | 'L'; readonly vest: boolean }
const CASES: Body[] = (['male', 'female'] as const).flatMap((sex) => (['R', 'L'] as const).flatMap((side) => [false, true].map((vest) => ({ sex, side, vest }))))

const scene = ({ sex, side, vest }: Body, pistol = false) => {
  const guns = createBodyGuns()
  const gunner = createMannequinGunner({
    THREE,
    guns: { create: (request) => guns.create(request as Parameters<typeof guns.create>[0]) as unknown as GunnerGun, show: () => undefined, finishesOf: guns.finishesOf, aim: () => 0, handguns: guns.handguns },
    player: () => ({ pitch: 0, yaw: 0, cameraMode: 'third', running: false, speed: 0, position: [0, 0, 0] }) as never,
    camera: new THREE.PerspectiveCamera(),
    side,
    settings: { sex, holster: vest ? 'chest' : 'waist', pouch: vest ? 'chest' : 'waist', vest, supportGrip: 'wrap', finishes: {} },
  })
  gunner.carry({ main: { weapon: WEAPON, inHand: true }, ...(pistol ? { third: { weapon: 'glock_17', inHand: false } } : {}) })
  const { root } = gunner.avatar
  const pose = (): void => {
    gunner.update(FRAME, false)
    root.rotation.y = Math.PI
    gunner.avatar.update(FRAME, { speed: 0, running: false, crouch: false, down: false, pitch: 0 })
    root.updateMatrixWorld(true)
  }
  for (let i = 0; i < 90; i++) pose()
  const { tool } = gunner.gun!
  const turnOf = (name: string): THREE.Quaternion => root.getObjectByName(name)!.getWorldQuaternion(new THREE.Quaternion())
  /** The bend of a joint of a finger, degrees. */
  const bend = (hand: 'R' | 'L', finger: string, joint: 'MCP' | 'PIP'): number => THREE.MathUtils.radToDeg(turnOf(`${finger}${joint}${hand}`).angleTo(turnOf(joint === 'MCP' ? `wrist${hand}` : `${finger}MCP${hand}`)))
  const inGun = tool.model.matrixWorld.clone().invert(), solid: THREE.Triangle[] = [], trigger: THREE.Triangle[] = []
  const strap = root.getObjectByName('long-gun-strap') as THREE.Mesh
  tool.model.traverse((node) => {
    const mesh = node as THREE.Mesh
    if (!mesh.isMesh || mesh.parent === strap.parent) return
    const position = mesh.geometry.getAttribute('position'), index = mesh.geometry.index, matrix = inGun.clone().multiply(mesh.matrixWorld)
    let isTrigger = false
    for (let up: THREE.Object3D | null = mesh; up && up !== tool.model; up = up.parent) isTrigger ||= /^trigger$/.test(up.name)
    for (let i = 0; i < (index ? index.count : position.count); i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(position, index ? index.getX(i + k) : i + k).applyMatrix4(matrix)) as [THREE.Vector3, THREE.Vector3, THREE.Vector3]
      ;(isTrigger ? trigger : solid).push(new THREE.Triangle(a, b, c))
    }
  })
  if (!trigger.length) throw new Error('the gun has no trigger to keep off')
  const near = new THREE.Vector3()
  /** How far the last joint of a finger is from the surface of the gun, mm. */
  const offGun = (finger: string, from = solid): number => {
    const at = tool.model.worldToLocal(root.getObjectByName(`${finger}${finger === 'thumb' ? 'IP' : 'DIP'}${side}`)!.getWorldPosition(new THREE.Vector3()))
    return from.reduce((least, triangle) => Math.min(least, triangle.closestPointToPoint(at, near).distanceTo(at)), Infinity) * 1000
  }
  /** The middle of the strap all along it, in the body's own frame. */
  const strapNow = (): THREE.Vector3[] => {
    const position = strap.geometry.getAttribute('position')
    return Array.from({ length: position.count / 2 }, (_, i) => root.worldToLocal(strap.localToWorld(new THREE.Vector3().fromBufferAttribute(position, i * 2).add(new THREE.Vector3().fromBufferAttribute(position, i * 2 + 1)).multiplyScalar(0.5))))
  }
  return { gunner, tool, root, strap, pose, bend, offGun: (finger: string) => offGun(finger), offTrigger: () => offGun('index', trigger), strapNow }
}

const HOLDING = ['middle', 'ring', 'little'] as const
const mm = (value: number): string => value.toFixed(0)

describe('the hands and the strap of a long gun put on the back and brought from it', () => {
  it.each(CASES)('$sex $side, vest $vest: the hand is closed on the gun as long as it carries it, off the trigger, and at rest once it let go', ({ sex, side, vest }) => {
    const { gunner, pose, bend, offGun, offTrigger } = scene({ sex, side, vest })
    const support = side === 'R' ? 'L' : 'R'
    const open: string[] = [], stiff: string[] = [], most = { thumb: 0, round: 0, off: 0, wraps: Infinity, trigger: Infinity }
    for (const [leg, frames] of [['stow', STOW], ['draw', DRAW]] as const) {
      expect(gunner.toggle('main')).toBe(true)
      for (let i = 0; i < frames; i++) {
        pose()
        const way = Math.min(1, ((i + 1) * FRAME) / SECONDS[leg]), progress = leg === 'stow' ? way : 1 - way, far = Math.round((progress * SECONDS[leg]) / FRAME)
        if (progress <= LEAVES) {
          for (const finger of HOLDING) {
            const off = offGun(finger), bent = bend(side, finger, 'MCP') + bend(side, finger, 'PIP')
            if (far < ROUND) most.round = Math.max(most.round, off)
            else most.off = Math.max(most.off, off)
            if (off > (far < ROUND ? GOING_ROUND : ON_GUN)) open.push(`${leg} ${i}: ${finger} ${mm(off)} mm off the gun`)
            if (far < ROUND) continue
            most.wraps = Math.min(most.wraps, bent)
            if (bent < WRAPS) open.push(`${leg} ${i}: ${finger} bent ${mm(bent)} degrees`)
          }
          // never stuck out in the air, on its way round either
          const thumb = offGun('thumb')
          most.thumb = Math.max(most.thumb, thumb)
          if (thumb > THUMB_ON_GUN) open.push(`${leg} ${i}: the thumb ${mm(thumb)} mm off the gun`)
          if (far >= ROUND) {
            most.trigger = Math.min(most.trigger, offTrigger())
            if (offTrigger() < OFF_TRIGGER) open.push(`${leg} ${i}: the index ${mm(offTrigger())} mm from the trigger`)
          }
        }
        const free = [...((progress - LEAVES) * SECONDS[leg]) / FRAME > OPENS_IN ? [side] : [], ...(far > OPENS_IN ? [support] : [])]
        for (const hand of free) for (const finger of ['index', ...HOLDING]) {
          const bent = bend(hand as 'R' | 'L', finger, 'PIP')
          if (bent < AT_REST.least || bent > AT_REST.most) stiff.push(`${leg} ${i}: ${finger}${hand} bent ${mm(bent)} degrees`)
        }
      }
      for (let i = 0; i < 30; i++) pose()
    }
    console.log('hand', sex, side, vest, `${mm(most.off)} mm off the gun at most (${mm(most.round)} going round, the thumb ${mm(most.thumb)}), bent ${mm(most.wraps)} degrees at least, index ${mm(most.trigger)} mm off the trigger`)
    expect(open).toEqual([])
    expect(stiff).toEqual([])
    gunner.dispose()
  })

  it.each(CASES.flatMap((body) => [false, true].map((pistol) => ({ ...body, pistol }))))('$sex $side, vest $vest, let hang before the chest $pistol: the strap goes over the head without a jump and not through the body', ({ pistol, ...body }) => {
    const { gunner, tool, root, strap, pose, strapNow } = scene(body, pistol)
    const jumps: string[] = [], inside: string[] = []
    let across = 0
    let was = strapNow()
    for (const leg of pistol ? ['stow'] as const : ['stow', 'draw'] as const) {
      expect(gunner.toggle(pistol ? 'third' : 'main')).toBe(true)
      let passes = 0
      for (let i = 0; i < (leg === 'stow' ? STOW : DRAW) && !(pistol && tool.holstered); i++) {
        pose()
        const now = strapNow(), far = Math.max(...now.map((at, k) => at.distanceTo(was[k]!))) * 1000
        was = now
        across = Math.max(across, far)
        // once on each way it goes in under the arm
        if (far > STRAP_GOES && (far > UNDER_ARM || passes++ > 1)) jumps.push(`${leg} ${i}: ${mm(far)} mm`)
        const { depth, parts } = pointsInBody(root, strapPoints(strap))
        const isVest = Object.keys(parts).every((name) => name.includes('carry:vest'))
        if (depth * 1000 > (isVest ? STRAP_IN_VEST : STRAP_IN_BODY)) inside.push(`${leg} ${i}: ${mm(depth * 1000)} mm in ${Object.keys(parts).join()}`)
      }
      for (let i = 0; i < 30; i++) pose()
      was = strapNow()
    }
    console.log('strap', body.sex, body.side, body.vest, pistol, `${mm(across)} mm in a frame at most`)
    expect(jumps).toEqual([])
    expect(inside).toEqual([])
    gunner.dispose()
  })
})
