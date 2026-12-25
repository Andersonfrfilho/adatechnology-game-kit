import { expect, it } from 'vitest'

import { armCoverOfCentre, nearestInView, ownDrawnBy } from './helpers/own-view'
import { openPunchBench } from './helpers/punch-bench'

/**
 * In the first person the player's guard is out of the way: its forearms and hands do not stand between the eye and who it hits (the central rectangle of the view, half its width by half its height),
 * looking level or down, standing, kicking and after a punch at a body on the floor; and no part of the own body comes inside the near plane.
 */

const EYE = 1.6
const PITCHES = [0, -30, -50, -70] as const
/** The most of the central rectangle the forearms and hands may cover, share. */
const MOST = 0.08
/** No part of the own body comes nearer the eye than this, metres. */
const CLEAR = 0.055

type Bench = Awaited<ReturnType<typeof openPunchBench>>

const open = async (): Promise<Bench> => {
  const bench = await openPunchBench({ perTest: true })
  bench.room.setCameraMode('first')
  bench.room.camera.aspect = 16 / 9
  bench.room.camera.updateProjectionMatrix()
  expect(bench.play.cast('elder_m', 'untrained')).toBe(true)
  return bench
}

/** The player `at` metres in front of the body, looking its way `pitch` degrees under the level. */
const stand = ({ room, bodyOf }: Bench, at: number, pitch: number): void => {
  const { x, z, yaw } = bodyOf('elder_m')
  const from = [x + Math.sin(yaw) * at, EYE, z + Math.cos(yaw) * at] as const
  room.look([...from], [from[0] - Math.sin(yaw) * 3, EYE + 3 * Math.tan((pitch * Math.PI) / 180), from[2] - Math.cos(yaw) * 3])
}

/** What the view shows now: the share of its centre the arms cover, and the nearest part. */
const read = ({ room, avatar }: Bench): { readonly cover: number; readonly near: number } => {
  const { camera } = room
  camera.position.copy(avatar().viewEye())
  camera.updateMatrixWorld(true)
  const meshes = ownDrawnBy(avatar(), camera)
  return { cover: armCoverOfCentre(camera, meshes), near: nearestInView(camera, meshes).depth }
}

const check = (rows: { readonly what: string; readonly cover: number; readonly near: number }[]): void => {
  for (const { what, cover, near } of rows) console.log(`view guard: ${what}: arms cover ${(cover * 100).toFixed(1)} % of the centre, nearest ${(near * 100).toFixed(1)} cm`)
  expect(rows.filter(({ cover, near }) => cover > MOST || near < CLEAR).map(({ what }) => what)).toEqual([])
}

const KICKS: Readonly<Record<string, (bench: Bench) => void>> = {
  K: ({ play }) => expect(play.kick('front')).toBe(true),
  KK: ({ play, frames }) => {
    expect(play.kick('front')).toBe(true)
    frames(6)
    play.kick('front')
  },
  'Shift+K': ({ play }) => expect(play.kick('round')).toBe(true),
  'Alt+K': ({ play }) => expect(play.kick('sweep')).toBe(true),
}

it.each(PITCHES)('standing in guard, looking %i degrees', async (pitch) => {
  const bench = await open()
  stand(bench, 1, pitch)
  bench.frames(10)
  bench.avatar().guard(true)
  const rows = []
  for (let i = 0; i < 180; i++) {
    bench.frames(1)
    if (i >= 60 && i % 30 === 0) rows.push({ what: `guard, ${pitch}, frame ${i}`, ...read(bench) })
  }
  check(rows)
}, 170000)

it.each(Object.keys(KICKS))('kicking with %s, the guard stays out of the middle', async (kick) => {
  const bench = await open()
  bench.play.setKickRoll(() => 0.99)
  const rows = []
  for (const pitch of [0, -30]) {
    bench.frames(400, () => bench.avatar().fight.state === 'off')
    bench.play.fightVitals('elder_m')?.reset()
    stand(bench, 1.3, pitch)
    bench.frames(20)
    KICKS[kick]!(bench)
    for (let i = 0; i < 60; i++) {
      bench.frames(1)
      if (i % 4 === 0) rows.push({ what: `${kick}, ${pitch}, frame ${i}`, ...read(bench) })
    }
  }
  check(rows)
}, 170000)

it('after a punch at a body on the floor, looking down at it', async () => {
  const bench = await open()
  const { play, room, frames, placeOf, standAt, punch } = bench
  standAt('elder_m', 0.65, placeOf('elder_m', 'head'))
  frames(2)
  play.fightVitals('elder_m')!.state.health = 1
  punch('elder_m', 'punch_right')
  for (let i = 0; i < 600 && play.npcOf('elder_m')!.kick.down !== 'lie'; i++) {
    frames(1)
    if (play.npcOf('elder_m')!.kick.down === null) await play.ready()
  }
  expect(play.npcOf('elder_m')!.kick.down).toBe('lie')
  frames(60)
  const rows = []
  for (const strike of ['jab', 'punch_right'] as const) {
    frames(400, () => bench.avatar().fight.state === 'off' && bench.avatar().stooped < 1e-3)
    play.fightVitals('elder_m')!.reset()
    const pelvis = room.scene.getObjectByName('play-elder_m')!.getObjectByName('pelvis')!
    const at = pelvis.getWorldPosition(pelvis.position.clone())
    room.look([at.x + 0.5, EYE, at.z + 0.2], [at.x, at.y, at.z])
    frames(20)
    punch('elder_m', strike)
    let since = 0
    // by 15 frames the fist that struck is still on its way back through the middle: the guard is read from 30 on
    for (const after of [30, 45, 70]) {
      frames(after - since)
      since = after
      rows.push({ what: `${strike} at the floor, ${after} frames after`, ...read(bench) })
    }
  }
  check(rows)
}, 170000)

/** The most a hand or an elbow goes in a frame, metres: a punch thrown from the guard moves them 11 cm in the third person; an arm that flips between two answers of its solve, 28. */
const STEP = 0.12

it('the arms go to and from the wide guard with no jump, through punches and kicks', async () => {
  const bench = await open()
  const { play, frames, avatar } = bench
  play.setKickRoll(() => 0.99)
  stand(bench, 1.1, -30)
  avatar().guard(true)
  frames(90)
  const joints = ['wristL', 'wristR', 'elbowL', 'elbowR'].map((name) => avatar().mannequin.nodes.get(name)!)
  const last = joints.map((node) => node.position.clone())
  const wrong: string[] = []
  for (const blow of ['jab', 'punch_right', 'hook', 'front', 'round'] as const) {
    if (blow === 'front' || blow === 'round') expect(play.kick(blow)).toBe(true)
    else expect(play.act(blow)).toBe(true)
    let most = 0
    for (let i = 0; i < 90; i++) {
      frames(1)
      joints.forEach((node, k) => {
        most = Math.max(most, node.position.distanceTo(last[k]!))
        last[k]!.copy(node.position)
      })
    }
    console.log(`view guard: ${blow}: at most ${(most * 100).toFixed(1)} cm a frame`)
    if (most > STEP) wrong.push(blow)
  }
  expect(wrong).toEqual([])
}, 170000)
