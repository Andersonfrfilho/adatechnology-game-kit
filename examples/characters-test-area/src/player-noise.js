/**
 * What the player does, heard by the crowd: a shot across the whole room, running from near by, walking close and crouched next to nothing, and something thrown to draw them away.
 * Radii in metres for ears of the normal kind (design values).
 */
const HEARD = { shot: 70, suppressed: 14, blast: 90, run: 11, walk: 4.5, crouch: 1, thrown: 24 }
const STEP_EVERY = 0.4
const MOVING_FROM = 0.4
const RUNNING_FROM = 2.6
const THROW = { reach: 14, seconds: 0.7 }

/**
 * @param {{ THREE: typeof import('three'), host: import('@adatechnology/game-contracts').ModuleHost, room: import('@adatechnology/game-test-room').TestRoom,
 *   crowdOf: () => import('@adatechnology/game-crowd').Crowd, state: { x: number, z: number, alive: boolean, crouch: boolean } }} options
 */
export const createPlayerNoise = ({ THREE, host, room, crowdOf, state }) => {
  const last = { x: state.x, z: state.z }
  let sinceStep = 0
  /** @type {{ x: number, z: number, in: number }[]} */
  const falling = []
  const stopEvents = host.on((event) => {
    if (event.type === 'shot') crowdOf().emitNoise(state.x, state.z, event.suppressed ? HEARD.suppressed : HEARD.shot)
    if (event.type === 'explosion') crowdOf().emitNoise(event.point[0], event.point[2], HEARD.blast)
  })
  const aim = new THREE.Vector3()
  return {
    /** Something of metal lands where the camera looks, and they go to see. */
    distract() {
      room.camera.getWorldDirection(aim)
      const eye = room.camera.position
      const along = aim.y < -0.02 ? eye.y / -aim.y : Infinity
      const flat = Math.hypot(aim.x, aim.z) || 1
      const metres = Math.min(THROW.reach, along * flat)
      falling.push({ x: eye.x + (aim.x / flat) * metres, z: eye.z + (aim.z / flat) * metres, in: THROW.seconds })
    },
    update(/** @type {number} */ delta) {
      for (let k = falling.length - 1; k >= 0; k--) {
        const thing = falling[k]
        if ((thing.in -= delta) > 0) continue
        falling.splice(k, 1)
        host.audio?.play({ sound: 'metal_fall', position: [thing.x, 0.05, thing.z], volume: 1 })
        crowdOf().emitNoise(thing.x, thing.z, HEARD.thrown)
      }
      sinceStep += delta
      if (sinceStep < STEP_EVERY) return
      const speed = Math.hypot(state.x - last.x, state.z - last.z) / sinceStep
      Object.assign(last, { x: state.x, z: state.z })
      sinceStep = 0
      if (speed < MOVING_FROM || !state.alive) return
      crowdOf().emitNoise(state.x, state.z, state.crouch ? HEARD.crouch : speed > RUNNING_FROM ? HEARD.run : HEARD.walk)
    },
    dispose: stopEvents,
  }
}
