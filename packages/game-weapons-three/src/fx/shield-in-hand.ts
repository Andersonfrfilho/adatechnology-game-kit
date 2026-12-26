import type * as THREE_NS from 'three'
import type { HandTargets, HoldFrame, ToolHand } from '@adatechnology/game-contracts'
import { discardObject3D } from '@adatechnology/game-shapes-three'
import { SHIELDS, forArm, shieldWidth } from '@adatechnology/game-weapons'
import type { ShieldAttack, ShieldContract, ShieldId, ShieldPlace } from '@adatechnology/game-weapons'

import { PAD, SLING_RING, forearmDepth } from '../models/shield'
import { fistRound } from './hand-hold'
import type { HandAnchor } from './hand-hold'
import type { MeleeHaft } from './melee-in-hand'

export type ShieldAction = 'hang' | 'take' | 'lift' | ShieldAttack['id']

/** Where the sling leaves the body on each side, in the body's space, and the chest it lies on: how far a point has to go `ahead` to be out of it (less than nothing: it is). */
export type SlingEnds = Readonly<Record<ToolHand, { readonly at: THREE_NS.Vector3; readonly across: THREE_NS.Vector3 }>> & { readonly ahead: THREE_NS.Vector3; readonly inside: (point: THREE_NS.Vector3) => number }

/** A shield held before the body by the hand that works no weapon; it fits the mannequin's `HeldTool`, as a tool placed on the body. */
export interface ShieldInHand {
  readonly id: ShieldId
  readonly contract: ShieldContract
  readonly side: ToolHand
  readonly hands: 1
  /** Stands where the shield is; the shield itself is hung in it, or follows it from the world (`drawn`). */
  readonly model: THREE_NS.Group
  readonly working: HandAnchor
  readonly workingNow: HandAnchor
  readonly support: null
  readonly hafts: { readonly working: MeleeHaft; readonly support: null }
  readonly placed: { readonly offset: THREE_NS.Vector3; readonly quaternion: THREE_NS.Quaternion }
  readonly released: { readonly working: number; readonly support: number }
  readonly elapsed: number
  /** Where the elbow of the arm with the shield is led to (the frames' space), metres; the hand's turn on the bar is the forearm's. Null: the body does not say its arm. */
  readonly elbow: readonly [number, number, number] | null
  /** How far the forearm is out of its strap, metres: 0 against the pad. */
  readonly unstrapped: number
  readonly action: ShieldAction | null
  /** How far the trunk leans into a blow now, radians: whoever poses the body bends it (`leanInto` of game-characters-three). */
  readonly lean: number
  /** On its sling, the hand free. */
  readonly hung: boolean
  /** The hand is the shield's; otherwise it is the gun's, or on its way there. */
  readonly keepsHand: boolean
  /** Hangs it from the sling, takes it back or strikes with it; false when it cannot now. */
  act(action: ShieldAction): boolean
  /** Told once when a blow lands. */
  onBlow: ((attack: ShieldAttack) => void) | null
  /** The gun of the other hand, as it was last placed in the body's space: the shield keeps its edge beside it. Null: none there. */
  beside(gun: { readonly offset: THREE_NS.Vector3 } | null): void
  /** How far ahead of its front the first body or shield is, metres, asked for every frame; null: nothing. A blow goes no farther than that, and lands as it gets there. */
  against(gap: number | null): void
  /** Hangs from its sling, the hand free, from now on. */
  hangs(): void
  /** Lies at `from` (the body's space): the hand goes to its bar there and brings it up to its guard. */
  lift(from: { readonly position: THREE_NS.Vector3; readonly quaternion: THREE_NS.Quaternion }): void
  /** Points of the body's legs, in its space: one as high as the shield's lower edge has the shield go ahead of it. */
  before(legs: readonly THREE_NS.Vector3[]): void
  /** Where its sling leaves the body on each side, in the body's space, asked for every frame; null: it wears none. */
  slung(ends: SlingEnds | null): void
  update(dt: number): void
  motionOf(name: string): undefined
  place(body: HoldFrame): HandTargets
  dispose(): void
}

