// The moves of the dead one by one (scene of dist/sala-impacto.html): one body in the middle, a camera that goes round it and a button for each thing it does or that is done to it.
// Everything goes through the crowd's own rules: what is seen here is what the game does.
import { createParade } from './impact-parade.js'
import { createSequence } from './impact-sequence.js'
import { WAY_GROUPS, WAY_OF } from './impact-ways.js'
import { BALANCE, FALL_SIDE, MISSING, STATE, jerkOfShove, rayHitCrowd } from '@adatechnology/game-crowd'

import { skeleton } from '@adatechnology/game-characters'
import { createAvatarBump } from '@adatechnology/game-characters-three/testing'

import { BUTTON, make } from './impact-panel.js'

/** @typedef {import('@adatechnology/game-crowd').CrowdStore} CrowdStore */
/** @typedef {import('@adatechnology/game-crowd').Region} Region */
/** @typedef {import('@adatechnology/game-crowd').LimbSegment} LimbSegment */
/** @typedef {import('@adatechnology/game-characters').skeleton.BiteSite} BiteSite */
/** @typedef {import('@adatechnology/game-characters-three/testing').MannequinAvatar} MannequinAvatar */
/** @typedef {[number, number, number]} Vec3 */
/** @typedef {{ energy: number, mass: number, diameter: number, pellets: number, spread?: number }} Round */
/** @typedef {{ kind: 'person' | 'dead', seconds: number, ahead: [number, number], other?: number, isHit?: boolean }} Bump */

const TURN_PER_PIXEL = 0.006
const SPIN_PER_SECOND = 0.45
const ZOOM_PER_NOTCH = 1.12
const DISTANCE = { least: 0.7, most: 14, first: 3.6 }
const PITCH = { least: -0.1, most: 1.45, first: 0.22 }
const PAN_SPEED = 2.5
const FOCUS_FOLLOW = 5
const FOCUS_UP = 1.05
const FOCUS_DOWN = 0.4
/** It lasts through all it is made to take, so that each hit is seen on a body that goes on; only what the buttons say kills it. */
const LASTING = 1e5
const RING = 4
/** How far ahead goes what they follow (m): out of the reach of the arms, and within it (`REACH_FROM` of the horde's drawing). */
const LURE = { far: 6, near: 2.5 }
/** @type {[Vec3, Vec3]} */
const PARKED = [[7, 0, 8], [0, 1.2, 0]]
const BITE_FROM = 1.5
const BUMP_FROM = 1.7
/** They pass this far to the side of each other, middle to middle: shoulder against shoulder. */
const BUMP_ASIDE = 0.34
/** Two of the dead start nearly in line: the crowd parts them on the way, to about their shoulders. */
const BRUSH_ASIDE = 0.1
/** Their shoulders meet when this is what is left ahead. */
const BUMP_AT = 0.2
const BUMP_SECONDS = 4
const BUMP_JERK = 0.45
/** What it walks to (m): past the other, too far for it to queue behind. */
const BUMP_LURE = 6
/** Middle to middle, two bodies this near are pressed against each other. */
const PRESSED = 0.6
/** The least of the jolt shown (0 to 1): the dead walk slowly. */
const BUMP_SEEN = 0.6
const FALL_SPEED = 2.6
/** m/s of a blow hard enough for it to roll on (the crowd's: from 3.25). */
const ROLL_SPEED = 4.5
/** m/s of a blow that takes it off its feet (from 5.5, from the front). */
const HURL_SPEED = 6.5
const STAYS_DOWN = 1e6
/** The bite that kills, of one that cannot get away: the last goes for the throat. */
/** Where the others of the pack come from round the one bitten: to their side and past them (m). */
const PACK_ROUND = [[2.3, 0.4], [-2.4, 0.7], [1.3, 2.3], [-1.2, 2.5]]
const BITES_TO_DIE = 3
/** How far one that gets away steps back from it (m). */
const CLEAR_OF_IT = 0.9
const AFTER_BITE = 6
/** The same of one that was bitten to death. */
const AFTER_DEATH = 6
const { BACK_BITE_SITES, BITE_SITES, SIDE_BITE_SITES } = skeleton
/** The one bitten stands turned so that what comes for it is at its left, or behind it (radians). */
const ASIDE_SITES = new Map(/** @type {[BiteSite, number][]} */ ([...SIDE_BITE_SITES.map((site) => [site, Math.PI / 2]), ...BACK_BITE_SITES.map((site) => [site, Math.PI])]))
/** The view steps back from a blast, or it is all smoke. */
const BLAST_SEEN_FROM = 9
const SEVER = 200
/** Here every reach is a hold: in the game it is a draw. */
const GRABS_AT = 0.85
/** Cosine of the angle within which it takes hold of them, and the metres round one that rises. */
const FACES_THEM = 0.82
const ROOM_TO_RISE = 1.6
const STANDS_FOR = new Set(['walk', 'pack', 'reach', 'limp_left', 'limp_right', 'rise', 'feast', 'pack_2', 'pack_3', 'pack_4', 'bump_player', 'bump_dead', 'over', ...WAY_OF.keys()])
const PISTOL = { energy: 500, mass: 7.5, diameter: 9, pellets: 1 }
const SHOTGUN = { energy: 230, mass: 3.5, diameter: 8.4, pellets: 9, spread: 0.035 }
const MACHETE = { damage: 'slash', energy: 110, mass: 0.6, sound: 'blade' }
const PUNCH = { damage: 'blunt', energy: 70, mass: 0.6, sound: 'punch' }
const [HEAD, CHEST, ARM_L, ARM_R, LEG_L, LEG_R] = /** @type {const} */ ([0, 1, 2, 3, 4, 5])
const LEGS_OFF = MISSING.LEG_L | MISSING.LEG_R
const LEGS_BROKEN = MISSING.LEG_L_BROKEN | MISSING.LEG_R_BROKEN
/** @type {('pointerdown' | 'pointerup' | 'mousedown' | 'mouseup' | 'click' | 'dblclick' | 'contextmenu')[]} */
const BLOCKED = ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'dblclick', 'contextmenu']
const PASSES = new Set(['Tab', 'Escape', 'F5', 'F11', 'F12'])
/** @type {Record<string, string>} */
const STEPS = { ArrowLeft: 'previous', ArrowRight: 'following' }
/** @type {Record<string, [number, number]>} */
const PANS = { KeyW: [0, -1], KeyS: [0, 1], KeyA: [-1, 0], KeyD: [1, 0] }

