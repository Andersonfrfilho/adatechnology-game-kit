import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { expect } from 'vitest'

import { openPunchBench } from './punch-bench'

/** The player getting up in front of a body about that strikes or shoves it (`mannequin-player-rising-*.test.ts`). */

export const KICK = pure.kickClipId('front', 'R', 'L')
/** The straight of the rear hand. */
export const CROSS = 'punch_right'
export const SHOVE = 'shove'
export type Camera = 'first' | 'third'
const ID = 'average_f'
/** How far in front of the body the player's head (a punch) or its trunk is brought by the contact, metres. */
const AWAY: Readonly<Record<string, number>> = { jab: 0.58, [CROSS]: 0.58, [KICK]: 1.14, [SHOVE]: 0.55 }
const JOINTS = ['pelvis', 'thoracic', 'head', 'kneeL', 'kneeR'] as const
/** The most a fall joined on its way takes the body in a frame, metres (`FALL_CEILING` of the SDK's own test, game-characters `fall-again.test.ts`); a shove's fall from standing takes the head 0.148. */
const FALL_CEILING = 0.16
/** The eye is ahead of the head's joint, and goes a little farther as the head turns. */
const EYE_AHEAD = 0.01
/** The view of a fall and its rise, degrees a frame: it turns with the body (`RISE_VIEW_RATE`), as in any rise. */
const FALL_VIEW = 6
/** The view comes back from the floor under a blow's own snap: `FALL_TURN_RATE` of the room, degrees a frame. */
const VIEW_BACK = 1.7
/** An arm without room for its whole blow takes less (`shortForceOf`): at least this share of what it took standing. */
const SHORT = 0.75
/** Under this share of the standing height the head of a body getting up is out of the reach of a fist thrown standing (its own rule kicks it then: `lead`). */
const TOO_LOW = 0.2
/** Where each fall begins: this far in front of the body, out of its way (nearer, the two are kept apart and the place moves), and the frames it has to face the player there. */
const FALLS_FROM = 1.8
const FACING = 90
/** Frames a player on its feet again is watched for. */
const SETTLED = 60
const DEG = 180 / Math.PI

/** The most a joint, the eye (metres) and the view (degrees) went in one frame, where and when. */
export type Steps = { joint: number; eye: number; view: number; at: string }

export const openPlayerRising = async (camera: Camera) => {
  const bench = await openPunchBench({ perTest: true, falls: true })
  const { play, room, frames, avatar, standAt, placeOf, bodyOf } = bench
  expect(play.cast(ID, 'untrained')).toBe(true)
  standAt(ID, 0.9, placeOf(ID, 'chest'))
  room.setCameraMode(camera)
  frames(30)
  const at = (joint: string): THREE.Vector3 => avatar().root.getObjectByName(joint)!.getWorldPosition(new THREE.Vector3())
  const standing = avatar().skeleton.reference[avatar().skeleton.index.get('pelvis')! * 3 + 1]!
  const hips = (): number => at('pelvis').y / standing
  const vitals = () => play.fightVitals('player')!
  const reset = (): void => {
    vitals().reset()
    play.fightVitals(ID)!.reset()
  }
  const throwIt = (blow: string): boolean => (blow === SHOVE ? play.shoveFrom(ID) : play.blowFrom(ID, blow))
  /** What the last blow of the body came to: another object once the next has. */
  const cameTo = (blow: string): unknown => (blow === SHOVE ? play.shoves.atPlayer : blow === KICK ? play.npcOf(ID)!.kick.last : play.npcOf(ID)!.lastBlow)
  /** Frames run, the most anything went in one. */
  const watch = (count: number, until?: () => boolean): Steps => {
    const most: Steps = { joint: 0, eye: 0, view: 0, at: '' }
    let last = JOINTS.map(at)
    const eye = room.camera.position.clone()
    const way = room.camera.getWorldDirection(new THREE.Vector3())
    let [jointAt, eyeAt, viewAt] = ['', '', '']
    frames(count, () => {
      const now = JOINTS.map(at)
      now.forEach((p, k) => {
        const step = p.distanceTo(last[k]!)
        if (step > most.joint) [most.joint, jointAt] = [step, `${JOINTS[k]} ${play.playerDown} ${(hips() * 100).toFixed(0)}%`]
      })
      const looks = room.camera.getWorldDirection(new THREE.Vector3())
      const [gone, turned] = [room.camera.position.distanceTo(eye), looks.angleTo(way) * DEG]
      if (gone > most.eye) [most.eye, eyeAt] = [gone, `${play.playerDown} ${(hips() * 100).toFixed(0)}%`]
      if (turned > most.view) [most.view, viewAt] = [turned, `${play.playerDown} ${(hips() * 100).toFixed(0)}%`]
      last = now
      eye.copy(room.camera.position)
      way.copy(looks)
      return until?.() ?? false
    })
    most.at = `joint: ${jointAt}, eye: ${eyeAt}, view: ${viewAt}`
    return most
  }
  const up = (): boolean => play.playerDown === null
  const { x: bodyX, z: bodyZ, yaw: bodyYaw } = bodyOf(ID)
  /** The player shoved onto its seat in front of the body, always from the same place, its rise about to begin. */
  const fell = async (rise: pure.RiseForm = 'firm'): Promise<Steps> => {
    const { x, z } = avatar().root.position
    room.viewControl.moveBy(bodyX + Math.sin(bodyYaw) * FALLS_FROM - x, bodyZ + Math.cos(bodyYaw) * FALLS_FROM - z)
    frames(FACING)
    for (let i = 0; i < 60 && !play.fallPlayer({ cause: 'shove', direction: [0, -1], energy: 0.7, rise }); i++) {
      frames(10)
      await play.ready()
    }
    expect(play.playerDown).not.toBeNull()
    return watch(1200, () => play.playerDown === 'rise')
  }
  // its blows' clips, thrown at nobody near
  for (const blow of [KICK, 'jab', CROSS, SHOVE]) {
    for (let i = 0; i < 60 && !throwIt(blow); i++) {
      frames(10)
      await play.ready()
    }
    frames(60)
  }
  frames(120)
  return { ...bench, id: ID, at, hips, vitals, reset, throwIt, cameTo, watch, up, fell, placeIt: (joint: string, away: number, ahead: THREE.Vector3): void => {
    const { x, z, yaw } = bodyOf(ID)
    const now = at(joint).add(ahead)
    room.viewControl.moveBy(x + Math.sin(yaw) * away - now.x, z + Math.cos(yaw) * away - now.z)
  } }
}

