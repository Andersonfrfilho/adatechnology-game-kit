import type { THREE_NS, Three } from '../three'
import { createHeldRig } from '../mannequin/held-tool-rig'
import type { HeldRig } from '../mannequin/held-tool-rig'
import { createCarrySockets } from '../mannequin/carry-slots'
import type { GunnerGun, GunnerGuns, MannequinGunner } from './mannequin-gunner'
import type { MannequinTarget } from './mannequin-target'
import { createSeizeHold } from './seize-hold'
import type { SeizeHold } from './seize-hold'

export type DisarmWay = 'seize' | 'knock'
/** The rule of a gun taken from someone's hands (`createSeizing` and `knockOutcome` of game-weapons, which this package does not import). */
export type DisarmRules = {
  seizing(): { readonly hold: number; readonly outcome: 'taken' | 'kept' | null; tug(): void; hurt(): void; update(dt: number, grip: { readonly hands: 1 | 2; readonly braced?: boolean }): void }
  knocked(grip: { readonly hands: 1 | 2; readonly braced?: boolean }, chance: number): 'dropped' | 'kept'
}
/** A gun let go of: where it is and how it goes, in the world. */
export type DroppedGun = { readonly weapon: string; readonly at: THREE_NS.Vector3; readonly turned: THREE_NS.Quaternion; readonly velocity: THREE_NS.Vector3; readonly spin: THREE_NS.Vector3 }

const WALK = { speed: 1.25, back: 0.8, turn: 4.5 } as const
/** From his axis to the gun: an arm not quite stretched, and a fist's. */
const ARM = { seize: 0.46, knock: 0.6 } as const
/** This near to where he wants to be he is there, metres. */
const THERE = 0.03
/** The hand goes to the gun, and the gun out of the hands that had it, seconds; the share of the latter at which they open. */
const REACHES = 0.32, WRESTS = 0.42, OPENS = 0.55
/** His other hand takes the grip, and the first one leaves the barrel, seconds. */
const TAKES = 1.4, LEAVES = 0.25
/** Meanwhile the first one brings it in before him, in this long: its place in his space (metres; `across` toward that hand, for a gun with its `muzzle` this far from its origin) and the muzzle turned out to that side and this far back to him, radians. */
const NEAR = { across: 0.02, muzzle: 0.13, up: 1.32, ahead: 0.42, yaw: 0.2, seconds: 0.36 } as const
/** He stands with the gun this far to the side of the hand he seizes it by, metres. */
const ASIDE = 0.12
/** The stature `NEAR` is given for, metres. */
const STATURE = 1.75
/** The share of it after which the other hand has the grip. */
const GRIPS = 0.35
/** With the gun in his hands he backs off this far, metres, and fires at the one he took it from, seconds. */
const BACKS_TO = 2.6, FIRES_EVERY = 1.6
/** The gun follows the height it is aimed at with this lag, seconds. */
const LEVELS = 0.15
/**
 * Where a seized gun is brought, in the space of the body that holds it (+z its front, +x its left): `held` while they pull at it, `wrested` as the hands open: turned out of the wrist and up,
 * against the index in its guard. Metres and radians.
 */
const PULL = {
  held: { by: [-0.04, 0.015, 0.05], yaw: 0.1, pitch: 0.05 },
  wrested: { by: [-0.1, 0.05, 0.15], yaw: -0.65, pitch: 0.3 },
  shake: 0.014,
  /** A gun that stays in a hand that was hit. */
  jolt: { by: [0.1, -0.12, -0.03], yaw: 0.5, pitch: -0.25, seconds: 0.45 },
} as const
/** A gun knocked out of a hand: off to the side, up a little, and turning. */
const FLIES = { across: 1.7, up: 1.1, back: 0.5, spin: [3, 9, 5] } as const
const eased = (x: number): number => {
  const k = Math.min(1, Math.max(0, x))
  return k * k * (3 - 2 * k)
}
type Pull = { readonly by: readonly [number, number, number]; readonly yaw: number; readonly pitch: number }

