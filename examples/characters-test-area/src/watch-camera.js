// A camera to watch a scene from outside: dragged round its middle with the mouse, nearer and farther with the wheel. While it is off the page is the player's again.
/** Radians a pixel, and how low and high it may look from. */
const TURNS = 0.005
const PITCH = [0.05, 1.35]
const FAR = [6, 45]

/** @param {{ THREE: typeof import('three'), host: import('@adatechnology/game-contracts').ModuleHost }} options */
export function createWatchCamera({ THREE, host }) {
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 250)
  const view = { yaw: 0, pitch: 0, distance: 1, middle: new THREE.Vector3() }
  let isOn = false
  const place = () => {
    camera.aspect = globalThis.innerWidth / Math.max(1, globalThis.innerHeight)
    camera.updateProjectionMatrix()
    const flat = Math.cos(view.pitch) * view.distance
    camera.position.set(view.middle.x + Math.sin(view.yaw) * flat, view.middle.y + Math.sin(view.pitch) * view.distance, view.middle.z + Math.cos(view.yaw) * flat)
    camera.lookAt(view.middle)
    camera.updateMatrixWorld()
  }
  const isOnPage = (/** @type {Event} */ event) => event.target instanceof HTMLCanvasElement
  const onDown = (/** @type {MouseEvent} */ event) => { if (isOn && isOnPage(event)) event.stopImmediatePropagation() }
  const onMove = (/** @type {MouseEvent} */ event) => {
    if (!isOn || !event.buttons || !isOnPage(event)) return
    event.stopImmediatePropagation()
    view.yaw -= event.movementX * TURNS
    view.pitch = Math.min(PITCH[1], Math.max(PITCH[0], view.pitch + event.movementY * TURNS))
  }
  const onWheel = (/** @type {WheelEvent} */ event) => {
    if (!isOn || !isOnPage(event)) return
    event.stopImmediatePropagation()
    view.distance = Math.min(FAR[1], Math.max(FAR[0], view.distance * Math.exp(event.deltaY * 0.001)))
  }
  const listeners = /** @type {const} */ ([['mousedown', onDown], ['mousemove', onMove], ['wheel', onWheel]])
  for (const [type, listener] of listeners) globalThis.addEventListener(type, /** @type {EventListener} */ (listener), true)
  const set = (/** @type {boolean} */ on) => {
    if (on === isOn) return
    isOn = on
    if (on) {
      globalThis.document.exitPointerLock?.()
      place()
    }
    host.setViewCamera?.(on ? camera : null)
  }
  return {
    get camera() { return isOn ? camera : null },
    /** From `yaw` round `middle`, looking down by `pitch` (radians). */
    look(/** @type {[number, number, number]} */ middle, /** @type {number} */ yaw, /** @type {number} */ pitch, /** @type {number} */ distance) {
      view.middle.set(...middle)
      Object.assign(view, { yaw, pitch, distance })
    },
    set,
    update() { if (isOn) place() },
    dispose() {
      set(false)
      for (const [type, listener] of listeners) globalThis.removeEventListener(type, /** @type {EventListener} */ (listener), true)
    },
  }
}
