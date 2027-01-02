import type { Three } from '../three'
import { createHeldRig } from '../mannequin/held-tool-rig'
import type { HeldRig } from '../mannequin/held-tool-rig'
import { BACKS_TO } from './mannequin-disarmer'
import type { DisarmRules, DisarmWay, Disarmer } from './mannequin-disarmer'
import { armArrives } from './mannequin-hands'
import type { GunnerStep, MannequinGunner } from './mannequin-gunner'
import { createSeizeHold, seizedTo } from './seize-hold'
import type { SeizeHold } from './seize-hold'
import { ARM, ASIDE, FLIES, GRIPS, LEAVES, OPENS, PULL, REACHES, TAKES, WRESTS, createBringingIn, createStrain, eased } from './wrest'

/** The longest step to the gun, metres, how fast, m/s, and the shortest one taken. */
/** The longest step reaches the gun of a body that backed off as far as it goes, however near the middle of him the gun is seized: the hand's reach short of it. */
const STEP = { most: BACKS_TO - (ARM.seize - 0.05), speed: 1.8, least: 0.03 } as const
/** The body faces him within this, radians. */
const FACES = 0.6
/** He pulls his gun back this often, seconds. */
const HE_TUGS = 0.4
/** A punch that met nothing is over by then, seconds. */
const MISSED = 1.1

/** What came of asking for it: under way, or why not. */
export type RetakeAnswer = 'goes' | 'nobody' | 'busy' | 'far' | 'hurt'
export type Retaker = {
  readonly phase: 'step' | 'seize' | 'wrest' | 'settle' | 'strike' | null
  /** The player's hand on the gun. */
  readonly reach: HeldRig['reach'] | null
  send(way: DisarmWay): RetakeAnswer
  /** The player pulls at it once; false: no hold of it. */
  pull(): boolean
  /** Before the bodies are posed, after the one that holds the gun (`Disarmer.update`). */
  update(dt: number): void
  dispose(): void
}