export type Disarmer = {
  /** What he is at; null: nobody comes. */
  readonly phase: 'come' | 'seize' | 'wrest' | 'strike' | 'settle' | 'armed' | 'leave' | null
  readonly target: MannequinTarget | null
  /** How far his hand is from the gun he has hold of, and with the gun his the ones on its grip (`HeldRig.reach`); null: he has none of it. */
  readonly reach: { readonly hold: HeldRig['reach'] | null; readonly gun: HeldRig['reach'] | null }
  readonly gun: GunnerGun | null
  /** Whether he has the player's gun. */
  readonly weapon: string
  /** A standing body comes for the gun; false: there is none, or no gun in the hands. */
  send(target: MannequinTarget, way: DisarmWay): boolean
  /** The player pulls the gun back once; false: nobody has hold of it. */
  tug(): boolean
  /** Before the bodies are posed. */
  update(dt: number): void
  dispose(): void
}

export const createDisarmer = (options: {
  readonly THREE: Three
  readonly guns: GunnerGuns
  readonly rules: DisarmRules
  readonly gunner: () => MannequinGunner | null
  readonly groundAt: (x: number, z: number) => number
  readonly chance?: () => number
  /** He has hold of it, has it, or it stayed where it was. */
  readonly onChange?: (what: 'seized' | 'taken' | 'kept' | 'dropped') => void
  readonly onDrop: (gun: DroppedGun) => void
  readonly onShot?: (shot: { readonly weapon: string; readonly from: THREE_NS.Vector3; readonly direction: THREE_NS.Vector3 }) => void
}): Disarmer => {
  const { THREE, guns, rules, groundAt } = options
  const chance = options.chance ?? (() => Math.random())
  let phase: Disarmer['phase'] = null
  let target: MannequinTarget | null = null
  let way: DisarmWay = 'seize'
  let t = 0
  let home = { x: 0, z: 0, yaw: 0 }
  let wasHealth = 1
  let hold: { readonly tool: SeizeHold; readonly rig: HeldRig } | null = null
  let his: { readonly gun: GunnerGun; readonly rig: HeldRig; readonly weapon: string } | null = null
  let seizing: ReturnType<DisarmRules['seizing']> | null = null
  /** Seconds since a blow the gun was kept through; negative: none. */
  let jolt = -1
  /** The pulls are for a gun in the right hand; in the left they are the mirror of it. */
  let mirror = 1
  let sinceShot = 0
  let pitch = 0
  const v = new THREE.Vector3(), w = new THREE.Vector3(), q = new THREE.Quaternion(), away = new THREE.Vector3()
  const inverse = new THREE.Matrix4(), local = new THREE.Matrix4(), unit = new THREE.Vector3()
  const lastAt = new THREE.Vector3(), lastTurn = new THREE.Quaternion(), nearAt = new THREE.Vector3(), nearTurn = new THREE.Quaternion()
  /** The gun in the one hand that wrested it, his space. */
  const inOne = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() }
  const strain = { by: new THREE.Vector3(), turn: new THREE.Quaternion() }
  const xAxis = new THREE.Vector3(1, 0, 0), yAxis = new THREE.Vector3(0, 1, 0)
  const pullTo = (from: Pull | null, to: Pull | null, share: number, shake = 0): void => {
    const mix = (pick: (pull: Pull) => number): number => (from ? pick(from) : 0) * (1 - share) + (to ? pick(to) : 0) * share
    strain.by.set(mix(({ by }) => by[0]), mix(({ by }) => by[1]), mix(({ by }) => by[2]))
    strain.by.x = mirror * strain.by.x + shake * Math.sin(t * 23)
    strain.by.z += shake * Math.sin(t * 17 + 1)
    strain.turn.setFromAxisAngle(yAxis, mirror * mix(({ yaw }) => yaw) + shake * 3 * Math.sin(t * 19)).multiply(q.setFromAxisAngle(xAxis, -mix(({ pitch }) => pitch)))
  }
  const playersGun = (): GunnerGun | null => {
    const gunner = options.gunner()
    return gunner?.gun && !gunner.gun.tool.holstered ? gunner.gun : null
  }
  /** The gun of the world in his own space. */
  const intoHis = (from: THREE_NS.Matrix4, at: THREE_NS.Vector3, turned: THREE_NS.Quaternion): void => {
    const { root } = target!.avatar.mannequin
    root.updateWorldMatrix(true, false)
    local.multiplyMatrices(inverse.copy(root.matrixWorld).invert(), from).decompose(at, turned, unit)
  }
  const held = {
    apply(pose: Parameters<HeldRig['apply']>[0], posed: Parameters<HeldRig['apply']>[1], motion: object | null, share: number): void {
      his?.rig.apply(pose, posed, motion, share)
      if (!hold) return
      if (his) {
        hold.tool.placed.offset.copy(his.gun.tool.placed!.offset)
        hold.tool.placed.quaternion.copy(his.gun.tool.placed!.quaternion)
      } else {
        const gun = playersGun()
        if (gun) intoHis(gun.tool.model.matrixWorld, hold.tool.placed.offset, hold.tool.placed.quaternion)
      }
      hold.rig.apply(pose, posed, motion, share)
    },
  }
  const letGo = (): void => {
    hold?.rig.dispose()
    hold?.tool.dispose()
    hold = null
  }
  const dropHis = (): void => {
    if (!his || !target) return
    his.gun.tool.model.updateWorldMatrix(true, false)
    his.gun.tool.model.matrixWorld.decompose(v, q, unit)
    options.onDrop({ weapon: his.weapon, at: v.clone(), turned: q.clone(), velocity: new THREE.Vector3(0, 0.3, 0), spin: new THREE.Vector3(1, 2, 1) })
    his.rig.dispose()
    his.gun.dispose()
    his = null
    options.onChange?.('dropped')
  }
  const end = (): void => {
    const gunner = options.gunner()
    if (gunner) gunner.strain = null
    letGo()
    seizing = null
    jolt = -1
    if (target) {
      target.pace = 0
      target.avatar.aimStrikes(null)
      target.avatar.onStrikeContact(null)
      if (!his) target.avatar.setHeld(null)
    }
  }
  const go = (next: NonNullable<Disarmer['phase']>): void => {
    phase = next
    t = 0
  }
  const leave = (): void => {
    end()
    go('leave')
  }
  /** Turns him to `yaw`; how much is left of it. */
  const face = (yaw: number, dt: number): number => {
    const { root } = target!.avatar
    const left = Math.atan2(Math.sin(yaw - root.rotation.y), Math.cos(yaw - root.rotation.y))
    root.rotation.y += Math.max(-WALK.turn * dt, Math.min(WALK.turn * dt, left))
    return Math.abs(left)
  }
  /** A step of `metres` along the unit way (x, z); the walk it is drawn with goes by it. */
  const step = (x: number, z: number, metres: number, dt: number): void => {
    const { position } = target!.avatar.root
    position.x += x * metres
    position.z += z * metres
    position.y = groundAt(position.x, position.z)
    target!.pace = metres / Math.max(dt, 1e-4)
  }
  const lost = (body: MannequinGunner): string => {
    const { weapon } = body
    body.strain = null
    body.lose()
    return weapon
  }
  const take = (body: MannequinGunner): void => {
    const gun = body.gun!
    intoHis(gun.tool.model.matrixWorld, lastAt, lastTurn)
    const weapon = lost(body)
    const made = guns.create({ THREE, weapon, side: hold!.tool.side === 'L' ? 'R' : 'L', hands: 2, holster: 'waist', pouch: 'waist' })
    if (!made) return leave()
    const { mannequin, skeleton } = target!.avatar
    his = { gun: made, weapon, rig: createHeldRig(skeleton, mannequin, made.tool, { sockets: createCarrySockets(THREE, mannequin) }) }
    made.tool.setView(null)
    // to the side of the hand on the barrel the muzzle points, the grip to the other
    const seizes = hold!.tool.side === 'L' ? 1 : -1
    // half of what a barrel is longer goes to each hand
    nearAt.set(seizes * (NEAR.across - (made.tool.muzzle.x - NEAR.muzzle) / 2), NEAR.up * (skeleton.measures.stature / STATURE), NEAR.ahead)
    nearTurn.setFromAxisAngle(yAxis, (seizes > 0 ? 0 : Math.PI) + seizes * NEAR.yaw)
    inOne.position.copy(lastAt)
    inOne.quaternion.copy(lastTurn)
    made.tool.regain(inOne, TAKES)
    // from this frame on no hand of his is on its grip
    made.tool.update?.(1e-4, { fired: 0, reloading: false })
    options.onChange?.('taken')
    pitch = 0
    go('settle')
  }
  const strike = (body: MannequinGunner): void => {
    const { avatar } = target!
    const wrist = body.avatar.mannequin.nodes.get(`wrist${body.gun!.tool.side}`)!
    avatar.aimStrikes(() => (out) => {
      wrist.getWorldPosition(v).toArray(out)
      return true
    })
    avatar.onStrikeContact(() => {
      avatar.onStrikeContact(null)
      const gun = playersGun()
      if (!gun || phase !== 'strike') return
      if (rules.knocked(body.grip, chance()) === 'kept') {
        jolt = 0
        options.onChange?.('kept')
        return
      }
      gun.tool.model.updateWorldMatrix(true, false)
      gun.tool.model.matrixWorld.decompose(v, q, unit)
      const yaw = body.avatar.root.rotation.y
      const across = body.gun!.tool.side === 'R' ? -1 : 1
      // the body's left is (cos yaw, -sin yaw), its front (sin yaw, cos yaw)
      const velocity = new THREE.Vector3(across * FLIES.across * Math.cos(yaw) - FLIES.back * Math.sin(yaw), FLIES.up, -across * FLIES.across * Math.sin(yaw) - FLIES.back * Math.cos(yaw))
      const dropped = { at: v.clone(), turned: q.clone(), velocity, spin: new THREE.Vector3(...FLIES.spin) }
      const { weapon } = body
      options.onChange?.('dropped')
      lost(body)
      options.onDrop({ weapon, ...dropped })
    })
    if (avatar.strike('punch_right') === null) leave()
  }
  return {
    get phase() {
      return phase
    },
    get target() {
      return target
    },
    get reach() {
      return { hold: hold?.rig.reach ?? null, gun: his?.rig.reach ?? null }
    },
    get gun() {
      return his?.gun ?? null
    },
    get weapon() {
      return his?.weapon ?? ''
    },
    send(next, how) {
      if (phase && phase !== 'leave') return false
      if (next.down || !playersGun()) return false
      if (phase === 'leave' && target && target !== next) target.pace = 0
      const { root } = next.avatar
      if (target !== next || phase === null) home = { x: root.position.x, z: root.position.z, yaw: root.rotation.y }
      target = next
      way = how
      mirror = playersGun()!.tool.side === 'R' ? 1 : -1
      wasHealth = next.health
      go('come')
      return true
    },
    tug() {
      if (!seizing || seizing.outcome || phase !== 'seize') return false
      seizing.tug()
      return true
    },
    update(dt) {
      if (!target || !phase) return
      t += dt
      const body = options.gunner()
      if (target.down) {
        dropHis()
        end()
        target.avatar.setHeld(null)
        target = null
        phase = null
        return
      }
      const isHurt = target.health < wasHealth - 1e-6
      wasHealth = target.health
      const { root } = target.avatar
      target.pace = 0
      if (phase === 'leave') {
        const x = home.x - root.position.x, z = home.z - root.position.z, far = Math.hypot(x, z)
        if (far > THERE) {
          const left = face(Math.atan2(x, z), dt)
          if (left < 0.6) step(x / far, z / far, Math.min(far, WALK.speed * dt), dt)
        } else if (face(home.yaw, dt) < 0.01) {
          target = null
          phase = null
        }
        return
      }
      if (!body) return leave()
      const me = body.avatar.root.position
      away.set(root.position.x - me.x, 0, root.position.z - me.z)
      const apart = away.length() || 1
      away.divideScalar(apart)
      const facing = face(Math.atan2(-away.x, -away.z), dt)
      const gun = his?.gun ?? playersGun()
      if (his) {
        const { tool } = his.gun
        his.gun.tool.model.getWorldPosition(v)
        if (phase === 'settle') {
          const share = eased(t / NEAR.seconds)
          inOne.position.lerpVectors(lastAt, nearAt, share)
          inOne.quaternion.slerpQuaternions(lastTurn, nearTurn, share)
        }
        if (hold && t > TAKES * GRIPS) {
          hold.tool.off = Math.min(1, hold.tool.off + dt / LEAVES)
          if (hold.tool.off >= 1) letGo()
        }
        let fired = 0
        if (phase === 'settle' && !tool.action && !hold) go('armed')
        if (phase === 'armed') {
          if (apart < BACKS_TO - THERE) step(away.x, away.z, Math.min(BACKS_TO - apart, WALK.back * dt), dt)
          sinceShot += dt
          body.avatar.eye(w)
          pitch += (Math.atan2(w.y - 0.35 - v.y, apart) - pitch) * (1 - Math.exp(-dt / LEVELS))
          tool.setPitch(pitch)
          if (sinceShot > FIRES_EVERY && facing < 0.05) {
            sinceShot = 0
            fired = 1
            tool.model.updateWorldMatrix(true, false)
            const from = new THREE.Vector3(tool.muzzle.x, tool.muzzle.y, 0).applyMatrix4(tool.model.matrixWorld)
            options.onShot?.({ weapon: his.weapon, from, direction: new THREE.Vector3(1, 0, 0).transformDirection(tool.model.matrixWorld) })
          }
        }
        tool.update?.(dt, { fired, reloading: false })
        return
      }
      if (!gun) return leave()
      if (phase === 'come') {
        // where the front of the gun is, and an arm from there
        v.set(gun.tool.muzzle.x, gun.tool.muzzle.y, 0).applyMatrix4(gun.tool.model.matrixWorld)
        const out = (v.x - me.x) * away.x + (v.z - me.z) * away.z
        const stand = Math.max(0.55, way === 'seize' ? out + ARM.seize - 0.05 : out - 0.12 + ARM.knock)
        const left = apart - stand
        // the gun goes before the hand it is seized by, not before the middle of him: his left is (away.z, -away.x) turned to face the one he goes to
        const seizes = gun.tool.side === 'R' ? 1 : -1
        const aside = way === 'seize' && left < 0.6 ? (v.x - root.position.x) * -away.z + (v.z - root.position.z) * away.x - seizes * ASIDE : 0
        if (Math.abs(aside) > THERE / 2) {
          const metres = Math.sign(aside) * Math.min(Math.abs(aside), WALK.back * dt)
          root.position.x -= away.z * metres
          root.position.z += away.x * metres
        }
        if (Math.abs(left) > THERE) step(-away.x * Math.sign(left), -away.z * Math.sign(left), Math.min(Math.abs(left), Math.min(WALK.speed, 0.25 + Math.abs(left) * 2.5) * dt), dt)
        else if (Math.abs(aside) <= THERE && facing < 0.05 && gun.tool.action === null && !body.lying) {
          if (way === 'knock') {
            go('strike')
            strike(body)
          } else {
            const tool = createSeizeHold(THREE, gun.tool.side === 'R' ? 'L' : 'R', gun.tool)
            hold = { tool, rig: createHeldRig(target.avatar.skeleton, target.avatar.mannequin, tool) }
            target.avatar.setHeld(held)
            seizing = null
            go('seize')
          }
        }
        return
      }
      if (phase === 'strike') {
        if (jolt >= 0) {
          jolt += dt
          const share = jolt / PULL.jolt.seconds
          pullTo(null, PULL.jolt, eased(share * 4) * (1 - eased((share - 0.25) / 0.75)))
          body.strain = share < 1 ? strain : null
          if (share >= 1) jolt = -1
        }
        if (t > 1.1 && jolt < 0) leave()
        return
      }
      if (phase === 'seize') {
        hold!.tool.off = 1 - eased(t / REACHES)
        if (t < REACHES) return
        if (!seizing) {
          seizing = rules.seizing()
          options.onChange?.('seized')
        }
        if (isHurt) seizing.hurt()
        seizing.update(dt, body.grip)
        pullTo(null, PULL.held, eased((t - REACHES) / 0.2), PULL.shake)
        // what is lost of the hold is seen: the gun is nearer to him
        strain.by.z += 0.05 * Math.max(-0.5, Math.min(1, 1 - seizing.hold))
        body.strain = strain
        if (seizing.outcome === 'taken') go('wrest')
        else if (seizing.outcome === 'kept') {
          options.onChange?.('kept')
          leave()
        }
        return
      }
      if (phase === 'wrest') {
        pullTo(PULL.held, PULL.wrested, eased(t / WRESTS))
        strain.by.z += 0.05 * (1 - eased(t / WRESTS))
        body.strain = strain
        if (t >= WRESTS * OPENS) take(body)
      }
    },
    dispose() {
      end()
      his?.rig.dispose()
      his?.gun.dispose()
      his = null
      target = null
      phase = null
    },
  }
}
