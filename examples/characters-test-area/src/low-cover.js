// Behind a low wall: Caps Lock hides the player under its top; aiming or firing brings them up over it for as long as it takes, and they go down again.
import { COVER_SECONDS, createAvatarCover } from '@adatechnology/game-characters-three/testing'

import { pressKey } from './action-buttons.js'

export const COVER_KEY = 'CapsLock'
/** Metres from the wall at which they can take to it; past it they have left it. */
const TAKES_FROM = 1.3
/** How fast they close up to the wall (per second), and the air left between them and it (metres). */
const CLOSES = 7
const AIR = 0.03
/** About where their feet are behind it (metres from its face). */
const STANDS_OFF = 0.35
/** Seconds they stay up after a round, and the ones a walk away from the wall takes to mean it. */
const STAYS_UP = 0.7
const WALKS_OFF = 0.18
/** Seconds up before the finger closes (the hands are back on the gun), and the least a press lasts. */
const STEADIES = 0.3
const PRESSED = 0.1
/** @type {('pointerdown' | 'pointermove' | 'pointerup')[]} */
const POINTER = ['pointerdown', 'pointermove', 'pointerup']

/** `wallAhead(reach)`: the low wall in front, `{ height, off, away: [x, z] }`, the metres to its face and the way out of it. `groundAt(x, z)`: how high what they stand on is. `canStart`: nobody has hold of them. */
/** @typedef {import('@adatechnology/game-test-room').RoomAvatar & Parameters<typeof createAvatarCover>[0] & { skeleton?: unknown }} CoverAvatar */
/**
 * @typedef {object} LowWall
 * @property {number} height
 * @property {number} off
 * @property {readonly [number, number]} away
 * @typedef {{ steady: number, isSent: boolean, target: EventTarget, x: number, y: number }} Waiting
 */
/**
 * @param {{ room: import('@adatechnology/game-test-room').TestRoom, wallAhead: (reach: number, away?: readonly [number, number]) => LowWall | null,
 *   groundAt: (x: number, z: number) => number, canStart: () => unknown }} options
 */
export function createLowCover({ room, wallAhead, groundAt, canStart }) {
  /** @type {{ away: readonly [number, number], body: import('@adatechnology/game-characters-three/testing').AvatarCover } | null} */
  let cover = null
  let isAiming = false
  let isTrigger = false
  let upFor = 0
  let walkedOff = 0
  /** @type {Waiting | null} */
  let waiting = null
  let hasCrouched = false
  let isSent = false
  const leave = () => {
    if (!cover) return
    cover.body.end()
    // up again, unless they were crouched before they took to the wall
    if (hasCrouched && room.viewControl.crouching) pressKey('KeyC')
    cover = null
    waiting = null
    isAiming = isTrigger = false
    upFor = 0
  }
  const start = () => {
    const wall = wallAhead(TAKES_FROM)
    if (!wall || !(/** @type {CoverAvatar | null} */ (room.avatar))?.skeleton || !canStart()) return
    hasCrouched = !room.viewControl.crouching
    if (hasCrouched) pressKey('KeyC')
    // the slabs at the foot of the wall lift them: it is that much lower for them
    const [x, , z] = room.playerPosition
    const ground = groundAt(x - wall.away[0] * (wall.off - STANDS_OFF), z - wall.away[1] * (wall.off - STANDS_OFF))
    cover = { away: wall.away, body: createAvatarCover(/** @type {CoverAvatar} */ (room.avatar), { height: wall.height - ground, side: 'L', away: wall.away }) }
    walkedOff = 0
  }
  const onKey = (/** @type {KeyboardEvent} */ event) => {
    if (event.code === COVER_KEY && !event.repeat) return cover ? leave() : start()
    // over the wall, up on their feet: the cover is left first
    if (cover && (event.code === 'Space' || (event.code === 'KeyC' && event.isTrusted))) {
      if (event.code === 'KeyC') hasCrouched = false
      leave()
    }
  }
  const onMouse = (/** @type {MouseEvent} */ event) => {
    if (!cover || isSent) return
    const isDown = event.type === 'mousedown'
    if (event.button !== 0) return
    isTrigger = isDown
    // a round fired from under the wall would go into it: the finger waits for the eyes to be over it
    if (isDown && cover.body.share > 0.15) {
      waiting = { steady: STEADIES, isSent: false, target: /** @type {EventTarget} */ (event.target), x: event.clientX, y: event.clientY }
      upFor = STAYS_UP + COVER_SECONDS.up + STEADIES
      event.stopImmediatePropagation()
      event.preventDefault()
    }
  }
  // the gun's own keys hear the other button before this page does: the pointer says it is down, in an event of that button (a move of a mouse held by the page says none is)
  const onPointer = (/** @type {PointerEvent} */ event) => { if (event.button === 2) isAiming = cover !== null && (event.buttons & 2) !== 0 }
  const send = (/** @type {'mousedown' | 'mouseup'} */ type, /** @type {Waiting} */ { target, x, y }) => {
    isSent = true
    target.dispatchEvent(new MouseEvent(type, { button: 0, buttons: type === 'mousedown' ? 1 : 0, clientX: x, clientY: y, bubbles: true, cancelable: true }))
    isSent = false
  }
  for (const type of /** @type {const} */ (['mousedown', 'mouseup'])) globalThis.addEventListener(type, onMouse, true)
  for (const type of POINTER) globalThis.addEventListener(type, onPointer, true)
  globalThis.addEventListener('keydown', onKey, true)
  return {
    /** They can take to a wall now. */
    get isReady() { return cover === null && canStart() && wallAhead(TAKES_FROM) !== null },
    get isTaken() { return cover !== null },
    /** Under the top of the wall: nobody on the other side sees them. */
    get isHidden() { return cover !== null && cover.body.share > 0.7 },
    leave,
    update(/** @type {number} */ delta) {
      if (!cover) return
      if (!canStart()) return leave()
      const { away, body } = cover
      const [walkX, walkZ] = room.viewControl.walkIntent
      const out = walkX * away[0] + walkZ * away[1]
      walkedOff = out > 0.5 ? walkedOff + delta : 0
      const wall = wallAhead(TAKES_FROM, away)
      if (!wall || walkedOff > WALKS_OFF) return leave()
      const gap = (wall.off - body.aside - AIR) * Math.min(1, delta * CLOSES)
      if (Math.abs(gap) > 1e-4) room.viewControl.moveBy(-away[0] * gap, -away[1] * gap)
      if (isTrigger) upFor = Math.max(upFor, STAYS_UP)
      upFor = Math.max(0, upFor - delta)
      // along the wall they go bent, not on the knee
      const isWalking = Math.hypot(walkX, walkZ) > 0.1
      body.rise(isAiming || upFor > 0 || isWalking)
      if (!waiting || body.share > 0.05 || (waiting.steady -= delta) > 0) return
      if (!waiting.isSent) {
        send('mousedown', waiting)
        waiting.isSent = true
        waiting.steady = PRESSED
        return
      }
      if (!isTrigger) send('mouseup', waiting)
      waiting = null
    },
    dispose() {
      leave()
      for (const type of /** @type {const} */ (['mousedown', 'mouseup'])) globalThis.removeEventListener(type, onMouse, true)
      for (const type of POINTER) globalThis.removeEventListener(type, onPointer, true)
      globalThis.removeEventListener('keydown', onKey, true)
    },
  }
}