/** @type {[title: string, entries: [id: string, label: string][]][]} */
const GROUPS = [
  ['Tudo', [['parade', 'Ver todas em ordem'], ['sequence', 'Sequência aleatória'], ['previous', '◀ Anterior'], ['following', 'Próxima ▶']]],
  ['Andar', [['still', 'Parado'], ['walk', 'Andar'], ['pack', 'Andar em bando'], ['reach', 'Esticar os braços'], ['limp_left', 'Mancar (esq.)'], ['limp_right', 'Mancar (dir.)'], ['crawl', 'Rastejar'], ['over', 'Passar a mureta']]],
  .../** @type {[string, [string, string][]][]} */ (WAY_GROUPS),
  ['Contato', [['bite', 'Morder (sorteia)'], ['bite_neck', 'Morder o pescoço'], ['bite_shoulder', 'Morder o ombro'], ['bite_forearm', 'Morder o braço'], ['bite_leg', 'Morder a perna'], ['bite_neck_side', 'De lado: pescoço'], ['bite_shoulder_side', 'De lado: ombro'], ['bite_forearm_side', 'De lado: braço'], ['bite_nape', 'Por trás: nuca'], ['pack_2', '2 zumbis agarram'], ['pack_3', '3 zumbis agarram'], ['pack_4', '4 zumbis agarram'], ['feast', 'Devorar (bando de 5)'], ['escapes', 'Escapar depois da mordida'], ['hasten', 'Adiantar a transformação'], ['bump_player', 'Esbarrar em pessoa'], ['bump_dead', 'Esbarrar em zumbi']]],
  ['Cair', [['fall_back', 'Para trás'], ['fall_left', 'Para a esquerda'], ['fall_right', 'Para a direita'], ['fall_front', 'Para a frente'], ['roll_back', 'Rolar para trás'], ['roll_left', 'Rolar para a esquerda'], ['roll_right', 'Rolar para a direita'], ['roll_front', 'Rolar para a frente'], ['hurled', 'Arremessado para trás'], ['rise', 'Levantar (sorteia)'], ['rise_hauled', 'Levantar arrastado'], ['rise_folded', 'Levantar dobrado'], ['rise_relapse', 'Levanta e cai de novo'], ['rise_backwards', 'Dobrado para trás']]],
  ['Levar tiro', [['shot_head', 'Cabeça'], ['shot_chest', 'Peito'], ['shot_arm_left', 'Braço esq.'], ['shot_arm_right', 'Braço dir.'], ['shot_leg_left', 'Perna esq.'], ['shot_leg_right', 'Perna dir.'], ['shotgun', 'Calibre 12 no peito']]],
  ['Levar golpe', [['punch', 'Soco'], ['machete', 'Facão']]],
  ['Perder', [['lose_arm_left', 'Braço esq.'], ['lose_arm_right', 'Braço dir.'], ['lose_forearm', 'Antebraço'], ['lose_hand', 'Mão'], ['lose_eye_left', 'Olho esq.'], ['lose_eye_right', 'Olho dir.'], ['lose_side_left', 'Lado do peito esq.'], ['lose_side_right', 'Lado do peito dir.'], ['lose_leg_left', 'Perna esq.'], ['lose_leg_right', 'Perna dir.'], ['lose_shin', 'Canela'], ['lose_foot', 'Pé'], ['lose_jaw', 'Mandíbula'], ['lose_head', 'Cabeça'], ['explode', 'Explodir'], ['die', 'Morrer']]],
  ['Câmera', [['spin', 'Girar sozinha'], ['recenter', 'Centralizar'], ['fresh', 'Zumbi novo']]],
]
const BACKWARDS = skeleton.UNDEAD_RISE_WAYS.indexOf('backwards')
/** Seconds it lies before it is let up by the way asked. */
const LIES_FOR = 1.6
const WALKS = /** @type {[string, [string, string][]]} */ (GROUPS.find(([title]) => title === 'Andar'))[1]
/** What the buttons are for the camera and the bench, not for the body. */
const NOT_SHOWN = new Set(['Tudo', 'Câmera'])
/** A button for what goes on already, which shows nothing by itself. */
const NOT_AN_ACT = new Set(['hasten', 'escapes'])
const SHOWN = GROUPS.filter(([title]) => !NOT_SHOWN.has(title)).flatMap(([title, entries]) => entries.filter(([id]) => !NOT_AN_ACT.has(id)).map(([id, label]) => ({ id, label: `${title}: ${label}` })))
/** Where it goes over the low wall of the stage (`LAYOUTS.moves`), straight at it. */
const OVER = { from: [0, -5.9], to: [0, -13] }
const LABELS = new Map(GROUPS.flatMap(([, entries]) => entries))

const tapHolster = () => {
  for (const type of ['keydown', 'keyup']) document.body.dispatchEvent(new KeyboardEvent(type, { code: 'KeyJ', key: 'j', bubbles: true }))
}

