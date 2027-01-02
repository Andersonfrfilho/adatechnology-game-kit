import { skeleton as pure } from '@adatechnology/game-characters'

import type { THREE_NS } from '../three'

import { beltGearOf, chestGearOf } from './carry-slots'
import type { CarrySockets, SocketSeat } from './carry-slots'
import type { WornRide } from './carry-wear'

/** A hip bent less than this leaves what hangs from the belt alone, radians. */
const FROM = 0.5
/** The same for what has slid to the hips' sides, where there is no fold: a leg drawn up beside a body that crawls is under it at once. */
const FROM_LAIN = 0.15
/** The most a piece turns out about the belt, radians: lying on the thigh of a leg drawn up. */
const FULL = 1.75
const HALVINGS = 7
/** How far the hips' front has to look down before what is on the belt slides round it, and where it has slid the whole way (the cosine to straight down). */
const FACE_DOWN = { from: 0.7, full: 0.95 } as const
/** Where the thigh is read along the gear's height and breadth, 0..1 and -1..1. */
const DOWN = [0.35, 0.7, 1] as const
const ACROSS = [-1, 0, 1] as const

/**
 * What hangs from the belt before the hips is turned out by a thigh that comes up under it (a knee on the floor, a squat), as a pouch rides on the leg of a man who kneels: about the belt, no further
 * than the thigh asks for. Lying on the belly it is slid round to the hips' sides, off the floor, and what is on the vest to the ribs' sides. The sockets turn, so what is on them and the hand that goes there go along.
 * All of it rides on the belt or the vest it hangs from (`rides`), which the folds of the hips and the belly push out; `userData.seat` is where each socket is on it, slid but not turned nor pushed: what bends with the belt piece by piece starts from there.
 */
export const createGearGivesWay = (THREE: typeof THREE_NS, skeleton: pure.Skeleton, sockets: CarrySockets, rides: { readonly belt: () => WornRide | null; readonly vest: () => WornRide | null } = { belt: () => null, vest: () => null }): ((posed: pure.PosedSkeleton) => void) => {
  const at = (id: string): number => skeleton.index.get(id)!
  const pelvis = at('pelvis')
  const legs = (['R', 'L'] as const).map((side) => ({ hip: at(`hip${side}`), knee: at(`knee${side}`) }))
  const turnOut = new THREE.Quaternion(), pelvisTurn = new THREE.Quaternion()
  const xAxis = new THREE.Vector3(1, 0, 0)
  const point = new THREE.Vector3(), from = new THREE.Vector3(), axis = new THREE.Vector3(), down = new THREE.Vector3()
  const pieces = beltGearOf(sockets).map(({ socket, half, down: length, lain }) => ({
    socket, half, length, lain, stood: { position: socket.position.clone(), quaternion: socket.quaternion.clone() }, rest: socket.quaternion.clone(), turned: 0,
  }))
  const onVest = chestGearOf(sockets).map(({ socket, lain }) => ({ socket, lain, stood: { position: socket.position.clone(), quaternion: socket.quaternion.clone() } }))
  const all = [...pieces.map((piece) => ({ ...piece, on: 'belt' as const })), ...onVest.map((piece) => ({ ...piece, on: 'vest' as const }))].map(({ socket, on, ...piece }) => {
    const seat: SocketSeat = { position: socket.position.clone(), quaternion: 'rest' in piece ? piece.rest : socket.quaternion }
    socket.userData.seat = seat
    return { socket, on, seat: seat.position }
  })
  /** Every socket back where it was fitted or has slid to, before anything is read of it; then out with what it hangs from. */
  const ride = (): void => {
    const on = { belt: rides.belt(), vest: rides.vest() }
    for (const { socket, on: worn, seat } of all) {
      seat.copy(socket.position)
      if (on[worn] && socket.children.length) on[worn](socket.position)
    }
  }
  let slid = 0
  const { proximal, mid } = skeleton.measures.sections.thigh
  const [thick, thin] = [proximal.depth / 2, mid.depth / 2]
  const inPelvis = (posed: pure.PosedSkeleton, joint: number, out: THREE_NS.Vector3): THREE_NS.Vector3 =>
    out.set(posed.position[joint * 3]! - posed.position[pelvis * 3]!, posed.position[joint * 3 + 1]! - posed.position[pelvis * 3 + 1]!, posed.position[joint * 3 + 2]! - posed.position[pelvis * 3 + 2]!).applyQuaternion(pelvisTurn)
  const isMet = ({ socket, half, length, rest }: (typeof pieces)[number], angle: number, thigh: number): boolean => {
    turnOut.setFromAxisAngle(xAxis, -angle).premultiply(rest)
    for (const across of ACROSS) for (const low of DOWN) {
      point.set(across * half, -low * length, 0).applyQuaternion(turnOut).add(socket.position).sub(from)
      const along = Math.max(0, Math.min(thigh, point.dot(axis)))
      const radius = thick + (thin - thick) * Math.min(1, (2 * along) / thigh)
      if (point.addScaledVector(axis, -along).lengthSq() < radius * radius) return true
    }
    return false
  }
  return (posed) => {
    for (const { socket, seat } of all) socket.position.copy(seat)
    const q = pelvis * 4
    pelvisTurn.set(-posed.orientation[q]!, -posed.orientation[q + 1]!, -posed.orientation[q + 2]!, posed.orientation[q + 3]!)
    const faced = Math.min(1, Math.max(0, (down.set(0, -1, 0).applyQuaternion(pelvisTurn).z - FACE_DOWN.from) / (FACE_DOWN.full - FACE_DOWN.from)))
    const starts = FROM + (FROM_LAIN - FROM) * faced
    const isSliding = faced !== slid
    slid = faced
    if (isSliding) for (const { socket, stood, lain } of onVest) {
      socket.position.lerpVectors(stood.position, lain.position, faced)
      socket.quaternion.slerpQuaternions(stood.quaternion, lain.quaternion, faced)
    }
    for (const piece of pieces) {
      if (isSliding) {
        piece.socket.position.lerpVectors(piece.stood.position, piece.lain.position, faced)
        piece.rest.slerpQuaternions(piece.stood.quaternion, piece.lain.quaternion, faced)
      }
      let angle = 0
      for (const { hip, knee } of legs) {
        inPelvis(posed, hip, from)
        inPelvis(posed, knee, axis).sub(from)
        const thigh = axis.length()
        axis.divideScalar(thigh)
        const bent = down.set(0, -1, 0).angleTo(axis)
        if (bent < starts || !isMet(piece, angle, thigh)) continue
        let low = angle, high = FULL
        for (let i = 0; i < HALVINGS; i++) {
          const middle = (low + high) / 2
          if (isMet(piece, middle, thigh)) low = middle
          else high = middle
        }
        // eased in from where it starts to count: the hip's own roundness is not the thigh's
        angle = angle + (high - angle) * Math.min(1, (bent - starts) / starts)
      }
      if (angle === piece.turned && !isSliding) continue
      piece.turned = angle
      piece.socket.quaternion.setFromAxisAngle(xAxis, -angle).premultiply(piece.rest)
    }
    ride()
  }
}
