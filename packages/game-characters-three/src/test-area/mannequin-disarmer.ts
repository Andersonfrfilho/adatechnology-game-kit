import type { THREE_NS, Three } from '../three'
import { createHeldRig } from '../mannequin/held-tool-rig'
import type { HeldRig } from '../mannequin/held-tool-rig'
import { createCarrySockets } from '../mannequin/carry-slots'
import type { GunnerGun, GunnerGuns, MannequinGunner } from './mannequin-gunner'
import { armArrives, createAimShake, handsUseOf, letFall } from './mannequin-hands'
import type { DroppedGun, HandsUse } from './mannequin-hands'
import type { MannequinTarget } from './mannequin-target'
import { createSeizeHold, seizedTo } from './seize-hold'
import type { SeizeHold } from './seize-hold'
import { ARM, ASIDE, FLIES, GRIPS, LEAVES, OPENS, PULL, REACHES, TAKES, WRESTS, createBringingIn, createStrain, eased } from './wrest'

export type DisarmWay = 'seize' | 'knock'
/** The rule of a gun taken from someone's hands (`createSeizing` and `knockOutcome` of game-weapons, which this package does not import). */
export type DisarmRules = {
  seizing(): { readonly hold: number; readonly outcome: 'taken' | 'kept' | null; tug(): void; pull(): void; hurt(): void; update(dt: number, grip: { readonly hands: 1 | 2; readonly braced?: boolean }): void }
  knocked(grip: { readonly hands: 1 | 2; readonly braced?: boolean }, chance: number): 'dropped' | 'kept'
}

const WALK = { speed: 1.25, back: 0.8, turn: 4.5 } as const
/** On his way back he comes no nearer to the player than this, metres. */
const CLEAR = 0.8
/** This near to where he wants to be he is there, metres. */
const THERE = 0.03
/** With the gun in his hands he backs off this far, metres, and fires at the one he took it from, seconds. */
export const BACKS_TO = 2.6
const FIRES_EVERY = 1.6
/** The gun follows the height it is aimed at with this lag, seconds. */
const LEVELS = 0.15
/** His arms are back from a gun they let go of after this long, seconds. */
const PARTS = 0.45
/** The player's gun is back from a pull that ended after this long, seconds. */
const EASES = 0.3

