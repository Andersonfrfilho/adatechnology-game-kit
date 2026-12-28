import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { expect, vi } from 'vitest'

import { openPunchBench } from './punch-bench'

/**
 * A body on the floor and the attack keys pressed at it as on the page (`mannequin-lying-*.test.ts`). The test file replaces the compiled `skeleton` of game-characters with a copy `vi.spyOn` can touch.
 */
export type Key = 'click' | '4' | 'K' | 'AltK' | 'ShiftK' | 'KK' | 'J' | 'shove'
/** Metres from the part of the body the player stands by, and the frames a blow and its reaction are watched for. */
export const AWAY = 0.8
export const WATCHED = 110
/** The least the player's body goes down for a hand to get to the floor (`MannequinAvatar.stooped`), and the least a joint of the body struck turns, degrees. */
export const STOOPED = 0.5
export const REACTS = 20
/** Frames into its rise a body is struck at. */
export const RISEN = 20
export const openLyingBench = async (id: string, { still = false }: { readonly still?: boolean } = {}) => {
  const { fallOf } = pure
  let plan: { lie: number } | null = null
  vi.spyOn(pure, 'fallOf').mockImplementation((skeleton, request, seed) => {
    const made = fallOf(skeleton, request, seed, 'complete')
    if (!made) return made
    const kept = { ...made, lie: 1e6 }
    plan = kept
    return kept
  })
  const bench = await openPunchBench({ still })
  const { play, room, dom, frames, avatar, bodyOf, standAt, rested } = bench
  // the page's canvas is in the document: a press on it goes through the window first (the shove's Shift + click)
  if (!dom.isConnected) document.body.append(dom)
  expect(play.cast(id, 'untrained')).toBe(true)
  const node = (joint: string): THREE.Vector3 => room.scene.getObjectByName(`play-${id}`)!.getObjectByName(joint)!.getWorldPosition(new THREE.Vector3())
  const down = () => play.npcOf(id)!.kick.down
  /** The body lying goes on lying for `seconds`. */
  const lies = (seconds: number): void => {
    // (nothing to hold before its first fall)
    if (plan) plan.lie = seconds
  }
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

export type LyingBench = Awaited<ReturnType<typeof openLyingBench>>
export type LyingCase = readonly [state: 'out' | 'lie' | 'rise', which: Key, look: 'level' | 'down', place: 'head' | 'side' | 'feet', view: 'first' | 'third']

/** One key at the body `id` in the state, the look, the side and the view of the case: what came of it, and whether that is a hit. */
export const pressCase = async (bench: LyingBench, id: string, [state, which, look, place, view]: LyingCase): Promise<{ readonly row: string; readonly ok: boolean }> => {
  const { play, room, frames, avatar, node, down, lies, fell, press, settled } = bench
  room.setCameraMode('first')
  await fell()
  lies(1e6)
  const vitals = play.fightVitals(id)!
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
  let before = Float64Array.from(play.shownPoseOf(id)!)
  for (let i = 0; i < WATCHED; i++) {
    frames(1)
    const { fight } = avatar()
    if (fight.started !== started && fight.state === 'strike') thrown ||= fight.strike!
    stooped = Math.max(stooped, avatar().stooped)
    region = play.npcOf(id)!.kick.groundKicked ?? region
    const pose = play.shownPoseOf(id)!
    if (play.fight.contacts === contacts) before = Float64Array.from(pose)
    // (past the root's own place)
    else for (let slot = 6; slot < pose.length; slot++) moved = Math.max(moved, Math.abs(pose[slot]! - before[slot]!))
  }
  const row = `${state}, ${which}, ${look}, by the ${place}, ${view}: ${thrown || 'nothing thrown'}, ${region ?? 'missed'}, stooped ${stooped.toFixed(2)}, reacted ${moved.toFixed(0)} degrees, then ${down()}`
  console.log(`any key: ${row}`)
  const byHand = !/[KJ]/.test(which)
  return { row, ok: Boolean(thrown && region) && moved >= REACTS && (!byHand || stooped >= STOOPED) && (state !== 'out' || (down() === 'lie' && vitals.state.knockedOut)) }
}
