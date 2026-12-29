import { createMannequinGunner, penetrationsOf } from '@adatechnology/game-characters-three/testing'
import type { GunnerGun } from '@adatechnology/game-characters-three/testing'
import * as THREE from 'three'

import { createBodyGuns } from '../../src/fx/body-guns'
import { CYLINDER_CHECK, CYLINDER_SWAP, ROUND_TRIP, roundsReload } from '../../src/fx/sidearm-cylinder'

/** The work done with the cylinder of a revolver, on the body and from its own eyes: what each hand and the arms did in every frame of it. */
export type CylinderWork = 'loader' | 'rounds' | 'check'
export type WorkCase = { readonly weapon: string; readonly side: 'R' | 'L'; readonly sex: 'male' | 'female'; readonly mode: 'first' | 'third'; readonly lying?: boolean; readonly work: CylinderWork }
export type WorkFrame = {
  readonly time: number
  /** Metres and radians each hand is off what it was asked for. */
  readonly hand: { readonly off: number; readonly turned: number }
  readonly other: { readonly off: number; readonly turned: number; readonly jump: number; /** It has hold of something: on its way between two things it is free. */ readonly holds: boolean }
  /** The gun in the space of the body. */
  readonly gun: THREE.Vector3
  readonly gunTurn: THREE.Quaternion
  /** The middle of the cylinder in the view, 1 at its edge. */
  readonly edge: number
  /** The cosine between the way the chambers open (back) and the way to the eyes. */
  readonly facing: number
  /** From the eye to the elbow of the arm that holds the gun, metres. */
  readonly elbow: number
  /** How far to a side of the middle of the view the gun is, and under it, radians. */
  readonly aside: number
  readonly below: number
  readonly pressed: readonly { readonly pair: string; readonly depth: number }[]
}

const T = CYLINDER_SWAP
const OPENING = [[T.latchOn, T.latch], [T.on, T.open]] as const, CLOSING = [T.swung, T.closed] as const
const isIn = (time: number, [from, to]: readonly [number, number]): boolean => time >= from && time <= to
/** Whether the other hand has hold of something `time` into a work at its own pace. */
const holdsAt = (work: CylinderWork, time: number, rounds: number): boolean => {
  if (OPENING.some((window) => isIn(time, window))) return true
  if (work === 'check') return isIn(time, [T.open, CYLINDER_CHECK.closes]) || isIn(time, [CYLINDER_CHECK.swung, CYLINDER_CHECK.closed])
  if (isIn(time, [T.rodOn, T.back])) return true
  if (work === 'loader') return isIn(time, [T.take, T.let]) || isIn(time, CLOSING)
  const { closes, swung, closed } = roundsReload(rounds)
  return (time > T.back && time < closes && ((time - T.back) % ROUND_TRIP.seconds) / ROUND_TRIP.seconds >= ROUND_TRIP.take) || isIn(time, [swung, closed])
}

const FRAME = 1 / 60
const FOV = 75
const ASPECT = 16 / 9
/** Seconds of a whole reload with the loader on the belt. */
const LOADER_SECONDS = 2.4
/** Every how many frames the parts of the body are looked up in each other: it costs more than the pose. */
const PRESSED_EVERY = 6

