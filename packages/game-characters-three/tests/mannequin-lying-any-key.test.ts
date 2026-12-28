import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { expect, it, vi } from 'vitest'

import { openPunchBench } from './helpers/punch-bench'

// the compiled package seals its exports, which vi.spyOn cannot replace: the same functions, in an object it can
vi.mock('@adatechnology/game-characters', async (original) => {
  const kit = await original<{ skeleton: typeof pure }>()
  return { ...kit, skeleton: { ...kit.skeleton } }
})

/**
 * Any attack key hits who is on the floor (owner, 2026-12-27), pressed as on the page: the kicks go down at that body, the punches and the shove stoop to it, whether it is out cold, fell or is getting up, without
 * looking down at it; with somebody on its feet in reach too, the aim chooses.
 */
type Key = 'click' | '4' | 'K' | 'AltK' | 'ShiftK' | 'KK' | 'J' | 'shove'
/** Metres from the part of the body the player stands by, and the frames a blow and its reaction are watched for. */
const AWAY = 0.8
const WATCHED = 110
/** The least the player's body goes down for a hand to get to the floor (`MannequinAvatar.stooped`), and the least a joint of the body struck turns, degrees. */
const STOOPED = 0.5
const REACTS = 20
/** Frames into its rise a body is struck at. */
const RISEN = 20
/** With both in reach: the player from the chest of who lies and from who stands, and the farthest the one standing may have been pushed to and still be in reach, metres. */
const FROM_LYING = 0.6
const FROM_STANDING = 1.05
const STILL_IN_REACH = 1.45

const open = async (id: string) => {
  const { fallOf } = pure
  let plan: { lie: number } | null = null
  vi.spyOn(pure, 'fallOf').mockImplementation((skeleton, request, seed) => {
    const made = fallOf(skeleton, request, seed, 'complete')
    if (!made) return made
    const kept = { ...made, lie: 1e6 }
    plan = kept
    return kept
  })
  const bench = await openPunchBench({ perTest: true })
  const { play, room, dom, frames, avatar, bodyOf, standAt, rested } = bench
  // the page's canvas is in the document: a press on it goes through the window first (the shove's Shift + click)
  if (!dom.isConnected) document.body.append(dom)
  expect(play.cast(id, 'untrained')).toBe(true)
  const node = (joint: string): THREE.Vector3 => room.scene.getObjectByName(`play-${id}`)!.getObjectByName(joint)!.getWorldPosition(new THREE.Vector3())
  const down = () => play.npcOf(id)!.kick.down
  /** The body lying goes on lying for `seconds`. */
  const lies = (seconds: number): void => void (plan!.lie = seconds)
  /** Swept down from `round` degrees round it, lying until told. */
  const fell = async (round = 0): Promise<void> => {
    for (let turn = 0; turn < 10 && down() !== 'lie'; turn++) {
      frames(1500, () => down() === null)
      rested(id)
      const { x, z } = bodyOf(id)
      standAt(id, AWAY, [x, 0.3, z], round)
      for (let i = 0; i < 60 && !play.npcOf(id)!.kick.fallReady; i++) {
        frames(5)
        await play.ready()
      }
      play.setKickRoll(() => 0.99)
      frames(20)
      play.kick('sweep')
      frames(300, () => down() === 'lie')
    }
    expect(down()).toBe('lie')
  }
  const key = (code: string, more: KeyboardEventInit = {}): void => {
    window.dispatchEvent(new KeyboardEvent('keydown', { code, ...more }))
    window.dispatchEvent(new KeyboardEvent('keyup', { code, ...more }))
  }
  const click = (shiftKey = false): void => {
    dom.dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true, shiftKey }))
    window.dispatchEvent(new MouseEvent('mouseup', { button: 0, shiftKey }))
  }
  const press = (which: Key): void => {
    if (which === 'click' || which === 'shove') click(which === 'shove')
    else if (which === 'J') key('KeyJ')
    else if (which.endsWith('K')) {
      key('KeyK', { altKey: which === 'AltK', shiftKey: which === 'ShiftK' })
      if (which !== 'KK') return
      frames(8)
      key('KeyK')
    } else key(`Digit${which}`)
  }
  const settled = (): boolean => avatar().fight.state === 'off' && avatar().stooped < 1e-3 && play.npcOf(id)!.kick.groundKicked === null
  return { ...bench, node, down, lies, fell, press, settled }
}

const CASES = [
  // looking level, every kick was thrown over who lay there
  ['out', 'K', 'level', 'head', 'third'],
  ['out', 'AltK', 'level', 'side', 'first'],
  ['lie', 'ShiftK', 'level', 'feet', 'first'],
  ['lie', 'KK', 'level', 'head', 'third'],
  // from past its feet the sweep's key swept the air, and so did the kicks at one getting up
  ['lie', 'J', 'down', 'feet', 'third'],
  ['rise', 'AltK', 'level', 'feet', 'first'],
  ['rise', 'J', 'level', 'feet', 'first'],
  // what landed already
  ['out', 'click', 'level', 'side', 'first'],
  ['lie', '4', 'level', 'side', 'third'],
  ['lie', 'shove', 'level', 'feet', 'first'],
  ['rise', 'click', 'level', 'side', 'third'],
] as const

