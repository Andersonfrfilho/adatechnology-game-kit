import type { MutableVec3 } from '../random'
import { coneDirection, drawRange } from './direction'
import { halfHeightOf, layOnFace, quaternionOf, setTurnFromQuaternion, snapToQuarterTurn, spinForTipSpeed } from '../rest-pose'
import { RestingGrid, pushOutOfObstacles } from './debris-contact'
import type { DebrisSpawn, EffectRigidDebris, RigidDebrisHandle, WorkshopContext } from './types'

const CAPACITY = 500
const GRAVITY = 9.8
const FADE_SECONDS = 0.5
const DEFAULT_SIZE = [0.05, 0.05, 0.05] as const
/** The tips of a piece thrown without a spin of its own move at this speed (m/s): what 12 rad/s gave the recipes' default 5 cm chip, at any size. */
const DEFAULT_TIP_SPEED = 0.52
/** The Workshop page's default spin (rad/s, any size), for `labQuarterTurn` only. */
const LAB_SPIN = 12
/** The Workshop page's quarter turn, as it wrote it (`labQuarterTurn` only). */
const LAB_QUARTER_TURN = 1.5708
const DEFAULT_COLOR = 0x888888
const DEFAULT_LIFE = 8
const DEFAULT_BOUNCE = 0.3
const FULL_TURN_DRAWN = 6
/** A piece this long (m) or longer is moved by the host's rigid bodies when it lends them: a bonnet, a door, a slab, not a chip. */
const RIGID_MIN_SIDE = 0.3
/** The most pieces moved by the host's bodies at once; one more moves by the light rules and is counted in `rigidOverflow`. */
const RIGID_CAP = 12
const POSE = new Float64Array(7)
const ROTATION = [0, 0, 0, 1]

export interface DebrisPiece {
  on: boolean
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  sx: number
  sy: number
  sz: number
  halfHeight: number
  rx: number
  ry: number
  rz: number
  ax: number
  ay: number
  az: number
  life: number
  bounce: number
  rest: boolean
  color: number
  /** The host's body moving it (`EffectRigidDebris`), or null: it moves by the light rules below. */
  body: RigidDebrisHandle | null
}

function createPiece(): DebrisPiece {
  return { on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, sx: 0, sy: 0, sz: 0, halfHeight: 0, rx: 0, ry: 0, rz: 0, ax: 0, ay: 0, az: 0, life: 0, bounce: 0, rest: false, color: DEFAULT_COLOR, body: null }
}

/** The Workshop's physics debris (W248-263): 500 boxes in a ring buffer, the newest overwriting the oldest, that tumble, bounce, settle on a face and shrink away. */
export class DebrisPool {
  readonly pieces: DebrisPiece[] = Array.from({ length: CAPACITY }, createPiece)
  count = 0
  /** Pieces moved by the host's bodies now. */
  rigidLive = 0
  /** Pieces that would have been moved by a body but found `RIGID_CAP` taken (they moved by the light rules instead). Only grows. */
  rigidOverflow = 0
  private next = 0
  private readonly direction: MutableVec3 = { x: 0, y: 0, z: 0 }
  private readonly resting = new RestingGrid()

  constructor(private readonly context: WorkshopContext) {}

  spawn(options: DebrisSpawn): void {
    const random = this.context.random
    const piece = this.pieces[this.next++ % CAPACITY]!
    if (piece.body) this.release(piece)
    coneDirection(random, options.dir, options.cone ?? 3.2, this.direction)
    const speed = drawRange(random, options.sp)
    const size = options.size ?? DEFAULT_SIZE
    const scale = options.k ? drawRange(random, options.k) : 1
    const box = options.box
    piece.on = true
    piece.x = options.p[0] + (box ? random.between(-box[0], box[0]) : 0)
    piece.y = options.p[1] + (box ? random.between(-box[1], box[1]) : 0)
    piece.z = options.p[2] + (box ? random.between(-box[2], box[2]) : 0)
    piece.vx = this.direction.x * speed + (options.v ? options.v[0] : 0)
    piece.vy = this.direction.y * speed + (options.v ? options.v[1] : 0)
    piece.vz = this.direction.z * speed + (options.v ? options.v[2] : 0)
    piece.sx = (size[0] as number) * scale
    piece.sy = (size[1] as number) * scale
    piece.sz = (size[2] as number) * scale
    piece.halfHeight = Math.min(piece.sx, piece.sy, piece.sz) * 0.5
    // a recipe's own spin is the one its author gave that piece; the default one moves the tips at the same speed whatever the size
    const spin = options.spin || (this.isLab() ? LAB_SPIN : spinForTipSpeed(DEFAULT_TIP_SPEED, [piece.sx, piece.sy, piece.sz]))
    piece.rx = random.between(0, FULL_TURN_DRAWN)
    piece.ry = random.between(0, FULL_TURN_DRAWN)
    piece.rz = random.between(0, FULL_TURN_DRAWN)
    piece.ax = random.between(-1, 1) * spin
    piece.ay = random.between(-1, 1) * spin
    piece.az = random.between(-1, 1) * spin
    piece.life = options.life || DEFAULT_LIFE
    piece.bounce = options.bounce ?? DEFAULT_BOUNCE
    piece.rest = false
    piece.color = options.c ?? DEFAULT_COLOR
    const port = this.context.rigidDebris
    if (port && this.wantsBody(piece, options)) this.launchBody(port, piece, options)
  }