const createMovesPanel = (/** @type {(id: string) => void} */ onPress) => {
  const root = make('div', 'position:fixed;top:12px;left:12px;z-index:45;width:250px;max-height:calc(100vh - 70px);overflow:auto;box-sizing:border-box;padding:12px;border-radius:10px;background:#14161aee;color:#eee;font:13px system-ui;display:none;flex-direction:column;gap:6px')
  const buttons = /** @type {Map<string, HTMLElement>} */ (new Map())
  for (const [title, entries] of GROUPS) {
    root.append(make('b', 'margin-top:4px', title))
    const grid = make('div', 'display:grid;grid-template-columns:1fr 1fr;gap:5px')
    for (const [id, label] of entries) {
      const button = make('button', `${BUTTON};padding:7px 6px;font-size:12px`, label)
      button.addEventListener('click', () => { onPress(id); button.blur() })
      buttons.set(id, button)
      grid.append(button)
    }
    root.append(grid)
  }
  root.append(make('small', 'opacity:.7;line-height:1.5', 'Arraste gira · roda aproxima · WASD desloca a câmera · ← → anterior e próxima'))
  const title = make('div', 'position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:45;padding:8px 14px;border-radius:8px;background:#14161aee;color:#fff;font:600 16px system-ui;pointer-events:none;display:none')
  document.body.append(root, title)
  return {
    show(/** @type {boolean} */ isShown) {
      root.style.display = isShown ? 'flex' : 'none'
      if (!isShown) title.style.display = 'none'
    },
    /** What is on, over the page: which of how many. */
    say(/** @type {string | null | undefined} */ text) {
      title.textContent = text ?? ''
      title.style.display = text ? 'block' : 'none'
    },
    name(/** @type {string} */ id, /** @type {string | undefined} */ label) { /** @type {HTMLElement} */ (buttons.get(id)).textContent = /** @type {string} */ (label) },
    mark(/** @type {string} */ id, /** @type {boolean} */ isOn) { /** @type {HTMLElement} */ (buttons.get(id)).style.background = isOn ? '#8a5a1c' : '#262a31' },
    contains: (/** @type {Node} */ element) => root.contains(element),
    dispose() {
      root.remove()
      title.remove()
    },
  }
}

/** It stands where it is and is still a body: a sleeping one (`DORMANT`) is left out of the contacts, and nothing bumps into it. */
export const keepStill = (/** @type {CrowdStore} */ store, /** @type {number} */ i) => {
  store.state[i] = STATE.STUNNED
  store.stateTimer[i] = 1
}

/** It stands, but steps aside for one that gets up under it. */
const standAside = (/** @type {CrowdStore} */ store, /** @type {number} */ i) => {
  store.state[i] = STATE.WANDER
  store.pause[i] = 1
}
const isOverOneThatRises = (/** @type {CrowdStore} */ store, /** @type {number} */ i) => {
  for (let k = 0; k < store.n; k++) if (k !== i && store.balance[k] === BALANCE.GETTING_UP && Math.hypot(store.x[k] - store.x[i], store.z[k] - store.z[i]) < ROOM_TO_RISE) return true
  return false
}
/** Whether what it is after is before it: it does not bite with its back to them. */
const isTurnedTo = (/** @type {CrowdStore} */ store, /** @type {number} */ i, /** @type {number} */ x, /** @type {number} */ z) => Math.cos(Math.atan2(x - store.x[i], z - store.z[i]) - store.renderYaw[i]) > FACES_THEM

/** Made before whatever else takes the mouse: while the scene is open the mouse and the keys are the camera's. `bring(x, z, yaw)` a new body, its row. */
/**
 * @param {object} options
 * @param {typeof import('three')} options.THREE
 * @param {import('@adatechnology/game-test-room').TestRoom} options.room
 * @param {import('@adatechnology/game-contracts').ModuleHost} options.host
 * @param {() => import('@adatechnology/game-crowd').Crowd} options.crowdOf
 * @param {() => import('@adatechnology/game-characters-three').MannequinHorde} options.hordeOf
 * @param {() => ReturnType<typeof import('./zombie-fight.js').createFight>} options.fightOf
 * @param {() => ReturnType<typeof import('./zombie-bite.js').createBite>} options.biteOf
 * @param {(x: number, z: number, yaw: number) => number} options.bring
 * @param {(i: number) => void} options.grab
 * @param {(point: Vec3, speed: number) => void} options.onBump
 * @param {() => boolean} options.isTurning
 * @param {() => boolean} options.isAlive
 * @param {() => string | null | undefined} options.turningText
 * @param {() => void} options.hasten
 * @param {() => void} options.dropTurning
 */