type WorkOptions = { readonly rounds?: number; readonly pressedEvery?: number; readonly each?: (gunner: ReturnType<typeof createMannequinGunner>, time: number) => void }
/** A body with a revolver in its hands, standing or lying, that does one work after another. */
export const workBench = ({ weapon, side, sex, mode, lying = false }: Omit<WorkCase, 'work'>): { readonly gunner: ReturnType<typeof createMannequinGunner>; play(work: CylinderWork, options?: WorkOptions): readonly WorkFrame[]; rest(frames: number): void; pressedNow(): WorkFrame['pressed'] } => {
  const guns = createBodyGuns()
  const camera = new THREE.PerspectiveCamera(FOV, ASPECT, 0.02, 100)
  const gunner = createMannequinGunner({
    THREE,
    guns: { create: (request) => guns.create(request as Parameters<typeof guns.create>[0]) as unknown as GunnerGun, show: () => undefined, finishesOf: guns.finishesOf, handguns: guns.handguns, aim: () => 0 },
    player: () => ({ yaw: 0, position: [0, 0, 0], pitch: 0, cameraMode: mode }) as never,
    camera,
    side,
    settings: { sex, holster: 'waist', pouch: 'waist', vest: false, supportGrip: 'wrap', finishes: {} },
    solve: (_kind, _input, here, _wanted, apply, settled) => {
      apply(here())
      settled()
    },
  })
  gunner.hold(weapon, true)
  const { root, mannequin, skeleton } = gunner.avatar
  root.rotation.y = Math.PI
  const step = (): void => {
    gunner.update(FRAME, false)
    gunner.avatar.update(FRAME, { speed: 0, running: false, crouch: gunner.lying, down: false, pitch: 0 })
    root.updateMatrixWorld(true)
    gunner.avatar.viewEye(camera.position)
    camera.updateMatrixWorld(true)
  }
  for (let i = 0; i < 40; i++) step()
  if (lying) {
    gunner.lying = true
    for (let i = 0; i < 260; i++) step()
  }
  const chest = skeleton.measures.sections.torso.chest.height - skeleton.reference[skeleton.index.get('thoracic')! * 3 + 1]!
  /** The parts of the body in each other now. */
  const pressedNow = (): WorkFrame['pressed'] => penetrationsOf(THREE, mannequin, chest, 0.002).map(({ a, b, depth }) => ({ pair: `${a} > ${b}`, depth }))
  const play = (work: CylinderWork, options: WorkOptions = {}): readonly WorkFrame[] => {
    const rounds = options.rounds ?? 3
    const isStarted = work === 'check' ? gunner.act('check') : work === 'rounds' ? gunner.act('reload', undefined, false, rounds) : gunner.act('reload', LOADER_SECONDS * gunner.beltPace)
    if (!isStarted) throw new Error(`${weapon} ${side}: ${work} did not start`)
    const support = side === 'R' ? 'L' : 'R'
    const elbowNode = mannequin.nodes.get(`elbow${side}`)!
    const wrist = mannequin.nodes.get(`wrist${support}`)!
    const inverse = new THREE.Matrix4(), rootTurn = new THREE.Quaternion(), middle = new THREE.Vector3(), rear = new THREE.Vector3(), inView = new THREE.Vector3(), toEye = new THREE.Vector3()
    const last = wrist.getWorldPosition(new THREE.Vector3()), now = new THREE.Vector3()
    const found: WorkFrame[] = []
    const pace = work === 'loader' ? (LOADER_SECONDS * gunner.beltPace) / T.end : 1
    const every = options.pressedEvery ?? PRESSED_EVERY
    for (let frame = 0; frame < 60 * (rounds + 12); frame++) {
      step()
      const { tool } = gunner.gun!
      if (!tool.action) break
      options.each?.(gunner, (frame + 1) * FRAME)
      const { reach } = gunner
      wrist.getWorldPosition(now)
      const jump = now.distanceTo(last)
      last.copy(now)
      tool.model.updateMatrixWorld(true)
      inverse.copy(root.matrixWorld).invert()
      const { cylinder } = (tool as unknown as { readonly parts: { readonly cylinder: THREE.Object3D } }).parts
      const facing = rear.set(-1, 0, 0).transformDirection(cylinder.matrixWorld).dot(toEye.copy(camera.position).sub(cylinder.getWorldPosition(middle)).normalize())
      middle.project(camera)
      tool.model.getWorldPosition(inView).applyMatrix4(camera.matrixWorldInverse)
      found.push({
        time: (frame + 1) * FRAME,
        hand: { off: reach![side].positionError, turned: reach![side].angleError },
        other: { off: reach![support].positionError, turned: reach![support].angleError, jump, holds: holdsAt(work, ((frame + 1) * FRAME) / pace, rounds) },
        gun: tool.model.getWorldPosition(new THREE.Vector3()).applyMatrix4(inverse),
        gunTurn: tool.model.getWorldQuaternion(new THREE.Quaternion()).premultiply(root.getWorldQuaternion(rootTurn).invert()),
        facing,
        aside: Math.abs(Math.atan2(inView.x, -inView.z)),
        below: Math.atan2(-inView.y, -inView.z),
        elbow: elbowNode.getWorldPosition(now).distanceTo(camera.position),
        edge: middle.z > 1 ? Infinity : Math.max(Math.abs(middle.x), Math.abs(middle.y)),
        pressed: every > 0 && frame % every === 0 ? pressedNow() : [],
      })
    }
    return found
  }
  return {
    gunner,
    play,
    pressedNow,
    rest: (frames) => {
      for (let i = 0; i < frames; i++) step()
    },
  }
}