  clear(): void {
    for (const piece of this.pieces) {
      if (piece.body) this.release(piece)
      piece.on = false
    }
    this.count = 0
  }

  update(dt: number): void {
    this.count = 0
    const contacts = this.context.debrisContacts
    const obstacles = contacts?.obstacles() ?? []
    let moving = false
    for (const piece of this.pieces) {
      if (!piece.on) continue
      piece.life -= dt
      if (piece.life <= 0) {
        piece.on = false
        if (piece.body) this.release(piece)
      } else if (!piece.rest) moving = true
    }
    // what is at rest is what the moving pieces land on; with nothing moving nothing is asked
    if (moving && contacts) this.resting.rebuild(this.pieces)
    else this.resting.clear()
    for (const piece of this.pieces) {
      if (!piece.on) continue
      this.count++
      // a foot that steps into a pile pushes the pieces it meets and wakes them
      if (piece.body) {
        this.follow(piece, piece.body)
        continue
      }
      if (obstacles.length > 0 && pushOutOfObstacles(piece, obstacles)) piece.rest = false
      if (!piece.rest) this.move(piece, dt)
    }
  }

  /** Scale at the end of its life, 1 until the last half second (the renderer's `sh`). */
  static fade(piece: DebrisPiece): number {
    return Math.min(1, piece.life / FADE_SECONDS)
  }

  /** A piece the recipe weighs or names a material for, or a long one: what a body should move. */
  private wantsBody(piece: DebrisPiece, options: DebrisSpawn): boolean {
    return options.mass !== undefined || options.material !== undefined || Math.max(piece.sx, piece.sy, piece.sz) >= RIGID_MIN_SIDE
  }

  private launchBody(port: EffectRigidDebris, piece: DebrisPiece, options: DebrisSpawn): void {
    if (this.rigidLive >= RIGID_CAP) {
      this.rigidOverflow++
      return
    }
    quaternionOf(piece, ROTATION, 0)
    piece.body = port.add({
      half: [piece.sx / 2, piece.sy / 2, piece.sz / 2],
      mass: options.mass,
      material: options.material,
      restitution: piece.bounce,
      position: [piece.x, piece.y, piece.z],
      rotation: [ROTATION[0]!, ROTATION[1]!, ROTATION[2]!, ROTATION[3]!],
      velocity: [piece.vx, piece.vy, piece.vz],
      spin: [piece.ax, piece.ay, piece.az],
    })
    this.rigidLive++
  }

  /** Copies the pose of the host's body onto the piece: where it is, how it is turned, whether it sleeps. */
  private follow(piece: DebrisPiece, body: RigidDebrisHandle): void {
    const port = this.context.rigidDebris
    if (!port) return
    port.readPose(body, POSE, 0)
    piece.x = POSE[0]!
    piece.y = POSE[1]!
    piece.z = POSE[2]!
    setTurnFromQuaternion(piece, POSE[3]!, POSE[4]!, POSE[5]!, POSE[6]!)
    piece.halfHeight = halfHeightOf(piece)
    piece.rest = port.asleep(body)
  }

  private release(piece: DebrisPiece): void {
    const body = piece.body
    piece.body = null
    if (!body) return
    this.context.rigidDebris?.remove(body)
    this.rigidLive--
  }

  private isLab(): boolean {
    return this.context.debrisRest === 'labQuarterTurn'
  }

  /** Where its centre sits on the ground, or on the top of the pieces already lying under it (a pile), for the pose it has. */
  private supportHeight(piece: DebrisPiece): number {
    return Math.max(this.context.groundAt(piece.x, piece.z) + piece.halfHeight, this.resting.supportUnder(piece))
  }

  private move(piece: DebrisPiece, dt: number): void {
    piece.vy -= GRAVITY * dt
    piece.x += piece.vx * dt
    piece.y += piece.vy * dt
    piece.z += piece.vz * dt
    piece.rx += piece.ax * dt
    piece.ry += piece.ay * dt
    piece.rz += piece.az * dt
    if (!this.isLab()) piece.halfHeight = halfHeightOf(piece)
    const groundHeight = this.supportHeight(piece)
    if (piece.y >= groundHeight) return
    piece.y = groundHeight
    piece.vy *= -piece.bounce
    piece.vx *= 0.55
    piece.vz *= 0.55
    piece.ax *= 0.5
    piece.ay *= 0.5
    piece.az *= 0.5
    if (Math.abs(piece.vy) < 0.5 && Math.hypot(piece.vx, piece.vz) < 0.3) {
      piece.rest = true
      if (this.isLab()) {
        snapToQuarterTurn(piece, LAB_QUARTER_TURN)
        return
      }
      piece.halfHeight = layOnFace(piece)
      piece.y = this.supportHeight(piece)
    }
  }
}