/** The player takes the gun out of the hands of the body that holds it at them: seized by the barrel and wrested, or knocked out of them with the fist. */
export const createRetaker = (options: {
  readonly THREE: Three
  readonly rules: DisarmRules
  readonly gunner: () => MannequinGunner | null
  readonly disarmer: Disarmer
  readonly step?: (step: GunnerStep) => void
  readonly chance?: () => number
  /** The player has hold of it, has it back, or he kept it. One that falls is told by the disarmer (`dropped`). */
  readonly onChange?: (what: 'seizing' | 'retaken' | 'withheld') => void
}): Retaker => {
  const { THREE, rules, disarmer } = options
  const chance = options.chance ?? (() => Math.random())
  let phase: Retaker['phase'] = null
  let way: DisarmWay = 'seize'
  let t = 0, stepped = 0, sinceTug = 0
  let hold: { readonly tool: SeizeHold; readonly rig: HeldRig } | null = null
  let seizing: ReturnType<DisarmRules['seizing']> | null = null
  const { strain, pull } = createStrain(THREE)
  const bringing = createBringingIn(THREE)
  const front = new THREE.Vector3(), v = new THREE.Vector3()
  const go = (next: NonNullable<Retaker['phase']>): void => {
    phase = next
    t = 0
  }
  /** The arms are enough for it: to seize a gun takes both, a blow the one it is thrown with. */
  const canGo = ({ hands }: MannequinGunner, how: DisarmWay): boolean => !hands || disarmer.gun?.works === false || (how === 'seize' ? hands.both : hands.works('L') || hands.works('R'))
  const letGo = (): void => {
    hold?.rig.dispose()
    hold?.tool.dispose()
    hold = null
    const body = options.gunner()
    if (body) body.grasp = null
  }
  const end = (): void => {
    letGo()
    seizing = null
    const body = options.gunner()
    body?.avatar.aimStrikes(null)
    body?.avatar.onStrikeContact(null)
    disarmer.held(false)
    phase = null
  }
  const seize = (body: MannequinGunner): void => {
    const { tool: gun } = disarmer.gun!
    const { mannequin, skeleton } = body.avatar
    const tool = createSeizeHold(THREE, gun.side === 'R' ? 'L' : 'R', gun)
    const rig = createHeldRig(skeleton, mannequin, tool)
    hold = { tool, rig }
    body.grasp = {
      apply(...posed) {
        const his = disarmer.gun, mine = body.gun
        if (his) bringing.into(mannequin.root, his.tool.model.matrixWorld, tool.placed.offset, tool.placed.quaternion)
        else if (mine) {
          tool.placed.offset.copy(mine.tool.placed!.offset)
          tool.placed.quaternion.copy(mine.tool.placed!.quaternion)
        }
        rig.apply(...posed)
      },
    }
    go('seize')
  }
  /** How he holds his gun, with his wounds. */
  const gripOf = ({ works, tool: { side, single } }: NonNullable<Disarmer['gun']>): { readonly hands: 1 | 2; readonly strength?: number } => {
    if (!works) return { hands: 2 }
    const hands: 1 | 2 = single < 0.5 ? 2 : 1
    return { hands, strength: disarmer.hands?.strength(side, hands) ?? 1 }
  }
  const strike = (body: MannequinGunner): void => {
    const { avatar } = body, held = disarmer.gun!.tool
    const wrist = disarmer.target!.avatar.mannequin.nodes.get(`wrist${held.side}`)!
    go('strike')
    avatar.aimStrikes(() => (out) => {
      wrist.getWorldPosition(v).toArray(out)
      return true
    })
    avatar.onStrikeContact(() => {
      avatar.onStrikeContact(null)
      if (phase !== 'strike' || !disarmer.gun || !armArrives(body.hands, avatar)) return
      if (rules.knocked(gripOf(disarmer.gun), chance()) === 'kept') {
        options.onChange?.('withheld')
        return
      }
      const yaw = disarmer.target!.avatar.root.rotation.y
      const across = held.side === 'R' ? -1 : 1
      disarmer.loses({
        velocity: new THREE.Vector3(across * FLIES.across * Math.cos(yaw) - FLIES.back * Math.sin(yaw), FLIES.up, -across * FLIES.across * Math.sin(yaw) - FLIES.back * Math.cos(yaw)),
        spin: new THREE.Vector3(...FLIES.spin),
      })
    })
    if (avatar.strike('punch_right') === null) end()
  }
  const take = (body: MannequinGunner): void => {
    const { model, muzzle } = disarmer.gun!.tool, { mannequin, skeleton } = body.avatar
    if (!body.gun?.tool.lost) {
      // the player's own is in its holster: his goes to the ground
      disarmer.loses({ velocity: new THREE.Vector3(0, 0.3, 0), spin: new THREE.Vector3(1, 2, 1) })
      return end()
    }
    model.updateWorldMatrix(true, false)
    bringing.start(mannequin.root, model, hold!.tool.side, seizedTo(muzzle.x), skeleton.measures.stature)
    disarmer.loses()
    if (!body.wrested(bringing.at, TAKES)) return end()
    options.onChange?.('retaken')
    go('settle')
  }
  return {
    get phase() {
      return phase
    },
    get reach() {
      return hold?.rig.reach ?? null
    },
    send(how) {
      const body = options.gunner(), gun = disarmer.gun?.tool
      if (!body || !gun || disarmer.phase !== 'armed') return 'nobody'
      if (phase || !body.isFree) return 'busy'
      if (!canGo(body, how)) return 'hurt'
      const { root } = body.avatar
      front.set(Math.sin(root.rotation.y), 0, Math.cos(root.rotation.y))
      const him = disarmer.target!.avatar.root.position
      v.copy(him).sub(root.position).setY(0)
      if (v.angleTo(front) > FACES) return 'far'
      // where the body has the gun before the hand that goes for it; its left is (front.z, -front.x)
      gun.model.updateWorldMatrix(true, false)
      v.set(how === 'seize' ? seizedTo(gun.muzzle.x) : gun.muzzle.x, gun.muzzle.y, 0).applyMatrix4(gun.model.matrixWorld)
      const ahead = how === 'seize' ? ARM.seize - 0.05 : ARM.knock - 0.12, aside = how === 'seize' ? (gun.side === 'R' ? ASIDE : -ASIDE) : 0
      v.addScaledVector(front, -ahead)
      v.x -= front.z * aside
      v.z += front.x * aside
      v.sub(root.position).setY(0)
      const distance = v.length()
      if (distance > (options.step ? STEP.most : STEP.least * 4)) return 'far'
      if (!disarmer.held(true)) return 'busy'
      way = how
      stepped = options.step && distance > STEP.least ? Math.max(0.25, distance / STEP.speed) : 0
      if (stepped) options.step!({ away: [v.x / distance, 0, v.z / distance], distance, seconds: stepped })
      go('step')
      return 'goes'
    },
    pull() {
      if (!seizing || seizing.outcome || phase !== 'seize') return false
      seizing.pull()
      return true
    },
    update(dt) {
      if (!phase) return
      t += dt
      const body = options.gunner()
      // he fell, or the player did
      if (!body || (phase !== 'settle' && !canGo(body, way)) || (phase !== 'settle' && phase !== 'strike' && !disarmer.gun)) return end()
      if (phase === 'step') {
        if (t < stepped) return
        if (way === 'knock') strike(body)
        else seize(body)
        return
      }
      if (phase === 'strike') {
        if (t > MISSED) end()
        return
      }
      if (phase === 'settle') {
        bringing.update(t)
        if (hold && t > TAKES * GRIPS) {
          hold.tool.off = Math.min(1, hold.tool.off + dt / LEAVES)
          if (hold.tool.off >= 1) letGo()
        }
        if (!hold && !body.gun?.tool.action) end()
        return
      }
      const mirror = disarmer.gun!.tool.side === 'R' ? 1 : -1
      if (phase === 'seize') {
        hold!.tool.off = 1 - eased(t / REACHES)
        if (t < REACHES) return
        if (!seizing) {
          seizing = rules.seizing()
          sinceTug = 0
          options.onChange?.('seizing')
        }
        sinceTug += dt
        if (sinceTug >= HE_TUGS) {
          sinceTug -= HE_TUGS
          seizing.tug()
        }
        seizing.update(dt, gripOf(disarmer.gun!))
        pull(null, PULL.held, eased((t - REACHES) / 0.2), { mirror, t, shake: PULL.shake })
        strain.by.z += 0.05 * Math.max(-0.5, Math.min(1, 1 - seizing.hold))
        disarmer.gun!.tool.strain = strain
        if (seizing.outcome === 'taken') go('wrest')
        else if (seizing.outcome === 'kept') {
          options.onChange?.('withheld')
          end()
        }
        return
      }
      pull(PULL.held, PULL.wrested, eased(t / WRESTS), { mirror, t })
      strain.by.z += 0.05 * (1 - eased(t / WRESTS))
      disarmer.gun!.tool.strain = strain
      if (t >= WRESTS * OPENS) take(body)
    },
    dispose: end,
  }
}
