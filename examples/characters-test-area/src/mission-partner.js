// The other officer of the pair. With the gun: walks close behind the player's shield, keeps the gun on the nearest of the dead it sees, fires and reloads. With the shield: only holds it, where the
// player points it (ahead of the way the player looks), or stays where it is told (Q). The dead that are nearer to it than to the
// player go for it. What its hands do is `createArmedBody` of the kit; here is only what it decides.
import { createArmedBody, createMannequinTarget } from '@adatechnology/game-characters-three/testing'
import { LIMB_WINDUP, STATE } from '@adatechnology/game-crowd'

const SHIELD = 'ballistic_shield'
const TURN = 5.5
const WALK = 1.5
const RUN = 3.9
const RUNS_FROM = 3.6
const THERE = 0.22
const BODY = 0.24
const NEXT_TO_PLAYER = 0.62
const CRUMB = 0.45
const CRUMBS = 160
// Where it stands by the player, metres to the right and ahead of the way the pair goes. The shield leads, low, and the gun is close behind it, over its shoulder; `covers`: the shield closes the front
// while the gun is being loaded.
const PLACE = { gunner: [0.45, -0.6], bearer: [-0.32, 0.85], covers: [0, 0.85] }
// the shield is low, for the gun behind it to fire over, with one of the dead this near
const LOW_WITHIN = 9
const LOW_SPEED = 1.7
const SEES = 15
const LEVELS = 0.09
const ON_TARGET = 0.07
const PLAYER_IN_WAY = 0.3
const SPREAD = { pistol: 0.012, pellets: 0.05 }
const PAST_SHIELD = 0.8
const LOOKS_EVERY = 0.2
// one that has lost the player for this long comes back in behind, unseen
const LOST = { seconds: 5, metres: 9 }
const HUNT = { sees: 7, leaves: 10, arm: 0.95, every: 1.7, joules: 26, covers: 0.35 }
// one that runs into the shield is stopped, and gives way
const STOPPED = { seconds: 0.9, back: 1.3 }
// it heals by itself once nobody has touched it for this long
const HEALS_AFTER = 9

const angleTo = (/** @type {number} */ from, /** @type {number} */ to) => Math.atan2(Math.sin(to - from), Math.cos(to - from))

/** @typedef {[number, number, number]} Point */
/** @typedef {import('@adatechnology/game-characters-three/testing').ArmedBodyOptions} ArmedBodyOptions */
/** @typedef {NonNullable<ReturnType<import('@adatechnology/game-test-room').TestRoom['arsenal']['calibers']['get']>>} Caliber */
/** @typedef {NonNullable<ReturnType<import('@adatechnology/game-test-room').TestRoom['arsenal']['weapons']['get']>>} WeaponDef */
/** @typedef {'gun' | 'shield'} Role */

/**
 * @param {object} options
 * @param {typeof import('three')} options.THREE
 * @param {import('@adatechnology/game-test-room').TestRoom} options.room
 * @param {import('@adatechnology/game-contracts').ModuleHost} options.host
 * @param {import('three').Group} options.group
 * @param {ArmedBodyOptions['guns'] & Pick<import('@adatechnology/game-characters-three/testing').GunnerGuns, 'report'> & { hear?: (sound: string) => void }} options.guns
 * @param {NonNullable<ArmedBodyOptions['shield']>['shields']} options.shields
 * @param {Parameters<typeof createMannequinTarget>[0]['look'] & { carry?: ArmedBodyOptions['wear'] }} options.look
 * @param {() => import('@adatechnology/game-crowd').Crowd} options.crowdOf
 * @param {() => import('@adatechnology/game-crowd').NavGrid} options.gridOf
 * @param {Parameters<typeof createMannequinTarget>[0]['solve']} options.solve
 * @param {{ x: number, z: number }} options.state
 * @param {(x: number, z: number) => boolean} options.isSeen
 * @param {(round: { origin: import('@adatechnology/game-contracts').Vec3, direction: Point, energy: number, caliber: Caliber, mass: number | undefined }) => void} options.onRound
 * @param {(point: Point) => void} options.onShoved
 */
