import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { yawDelta } from '../src/avatar/mannequin-play-logic'
import { openPlayerClinch } from './helpers/player-clinch-bench'

/** What takes one of the two out of the clinch of the player: both are let go of, neither jumps, and nothing stays held. */
const ID = 'average_f'
/** Degrees a frame: the way back to where the room has the player facing (3 radians a second), and a little. */
const MOST_TURN = 3.5
const LOOKS_AWAY = (60 * Math.PI) / 180
type Opened = Awaited<ReturnType<typeof openPlayerClinch>>
type Cut = readonly [string, (opened: Opened) => void]

const CASES: readonly Cut[] = [
  ['the body about falls', ({ play }) => void play.fallNpc(ID, { cause: 'sweep', direction: [0, -1] })],
  ['the player is felled by a shove', ({ play }) => void play.fallPlayer({ cause: 'shove', direction: [0, -1] })],
]

const cutShort = async (name: string, cut: Cut[1]): Promise<void> => {
  const opened = await openPlayerClinch('third')
  const { play, room, frames, untilHeld, clinching } = opened
  const scene = room.scene as unknown as THREE.Scene
  const roots = [scene.getObjectByName(`play-${ID}`)!, play.avatar!.root]
  const parts = roots.flatMap((root) => ['neck', 'hipL', 'hipR'].map((name) => root.getObjectByName(name)!))
  expect(untilHeld(ID), name).toBe(true)
  frames(25)
  // the player looks away as it is held: its body is far from the way the room has it facing
  const [x, , z] = room.playerPosition
  const look = play.avatar!.root.rotation.y + LOOKS_AWAY
  room.look([x, 1.6, z], [x + Math.sin(look), 1.6, z + Math.cos(look)])
  // (the room turns to it little by little)
  frames(20)
  const places = (): THREE.Vector3[] => parts.map((part) => part.getWorldPosition(new THREE.Vector3()))
  const yawOf = (): number => play.avatar!.root.rotation.y
  let last = places(), yaw = yawOf()
  let jump = 0, turn = 0, n = 0
  const isPlayers = name.startsWith('the player')
  // (pushed straight back)
  const pushedTo = yaw + Math.PI
  cut(opened)
  for (; n < 110 && clinching(ID); n++) {
    frames(1)
    const now = places()
    // (the fall itself goes faster later, as any fall does)
    if (n < 12) jump = Math.max(jump, ...now.map((place, i) => place.distanceTo(last[i]!)))
    last = now
    turn = Math.max(turn, Math.abs(yawDelta(yaw, yawOf())))
    yaw = yawOf()
  }
  // (one felled is free at once: the way back goes on after it)
  for (let i = 0; i < 40; i++) {
    frames(1)
    turn = Math.max(turn, Math.abs(yawDelta(yaw, yawOf())))
    yaw = yawOf()
  }
  // one felled falls the way it was pushed, to the nearest of the four sides its clips fall to, however much it turned back since
  if (isPlayers) {
    const [head, hips] = ['head', 'pelvis'].map((joint) => play.avatar!.root.getObjectByName(joint)!.getWorldPosition(new THREE.Vector3()))
    const off = (Math.abs(yawDelta(pushedTo, Math.atan2(head!.x - hips!.x, head!.z - hips!.z))) * 180) / Math.PI
    console.log(name, 'lies', off.toFixed(0), 'degrees off the way it was pushed')
    expect(off, name).toBeLessThan(45)
  }
  const degrees = (turn * 180) / Math.PI
  console.log(name, 'free in', (n / 60).toFixed(2), 'the trunk leaves it at', (jump * 1000).toFixed(0), 'mm a frame, the player turns', degrees.toFixed(1), 'degrees a frame at most')
  expect(clinching(ID), name).toBe(false)
  expect(jump, name).toBeLessThan(0.09)
  expect(degrees, name).toBeLessThan(MOST_TURN)
}

describe('the clinch of the player cut short', { timeout: 400_000 }, () => {
  it.each(CASES)('%s: both are free soon', cutShort)
})
