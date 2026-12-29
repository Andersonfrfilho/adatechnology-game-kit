// A body that takes hold of the player: it stands in front of them and the view stays on it until it is shoved off (E) or it bites. The numbers are the kit's player's.
import { skeleton } from '@adatechnology/game-characters'
import { createAvatarStruggle } from '@adatechnology/game-characters-three/testing'
import { PLAYER_DEFAULTS } from '@adatechnology/game-player'

import { bellyOf, pushOff } from './push-off.js'
import { createPack, packNear } from './zombie-pack.js'

const RULES = PLAYER_DEFAULTS.numbers
const SHOVE_EVERY = 0.55
const VIEW_FOLLOW = 7
const HELD_PITCH = -0.05
const BLOCKED_MOUSE = ['mousemove', 'mousedown', 'wheel']

const { BITE_SECONDS, SIDE_BITE_SITES, bitesFrom, bittenPartOf } = skeleton
/** Rounds of the jaws before it tears, and the second of the tear at which the flesh is off. */
const ROUNDS = 2
const TORN_AT = 0.2
/** Seconds of the hold when the bite was asked for and nobody is to fight it off. */
const ASKED_HOLD = 0.7
/** As the teeth come, a key drawn from these within what is left of the hold and the way of the mouth pushes it off: the right one is free, a wrong one is bitten at once. */
const TEETH = { id: 'teeth', keys: ['KeyF', 'KeyQ', 'KeyR'], label: 'Afaste a boca!' }
const TEETH_COME = 0.75
/** Metres before the two are as the bite wants them. */
const AT_ARMS_LENGTH = 0.55

/** Seconds a shove of the held one takes its arms off the struggle. */
const SHOVE_SECONDS = 0.6

/** How fast a body held from a side or from behind is turned to where the hold wants it, and to face what it shoves (radians each second a radian). */
const TURNED_BY = 8
/** It has turned enough to the one that has its leg from behind for it to be before it (radians). */
const TURNED_ROUND = 1.1
const IS_BACK = 0.02
const fromOf = (site) => (site === 'nape' || site === 'calf' ? 'back' : SIDE_BITE_SITES.includes(site) ? 'side' : 'front')
const PACK_SEAT_OF = { back: () => 2, front: () => 0, side: (side) => (side === 'L' ? 0 : 1) }

const wrapped = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle))

/** `crowdOf`: the crowd of now. `onBite({ by, away, at, site })`: nobody shoved it off in time and its teeth are in, at the point `at()` of the skin; `onTorn` the same, as the flesh comes off. */
/**
 * One on the floor has them by a leg: the arms, the gun and the view stay theirs, and it lets go when it is hurt enough: a round, the heel of the other foot, the butt of an empty gun, the blade
 * or the fist. What each takes of the `LEG_GRIP`.
 */
const LEG_GRIP = 3
const LOOSENS = { round: 3, kick: 1.5, whip: 1.5, blade: 1.5, blunt: 1.5, fist: 1 }
const KICK_KEYS = ['KeyE', 'KeyK']
/** Pushes it takes to be free of a pack: these times those of one, for each more that has hold. */
const HARDER = 0.6