it('every attack key hits who is on the floor, looking level or down, from any side', async () => {
  const ID = 'average_f'
  const { play, room, frames, avatar, node, down, lies, fell, press, settled } = await open(ID)
  const wrong: string[] = []
  for (const [state, which, look, place, view] of CASES) {
    room.setCameraMode('first')
    await fell()
    lies(1e6)
    const vitals = play.fightVitals(ID)!
    vitals.reset()
    play.fightVitals('player')!.reset()
    if (state === 'out') vitals.state.knockedOut = true
    const head = node('head'), feet = node('ankleL').lerp(node('ankleR'), 0.5)
    const axis = head.clone().sub(feet).setY(0).normalize()
    const at = place === 'side' ? node('thoracic') : place === 'head' ? head : feet
    const from = (place === 'side' ? new THREE.Vector3(axis.z, 0, -axis.x) : axis.clone().multiplyScalar(place === 'head' ? 1 : -1)).multiplyScalar(AWAY).add(at)
    const facing = (): void => room.look([from.x, 1.6, from.z], [at.x, look === 'level' ? 1.6 : at.y, at.z])
    room.setCameraMode(view)
    facing()
    frames(300, settled)
    if (state === 'rise') {
      lies(0)
      frames(120, () => down() === 'rise')
      frames(RISEN)
      expect(down()).toBe('rise')
    }
    facing()
    frames(2)
    lies(1e6)
    const { contacts } = play.fight
    const { started } = avatar().fight
    press(which)
    let thrown = '', region: string | null = null, stooped = 0, moved = 0
    let before = Float64Array.from(play.shownPoseOf(ID)!)
    for (let i = 0; i < WATCHED; i++) {
      frames(1)
      const { fight } = avatar()
      if (fight.started !== started && fight.state === 'strike') thrown ||= fight.strike!
      stooped = Math.max(stooped, avatar().stooped)
      region = play.npcOf(ID)!.kick.groundKicked ?? region
      const pose = play.shownPoseOf(ID)!
      if (play.fight.contacts === contacts) before = Float64Array.from(pose)
      // (past the root's own place)
      else for (let slot = 6; slot < pose.length; slot++) moved = Math.max(moved, Math.abs(pose[slot]! - before[slot]!))
    }
    const row = `${state}, ${which}, ${look}, by the ${place}, ${view}: ${thrown || 'nothing thrown'}, ${region ?? 'missed'}, stooped ${stooped.toFixed(2)}, reacted ${moved.toFixed(0)} degrees, then ${down()}`
    console.log(`any key: ${row}`)
    const byHand = !/[KJ]/.test(which)
    if (!thrown || !region || moved < REACTS || (byHand && stooped < STOOPED) || (state === 'out' && (down() !== 'lie' || !vitals.state.knockedOut))) wrong.push(row)
  }
  expect(wrong).toEqual([])
}, 600000)

it('with one lying and one on its feet in reach, the aim chooses', async () => {
  const [ID, STANDS] = ['elder_m', 'tall_m']
  const { play, room, frames, node, down, lies, fell, press, settled } = await open(ID)
  expect(play.cast(STANDS, 'untrained')).toBe(true)
  // it gets up nearer to the one standing, and is swept down again beside him
  await fell()
  lies(0)
  frames(1500, () => down() === null)
  await fell(45)
  const wrong: string[] = []
  // (the blows at who stands push him off: last)
  for (const [aim, which] of [['lying', 'K'], ['lying', 'J'], ['standing', 'click'], ['standing', 'K'], ['standing', 'J']] as const) {
    const standing = play.others.find((other) => other.id === STANDS)!
    const chest = node('thoracic')
    const way = new THREE.Vector3(standing.x - chest.x, 0, standing.z - chest.z), apart = way.length()
    way.normalize()
    // where the player has the two at the distances asked, else in line with them, the one lying between
    const along = Math.max(-FROM_LYING, Math.min(FROM_LYING, (apart ** 2 + FROM_LYING ** 2 - FROM_STANDING ** 2) / (2 * apart)))
    const off = Math.sqrt(FROM_LYING ** 2 - along ** 2)
    const from = chest.clone().addScaledVector(way, along).add(new THREE.Vector3(way.z * off, 0, -way.x * off))
    const facing = (): void => room.look([from.x, 1.6, from.z], aim === 'standing' ? [standing.x, 1.35, standing.z] : [chest.x, chest.y, chest.z])
    facing()
    frames(300, () => settled() && play.npcOf(STANDS)!.hurt === null && play.npcOf(STANDS)!.kick.kicked === null)
    for (const id of [ID, STANDS, 'player']) play.fightVitals(id)!.reset()
    facing()
    frames(2)
    const far = Math.hypot(standing.x - from.x, standing.z - from.z)
    expect(far).toBeLessThan(STILL_IN_REACH)
    const healths = (): readonly number[] => [ID, STANDS].map((id) => play.fightVitals(id)!.state.health)
    const before = healths()
    press(which)
    frames(WATCHED)
    const [lost, lostStanding] = healths().map((health, i) => before[i]! - health) as [number, number]
    const row = `${which} aimed at the one ${aim}, the one standing ${far.toFixed(2)} m off: took ${lost.toFixed(1)} from who lies, ${lostStanding.toFixed(1)} from who stands`
    console.log(`any key: ${row}`)
    if (aim === 'lying' ? !(lost > 0 && lostStanding === 0) : !(lostStanding > 0 && lost === 0)) wrong.push(row)
  }
  expect(wrong).toEqual([])
}, 600000)