/** The middle of the shield stands this far to the side of the hand that carries it, so the view port is before both eyes and the gun has room past the edge, metres. */
const OFF_MIDDLE = 0.097
/** Half the space between the eyes, metres. */
const EYE_OFF = 0.032
/** From the middle of a knee to the back of the shield before it, and over how much height the knee comes to count, metres. */
const KNEE = { round: 0.085, over: 0.08 } as const
/** Ahead of a leg the shield comes down on its foot, not to the floor: how high the instep is, metres. */
const INSTEP = 0.115
/** How fast the shield follows the gun beside it (1/s). */
const FOLLOWS = 14
/** The sling from where it leaves the body to a ring of the shield: half its breadth and its length, metres: tight once the shield hangs from it, slack with the shield up. */
const STRAP = { half: 0.015, long: 0.72, pieces: 16 } as const
/** Passes that draw a strap tight over the chest. */
const TIGHTEN = 60
/** The flaps of the forearm's strap: their thickness and how far they turn open, metres and radians; they begin to give way with the arm `from` off its place and are open `by`. */
const FLAP = { thick: 0.003, opens: 1.25, from: 0.012, by: 0.05, pieces: 10, gap: 0.12 } as const
/** The most the fist turns round the bar from the forearm along the panel toward one straight ahead, radians; and passes that settle the elbow with it. */
const TURNS = { most: 1.4, passes: 6 } as const
/** The share of the way up from the bar on which the hand follows the shield's own path; past it, it goes over to the gun. */
const BEHIND_UNTIL = 0.45
/** A blow stopped by who is before it: how long the way home takes from there, seconds, how far it is thrown back past its guard, and the most it gives way a second, as shares of its reach. */
const STOPPED = { home: 0.32, bounce: 0.12, gives: 5 } as const
/** The share of the way to the blow on which it is drawn back. */
const DRAWS = 0.45
/** Halfway of `hung`: the shield as low as the hand has it, the sling short. */
const TAKEN = 0.5
/** The strap in the fist that draws it: where along it the pull begins and ends (0 the body, 1 the ring), and how far ahead of the chest, metres; how far round it the hand is turned, radians. */
const PULL = { from: 0.2, to: 0.6, ahead: 0.035, turned: 0.9 } as const
/** Where the strap leaves the chest of a body that does not say (`slung`), from the shoulder, metres. */
const CHEST = { ahead: 0.14, under: 0.06 } as const
/** On its way up it is out to its side by this share of the way, before its edge comes to the elbow of the arm with the gun. */
const ASIDE_BY = 0.5

const eased = (share: number): number => share * share * (3 - 2 * share)