export function createBite({ room, host, crowdOf, hordeOf, onBite, onTorn, onEnd, onShove, onFree, onPack, onLegBlow, isTaken, quick }) {
  let hold = null
  let struggle = null
  const notice = document.createElement('div')
  notice.style.cssText = 'position:fixed;left:50%;top:80%;transform:translateX(-50%);z-index:45;display:none;color:#fff;font:700 24px system-ui;text-align:center;text-shadow:0 2px 6px #000'
  const words = document.createElement('div')
  words.textContent = 'Aperte E sem parar para se soltar!'
  const track = document.createElement('div')
  track.style.cssText = 'margin:10px auto 0;width:280px;height:12px;border-radius:6px;background:#0009;overflow:hidden'
  const bar = document.createElement('div')
  bar.style.cssText = 'height:100%;width:0;background:#e0a030'
  track.append(bar)
  notice.append(words, track)
  document.body.appendChild(notice)

  /** The way the body still faces, let go of, on its way back to the player's; null: it is theirs. */
  let returning = null
  const turnBack = (delta) => {
    const off = wrapped(room.viewControl.yaw + Math.PI - returning)
    returning = Math.abs(off) < IS_BACK ? null : returning + off * (1 - Math.exp(-delta * TURNED_BY))
    room.avatar?.holdYaw(returning)
  }
  let asked = null
  let isSoon = false
  const end = () => {
    if (!hold) return
    quick?.drop(TEETH.id)
    hordeOf().biteAs(hold.identity, null)
    if (hold.pack) returning = hold.pack.yaw
    hold.pack?.end(RULES.grabAttackCooldown)
    if (hold.bodyYaw !== null && !hold.pack) returning = hold.bodyYaw
    if (returning !== null) room.avatar?.holdYaw(returning)
    hold = null
    notice.style.display = 'none'
    struggle?.end()
    struggle = null
    onEnd()
  }
  const isByLeg = () => hold !== null && hold.isLow && !hold.pack && !hold.isTorn
  const isFirearm = () => room.tool?.def.action?.kind === 'firearm'
  /** The heel of the free foot on the one that has the other. */
  const kick = () => {
    if (hold.kickIn !== null || hold.freeIn !== null) return
    // behind them there is nothing to kick with: they turn to it first
    if (hold.from === 'back') return void (hold.turnsTo = true)
    const free = hold.side === 'L' ? 'R' : 'L'
    const kind = skeleton.groundKickKindOf(hold.plan?.ahead ?? AT_ARMS_LENGTH) ?? 'low'
    struggle?.pause(0)
    hold.kickIn = room.avatar?.strike?.(`kick_${kind}_${free}`) ?? 0
  }
  /** What the hand does with nothing to fire: the butt of the gun (the range's own key for it). */
  const whip = () => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyG', key: 'g', bubbles: true }))
  const wayOut = () => (isFirearm() ? (room.tool.ammo > 0 ? 'Atire nele ou chute (E)' : 'Sem bala: coronhada (clique) ou chute (E)') : 'Bata nele (clique) ou chute (E)')
  /** The one that has them by the leg was hurt by `what` (`LOOSENS`). */
  const loosen = (identity, what) => {
    if (!isByLeg() || hold.identity !== identity || hold.freeIn !== null) return
    hold.grip -= LOOSENS[what] ?? 1
    bar.style.width = `${Math.min(100, (100 * (LEG_GRIP - hold.grip)) / LEG_GRIP)}%`
    if (hold.grip <= 0) hold.freeIn = 0.12
  }
  const shove = () => {
    if (isByLeg()) return kick()
    if (!hold || hold.freeIn !== null || (hold.moment !== 'hold' && !hold.pack)) return
    hold.pushes++
    const needed = RULES.grabPushes * (1 + HARDER * Math.max(0, (hold.pack?.count ?? 1) - 1))
    bar.style.width = `${Math.min(100, (100 * hold.pushes) / needed)}%`
    const isLast = hold.pushes >= needed
    // with an arm in the teeth of each they cannot push till they tear loose
    if (hold.pack && !isLast) return
    if (!isLast && hold.sinceShove < SHOVE_EVERY) return
    hold.sinceShove = 0
    onShove()
    if (hold.from === 'back') {
      if (isLast) hold.freeIn = struggle?.breakBack(hold.side) ?? 0
      return
    }
    // it is at their side: they turn to it to have both hands on it
    if (hold.from === 'side') hold.isFacing = isLast
    if (hold.from === 'side' && !isLast) return
    struggle?.pause(SHOVE_SECONDS)
    // the foot is still on its way back when the hold is over
    const { identity } = hold
    const contact = pushOff(room, () => {
      const { store } = crowdOf()
      return bellyOf(hordeOf(), store.identity.subarray(0, store.n).indexOf(identity))
    })
    if (isLast) hold.freeIn = contact
  }
  /** Pushed off in time: free, whatever hold it had. */
  const breakFree = () => {
    if (!hold || hold.freeIn !== null || hold.isIn || hold.isTorn) return
    // its mouth was on the way: it is held off again till the hands have it
    if (!hold.pack && hold.moment === 'bite') {
      hold.moment = 'hold'
      hordeOf().biteAs(hold.identity, { hold: hold.plan, moment: 'hold' })
    }
    hold.seconds = RULES.grabSeconds
    if (isByLeg()) {
      hold.grip = 0.1
      return kick()
    }
    hold.pushes = Infinity
    shove()
  }
  const askTeeth = () => {
    hold.isAsked = true
    const { identity } = hold
    quick?.ask({
      ...TEETH,
      seconds: hold.seconds + BITE_SECONDS.lunge,
      onDone(isRight) {
        if (hold?.identity !== identity || hold.pack) return
        if (isRight) breakFree()
        else hold.seconds = Math.min(hold.seconds, 0)
      },
    })
  }
  /** One more of them near: from now on they are a pack. What crawls gives its place up. */
  const joinPack = () => {
    const crowd = crowdOf()
    const { store } = crowd
    const [x, , z] = room.playerPosition
    const others = packNear(crowd, x, z, [hold.identity], isTaken)
    const isLow = store.crawl[hold.by] === 1
    if (hold.isTorn || hold.freeIn !== null || !room.avatar?.skeleton || others.length < (isLow ? 2 : 1)) return
    struggle ??= createAvatarStruggle(room.avatar, { pose: skeleton.packPoseOf(room.avatar.skeleton, 2), side: 'L', isPinned: true })
    if (isLow) {
      hordeOf().biteAs(hold.identity, null)
      crowd.asPlayerCrowd().chase(hold.by, RULES.grabAttackCooldown)
    }
    const first = isLow ? store.identity[others[0]] : hold.identity
    hold.identity = first
    notice.style.display = 'block'
    quick?.drop(TEETH.id)
    hold.pack = createPack({ quick, isTaken, room, crowdOf, hordeOf, struggle, first, seat: isLow ? 0 : PACK_SEAT_OF[hold.from](hold.side), yaw: Math.atan2(hold.x, hold.z), ...onPack })
  }
  /** Held from a side or from behind the body is turned to where the hold has it, and the view stays the player's. By a leg, once they look round at it, it has the shin instead. */
  const turnBody = (delta) => {
    const { plan, bearing } = hold
    if (hold.isLow) {
      const off = wrapped(bearing - Math.PI - room.viewControl.yaw)
      if (hold.turnsTo) room.viewControl.turnBy(0, off * (1 - Math.exp(-delta * TURNED_BY)))
      if (Math.abs(off) < TURNED_ROUND) {
        returning = hold.bodyYaw
        const kicks = hold.turnsTo
        Object.assign(hold, { from: 'front', site: 'leg', plan: null, bodyYaw: null, turnsTo: false, x: Math.sin(bearing), z: Math.cos(bearing) })
        if (kicks) kick()
        return
      }
    }
    const goal = hold.isFacing ? bearing : bearing - Math.atan2(plan.left, plan.ahead)
    hold.bodyYaw += wrapped(goal - hold.bodyYaw) * (1 - Math.exp(-delta * TURNED_BY))
    room.avatar?.holdYaw(hold.bodyYaw)
    if (hold.isFacing) return
    hold.x = Math.sin(hold.bodyYaw)
    hold.z = Math.cos(hold.bodyYaw)
  }
  const updatePack = (delta) => {
    const { pack } = hold
    if (!pack.update(delta)) return end()
    hold.x = Math.sin(pack.yaw)
    hold.z = Math.cos(pack.yaw)
    const follow = 1 - Math.exp(-delta * VIEW_FOLLOW)
    const { yaw, pitch } = room.viewControl
    room.viewControl.turnBy((HELD_PITCH - pitch) * follow, wrapped(Math.atan2(-hold.x, -hold.z) - yaw) * follow)
    if (hold.freeIn === null || (hold.freeIn -= delta) > 0) return
    const freed = { x: hold.x, z: hold.z }
    end()
    onFree(freed)
  }
  const holdMouse = (event) => {
    if (!hold) return
    if (isByLeg()) {
      if (event.type !== 'mousedown' || event.button !== 0 || !isFirearm() || room.tool.ammo > 0) return
      whip()
    }
    event.stopImmediatePropagation()
    if (event.cancelable) event.preventDefault()
  }
  const holdKeys = (event) => {
    if (!hold || event.code === 'Escape') return
    if (isByLeg() && !KICK_KEYS.includes(event.code)) return
    event.stopImmediatePropagation()
    if (event.type === 'keydown' && (event.code === 'KeyE' || (isByLeg() && KICK_KEYS.includes(event.code))) && !event.repeat) shove()
  }
  for (const type of BLOCKED_MOUSE) window.addEventListener(type, holdMouse, { capture: true, passive: false })
  window.addEventListener('keydown', holdKeys, true)
  const stopRooted = host.addBlocker?.(() => hold !== null)

  return {
    get isHolding() { return hold !== null },
    /** The next one bites there, and soon (`isSure`) or once it was not shaken off in time. */
    ask(site, isSure = true) {
      asked = site
      isSoon = isSure
    },
    get by() { return hold?.by ?? -1 },
    /** Whether that one has hold of them, alone or in the pack. */
    has: (identity) => hold?.identity === identity || (hold?.pack?.has(identity) ?? false),
    /** The one that has them by the leg, or -1: what they strike with goes to it. */
    get byLeg() { return isByLeg() ? hold.by : -1 },
    loosen,
    shove,
    breakFree,
    begin(by) {
      const { store } = crowdOf()
      const [x, , z] = room.playerPosition
      const bearing = Math.atan2(store.x[by] - x, store.z[by] - z)
      const isLow = store.crawl[by] === 1
      const facing = returning ?? room.viewControl.yaw + Math.PI
      returning = null
      const where = bitesFrom(Math.sin(bearing - facing), Math.cos(bearing - facing), isLow)
      const wanted = isLow ? null : asked
      const site = wanted ?? where.sites[Math.floor(Math.random() * where.sites.length)]
      const from = fromOf(site)
      const isAside = from !== 'front' || isLow
      // a trigger held when it grabs is let go
      if (!store.crawl[by]) for (const button of [0, 2]) window.dispatchEvent(new MouseEvent('mouseup', { button }))
      hold = {
        by, identity: store.identity[by], from, bearing, bodyYaw: from === 'front' ? null : facing, isFacing: false, turnsTo: false, x: Math.sin(from === 'front' ? bearing : facing), z: Math.cos(from === 'front' ? bearing : facing),
        seconds: RULES.grabSeconds, pushes: 0, sinceShove: SHOVE_EVERY, freeIn: null, isLow, grip: LEG_GRIP, kickIn: null, moment: 'hold', since: 0, isIn: false, isTorn: false, isAsked: false, plan: null, site,
        side: isAside ? where.side : Math.random() < 0.5 ? 'L' : 'R',
      }
      // the bite was asked for: nobody is to fight it off
      if (asked && isSoon) Object.assign(hold, { seconds: ASKED_HOLD, isAsked: true })
      bar.style.width = '0'
      words.textContent = hold.isLow ? wayOut() : 'Aperte E sem parar para se soltar!'
      notice.style.display = asked && isSoon ? 'none' : 'block'
      asked = null
    },
    end,
    /** After the crowd's step. */
    settle(delta) { hold?.pack?.settle(delta) },
    update(delta) {
      if (returning !== null) turnBack(delta)
      if (!hold) return
      if (!hold.pack && crowdOf().store.identity[hold.by] === hold.identity) joinPack()
      if (hold.pack) return updatePack(delta)
      const crowd = crowdOf()
      const { store } = crowd
      if (store.identity[hold.by] !== hold.identity || hold.by >= store.n) hold.by = [...store.identity.slice(0, store.n)].indexOf(hold.identity)
      if (hold.by < 0) return end()
      const hands = crowd.asPlayerCrowd()
      // the flesh off, it is over for the one bitten, who may be another body by now: the biter finishes where it is
      const [x, , z] = hold.isTorn ? hold.where : room.playerPosition
      if (!hold.plan && room.avatar?.skeleton && (hold.plan = hordeOf().biteOf(hold.by, room.avatar.skeleton, hold.site, hold.side))) {
        hordeOf().biteAs(hold.identity, { hold: hold.plan, moment: 'hold' })
        // the same one has them by another part: they are dragged over to it
        if (struggle) struggle.to(hold.plan.victim, false)
        else struggle = createAvatarStruggle(room.avatar, { pose: hold.plan.victim, side: hold.side, isArmed: hold.isLow, isBehind: hold.from === 'back' && !hold.isLow })
      }
      if (hold.from !== 'front' && hold.plan && !hold.isTorn) turnBody(delta)
      if (!hold.plan) return
      // where its mouth is on the skin
      const { ahead, left } = hold.plan
      hands.hold(hold.by, x + hold.x * ahead + hold.z * left, z + hold.z * ahead - hold.x * left, 1 - Math.exp(-delta * RULES.grabFollow), x, z)
      const follow = 1 - Math.exp(-delta * VIEW_FOLLOW)
      const { yaw, pitch } = room.viewControl
      if (hold.isLow) words.textContent = wayOut()
      else if (hold.from === 'front') room.viewControl.turnBy((HELD_PITCH - pitch) * follow, wrapped(Math.atan2(-hold.x, -hold.z) - yaw) * follow)
      hold.sinceShove += delta
      if (hold.kickIn !== null && (hold.kickIn -= delta) <= 0) {
        hold.kickIn = null
        onLegBlow(hold.by, 'kick')
        if (!hold) return
      }
      if (hold.freeIn !== null) {
        if ((hold.freeIn -= delta) > 0) return
        const freed = { x: Math.sin(hold.bearing), z: Math.cos(hold.bearing) }
        end()
        return onFree(freed)
      }
      if (hold.moment === 'hold') {
        hold.seconds -= delta
        if (quick && !hold.isAsked && hold.kickIn === null && hold.seconds <= TEETH_COME) askTeeth()
        if (hold.seconds > 0) return
        if (!hold.plan) return end()
        notice.style.display = 'none'
        hold.moment = 'bite'
        hordeOf().biteAs(hold.identity, { hold: hold.plan, moment: 'bite' })
        return
      }
      hold.since += delta
      const { by, site, plan, x: hx, z: hz } = hold
      const [left0, up, ahead0] = plan.at
      const at = () => [room.playerPosition[0] + hx * ahead0 + hz * left0, up, room.playerPosition[2] + hz * ahead0 - hx * left0]
      const [outLeft, outUp, outAhead] = plan.out
      const told = { by, away: [-Math.sin(hold.bearing), 0, -Math.cos(hold.bearing)], at, out: [hx * outAhead + hz * outLeft, outUp, hz * outAhead - hx * outLeft], site: bittenPartOf(site), side: hold.side }
      if (hold.moment === 'bite') {
        if (!hold.isIn && hold.since >= BITE_SECONDS.lunge) {
          hold.isIn = true
          onBite(told)
        }
        if (hold && hold.since >= BITE_SECONDS.lunge + ROUNDS * BITE_SECONDS.chew) {
          hold.moment = 'tear'
          hold.since = 0
          hordeOf().biteAs(hold.identity, { hold: plan, moment: 'tear' })
        }
        return
      }
      if (!hold.isTorn && hold.since >= TORN_AT) {
        hold.isTorn = true
        hold.where = [...room.playerPosition]
        onTorn(told)
      }
      if (!hold || hold.since < BITE_SECONDS.tear) return
      hands.chase(by, RULES.grabAttackCooldown)
      end()
    },
    dispose() {
      end()
      if (returning !== null) room.avatar?.holdYaw(null)
      for (const type of BLOCKED_MOUSE) window.removeEventListener(type, holdMouse, true)
      window.removeEventListener('keydown', holdKeys, true)
      stopRooted?.()
      notice.remove()
    },
  }
}