export function createMoves({ THREE, room, host, crowdOf, hordeOf, fightOf, biteOf, bring, grab, onBump, isTurning, isAlive, turningText, hasten, dropTurning }) {
  const camera = new THREE.PerspectiveCamera(45, 1, 0.05, 200)
  const view = { yaw: 0.5, pitch: PITCH.first, distance: DISTANCE.first, focus: new THREE.Vector3(0, FOCUS_UP, 0), isFollowing: true, isSpinning: false }
  const keys = /** @type {Set<string>} */ (new Set())
  let isOpen = false
  /** @type {{ x: number, y: number } | null} */
  let drag = null
  let way = 'still'
  let subject = -1
  let staysDown = false
  let calm = -1
  /** @type {Bump | null} */
  let bump = null
  let laterReaction = 0
  let wasHeld = false
  let afterBite = AFTER_BITE
  /** @type {{ id: string, frames: number } | null} */
  let waiting = null
  let gun = ''
  let wanted = -1
  /** @type {string | null | undefined} */
  let told = null
  /** Whether one bitten in a limb gets away, and sickens; else it is bitten till it dies. */
  let isEscaping = false
  /** Bites so far of the one before it. */
  let bitten = 0

  const rowOf = (/** @type {number} */ identity) => {
    const { store } = crowdOf()
    return identity < 0 ? -1 : store.identity.subarray(0, store.n).indexOf(identity)
  }
  const add = (/** @type {number} */ x, /** @type {number} */ z, /** @type {number} */ yaw) => {
    const row = bring(x, z, yaw)
    const { store } = crowdOf()
    if (row >= 0) store.hp[row] = store.headHp[row] = LASTING
    return row
  }
  const park = () => room.placePlayer(...PARKED)
  const setWay = (/** @type {string} */ next) => {
    way = next
    for (const [id] of WALKS) panel.mark(id, id === next)
    for (const id of WAY_OF.keys()) panel.mark(id, false)
  }
  const clear = () => {
    const crowd = crowdOf()
    hordeOf()?.showAs(subject, null)
    for (let i = crowd.store.n - 1; i >= 0; i--) crowd.remove(i)
    subject = -1
    waiting = null
    staysDown = false
    wanted = -1
    bump = null
    calm = -1
  }
  const fresh = () => {
    clear()
    crowdOf().corpses.clear()
    biteOf().end()
    dropTurning()
    park()
    subject = crowdOf().store.identity[add(0, 0, 0)] ?? -1
    view.isFollowing = true
    setWay('still')
  }
  /** Only the body in the middle: the pack goes when it is over. */
  const alone = () => {
    const crowd = crowdOf()
    for (let i = crowd.store.n - 1; i >= 0; i--) if (crowd.store.identity[i] !== subject) crowd.remove(i)
  }
  const forwardOf = (/** @type {number} */ i) => /** @type {[number, number]} */ ([Math.sin(crowdOf().store.renderYaw[i]), Math.cos(crowdOf().store.renderYaw[i])])
  const letRise = (/** @type {number} */ i) => {
    if (!staysDown) return
    staysDown = false
    crowdOf().store.reaction[i] = laterReaction
  }

  /** Up by way `n` of `UNDEAD_RISE_WAYS`; from its feet it is put on its back first. Only from its back does it fold backwards. */
  const riseBy = (/** @type {number} */ i, /** @type {number} */ n) => {
    const { store } = crowdOf()
    const isBack = store.balance[i] === BALANCE.FALLEN && (n !== BACKWARDS || store.fallSide[i] === FALL_SIDE.back)
    if (!isBack) fall(i, 0, -1)
    wanted = n
  }
  /** The one bitten steps back from it. */
  const escape = (/** @type {number} */ i) => {
    if (i < 0) return
    const { store } = crowdOf()
    const [x, , z] = room.playerPosition
    const length = Math.hypot(x - store.x[i], z - store.z[i]) || 1
    room.shovePlayer({ away: [(x - store.x[i]) / length, 0, (z - store.z[i]) / length], distance: CLEAR_OF_IT, seconds: 0.9, strength: 0, view: 'none' })
  }
  const bite = (/** @type {number} */ i, /** @type {BiteSite} */ site) => {
    // the last one bitten is over with, and the quiet after it too
    dropTurning()
    wasHeld = false
    calm = -1
    alone()
    biteOf().ask(site)
    bitten = 0
    afterBite = site === 'neck' ? AFTER_DEATH : AFTER_BITE
    standPersonBefore(i, BITE_FROM, ASIDE_SITES.get(site))
    setWay('bite')
  }
  /** `count` of them on the same person: the one in the middle first, the others from round them. */
  const packOn = (/** @type {number} */ i, /** @type {number} */ count) => {
    bite(i, 'forearm')
    afterBite = AFTER_DEATH
    const [fx, fz] = forwardOf(i)
    const [x, z] = besides(i, BITE_FROM)
    for (const [aside, ahead] of PACK_ROUND.slice(0, count - 1)) add(x + fz * aside + fx * ahead, z - fx * aside + fz * ahead, Math.atan2(-fz * aside - fx * ahead, fx * aside - fz * ahead))
  }
  // ---- what is done to it
  const middleOf = (/** @type {number} */ i, /** @type {Region} */ region) => {
    // the trunk by its chest, a limb by its first bone
    const volume = [.../** @type {NonNullable<ReturnType<import('@adatechnology/game-characters-three').MannequinHorde['bodyVolumes']>>} */ (hordeOf().bodyVolumes(i))].filter((candidate) => candidate.region === region)[region === CHEST ? 1 : 0]
    return volume && /** @type {Vec3} */ (volume.start.map((value, axis) => (value + volume.end[axis]) / 2))
  }
  /** A round from the camera, or from the first side it meets that part first. */
  const shotAt = (/** @type {number} */ i, /** @type {Region} */ region) => {
    const aim = middleOf(i, region)
    if (!aim) return null
    const [fx, fz] = forwardOf(i)
    const sides = /** @type {[number, number][]} */ ([[fx, fz], [fz, -fx], [-fz, fx], [-fx, -fz]]).map(([x, z]) => /** @type {Vec3} */ ([aim[0] + x * 5, Math.max(0.6, aim[1] + 0.3), aim[2] + z * 5]))
    const tries = [camera.position.toArray(), ...sides].map((origin) => {
      const direction = new THREE.Vector3(...aim).sub(new THREE.Vector3(...origin)).normalize().toArray()
      return { origin, direction }
    })
    return tries.find(({ origin, direction }) => {
      const hit = rayHitCrowd(crowdOf().store, origin, direction, { bodyVolumes: hordeOf().bodyVolumes, bodyHit: hordeOf().bodyHit, maxDistance: 40 })
      return hit?.agent === i && hit.region === region
    }) ?? null
  }
  const fire = (/** @type {number} */ i, /** @type {Region} */ region, /** @type {Round} */ gun) => {
    const shot = shotAt(i, region)
    if (!shot) return
    host.audio?.play({ sound: gun.pellets > 1 ? 'shotgun' : 'shot_9mm', position: shot.origin, volume: 0.6 })
    for (let pellet = 0; pellet < gun.pellets; pellet++) {
      const off = pellet === 0 ? 0 : /** @type {number} */ (gun.spread)
      const angle = pellet * 2.4
      const direction = new THREE.Vector3(...shot.direction).add(new THREE.Vector3(Math.cos(angle) * off, Math.sin(angle) * off, Math.sin(angle * 1.7) * off)).normalize().toArray()
      room.world.shoot(shot.origin, direction, gun.energy, gun.diameter, 'partner', { mass: gun.mass })
    }
  }
  const strike = (/** @type {number} */ i, /** @type {Parameters<ReturnType<typeof import('./zombie-fight.js').createFight>['strike']>[1]} */ blow) => {
    const [fx, fz] = forwardOf(i)
    const { store } = crowdOf()
    fightOf().strike(i, blow, { region: CHEST, from: [store.x[i] + fx, 1.35, store.z[i] + fz], point: middleOf(i, CHEST) ?? [store.x[i], 1.3, store.z[i]], direction: [-fx * 0.5 + fz * 0.8, 0, -fz * 0.5 - fx * 0.8] })
  }
  const sever = (/** @type {number} */ i, /** @type {Region} */ region) => crowdOf().damage(i, { region, amount: SEVER, distance: 1, cut: 1 })
  /** A piece of a limb of its own (`LimbSegment`): 1 from the forearm or the shin down, 2 the hand or the foot. */
  const severPiece = (/** @type {number} */ i, /** @type {Region} */ region, /** @type {LimbSegment} */ segment) => crowdOf().damage(i, { region, segment, amount: 1, distance: 1, cut: 1, limb: { breaks: SEVER, tears: SEVER } })
  const limp = (/** @type {number} */ i, /** @type {0 | 1} */ side) => {
    const { store } = crowdOf()
    store.limp[i] = 1
    store.legHp[i * 2 + side] = Math.min(store.legHp[i * 2 + side], store.legHp[i * 2 + 1 - side] * 0.4)
    setWay(side === 0 ? 'limp_left' : 'limp_right')
  }
  const fall = (/** @type {number} */ i, /** @type {number} */ x, /** @type {number} */ z, speed = FALL_SPEED) => {
    // told in its own frame: +x its left, +z its front
    const [fx, fz] = forwardOf(i)
    const crowd = crowdOf()
    if (!staysDown) laterReaction = crowd.store.reaction[i]
    staysDown = true
    crowd.store.reaction[i] = STAYS_DOWN
    crowd.knockDown(i, { x: (fx * z + fz * x) * speed, z: (fz * z - fx * x) * speed })
  }
  const besides = (/** @type {number} */ i, /** @type {number} */ distance) => {
    const { store } = crowdOf()
    const [fx, fz] = forwardOf(i)
    return [store.x[i] + fx * distance, store.z[i] + fz * distance]
  }
  const standPersonBefore = (/** @type {number} */ i, /** @type {number} */ distance, turned = 0) => {
    const { store } = crowdOf()
    const [x, z] = besides(i, distance)
    const [dx, dz] = [store.x[i] - x, store.z[i] - z]
    const [s, c] = [Math.sin(turned), Math.cos(turned)]
    room.placePlayer([x, 0, z], [x + dx * c - dz * s, 1.5, z + dz * c + dx * s])
  }
  const isUp = (/** @type {number} */ i) => crowdOf().store.balance[i] === BALANCE.STANDING || crowdOf().store.balance[i] === BALANCE.STAGGERING

  /** @type {Record<string, (i: number) => unknown>} */
  const MOVES = {
    still: () => { alone(); setWay('still') },
    walk: (i) => { alone(); unlimp(i); setWay('walk') },
    reach: (i) => { alone(); unlimp(i); setWay('reach') },
    pack: (i) => {
      alone()
      unlimp(i)
      const { store } = crowdOf()
      const [fx, fz] = forwardOf(i)
      for (const [aside, behind] of [[1, 0.5], [-1.1, 0.7], [0.3, 1.6], [-0.9, 2.1], [1.5, 1.9]]) add(store.x[i] + fz * aside - fx * behind, store.z[i] - fx * aside - fz * behind, store.yaw[i])
      setWay('pack')
    },
    limp_left: (i) => limp(i, 0),
    limp_right: (i) => limp(i, 1),
    crawl: (i) => {
      // it goes down on its face and on by its arms, its legs whole: what walks can be asked of it again (`standAgain`)
      if (!crowdOf().store.crawl[i]) {
        crowdOf().knockDown(i, { x: forwardOf(i)[0] * FALL_SPEED, z: forwardOf(i)[1] * FALL_SPEED })
        crowdOf().store.crawl[i] = 1
      }
      setWay('crawl')
    },
    bite: (i) => bite(i, BITE_SITES[Math.floor(Math.random() * BITE_SITES.length)]),
    ...Object.fromEntries([...BITE_SITES, ...ASIDE_SITES.keys()].map((site) => [`bite_${site}`, (i) => bite(i, site)])),
    feast: (i) => packOn(i, PACK_ROUND.length + 1),
    ...Object.fromEntries([2, 3, 4].map((count) => [`pack_${count}`, (i) => packOn(i, count)])),
    bump_player: (i) => {
      alone()
      const { store } = crowdOf()
      const [fx, fz] = forwardOf(i)
      const [x, z] = besides(i, BUMP_FROM)
      room.placePlayer([x + fz * BUMP_ASIDE, 0, z - fx * BUMP_ASIDE], [store.x[i] + fz * BUMP_ASIDE, 1.5, store.z[i] - fx * BUMP_ASIDE])
      setWay('still')
      bump = { kind: 'person', seconds: 0, ahead: [fx, fz] }
    },
    bump_dead: (i) => {
      alone()
      setWay('still')
      const { store } = crowdOf()
      const [fx, fz] = forwardOf(i)
      const other = add(store.x[i] + fx * BUMP_FROM + fz * BRUSH_ASIDE, store.z[i] + fz * BUMP_FROM - fx * BRUSH_ASIDE, store.yaw[i] + Math.PI)
      if (other >= 0) bump = { kind: 'dead', seconds: 0, other: store.identity[other], ahead: [-fx, -fz] }
    },
    fall_back: (i) => fall(i, 0, -1),
    fall_left: (i) => fall(i, 1, 0),
    fall_right: (i) => fall(i, -1, 0),
    fall_front: (i) => fall(i, 0, 1),
    roll_back: (i) => fall(i, 0, -1, ROLL_SPEED),
    roll_left: (i) => fall(i, 1, 0, ROLL_SPEED),
    roll_right: (i) => fall(i, -1, 0, ROLL_SPEED),
    hurled: (i) => fall(i, 0, -1, HURL_SPEED),
    roll_front: (i) => fall(i, 0, 1, ROLL_SPEED),
    over: (i) => {
      alone()
      unlimp(i)
      const { store } = crowdOf()
      ;[store.x[i], store.z[i]] = OVER.from
      store.yaw[i] = store.renderYaw[i] = Math.PI
      view.focus.set(OVER.from[0], FOCUS_UP, OVER.from[1])
      setWay('over')
    },
    ...Object.fromEntries([...WAY_OF].map(([id, shown]) => [id, (i) => {
      alone()
      unlimp(i)
      hordeOf().showAs(crowdOf().store.identity[i], shown)
      setWay(shown.walk === undefined && !shown.isWalking ? 'still' : 'walk')
      panel.mark(id, true)
    }])),
    // on its feet it has to go down first, and gets up any of the ways
    rise: (i) => (crowdOf().store.balance[i] === BALANCE.STANDING && !staysDown ? riseBy(i, Math.floor(Math.random() * skeleton.UNDEAD_RISE_WAYS.length)) : letRise(i)),
    ...Object.fromEntries(skeleton.UNDEAD_RISE_WAYS.map((way, n) => [`rise_${way}`, (i) => riseBy(i, n)])),
    shot_head: (i) => fire(i, HEAD, PISTOL),
    shot_chest: (i) => fire(i, CHEST, PISTOL),
    shot_arm_left: (i) => fire(i, ARM_L, PISTOL),
    shot_arm_right: (i) => fire(i, ARM_R, PISTOL),
    shot_leg_left: (i) => fire(i, LEG_L, PISTOL),
    shot_leg_right: (i) => fire(i, LEG_R, PISTOL),
    shotgun: (i) => fire(i, CHEST, SHOTGUN),
    punch: (i) => strike(i, PUNCH),
    machete: (i) => strike(i, MACHETE),
    lose_arm_left: (i) => sever(i, ARM_L),
    lose_arm_right: (i) => sever(i, ARM_R),
    lose_leg_left: (i) => sever(i, LEG_L),
    lose_leg_right: (i) => sever(i, LEG_R),
    lose_forearm: (i) => severPiece(i, ARM_L, 1),
    lose_hand: (i) => severPiece(i, ARM_R, 2),
    lose_eye_left: (i) => { crowdOf().store.missing[i] |= MISSING.EYE_L },
    lose_eye_right: (i) => { crowdOf().store.missing[i] |= MISSING.EYE_R },
    lose_side_left: (i) => severPiece(i, CHEST, 1),
    lose_side_right: (i) => severPiece(i, CHEST, 2),
    lose_shin: (i) => severPiece(i, LEG_L, 1),
    lose_foot: (i) => severPiece(i, LEG_R, 2),
    lose_jaw: (i) => {
      crowdOf().store.missing[i] |= MISSING.JAW
      const at = middleOf(i, HEAD)
      if (at) fightOf().burst([at[0], at[1] - 0.08, at[2]], i)
    },
    lose_head: (i) => {
      const at = middleOf(i, HEAD)
      crowdOf().store.missing[i] |= MISSING.SKULL
      if (at) fightOf().burst(at, i)
      crowdOf().kill(i, true)
    },
    explode: (i) => {
      const { store } = crowdOf()
      view.distance = Math.max(view.distance, BLAST_SEEN_FROM)
      room.blastAt('m67', [store.x[i] + 0.4, 0.2, store.z[i] + 0.3])
    },
    die: (i) => crowdOf().kill(i),
  }
  const unlimp = (/** @type {number} */ i) => {
    const { store } = crowdOf()
    if (store.crawl[i] || store.missing[i] & (LEGS_OFF | LEGS_BROKEN)) return
    store.limp[i] = 0
    store.legHp[i * 2] = store.legHp[i * 2 + 1] = Math.max(store.legHp[i * 2], store.legHp[i * 2 + 1])
  }
  /** One that crawls with both its legs gets up from the floor. */
  const standAgain = (/** @type {number} */ i) => {
    const { store } = crowdOf()
    if (!store.crawl[i] || store.missing[i] & (LEGS_OFF | LEGS_BROKEN)) return
    store.crawl[i] = 0
    if (store.balance[i] !== BALANCE.STANDING) return
    store.balance[i] = BALANCE.GETTING_UP
    store.balanceTimer[i] = 0
    store.fallSide[i] = FALL_SIDE.front
  }
  /** What a body on row `i` can do next: how it is now. */
  const situationOf = (/** @type {number} */ i) => {
    const { store } = crowdOf()
    if (i < 0) return 'gone'
    if (store.crawl[i]) return store.missing[i] & (LEGS_OFF | LEGS_BROKEN) ? 'legless' : 'crawling'
    return staysDown ? 'down' : 'up'
  }
  /** Whether nothing was taken off or broken for good. */
  const isWhole = (/** @type {number} */ i) => {
    const { store } = crowdOf()
    return store.missing[i] === 0
  }
  /** Whether what it was told last is over: it is not on its way down or up, nobody is held and nobody walks past. */
  const isSettled = (/** @type {number} */ i) => i < 0 || (!waiting && !bump && way !== 'bite' && way !== 'over' && calm < 0 && !biteOf().isHolding && (staysDown ? crowdOf().store.balance[i] === BALANCE.FALLEN : crowdOf().store.balance[i] === BALANCE.STANDING))
  const sequence = createSequence({
    act: (id) => perform(id),
    show: (id) => {
      panel.mark('sequence', id !== null)
      panel.name('sequence', id === null ? LABELS.get('sequence') : `Agora: ${LABELS.get(id)}`)
    },
  })
  const parade = createParade({
    acts: SHOWN,
    act: (id) => perform(id),
    actAnew: (id) => {
      fresh()
      waiting = { id, frames: 3 }
    },
    show: (text) => {
      panel.mark('parade', text !== null)
      panel.say(text)
    },
  })
  const press = (/** @type {string} */ id) => {
    if (id === 'sequence') {
      parade.stop()
      return sequence.toggle()
    }
    if (['parade', 'previous', 'following'].includes(id)) {
      sequence.stop()
      if (id === 'parade') return parade.toggle()
      return parade.step(id === 'following' ? 1 : -1)
    }
    if (id === 'hasten') return hasten()
    if (id === 'escapes') {
      isEscaping = !isEscaping
      return panel.mark('escapes', isEscaping)
    }
    if (!['spin', 'recenter'].includes(id)) {
      sequence.stop()
      parade.stop()
      parade.goTo(id)
    }
    perform(id)
  }
  const perform = (/** @type {string} */ id) => {
    if (id === 'spin') {
      view.isSpinning = !view.isSpinning
      return panel.mark('spin', view.isSpinning)
    }
    if (id === 'recenter') return void (view.isFollowing = true)
    if (id === 'fresh') return fresh()
    // a button pressed over the dead one, or a bite asked of one that is down: the next takes its place
    if (rowOf(subject) < 0 || (id.startsWith('bite') && crowdOf().store.balance[rowOf(subject)] > BALANCE.STAGGERING)) {
      fresh()
      // it is drawn first: what aims at a part of it needs to know where the part is
      waiting = { id, frames: 3 }
      return
    }
    const i = rowOf(subject)
    if (i < 0) return
    if (STANDS_FOR.has(id)) standAgain(i)
    if (WAY_OF.has(id) || WALKS.some(([walk]) => walk === id)) letRise(i)
    // shown one way until something else is asked of it
    if (!WAY_OF.has(id)) hordeOf().showAs(subject, null)
    MOVES[id](i)
  }
  const panel = createMovesPanel(press)

  // ---- the camera
  const isOnPage = (/** @type {Event} */ event) => event.target instanceof HTMLCanvasElement
  const handlePointer = (/** @type {MouseEvent} */ event) => {
    if (!isOpen || (!isOnPage(event) && !drag)) return
    event.stopImmediatePropagation()
    if (event.type === 'contextmenu') event.preventDefault()
    if (event.type === 'mousedown') drag = { x: event.clientX, y: event.clientY }
    if (event.type === 'mouseup') drag = null
  }
  const handleMove = (/** @type {MouseEvent} */ event) => {
    if (!isOpen) return
    event.stopImmediatePropagation()
    if (!drag) return
    view.yaw -= (event.clientX - drag.x) * TURN_PER_PIXEL
    view.pitch = Math.min(PITCH.most, Math.max(PITCH.least, view.pitch + (event.clientY - drag.y) * TURN_PER_PIXEL))
    drag = { x: event.clientX, y: event.clientY }
  }
  const handleWheel = (/** @type {WheelEvent} */ event) => {
    if (!isOpen || !isOnPage(event)) return
    event.stopImmediatePropagation()
    event.preventDefault()
    view.distance = Math.min(DISTANCE.most, Math.max(DISTANCE.least, view.distance * (event.deltaY > 0 ? ZOOM_PER_NOTCH : 1 / ZOOM_PER_NOTCH)))
  }
  const handleKey = (/** @type {KeyboardEvent} */ event) => {
    if (!isOpen || PASSES.has(event.code) || event.target instanceof HTMLSelectElement) return
    event.stopImmediatePropagation()
    if (event.type === 'keyup') keys.delete(event.code)
    else if (PANS[event.code]) keys.add(event.code)
    else if (STEPS[event.code] && !event.repeat) press(STEPS[event.code])
  }
  for (const type of BLOCKED) window.addEventListener(type, handlePointer, true)
  window.addEventListener('mousemove', handleMove, true)
  window.addEventListener('wheel', handleWheel, { capture: true, passive: false })
  for (const type of /** @type {const} */ (['keydown', 'keyup'])) window.addEventListener(type, handleKey, true)

  const placeCamera = (/** @type {number} */ delta) => {
    const i = rowOf(subject)
    const { store } = crowdOf()
    if (view.isSpinning) view.yaw += delta * SPIN_PER_SECOND
    for (const key of keys) {
      const [x, z] = PANS[key]
      view.isFollowing = false
      view.focus.x += (x * Math.cos(view.yaw) + z * Math.sin(view.yaw)) * PAN_SPEED * delta
      view.focus.z += (z * Math.cos(view.yaw) - x * Math.sin(view.yaw)) * PAN_SPEED * delta
    }
    if (view.isFollowing && i >= 0) {
      const follow = 1 - Math.exp(-delta * FOCUS_FOLLOW)
      view.focus.x += (store.x[i] - view.focus.x) * follow
      view.focus.z += (store.z[i] - view.focus.z) * follow
      view.focus.y += ((isUp(i) && !store.crawl[i] ? FOCUS_UP : FOCUS_DOWN) - view.focus.y) * follow
    } else if (i < 0 && subject >= 0) view.focus.y += (FOCUS_DOWN - view.focus.y) * (1 - Math.exp(-delta * FOCUS_FOLLOW))
    const flat = Math.cos(view.pitch) * view.distance
    camera.position.set(view.focus.x + Math.sin(view.yaw) * flat, Math.max(0.12, view.focus.y + Math.sin(view.pitch) * view.distance), view.focus.z + Math.cos(view.yaw) * flat)
    camera.lookAt(view.focus)
    camera.updateMatrixWorld()
  }

  // ---- what they do
  /** What they follow: always ahead, round the ring. */
  const lure = (/** @type {number} */ i, /** @type {import('@adatechnology/game-crowd').CrowdTarget['state']} */ state) => {
    const { store } = crowdOf()
    if (way === 'over') return void Object.assign(state, { x: OVER.to[0], z: OVER.to[1], alive: true })
    const away = Math.hypot(store.x[i], store.z[i]) || 1e-3
    const [ox, oz] = away < 0.05 ? [1, 0] : [store.x[i] / away, store.z[i] / away]
    const out = Math.max(-1, Math.min(1, (RING - away) / RING))
    const [dx, dz] = [oz + ox * out, -ox + oz * out]
    const length = Math.hypot(dx, dz) || 1
    const gap = way === 'reach' ? LURE.near : LURE.far
    Object.assign(state, { x: store.x[i] + (dx / length) * gap, z: store.z[i] + (dz / length) * gap, alive: true })
  }
  /** The body that walks past, straight ahead, and brushes the other with its shoulder. */
  const runBump = (/** @type {number} */ i, /** @type {number} */ delta, /** @type {import('@adatechnology/game-crowd').CrowdTarget['state']} */ state) => {
    if (!bump) return
    const { store } = crowdOf()
    const walker = bump.kind === 'dead' ? rowOf(/** @type {number} */ (bump.other)) : i
    bump.seconds += delta
    if (walker < 0 || bump.seconds > BUMP_SECONDS) {
      bump = null
      return
    }
    const [wx, wz] = bump.ahead
    Object.assign(state, { x: store.x[walker] + wx * BUMP_LURE, z: store.z[walker] + wz * BUMP_LURE, alive: true })
    if (bump.isHit) return
    const [px, pz] = bump.kind === 'dead' ? [store.x[i], store.z[i]] : [room.playerPosition[0], room.playerPosition[2]]
    const [x, z] = [px - store.x[walker], pz - store.z[walker]]
    if (x * wx + z * wz > BUMP_AT && Math.hypot(x, z) > PRESSED) return
    bump.isHit = true
    onBump([(px + store.x[walker]) / 2, 1.35, (pz + store.z[walker]) / 2], 1)
    const speed = Math.hypot(store.vx[walker], store.vz[walker])
    const bodyOf = (/** @type {number} */ row) => /** @type {import('@adatechnology/game-characters').skeleton.BumpBody} */ ({ place: [store.x[row], store.z[row]], velocity: [store.vx[row], store.vz[row]], yaw: store.renderYaw[row], mass: store.mass[row] })
    const recoil = (/** @type {number} */ row, /** @type {import('@adatechnology/game-characters').skeleton.Bump['a']} */ { kick, outcome }) => {
      store.pushX[row] += kick[0]
      store.pushZ[row] += kick[1]
      jerkOfShove(store, row, BUMP_JERK, Math.sign(outcome.spin) || 1)
    }
    if (bump.kind === 'dead') {
      const { a, b } = skeleton.bumpOf(bodyOf(walker), bodyOf(i))
      recoil(walker, a)
      recoil(i, b)
      return
    }
    const person = /** @type {import('@adatechnology/game-characters').skeleton.BumpBody} */ ({ place: [px, pz], velocity: [0, 0], yaw: Math.atan2(-wx, -wz), mass: /** @type {MannequinAvatar} */ (room.avatar).skeleton.measures.mass })
    const { a, b } = createAvatarBump(/** @type {MannequinAvatar} */ (room.avatar)).meet(person, bodyOf(walker), BUMP_SEEN)
    recoil(walker, b)
    const length = Math.hypot(...a.kick) || 1
    room.shovePlayer({ away: [a.kick[0] / length, 0, a.kick[1] / length], distance: 0.08 + 0.1 * speed, seconds: 0.45, strength: 0, view: 'none' })
  }

  return {
    /** The camera that draws the page while the scene is open, else null. */
    get camera() { return isOpen ? camera : null },
    get isOpen() { return isOpen },
    PARKED,
    get subject() { return rowOf(subject) },
    view,
    press,
    /** Whether it goes from one act to the next by itself: nobody waits two minutes for a sickness then. */
    get isEscaping() { return isEscaping },
    get isShowing() { return (sequence.now ?? parade.now ?? null) !== null },
    /** The act the random sequence is on, or null. */
    get act() { return sequence.now ?? parade.now },
    /** All that can be seen, in order: `{ id, label }`. */
    acts: SHOWN,
    fresh,
    open() {
      if (isOpen) return fresh()
      // the person's hands are empty here: the room's own key puts the gun in its holster
      gun = room.tool.def.id
      tapHolster()
      isOpen = true
      document.exitPointerLock?.()
      host.setViewCamera?.(camera)
      host.holdPlayer?.(true)
      room.setCameraMode('third')
      panel.show(true)
      fresh()
      view.focus.set(0, FOCUS_UP, 0)
      placeCamera(0)
    },
    close() {
      if (!isOpen) return
      isOpen = false
      sequence.stop()
      parade.stop()
      biteOf().end()
      room.setTool(gun)
      drag = null
      keys.clear()
      host.setViewCamera?.(null)
      host.holdPlayer?.(false)
      panel.show(false)
      clear()
    },
    /** Before the crowd's own step: `state` is whom it hunts. */
    update(/** @type {number} */ delta, /** @type {import('@adatechnology/game-crowd').CrowdTarget['state']} */ state) {
      const crowd = crowdOf()
      const { store } = crowd
      const i = rowOf(subject)
      const bite = biteOf()
      if (i >= 0 && !['still', 'bite'].includes(way)) lure(i, state)
      else state.alive = way === 'bite' && calm < 0
      if (way === 'bite' && i >= 0 && !bite.isHolding && calm < 0 && isUp(i) && Math.hypot(store.x[i] - state.x, store.z[i] - state.z) < GRABS_AT && isTurnedTo(store, i, state.x, state.z)) grab(i)
      if (way === 'bite' && bite.isHolding) wasHeld = true
      else if (wasHeld) {
        wasHeld = false
        bitten++
        // whoever still lives is bitten again as soon as it is back on them; by then they are too weak to keep it off the throat
        const goesOn = isAlive() && !isEscaping
        if (goesOn) bite.ask(bitten + 1 >= BITES_TO_DIE ? 'neck' : BITE_SITES[1 + Math.floor(Math.random() * (BITE_SITES.length - 1))])
        else calm = afterBite
        // it was shoved off: they are not where it gets up
        if (isAlive()) escape(i)
      }
      // whoever was bitten is seen through to the end
      if (calm >= 0 && !isTurning() && (calm -= delta) < 0) {
        setWay('still')
        park()
      }
      if (bump && i >= 0) runBump(i, delta, state)
      if (waiting && --waiting.frames < 0) {
        const { id } = waiting
        waiting = null
        perform(id)
      }
      if (staysDown && i >= 0 && store.balance[i] === BALANCE.GETTING_UP) letRise(i)
      if (wanted >= 0 && i >= 0 && staysDown && store.balance[i] === BALANCE.FALLEN && store.balanceTimer[i] > LIES_FOR) letRise(i)
      // the crowd draws the way as it starts: here it is the one asked
      if (wanted >= 0 && i >= 0 && store.balance[i] === BALANCE.GETTING_UP) {
        store.riseWay[i] = wanted
        wanted = -1
      }
      for (let k = 0; k < store.n; k++) {
        if (store.balance[k] !== BALANCE.STANDING) continue
        const isHunting = state.alive && !bite.isHolding && (!bump || store.identity[k] === (bump.kind === 'dead' ? bump.other : subject))
        if (!isHunting && !bite.isHolding) (isOverOneThatRises(store, k) ? standAside : keepStill)(store, k)
        else if (isHunting && /** @type {number[]} */ ([STATE.STUNNED, STATE.WANDER]).includes(store.state[k])) crowd.asPlayerCrowd().chase(k, 0)
      }
      if (way === 'over' && i >= 0 && store.balance[i] !== BALANCE.STANDING) setWay('still')
      sequence.update(delta, situationOf(i), isSettled(i))
      parade.update(delta, situationOf(i), isSettled(i), i >= 0 && isWhole(i))
      const text = turningText()
      if (text !== told && !parade.now) panel.say(text)
      told = text
      placeCamera(delta)
    },
    dispose() {
      this.close()
      for (const type of BLOCKED) window.removeEventListener(type, handlePointer, true)
      window.removeEventListener('mousemove', handleMove, true)
      window.removeEventListener('wheel', handleWheel, true)
      for (const type of /** @type {const} */ (['keydown', 'keyup'])) window.removeEventListener(type, handleKey, true)
      panel.dispose()
    },
  }
}