export const createShieldInHand = ({ THREE, side, id = 'ballistic_shield' }: { readonly THREE: typeof THREE_NS; readonly side: ToolHand; readonly id?: ShieldId }): ShieldInHand => {
  const contract = SHIELDS[id]
  const { grip, poses, seconds, size, viewPort } = contract
  /** To the side of the hand that carries it: -1 the left. */
  const out = side === 'L' ? -1 : 1
  const model = new THREE.Group()
  model.name = `${id}_held`
  const hollow = fistRound(grip.half)
  const barAt = new THREE.Vector3(grip.at[0], grip.at[1], forArm(side, grip.at[2]))
  /** Along the forearm to the fist, and up the bar. */
  const toFist = new THREE.Vector3(0, Math.sin(grip.lean), forArm(side, Math.cos(grip.lean)))
  const upBar = new THREE.Vector3(0, Math.cos(grip.lean), -forArm(side, Math.sin(grip.lean)))
  // the forearm along the panel, the back of the hand to it and the thumb up the bar
  const turn = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(toFist, new THREE.Vector3(1, 0, 0), upBar.clone().multiplyScalar(-out)))
  const inFist = new THREE.Vector3(-hollow.along, hollow.depth, 0)
  const working: HandAnchor = { part: model, offset: inFist.clone().applyQuaternion(turn).add(barAt), quaternion: turn }
  const strapLook = new THREE.MeshStandardMaterial({ color: 0x17191b, roughness: 0.95, side: THREE.DoubleSide })
  const flaps = ([-1, 1] as const).map((edge) => {
    // half a round over the arm, from the panel beside the pad to near the other flap; turned about its foot
    const foot = PAD.half + FLAP.thick * 2, radius = contract.forearm.round + FLAP.thick
    const shape = new THREE.BufferGeometry()
    const spots: number[] = [], index: number[] = []
    const depth = forearmDepth(contract)
    const lineAt = (share: number, grown: number): readonly [number, number] => {
      if (share < 0.3) return [-0.001 - (depth - 0.001) * (share / 0.3), edge * (foot + (radius + grown - foot) * (share / 0.3))]
      const angle = ((share - 0.3) / 0.7) * (Math.PI / 2 - FLAP.gap)
      return [-depth - (radius + grown) * Math.sin(angle), edge * (radius + grown) * Math.cos(angle)]
    }
    for (let i = 0; i <= FLAP.pieces; i++) for (const grown of [0, FLAP.thick]) for (const end of [-1, 1]) {
      const [x, y] = lineAt(i / FLAP.pieces, grown)
      spots.push(x, y - edge * foot, end * (contract.forearm.broad - 0.01))
    }
    const quad = (a: number, b: number, c: number, d: number): void => void index.push(a, b, c, c, b, d)
    for (let i = 0; i < FLAP.pieces; i++) {
      const at = i * 4
      quad(at, at + 1, at + 4, at + 5)
      quad(at + 2, at + 6, at + 3, at + 7)
      quad(at, at + 4, at + 2, at + 6)
      quad(at + 1, at + 3, at + 5, at + 7)
    }
    quad(FLAP.pieces * 4, FLAP.pieces * 4 + 1, FLAP.pieces * 4 + 2, FLAP.pieces * 4 + 3)
    shape.setAttribute('position', new THREE.Float32BufferAttribute(spots, 3))
    shape.setIndex(index)
    shape.computeVertexNormals()
    const mesh = new THREE.Mesh(shape, strapLook)
    mesh.name = 'forearm_strap'
    mesh.castShadow = true
    // y up the bar and z along the forearm, whichever the arm
    const root = new THREE.Group()
    root.quaternion.setFromAxisAngle(new THREE.Vector3(1, 0, 0), -forArm(side, grip.lean))
    root.position.copy(barAt).setX(0).addScaledVector(toFist, -contract.forearm.along)
    mesh.position.y = edge * foot
    root.add(mesh)
    model.add(root)
    return { mesh, edge }
  })
  const straps = ([-1, 1] as const).map((edge) => {
    const shape = new THREE.BufferGeometry()
    const spots = new THREE.BufferAttribute(new Float32Array((STRAP.pieces + 1) * 6), 3)
    shape.setAttribute('position', spots)
    shape.setIndex(Array.from({ length: STRAP.pieces }, (_, i) => [0, 1, 2, 2, 1, 3].map((corner) => i * 2 + corner)).flat())
    const mesh = new THREE.Mesh(shape, strapLook)
    mesh.name = 'sling'
    mesh.castShadow = true
    mesh.visible = false
    // its points move every frame, its bounds do not
    mesh.frustumCulled = false
    model.add(mesh)
    return { mesh, shape, spots, body: edge < 0 ? 'L' as const : 'R' as const, ring: new THREE.Vector3(-0.012 - SLING_RING.half, size.height * SLING_RING.up, edge * (size.middle / 2 + size.wing * 0.3)) }
  })
  const placed = { offset: new THREE.Vector3(), quaternion: new THREE.Quaternion() }
  const released = { working: 0, support: 0 }
  const target = { position: [0, 0, 0] as [number, number, number], quaternion: [0, 0, 0, 1] as [number, number, number, number] }
  const wrist = new THREE.Vector3(), elbow = new THREE.Vector3(), shoulder = new THREE.Vector3(), rested = new THREE.Vector3(), axis = new THREE.Vector3(), fromEye = new THREE.Vector3()
  const facing = new THREE.Vector3(1, 0, 0), handAt = new THREE.Vector3(), handTurn = new THREE.Quaternion(), roll = new THREE.Quaternion()
  const rollAxis = new THREE.Vector3().crossVectors(toFist, facing).normalize()
  let elbowAt: [number, number, number] | null = null
  let unstrapped = 0
  /** The fist round the bar: 0 the forearm along the panel, more: from behind it. */
  let turned = 0
  /** The fist on the bar turned by `turned`, in the shield's frame. */
  const holdBar = (): void => {
    handTurn.copy(turn).premultiply(roll.setFromAxisAngle(rollAxis, turned))
    handAt.copy(inFist).applyQuaternion(handTurn).add(barAt)
  }
  /** Where the elbow is with the forearm on its pad, in the shield's frame. */
  const padElbow = new THREE.Vector3()
  /** How far ahead of `from` the shield stands for the elbow on the pad to be as far from the shoulder as the upper arm is long. */
  const strappedAhead = (from: THREE_NS.Vector3, upper: number): number => {
    point.copy(padElbow).applyQuaternion(placed.quaternion).add(from).sub(shoulder)
    const along = point.dot(ahead)
    return -along + Math.sqrt(Math.max(0, along * along - point.lengthSq() + upper * upper))
  }
  /** The elbow of an arm with its wrist at `wrist`: as near `rested` as the bones let it be. */
  const bendElbow = (upper: number, fore: number): void => {
    axis.copy(wrist).sub(shoulder)
    const far = Math.max(1e-4, axis.length())
    axis.divideScalar(far)
    const along = Math.min(upper, (upper * upper - fore * fore + far * far) / (2 * far))
    elbow.copy(shoulder).addScaledVector(axis, along)
    point.copy(rested).sub(elbow)
    point.addScaledVector(axis, -point.dot(axis)).normalize()
    elbow.addScaledVector(point, Math.sqrt(Math.max(0, upper * upper - along * along)))
  }
  /** Turns the fist on the bar, or `lifted` metres over it, to where the forearm comes from. */
  const turnFist = (upper: number, fore: number, palm: number, lifted: number): void => {
    for (let pass = 0; pass < TURNS.passes; pass++) {
      holdBar()
      wrist.set(1, 0, 0).applyQuaternion(handTurn).multiplyScalar(-palm).add(handAt).applyQuaternion(placed.quaternion).add(placed.offset)
      wrist.y += lifted
      bendElbow(upper, fore)
      point.copy(wrist).sub(elbow).applyQuaternion(inverse)
      const wanted = Math.min(TURNS.most, Math.max(0, Math.atan2(point.x, point.dot(toFist))))
      turned += (wanted - turned) * 0.7
    }
  }
  const strapTurn = new THREE.Quaternion().setFromAxisAngle(rollAxis, PULL.turned).multiply(turn), strapAt = new THREE.Vector3(), chestAt = new THREE.Vector3()
  const ownRing = (): THREE_NS.Vector3 => ringAt.set(-0.012, size.height * SLING_RING.up, out * (size.middle / 2 + size.wing * 0.3)).applyQuaternion(placed.quaternion).add(placed.offset)
  /** The strap where the fist draws it, in the body's space. */
  const gripStrap = (chest: THREE_NS.Vector3): void => {
    const share = PULL.from + (PULL.to - PULL.from) * (1 - Math.max(0, (hung - TAKEN) / (1 - TAKEN)))
    strapAt.copy(slingEnds?.[side].at ?? chest).lerp(ownRing(), share)
    if (slingEnds) strapAt.addScaledVector(slingEnds.ahead, Math.max(0, slingEnds.inside(strapAt)))
    strapAt.addScaledVector(ahead, PULL.ahead)
  }
  const targets: HandTargets = { [side]: target, working: side }
  const right = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), ahead = new THREE.Vector3()
  const frameTurn = new THREE.Quaternion(), inverse = new THREE.Quaternion()
  const middle = new THREE.Vector3(), point = new THREE.Vector3(), ringAt = new THREE.Vector3(), breadth = new THREE.Vector3(), way = new THREE.Vector3(), outward = new THREE.Vector3()
  const basis = new THREE.Matrix4()
  const tipTurn = new THREE.Quaternion(), zAxis = new THREE.Vector3(0, 0, 1)
  const halfWidth = shieldWidth(contract) / 2
  const viewUp = size.height / 2 - viewPort.below - viewPort.height / 2
  let action: ShieldAction | null = null
  let time = 0, elapsed = 0
  /** 0 before the body, `TAKEN` with the sling short, 1 with it at its length. */
  let hung = 0
  /** 0 the hand on the bar, 1 gone from it. */
  let off = 0
  let struck = false
  /** When and how far out the blow met what stopped it. */
  let met: { readonly at: number; readonly out: number } | null = null
  /** How far out a blow has the shield now, 0..1, and what is before it. */
  let out01 = 0
  let gapNow: number | null = null
  /** Where it lay on the floor, and how far it is up from there. */
  const lay = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() }
  let up01 = 1
  /** 0 the hand is the bar's, 1 the strap's. */
  let onStrap = 0
  let legs: readonly THREE_NS.Vector3[] = []
  let gun: { readonly offset: THREE_NS.Vector3 } | null = null
  /** The middle's place across, out to the carrying side, followed. */
  let across = OFF_MIDDLE
  let slingEnds: SlingEnds | null = null
  /** How far ahead of its line each point of a strap lies, and the least it has to for the chest. */
  const lies = new Float32Array(STRAP.pieces + 1), least = new Float32Array(STRAP.pieces + 1)
  const hangStrap = ({ spots, shape, ring }: (typeof straps)[number], ends: SlingEnds, end: SlingEnds['R']): void => {
    ringAt.copy(ring).applyQuaternion(placed.quaternion).add(placed.offset)
    breadth.copy(end.across)
    if (point.copy(breadth).applyQuaternion(inverse).z * ring.z < 0) breadth.negate()
    outward.set(0, 0, Math.sign(ring.z)).applyQuaternion(placed.quaternion)
    const far = end.at.distanceTo(ringAt)
    const sag = far < STRAP.long ? Math.sqrt((3 * far * (STRAP.long - far)) / 8) : 0
    const pointAt = (share: number): THREE_NS.Vector3 => {
      point.lerpVectors(end.at, ringAt, share)
      point.y -= 4 * sag * share * (1 - share)
      return point
    }
    for (let i = 0; i <= STRAP.pieces; i++) {
      const isEnd = i === 0 || i === STRAP.pieces
      least[i] = isEnd ? 0 : Math.max(-1, ends.inside(pointAt(i / STRAP.pieces)))
      lies[i] = Math.max(0, least[i]!)
    }
    // drawn tight over what it lies on
    for (let round = 0; round < TIGHTEN; round++) for (let i = 1; i < STRAP.pieces; i++) lies[i] = Math.max(0, least[i]!, (lies[i - 1]! + lies[i + 1]!) / 2)
    for (let i = 0; i <= STRAP.pieces; i++) {
      const share = i / STRAP.pieces
      pointAt(share).addScaledVector(ends.ahead, lies[i]!).sub(placed.offset).applyQuaternion(inverse)
      way.copy(breadth).lerp(outward, share).normalize().multiplyScalar(STRAP.half * (share > 0.9 ? 1 - (share - 0.9) * 5 : 1)).applyQuaternion(inverse)
      spots.setXYZ(i * 2, point.x - way.x, point.y - way.y, point.z - way.z)
      spots.setXYZ(i * 2 + 1, point.x + way.x, point.y + way.y, point.z + way.z)
    }
    spots.needsUpdate = true
    shape.computeVertexNormals()
  }
  let onBlow: ShieldInHand['onBlow'] = null
  const attackOf = (name: ShieldAction | null): ShieldAttack | undefined => contract.attacks.find((attack) => attack.id === name)
  /** How far out a blow has the shield with nothing before it, 0..1. */
  const thrust = (): number => {
    const attack = attackOf(action)
    if (!attack) return 0
    const share = time / attack.seconds, draws = attack.lands * DRAWS
    // drawn back with the trunk first, then thrown
    if (share < draws) return -attack.back * eased(share / draws)
    return share < attack.lands ? (1 + attack.back) * eased((share - draws) / (attack.lands - draws)) - attack.back : 1 - eased(Math.min(1, (share - attack.lands) / (1 - attack.lands)))
  }
  /** How far it is between two of its poses: from the one `held` to `taken`, and from there to `hung`. */
  const between = (name: keyof ShieldPlace, held = poses.guard[name]): number =>
    hung < TAKEN ? held + (poses.taken[name] - held) * eased(hung / TAKEN) : poses.taken[name] + (poses.hung[name] - poses.taken[name]) * eased((hung - TAKEN) / (1 - TAKEN))
  return {
    id, contract, side, hands: 1, model, working, workingNow: working, support: null,
    hafts: { working: { along: hollow.along, depth: hollow.depth, half: grip.half }, support: null },
    placed,
    get released() {
      released.working = eased(Math.max(0, (off - BEHIND_UNTIL) / (1 - BEHIND_UNTIL)))
      return released
    },
    get elapsed() {
      return elapsed
    },
    get elbow() {
      return elbowAt
    },
    get unstrapped() {
      return unstrapped
    },
    get lean() {
      return (attackOf(action)?.lean ?? 0) * out01
    },
    get action() {
      return action
    },
    get hung() {
      return off >= 1 && action !== 'lift'
    },
    get keepsHand() {
      return action === 'hang' ? off <= 0 : off <= BEHIND_UNTIL
    },
    get onBlow() {
      return onBlow
    },
    set onBlow(next) {
      onBlow = next
    },
    act(next) {
      if (next === 'lift' || action === 'lift') return false
      if (next === 'hang' ? !contract.sling || action === 'hang' || off >= 1 : next === 'take' ? action === 'take' || hung <= 0 : action !== null || hung > 0 || !attackOf(next)) return false
      action = next
      time = 0
      struck = false
      met = null
      return true
    },
    beside(next) {
      gun = next
    },
    against(next) {
      gapNow = next
    },
    hangs() {
      action = null
      hung = off = 1
      onStrap = 0
    },
    lift({ position, quaternion }) {
      lay.position.copy(position)
      lay.quaternion.copy(quaternion)
      action = 'lift'
      time = hung = up01 = onStrap = 0
      off = 1
    },
    before(next) {
      legs = next
    },
    slung(next) {
      slingEnds = next
    },
    update(dt) {
      elapsed = dt
      if (!action) return
      time += dt
      const attack = attackOf(action)
      if (attack) {
        if (met) {
          // thrown back off what it met, and on its way home from there
          const gone = Math.min(1, (time - met.at) / STOPPED.home)
          const home = Math.min(met.out * (1 - gone) ** 2 - STOPPED.bounce * Math.sin(Math.PI * gone), gapNow === null ? 1 : Math.max(-attack.back, out01 + gapNow / attack.reach))
          out01 += Math.max(-STOPPED.gives * dt, Math.min(STOPPED.gives * dt, (gone < 1 ? home : 0) - out01))
          if (gone >= 1 && Math.abs(out01) < STOPPED.gives * dt) {
            action = null
            out01 = 0
          }
          return
        }
        const wanted = thrust(), room = gapNow === null ? 1 : Math.max(-attack.back, out01 + gapNow / attack.reach)
        const isRising = time < attack.seconds * attack.lands
        const isMet = isRising && time > attack.seconds * attack.lands * DRAWS && room < wanted
        // one that stands in it already pushes it back, never in one frame
        out01 = Math.max(Math.min(wanted, room), out01 - STOPPED.gives * dt)
        if (!struck && (!isRising || isMet)) {
          struck = true
          if (isMet) met = { at: time, out: out01 }
          onBlow?.(attack)
        }
        if (time >= attack.seconds) {
          action = null
          out01 = 0
        }
        return
      }
      if (action === 'lift') {
        // the hand comes to the bar where it lies, and only then does it leave the floor
        if (off > 0) off = Math.max(0, off - dt / seconds.reach)
        else up01 = Math.min(1, up01 + dt / seconds.lift)
        if (up01 >= 1) action = null
        return
      }
      // the hand lowers it and then lets go; it comes back to the bar before it raises it
      if (action === 'hang') {
        if (hung < TAKEN) hung = Math.min(TAKEN, hung + (dt / seconds.hang) * TAKEN)
        else {
          off = Math.min(1, off + dt / seconds.reach)
          hung = Math.min(1, hung + (dt / seconds.drop) * (1 - TAKEN))
        }
        if (off >= 1 && hung >= 1) {
          action = null
          onStrap = 0
        }
      } else {
        const isLow = hung > TAKEN
        if (isLow && onStrap < 1) onStrap = Math.min(1, onStrap + dt / seconds.reach)
        if (off > 0) off = Math.max(0, off - dt / seconds.reach)
        else if (isLow) hung = onStrap < 1 ? hung : Math.max(TAKEN, hung - (dt / seconds.pull) * (1 - TAKEN))
        else if (onStrap > 0) onStrap = Math.max(0, onStrap - dt / seconds.regrip)
        else hung = Math.max(0, hung - (dt / seconds.take) * TAKEN)
        if (hung <= 0) action = null
      }
    },
    motionOf: () => undefined,
    place(body) {
      frameTurn.set(body.quaternion[0], body.quaternion[1], body.quaternion[2], body.quaternion[3])
      right.set(1, 0, 0).applyQuaternion(frameTurn)
      ahead.set(0, 0, -1).applyQuaternion(frameTurn)
      const eye = body.eye ?? body.position
      middle.set(eye[0], eye[1], eye[2]).addScaledVector(right, -out * EYE_OFF)
      // the edge beside the gun: past it, the round would go through the shield
      const gunAt = gun ? point.copy(gun.offset).sub(middle).dot(right) * -out : Infinity
      const wanted = Math.max(OFF_MIDDLE, halfWidth + contract.gunGap - gunAt)
      across += (wanted * eased(Math.min(1, (1 - hung) / ASIDE_BY)) - across) * (elapsed > 0 ? 1 - Math.exp(-FOLLOWS * elapsed) : 1)
      const chest = point.set(body.position[0], body.position[1], body.position[2]).sub(middle).dot(ahead)
      const attack = attackOf(action)
      const heightAt = (up: number): number => Math.max(size.height / 2 + poses.floor, middle.y + up - viewUp)
      const raised = poses.guard.up + (attack ? attack.raise * out01 : 0)
      const y = heightAt(between('up', raised))
      placed.quaternion.setFromRotationMatrix(basis.makeBasis(ahead, up, right))
      const { bones, joint } = body
      let held = chest + poses.guard.ahead
      if (bones && joint) {
        shoulder.set(joint[0], joint[1], joint[2])
        padElbow.copy(working.offset).addScaledVector(toFist, -bones.palm - bones.fore)
        fromEye.copy(middle).addScaledVector(right, out * across).setY(heightAt(raised))
        held = strappedAhead(fromEye, bones.upper)
      }
      placed.quaternion.multiply(tipTurn.setFromAxisAngle(zAxis, between('tip')))
      inverse.copy(placed.quaternion).invert()
      const usual = chest + between('ahead', held - chest)
      let pushed = 0
      for (const knee of legs) {
        const isUp = Math.min(1, Math.max(0, (knee.y + KNEE.round - (y - size.height / 2)) / KNEE.over))
        pushed = Math.max(pushed, isUp * (point.copy(knee).sub(middle).dot(ahead) + KNEE.round - usual))
      }
      placed.offset.copy(middle).addScaledVector(right, out * across).addScaledVector(ahead, usual + pushed + (attack && !bones ? attack.reach * out01 : 0))
      placed.offset.y = Math.max(y, size.height / 2 + poses.floor + INSTEP * Math.min(1, pushed / KNEE.over))
      if (up01 < 1) {
        placed.offset.lerpVectors(lay.position, placed.offset, eased(up01))
        placed.quaternion.slerpQuaternions(lay.quaternion, tipTurn.copy(placed.quaternion), eased(up01))
        inverse.copy(placed.quaternion).invert()
      }
      rested.copy(padElbow).applyQuaternion(placed.quaternion).add(placed.offset)
      // up behind the shield, never through its top edge
      const lifted = off > 0 && up01 >= 1 ? Math.max(0, heightAt(poses.guard.up) + grip.at[1] - point.copy(barAt).applyQuaternion(placed.quaternion).add(placed.offset).y) * eased(Math.min(1, off / BEHIND_UNTIL)) : 0
      if (bones && joint) turnFist(bones.upper, bones.fore, bones.palm, lifted)
      holdBar()
      handAt.applyQuaternion(placed.quaternion).add(placed.offset)
      handAt.y += lifted
      handTurn.premultiply(placed.quaternion)
      if (onStrap > 0) {
        gripStrap(chestAt.set(...(joint ?? body.position)).addScaledVector(ahead, CHEST.ahead).addScaledVector(up, -CHEST.under))
        handAt.lerp(strapAt, eased(onStrap))
        handTurn.slerp(tipTurn.copy(placed.quaternion).multiply(strapTurn), eased(onStrap))
      }
      if (bones && joint) {
        wrist.set(1, 0, 0).applyQuaternion(handTurn).multiplyScalar(-bones.palm).add(handAt)
        bendElbow(bones.upper, bones.fore)
        elbow.toArray(elbowAt ??= [0, 0, 0])
        unstrapped = elbow.distanceTo(rested)
      }
      const open = eased(Math.min(1, Math.max(0, (unstrapped - FLAP.from) / (FLAP.by - FLAP.from))))
      for (const { mesh, edge } of flaps) mesh.rotation.z = -edge * FLAP.opens * open
      handAt.toArray(target.position)
      handTurn.toArray(target.quaternion)
      for (const strap of straps) {
        strap.mesh.visible = slingEnds !== null
        if (slingEnds) hangStrap(strap, slingEnds, slingEnds[strap.body])
      }
      return targets
    },
    dispose() {
      model.removeFromParent()
      discardObject3D(model)
    },
  }
}