export function createPartner({ THREE, room, host, group, guns, shields, look, crowdOf, gridOf, solve, state, isSeen, onRound, onShoved }) {
  const target = createMannequinTarget({ THREE, id: 'partner', name: 'Parceiro', body: { sex: 'male', build: 1.06 }, look, at: [0, 0, 0], ...(host.effects ? { effects: host.effects } : {}), solve })
  const { root } = target.avatar
  group.add(root)
  const chest = new THREE.Vector3()
  const way = new THREE.Vector3()
  /** @type {import('@adatechnology/game-characters-three/testing').ArmedBody | null} */
  let body = null
  /** @type {Role | null} */
  let role = null
  /** @type {{ id: string, action: import('@adatechnology/game-weapons').FirearmAction, caliber: Caliber } | null} */
  let gun = null
  let loaded = 0
  let nextShot = 0
  /** @type {{ left: number } | null} */
  let reloading = null
  let lookIn = 0
  let enemy = -1
  /** @type {[number, number][]} */
  let crumbs = []
  let lostFor = 0
  let sinceHurt = 0
  // where it aims: the body itself stands turned from it by the gun's stance, laid on by its `update`
  let yaw = 0
  // told to stay: where, and which way the shield faces
  /** @type {{ x: number, z: number, facing: number } | null} */
  let post = null
  let lastHealth = 1
  /** @type {Map<number, number>} */
  const strikes = new Map()

  const place = () => root.position
  const walkable = (/** @type {number} */ x, /** @type {number} */ z) => !gridOf().blocked(x, z)
  /** A body wide all the way. */
  const isClear = (/** @type {number} */ x0, /** @type {number} */ z0, /** @type {number} */ x1, /** @type {number} */ z1) => {
    const length = Math.hypot(x1 - x0, z1 - z0)
    const [ux, uz] = length > 0 ? [(x1 - x0) / length, (z1 - z0) / length] : [0, 0]
    for (let at = 0.2; at <= length; at += 0.25) {
      const [x, z] = [x0 + ux * at, z0 + uz * at]
      if (!walkable(x + uz * BODY, z - ux * BODY) || !walkable(x - uz * BODY, z + ux * BODY)) return false
    }
    return true
  }
  const leaveCrumb = () => {
    const last = crumbs.at(-1)
    if (last && Math.hypot(last[0] - state.x, last[1] - state.z) < CRUMB) return
    crumbs.push([state.x, state.z])
    if (crumbs.length > CRUMBS) crumbs.shift()
  }
  /** Where it goes now: its place by the player when the way there is open, else the player's own steps. */
  const goal = () => {
    if (post) return isClear(place().x, place().z, post.x, post.z) ? [post.x, post.z] : null
    const { x, z } = place()
    const view = room.viewControl.yaw
    const [right, ahead] = PLACE[role !== 'shield' ? 'gunner' : isPlayerLoading() ? 'covers' : 'bearer']
    const [fx, fz] = [-Math.sin(view), -Math.cos(view)]
    for (const side of [1, -1]) {
      const [gx, gz] = [state.x + fx * ahead - fz * right * side, state.z + fz * ahead + fx * right * side]
      if (walkable(gx, gz) && isClear(state.x, state.z, gx, gz) && isClear(x, z, gx, gz)) {
        crumbs = []
        return [gx, gz]
      }
    }
    for (let i = crumbs.length - 1; i >= 0; i--) {
      if (!isClear(x, z, ...crumbs[i])) continue
      crumbs.splice(0, i)
      return crumbs[0]
    }
    return crumbs[0] ?? null
  }

  const isPlayerLoading = () => host.tool().reloading

  const step = (/** @type {number} */ dt) => {
    const at = place()
    const to = goal()
    const far = to ? Math.hypot(to[0] - at.x, to[1] - at.z) : 0
    const apart = Math.hypot(state.x - at.x, state.z - at.z)
    let speed = 0
    if (far > THERE) speed = far > RUNS_FROM || apart > RUNS_FROM + 1 ? RUN : Math.min(WALK * 1.3, 0.4 + far * 2.2)
    // with the gun on someone near it does not run past them
    if (enemy >= 0 && speed === RUN && apart < 7) speed = WALK * 1.3
    const isLow = role === 'shield' && !isPlayerLoading() && speed !== RUN && enemy >= 0 && Math.hypot(crowdOf().store.x[enemy] - at.x, crowdOf().store.z[enemy] - at.z) < LOW_WITHIN
    target.crouch = isLow
    if (isLow) speed = Math.min(speed, LOW_SPEED)
    let [dx, dz] = speed > 0 ? [((/** @type {[number, number]} */ (to)[0] - at.x) / far) * speed * dt, ((/** @type {[number, number]} */ (to)[1] - at.z) / far) * speed * dt] : [0, 0]
    // never in the player's place
    if (apart < NEXT_TO_PLAYER) {
      const push = (NEXT_TO_PLAYER - apart) * Math.min(1, dt * 8)
      dx += ((at.x - state.x) / (apart || 1)) * push
      dz += ((at.z - state.z) / (apart || 1)) * push
    }
    const [x0, z0] = [at.x, at.z]
    if (walkable(at.x + dx + Math.sign(dx) * BODY, at.z)) at.x += dx
    if (walkable(at.x, at.z + dz + Math.sign(dz) * BODY)) at.z += dz
    const moved = Math.hypot(at.x - x0, at.z - z0)
    target.pace = moved / Math.max(dt, 1e-4)
    target.running = speed === RUN && target.pace > WALK * 1.6
    lostFor = apart > LOST.metres && moved < 0.3 * dt ? lostFor + dt : 0
    if (lostFor > LOST.seconds && !isSeen(at.x, at.z)) comeBack()
    return moved > 0.2 * dt ? Math.atan2(at.x - x0, at.z - z0) : null
  }
  const comeBack = () => {
    const behind = crumbs.findLast(([x, z]) => Math.hypot(x - state.x, z - state.z) > 2.5 && !isSeen(x, z))
    if (!behind) return
    place().set(behind[0], 0, behind[1])
    crumbs = crumbs.slice(crumbs.indexOf(behind))
    lostFor = 0
  }

  const heightOf = (/** @type {number} */ agent) => (crowdOf().store.crawl[agent] ? 0.35 : 1.2)
  const canHit = (/** @type {number} */ agent) => {
    const { store } = crowdOf()
    chest.set(place().x, 1.35, place().z)
    way.set(store.x[agent], heightOf(agent), store.z[agent]).sub(chest)
    const length = way.length()
    way.divideScalar(length)
    // from past its own shield, which stops rounds
    const from = Math.min(PAST_SHIELD, length / 2)
    const wall = room.world.raycast(chest.clone().addScaledVector(way, from).toArray(), way.toArray(), length - from)
    if (wall && wall.distance < length - from - 0.3) return false
    const along = (state.x - chest.x) * way.x + (state.z - chest.z) * way.z
    return !(along > 0 && along < length && Math.abs((state.x - chest.x) * way.z - (state.z - chest.z) * way.x) < PLAYER_IN_WAY)
  }
  const lookAround = () => {
    const { store } = crowdOf()
    enemy = [...Array(store.n).keys()]
      .map((agent) => ({ agent, metres: Math.hypot(store.x[agent] - place().x, store.z[agent] - place().z) }))
      .filter(({ agent, metres }) => metres < SEES && store.state[agent] !== STATE.DORMANT)
      .sort((a, b) => a.metres - b.metres)
      .slice(0, 5)
      .find(({ agent }) => canHit(agent))?.agent ?? -1
  }

  const shootNow = () => {
    if (!body || !gun) return
    const bore = body.bore()
    if (!bore) return
    const { store } = crowdOf()
    const { action, caliber, id } = gun
    way.set(store.x[enemy], heightOf(enemy), store.z[enemy]).sub(chest.fromArray(bore.origin)).normalize()
    const spread = caliber.pellets ? SPREAD.pellets : SPREAD.pistol
    const energy = room.arsenal.muzzleEnergy(action.caliber)
    for (let i = 0; i < (caliber.pellets ?? 1); i++) {
      const direction = way.clone()
      direction.x += (Math.random() - 0.5) * spread
      direction.y += (Math.random() - 0.5) * spread
      direction.z += (Math.random() - 0.5) * spread
      onRound({ origin: bore.origin, direction: direction.normalize().toArray(), energy, caliber, mass: caliber.bulletGrams })
    }
    guns.report?.(id, Math.hypot(place().x - state.x, place().z - state.z), { origin: bore.origin, direction: way.toArray(), effects: host.effects })
    loaded--
    body.fire(loaded === 0)
    nextShot = action.modes.includes('pump') ? 1.25 : 0.42 + Math.random() * 0.25
  }
  const work = (/** @type {number} */ dt) => {
    if (!body || !gun) return
    if (reloading) {
      reloading.left -= dt
      if (reloading.left > 0) return
      if (!gun.action.perRound) {
        loaded = gun.action.magazine
        reloading = null
        return
      }
      body.loaded('round')
      loaded++
      // someone near: what is in it has to do
      if (loaded >= gun.action.magazine || (enemy >= 0 && loaded > 2)) {
        body.loaded('done')
        nextShot = 0.6
        reloading = null
      } else reloading.left = gun.action.reload
      return
    }
    const wants = loaded === 0 || (enemy < 0 && loaded < gun.action.magazine * 0.6)
    if (wants && body.isReady && body.reload(loaded === 0, gun.action.reload)) reloading = { left: gun.action.perRound ? gun.action.reload * 1.6 : gun.action.reload }
  }

  const isBefore = (/** @type {number} */ x, /** @type {number} */ z, share = HUNT.covers) => {
    const [dx, dz] = [x - place().x, z - place().z]
    return dx * Math.sin(yaw) + dz * Math.cos(yaw) > Math.hypot(dx, dz) * share
  }
  /** The dead against it: the nearer ones leave the player for it, and hit what is not behind the shield. */
  const hunted = (/** @type {number} */ dt) => {
    const { store } = crowdOf()
    for (let i = 0; i < store.n; i++) {
      const [dx, dz] = [place().x - store.x[i], place().z - store.z[i]]
      const metres = Math.hypot(dx, dz)
      if (store.hunts[i] >= 0) {
        const own = Math.hypot(state.x - store.x[i], state.z - store.z[i])
        if (target.down || metres > HUNT.leaves || own < metres - 0.6) store.hunts[i] = -1
      } else if (!target.down && store.state[i] <= STATE.CHASE && metres < HUNT.sees && metres < Math.hypot(state.x - store.x[i], state.z - store.z[i]) - 0.4 && gridOf().losClear(store.x[i], store.z[i], place().x, place().z)) {
        store.hunts[i] = 0
        store.state[i] = STATE.CHASE
        store.attackTimer[i] = 0.5
      }
      // two bodies are not in one place
      if (metres < 0.5 && !target.down) {
        store.pushX[i] -= (dx / (metres || 1)) * dt * 8
        store.pushZ[i] -= (dz / (metres || 1)) * dt * 8
      }
      if (store.hunts[i] < 0 || metres > HUNT.arm || store.state[i] > STATE.CHASE || (store.attackTimer[i] -= dt) > 0) continue
      store.attackTimer[i] = HUNT.every
      store.strikeArm[i] = Math.random() < 0.5 ? 0 : 1
      store.state[i] = STATE.SWING
      store.stateTimer[i] = LIMB_WINDUP
      strikes.set(store.identity[i], LIMB_WINDUP)
    }
    for (const [identity, left] of strikes) {
      if (left - dt > 0) {
        strikes.set(identity, left - dt)
        continue
      }
      strikes.delete(identity)
      const i = store.identity.subarray(0, store.n).indexOf(identity)
      if (i < 0 || target.down || Math.hypot(place().x - store.x[i], place().z - store.z[i]) > HUNT.arm + 0.25) continue
      const point = /** @type {Point} */ ([place().x + (store.x[i] - place().x) * 0.5, 1.25, place().z + (store.z[i] - place().z) * 0.5])
      if (body?.shield && isBefore(store.x[i], store.z[i])) {
        guns.hear?.('shield_clash')
        onShoved(point)
        crowdOf().asPlayerCrowd().stun(i, STOPPED.seconds, 0, 0)
        store.pushX[i] += (store.x[i] - place().x) * STOPPED.back
        store.pushZ[i] += (store.z[i] - place().z) * STOPPED.back
        continue
      }
      way.set(place().x - store.x[i], 0, place().z - store.z[i]).normalize()
      sinceHurt = 0
      target.struck({ direction: way.toArray(), energy: HUNT.joules, region: 'chest', onFace: isBefore(store.x[i], store.z[i]) })
    }
  }

  /** Goes for it (`Crowd.setHunt`), for the agents `hunted` gave to it. */
  const huntStep = (/** @type {number} */ i) => {
    const crowd = crowdOf()
    const { store } = crowd
    const [dx, dz] = [place().x - store.x[i], place().z - store.z[i]]
    const metres = Math.hypot(dx, dz) || 1
    const speed = metres < 0.75 ? 0 : crowd.chaseSpeed(i)
    store.vx[i] = (dx / metres) * speed
    store.vz[i] = (dz / metres) * speed
    store.yaw[i] = Math.atan2(dx, dz)
    return true
  }

  const stopSettling = host.onFrame(() => body?.settle(), { phase: 'input', order: 1 })
  return {
    target,
    huntStep,
    get role() { return role },
    get loaded() { return loaded },
    get isPosted() { return post !== null },
    /** Tells the shield to stay here, facing where the player looks, or to come along again. */
    command() {
      if (role !== 'shield' || target.down) return false
      post = post ? null : { x: place().x, z: place().z, facing: Math.atan2(-Math.sin(room.viewControl.yaw), -Math.cos(room.viewControl.yaw)) }
      return true
    },
    get isLoading() { return reloading !== null },
    get enemy() { return enemy },
    get body() { return body },
    /** `gun` or `shield`, and what it fires. */
    equip(/** @type {Role} */ next, /** @type {string} */ weapon) {
      body?.dispose()
      role = next
      const def = /** @type {WeaponDef} */ (room.arsenal.weapons.get(weapon))
      const action = /** @type {import('@adatechnology/game-weapons').FirearmAction} */ (def.action)
      gun = { id: weapon, action, caliber: /** @type {Caliber} */ (room.arsenal.calibers.get(action.caliber)) }
      loaded = action.magazine
      reloading = null
      body = createArmedBody({
        THREE, target, guns, weapon, parent: group, groundAt: () => 0, wear: look.carry,
        ...(host.physics ? { physics: host.physics } : {}),
        ...(next === 'shield' ? { isHolstered: true, shield: { id: SHIELD, shields } } : {}),
      })
      body.update(0)
    },
    standAt(/** @type {number} */ x, /** @type {number} */ z, /** @type {number} */ facing) {
      place().set(x, 0, z)
      yaw = facing
      post = null
      crumbs = []
      lostFor = 0
      strikes.clear()
      if (!target.down) target.clear()
    },
    /** `isActive`: the mission goes on; else it only stands there. */
    update(/** @type {number} */ dt, /** @type {boolean} */ isActive) {
      target.pace = 0
      target.running = false
      if (isActive && body && crowdOf()) {
        leaveCrumb()
        hunted(dt)
        nextShot -= dt
        lookIn -= dt
        sinceHurt += dt
        if (target.health < lastHealth) sinceHurt = 0
        lastHealth = target.health
        if (sinceHurt > HEALS_AFTER && target.health < 1 && !target.down) target.clear()
        const { store } = crowdOf()
        if (lookIn <= 0 || enemy >= store.n) {
          lookIn = LOOKS_EVERY
          lookAround()
        }
        if (!target.down) {
          const heading = step(dt)
          const ahead = Math.atan2(-Math.sin(room.viewControl.yaw), -Math.cos(room.viewControl.yaw))
          // the shield faces where the player points it, whichever way its feet go
          let wanted = role === 'shield' ? (post?.facing ?? ahead) : (heading ?? ahead)
          let pitch = heading === null ? -0.12 : -0.4
          if (body.shield) pitch = -0.05
          if (enemy >= 0 && role === 'gun') {
            const [dx, dz] = [store.x[enemy] - place().x, store.z[enemy] - place().z]
            wanted = Math.atan2(dx, dz)
            pitch = Math.atan2(heightOf(enemy) - 1.45, Math.hypot(dx, dz))
          }
          const left = angleTo(yaw, wanted)
          yaw += Math.max(-TURN * dt, Math.min(TURN * dt, left * Math.min(1, dt * 10)))
          body.pitch += (pitch - body.pitch) * (1 - Math.exp(-dt / LEVELS))
          if (role === 'gun') work(dt)
          if (role === 'gun' && enemy >= 0 && !reloading && loaded > 0 && nextShot <= 0 && body.isReady && !target.running && Math.abs(left) < ON_TARGET && Math.abs(pitch - body.pitch) < ON_TARGET && canHit(enemy)) shootNow()
        } else reloading = null
      }
      if (!target.down) root.rotation.y = yaw
      target.update(dt)
      body?.update(dt)
    },
    dispose() {
      stopSettling()
      body?.dispose()
      target.dispose()
    },
  }
}