export const text = (s: Steps): string => `joint ${(s.joint * 1000).toFixed(0)} mm, eye ${(s.eye * 1000).toFixed(0)} mm, view ${s.view.toFixed(1)} deg (${s.at})`
const mostOf = (all: readonly Steps[]): Steps => ({ joint: Math.max(...all.map((s) => s.joint)), eye: Math.max(...all.map((s) => s.eye)), view: Math.max(...all.map((s) => s.view)), at: '' })

/** `blow` thrown at the player so it lands at each share of its rise: it lands, hurts as standing, is answered, and nothing goes farther in a frame than in the player's own falls, its rise and the blow standing. */
export const struckRising = async (blow: string, camera: Camera, shares: readonly number[]): Promise<void> => {
  const bench = await openPlayerRising(camera)
  const { play, frames, avatar, at, hips, vitals, reset, throwIt, cameTo, watch, up, fell, placeIt } = bench
  const joint = blow === KICK || blow === SHOVE ? 'thoracic' : 'head'
  // the same blow on its feet: how long to its contact, what it takes
  reset()
  placeIt(joint, AWAY[blow]!, new THREE.Vector3())
  frames(30)
  const fresh = vitals().state.health
  const before = cameTo(blow)
  expect(throwIt(blow)).toBe(true)
  let contact = 0
  const felt = [watch(120, () => (contact++, cameTo(blow) !== before))]
  const lostStanding = fresh - vitals().state.health
  felt.push(watch(180))
  console.log(`player rising: ${blow} ${camera} standing: ${JSON.stringify(cameTo(blow))}, contact ${contact}, lost ${lostStanding.toFixed(1)}, ${text(mostOf(felt))}`)
  // its own fall and rise, and the way the part goes over it
  felt.push(await fell())
  const path: THREE.Vector3[] = [at(joint)]
  felt.push(watch(1200, () => (path.push(at(joint)), up())), watch(SETTLED))
  console.log(`player rising: ${blow} ${camera} its own: ${text(mostOf(felt))}`)
  const wrong: string[] = []
  for (const share of shares) {
    reset()
    await fell()
    const from = Math.max(1, Math.round(share * path.length) - contact)
    watch(from)
    const landing = path[Math.min(path.length - 1, from + contact)]!.clone().sub(path[from]!)
    placeIt(joint, AWAY[blow]!, landing.setY(0))
    frames(1)
    const health = vitals().state.health
    const was = cameTo(blow)
    const thrown = throwIt(blow)
    const steps = [watch(120, () => cameTo(blow) !== was)]
    const low = hips()
    const phase = play.playerDown
    let answer = ''
    let lowest = low
    steps.push(watch(24, () => {
      lowest = Math.min(lowest, hips())
      answer ||= play.playerStruck.again ? 'again' : avatar().hurt ? 'hurt' : play.playerStumble ? 'stumble' : ''
      return false
    }))
    const lost = health - vitals().state.health
    steps.push(watch(1800, up), watch(SETTLED))
    const most = mostOf(steps)
    const own = mostOf(felt)
    const limit = { ...own, joint: Math.max(own.joint, FALL_CEILING), eye: Math.max(own.eye, FALL_CEILING + EYE_AHEAD), view: Math.max(own.view, FALL_VIEW) + VIEW_BACK }
    const row = `${blow} at ${share} ${camera}: hips ${(low * 100).toFixed(0)}% then ${(lowest * 100).toFixed(0)}%, ${phase}, ${JSON.stringify(cameTo(blow))}, lost ${lost.toFixed(1)}, ${answer || 'nothing'}; ${text(most)}; ${steps.map((s) => s.at).join(' / ')}; limit ${text(limit)}`
    console.log(`player rising: ${row}`)
    // the fist of a body standing does not get to the floor: it misses, and nothing is felt
    if (joint === 'head' && low < TOO_LOW) {
      if (lost !== 0 || answer) wrong.push(`felt a miss: ${row}`)
      continue
    }
    if (!thrown || cameTo(blow) === was) wrong.push(`never came: ${row}`)
    if (blow !== SHOVE && (lost < lostStanding * SHORT || lost > lostStanding + 0.5)) wrong.push(`damage: ${row}`)
    if (answer !== (low < pure.FALL_AGAIN.stands ? 'again' : blow === SHOVE ? 'stumble' : 'hurt')) wrong.push(`answer: ${row}`)
    if (most.joint > limit.joint) wrong.push(`joint jumps: ${row}`)
    if (camera === 'first' && (most.eye > limit.eye || most.view > limit.view)) wrong.push(`view jumps: ${row}`)
    if (!up()) wrong.push(`still down: ${row}`)
  }
  expect(wrong).toEqual([])
}