export type Disarmer = {
  /** What he is at; null: nobody comes. */
  readonly phase: 'come' | 'seize' | 'wrest' | 'strike' | 'settle' | 'armed' | 'held' | 'leave' | null
  readonly target: MannequinTarget | null
  /** How far his hand is from the gun he has hold of, and with the gun his the ones on its grip (`HeldRig.reach`); null: he has none of it. */
  readonly reach: { readonly hold: HeldRig['reach'] | null; readonly gun: HeldRig['reach'] | null }
  readonly gun: GunnerGun | null
  /** What his hands may do with his wounds; null: nobody comes. */
  readonly hands: HandsUse | null
  /** Whether he has the player's gun. */
  readonly weapon: string
  /** A standing body comes for the gun; false: there is none, or no gun in the hands. */
  send(target: MannequinTarget, way: DisarmWay): boolean
  /** The player pulls the gun back once; false: nobody has hold of it. */
  tug(): boolean
  /** A standing body has a gun of its own, and holds it at the player; false: there is none, or this one is busy. */
  arm(target: MannequinTarget, weapon: string): boolean
  /** Someone has hold of the gun he holds (`held`: he stands, and neither turns nor fires), or has let go of it; false: he holds none. */
  held(on: boolean): boolean
  /** The gun is out of his hands: with whoever took it, or thrown (`onDrop`) as `flies` says. */
  loses(flies?: { readonly velocity: THREE_NS.Vector3; readonly spin: THREE_NS.Vector3 }): void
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
  /** A gun out of his hands, not drawn any more: his arms are on their way back from it. */
  let parting: { readonly gun: GunnerGun; readonly rig: HeldRig; left: number } | null = null
  let hands: HandsUse | null = null
  const shake = createAimShake(THREE)
  let seizing: ReturnType<DisarmRules['seizing']> | null = null
  /** Seconds since a blow the gun was kept through; negative: none. */
  let jolt = -1
  /** The pulls are for a gun in the right hand; in the left they are the mirror of it. */
  let mirror = 1
  let sinceShot = 0
  let pitch = 0
  const v = new THREE.Vector3(), w = new THREE.Vector3(), q = new THREE.Quaternion(), away = new THREE.Vector3()
  const { strain, pull } = createStrain(THREE)
  const bringing = createBringingIn(THREE)
  const unit = new THREE.Vector3()
  /** What is left of a pull that ended, 1 to 0, and where that had the player's gun. */
  const slack = { left: 0, by: new THREE.Vector3(), turn: new THREE.Quaternion() }
  const still = new THREE.Quaternion()
  /** Nobody pulls any more: the player's gun goes back to its aim, it does not jump there. */
  const slacken = (gunner: MannequinGunner): void => {
    if (gunner.strain !== strain || !gunner.gun?.works) return void (gunner.strain = null)
    slack.left = 1
    slack.by.copy(strain.by)
    slack.turn.copy(strain.turn)
  }
  const goesSlack = (dt: number): void => {
    if (slack.left <= 0) return
    const gunner = options.gunner()
    slack.left = gunner?.strain === strain ? Math.max(0, slack.left - dt / EASES) : 0
    if (!gunner || gunner.strain !== strain) return
    const share = eased(slack.left)
    strain.by.copy(slack.by).multiplyScalar(share)
    strain.turn.slerpQuaternions(still, slack.turn, share)
    if (slack.left === 0) gunner.strain = null
  }
  const pullTo = (from: Parameters<typeof pull>[0], to: Parameters<typeof pull>[1], share: number, shake = 0): void => pull(from, to, share, { mirror, t, shake })
  const playersGun = (): GunnerGun | null => {
    const gunner = options.gunner()
    return gunner?.gun && !gunner.gun.tool.holstered ? gunner.gun : null
  }
  const held = {
    apply(pose: Parameters<HeldRig['apply']>[0], posed: Parameters<HeldRig['apply']>[1], motion: object | null, share: number): void {
      ;(his ?? parting)?.rig.apply(pose, posed, motion, share)
      if (!hold) return
      // a long barrel is let go of where it was had hold of: the wrist does not turn with it
      if (his?.gun.tool.slung) {
        hold.rig.apply(pose, posed, motion, share)
        return
      }
      if (his) {
        hold.tool.placed.offset.copy(his.gun.tool.placed!.offset)
        hold.tool.placed.quaternion.copy(his.gun.tool.placed!.quaternion)
      } else {
        const gun = playersGun()
        if (gun) bringing.into(target!.avatar.mannequin.root, gun.tool.model.matrixWorld, hold.tool.placed.offset, hold.tool.placed.quaternion)
      }
      hold.rig.apply(pose, posed, motion, share)
    },
    slack(pose: Float64Array): void {
      his?.rig.slack(pose)
      hold?.rig.slack(pose)
    },
  }
  const letGo = (): void => {
    hold?.rig.dispose()
    hold?.tool.dispose()
    hold = null
  }
  const parted = (): void => {
    parting?.rig.dispose()
    parting?.gun.dispose()
    parting = null
  }
  const dropHis = (velocity = new THREE.Vector3(0, 0.3, 0), spin = new THREE.Vector3(1, 2, 1)): void => {
    if (!his || !target) return
    his.gun.tool.model.updateWorldMatrix(true, false)
    his.gun.tool.model.matrixWorld.decompose(v, q, unit)
    options.onDrop({ weapon: his.weapon, at: v.clone(), turned: q.clone(), velocity, spin })
    parted()
    if (his.gun.works) {
      his.gun.tool.strain = null
      his.gun.tool.lose()
      parting = { gun: his.gun, rig: his.rig, left: PARTS }
    } else {
      his.rig.dispose()
      his.gun.dispose()
    }
    his = null
    options.onChange?.('dropped')
  }
  const end = (): void => {
    const gunner = options.gunner()
    if (gunner) slacken(gunner)
    letGo()
    seizing = null
    jolt = -1
    if (target) {
      target.pace = 0
      target.avatar.aimStrikes(null)
      target.avatar.onStrikeContact(null)
      if (!his && !parting) target.avatar.setHeld(null)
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
  /** Takes a body for the one that comes. */
  const chosen = (next: MannequinTarget): void => {
    target = next
    hands = handsUseOf(next.wounds.capabilities)
    wasHealth = next.health
  }
  /** His arms are enough for what he comes to do: to seize a gun takes both, a blow the one it is thrown with. */
  const canGo = (may: HandsUse, how: DisarmWay): boolean => !playersGun()?.works || (how === 'seize' ? may.both : may.works('L') || may.works('R'))
  /** Turns him to `yaw`; how much is left of it. */
  const face = (yaw: number, dt: number): number => {
    const { root } = target!.avatar
    const left = Math.atan2(Math.sin(yaw - root.rotation.y), Math.cos(yaw - root.rotation.y))
    root.rotation.y += Math.max(-WALK.turn * dt, Math.min(WALK.turn * dt, left))
    return Math.abs(left)
  }
  /** A step of `metres` along the unit way (x, z); the walk it is drawn with goes by it. */
  const step = (x: number, z: number, asked: number, dt: number): void => {
    const { root: { position }, woundSpeed } = target!.avatar
    const metres = asked * woundSpeed.walk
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
  /** A gun of his own in his hands. */
  const holds = (weapon: string, side: 'R' | 'L', stock?: string): GunnerGun | null => {
    const made = guns.create({ THREE, weapon, side, hands: 2, holster: 'waist', pouch: 'waist', ...(stock ? { stock } : {}) })
    if (!made) return null
    const { mannequin, skeleton } = target!.avatar
    his = { gun: made, weapon, rig: createHeldRig(skeleton, mannequin, made.tool, { sockets: createCarrySockets(THREE, mannequin) }) }
    made.tool.setView(null)
    return made
  }
  const take = (body: MannequinGunner): void => {
    const gun = body.gun!
    const { side } = hold!.tool, { mannequin, skeleton } = target!.avatar
    bringing.start(mannequin.root, gun.tool.model, side, seizedTo(gun.tool.muzzle.x), skeleton.measures.stature)
    const { stock } = body
    const weapon = lost(body)
    const made = holds(weapon, side === 'L' ? 'R' : 'L', stock)
    if (!made) return leave()
    made.tool.regain(bringing.at, TAKES)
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
      if (!gun || phase !== 'strike' || !armArrives(hands, avatar)) return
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
      lost(body)
      options.onChange?.('dropped')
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
    get hands() {
      return hands
    },
    get weapon() {
      return his?.weapon ?? ''
    },
    send(next, how) {
      if (phase && phase !== 'leave') return false
      if (next.down || !playersGun() || !canGo(handsUseOf(next.wounds.capabilities), how)) return false
      if (phase === 'leave' && target && target !== next) target.pace = 0
      const { root } = next.avatar
      if (target !== next || phase === null) home = { x: root.position.x, z: root.position.z, yaw: root.rotation.y }
      if (target && target !== next) {
        parted()
        target.avatar.setHeld(null)
      }
      chosen(next)
      way = how
      mirror = playersGun()!.tool.side === 'R' ? 1 : -1
      go('come')
      return true
    },
    arm(next, weapon) {
      if (phase || next.down) return false
      const { root } = next.avatar
      home = { x: root.position.x, z: root.position.z, yaw: root.rotation.y }
      parted()
      chosen(next)
      const made = holds(weapon, 'R')
      if (!made || (made.works && !hands!.keeps('R', made.bothHands))) {
        his?.rig.dispose()
        his?.gun.dispose()
        his = null
        target = null
        return false
      }
      pitch = 0
      sinceShot = 0
      next.avatar.setHeld(held)
      go('armed')
      return true
    },
    held(on) {
      if (!his || phase !== (on ? 'armed' : 'held')) return false
      his.gun.tool.strain = null
      sinceShot = 0
      go(on ? 'held' : 'armed')
      return true
    },
    loses(flies) {
      if (!his) return
      if (flies) dropHis(flies.velocity, flies.spin)
      else {
        his.rig.dispose()
        his.gun.dispose()
        his = null
      }
      leave()
    },
    tug() {
      if (!seizing || seizing.outcome || phase !== 'seize') return false
      seizing.tug()
      return true
    },
    update(dt) {
      goesSlack(dt)
      if (!target || !phase) return
      t += dt
      const body = options.gunner()
      if (parting) {
        parting.gun.tool.update?.(dt, { fired: 0, reloading: false })
        parting.left -= dt
        if (parting.left <= 0) {
          parted()
          if (!his && !hold) target.avatar.setHeld(null)
        }
      }
      if (target.down) {
        dropHis()
        parted()
        end()
        target.avatar.setHeld(null)
        target = null
        phase = null
        return
      }
      // a hurt hand opens: the gun falls from it
      if (his?.gun.works && !hands!.keeps(his.gun.tool.side, his.gun.bothHands)) {
        const { velocity, spin } = letFall(THREE, his.weapon, his.gun.tool.model)
        dropHis(velocity, spin)
        return leave()
      }
      const isHurt = target.health < wasHealth - 1e-6
      wasHealth = target.health
      const { root } = target.avatar
      target.pace = 0
      if (phase === 'leave') {
        const x = home.x - root.position.x, z = home.z - root.position.z, far = Math.hypot(x, z)
        if (far > THERE) {
          const left = face(Math.atan2(x, z), dt)
          const near = body?.avatar.root.position
          // the player stands in the way: he stays where he is
          if (near && Math.hypot(root.position.x - near.x, root.position.z - near.z) < CLEAR && (near.x - root.position.x) * x + (near.z - root.position.z) * z > 0) home = { x: root.position.x, z: root.position.z, yaw: root.rotation.y }
          else if (left < 0.6) step(x / far, z / far, Math.min(far, WALK.speed * dt), dt)
        } else if (face(home.yaw, dt) < 0.01 && !parting) {
          target = null
          phase = null
        }
        return
      }
      if (!body || (!his && !canGo(hands!, way))) return leave()
      const me = body.avatar.root.position
      away.set(root.position.x - me.x, 0, root.position.z - me.z)
      const apart = away.length() || 1
      away.divideScalar(apart)
      const facing = phase === 'held' ? 0 : face(Math.atan2(-away.x, -away.z), dt)
      const gun = his?.gun ?? playersGun()
      if (his) {
        const { tool } = his.gun
        his.gun.tool.model.getWorldPosition(v)
        if (phase === 'settle') {
          bringing.update(t)
        }
        // that hand cannot turn with a long barrel: it lets go at once and goes to the forend of the gun now his
        if (hold && (tool.slung || t > TAKES * GRIPS)) {
          hold.tool.off = Math.min(1, hold.tool.off + dt / LEAVES)
          if (hold.tool.off >= 1) letGo()
        }
        if (his.gun.works) {
          if (!tool.action) tool.alone = !hands!.works(tool.side === 'R' ? 'L' : 'R')
          shake.step(dt, tool.action ? 0 : hands!.shake(tool.side))
          if (phase !== 'held') tool.strain = shake.now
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
            const mouth = tool.mouth?.()
            const from = mouth ? new THREE.Vector3(...mouth.position) : new THREE.Vector3(tool.muzzle.x, tool.muzzle.y, 0).applyMatrix4(tool.model.matrixWorld)
            options.onShot?.({ weapon: his.weapon, from, direction: new THREE.Vector3(1, 0, 0).transformDirection(tool.model.matrixWorld) })
          }
        }
        tool.update?.(dt, { fired, reloading: false })
        return
      }
      if (!gun) return leave()
      if (phase === 'come') {
        // where the front of the gun is, and an arm from there
        v.set(way === 'seize' ? seizedTo(gun.tool.muzzle.x) : gun.tool.muzzle.x, gun.tool.muzzle.y, 0).applyMatrix4(gun.tool.model.matrixWorld)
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
      parted()
      end()
      slack.left = 0
      const gunner = options.gunner()
      if (gunner?.strain === strain) gunner.strain = null
      his?.rig.dispose()
      his?.gun.dispose()
      his = null
      target = null
      phase = null
    },
  }
}
