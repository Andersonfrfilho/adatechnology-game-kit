import * as THREE from 'three'
import { beforeAll, describe, expect, it } from 'vitest'

import { createHandDepth } from './helpers/hand-in-body'
import type { HandDepth } from './helpers/hand-in-body'
import { fellerOf } from './helpers/felled'
import { createHeadsApart } from './helpers/heads-apart'
import { openPunchBench } from './helpers/punch-bench'

/**
 * The shove from half a metre to a step away (owner, 2026-12-23: "ninguém atravessa ninguém, nada aparece cortado"): thrown pressed against somebody, the palms went on through the chest of the body that
 * fell from it, its head came through the first-person camera, and the hands went through the player's own trunk. Read on the drawn skins, every frame from the press to the arms back.
 */
const mm = (m: number): string => `${(m * 1000).toFixed(0)} mm`
/** The most a hand may be in the other body or in its own, metres. */
const HAND = 0.03
/** The nearest the other head may come to the eye: the camera's near plane is at 5 cm. */
const EYE_CLEAR = 0.06
const SEEN = 60
/** How long after the contact both palms are looked at, frames: from the fourth on the arms are on their way back. */
const PRESSED = 3
/** How far the other hand may be from what it rests on over a body lying, the skin of that body or the player's own leg, metres: at the contact, and in the frames after it, the
 * trunk giving way under the palms (up to 17 cm, the page measured). */
const OTHER_LYING = { contact: 0.07, after: 0.12 }
/** The farthest the first hand and the other one may be from the skin drawn at the contact, metres: the nearer of the middle knuckle and the last joint of that finger. */
const ON_SKIN = { first: 0.03, other: 0.07 }
/** DEBT, only ever smaller: how far a hand goes into a body lying shoved from its legs, both palms on it, metres, by body, distance and look; every other one keeps to `HAND`. */
const LEGS_DEBT: Readonly<Record<string, number>> = {
  'average_f 0.7 chest': 0.066,
  'average_f 0.7 lumbar': 0.043,
  'elder_m 0.55 thoracic': 0.046,
  'elder_m 0.7 chest': 0.038,
  'elder_m 0.7 lumbar': 0.078,
}
/** On a body lying, how far the first hand may be from its skin, metres. */
const ON_LYING = 0.07

let bench: Awaited<ReturnType<typeof openPunchBench>>
let apart: ReturnType<typeof createHeadsApart>
beforeAll(async () => {
  bench = await openPunchBench()
  apart = createHeadsApart(bench)
}, 600000)

/** How far each hand is off the skin of the bodies in the room: the first of the shove (R), then the other. */
const handsOff = (): [first: number, other: number] => {
  const offOf = (side: 'L' | 'R'): number => Math.min(...['middleMCP', 'middleDIP'].map((joint) => bench.drawnGap(bench.avatar().mannequin.nodes.get(`${joint}${side}`)!.getWorldPosition(new THREE.Vector3()).toArray())))
  return [offOf('R'), offOf('L')]
}
/** The skin drawn of the parts of the player named by `parts`, its points in the room. */
const skinOf = (parts: RegExp): THREE.Vector3[] => {
  const out: THREE.Vector3[] = []
  bench.avatar().root.updateWorldMatrix(true, true)
  bench.avatar().root.traverse((object) => {
    const mesh = object as THREE.Mesh
    if (!mesh.isMesh || !parts.test(mesh.parent!.name)) return
    const position = mesh.geometry.getAttribute('position')
    for (let k = 0; k < position.count; k++) out.push(new THREE.Vector3().fromBufferAttribute(position, k).applyMatrix4(mesh.matrixWorld))
  })
  return out
}
/** How far the other hand (L) is off what it may rest on: the skin of a body in the room or the player's own leg. */
const inAir = (): number => {
  const leg = skinOf(/^(hip|knee)L$/)
  return Math.min(handsOff()[1], ...skinOf(/^(wrist|thumb|index|middle|ring|little).*L$/).map((at) => Math.sqrt(leg.reduce((least, on) => Math.min(least, at.distanceToSquared(on)), Infinity))))
}

describe('a shove from near', () => {
  it.each((['elder_m', 'average_f'] as const).flatMap((id) => (['first', 'third'] as const).flatMap((view) => [[id, view, [0.5, 0.5]], [id, view, [0.7, 1]]] as const)))('%s, %s person, at %j m: no hand in a body, no head at the eye, and the body in front takes it on the region marked', async (id, view, distances) => {
    const { room, play, frames, avatar, placeOf, standAt, rested, marked } = bench
    expect(play.cast(id, 'untrained', 'block')).toBe(true)
    room.setCameraMode(view)
    const wrong: string[] = []
    // the first one finds the clips of its fall unsolved: the body stumbles from it; it falls from the others
    for (const at of distances) {
      const ready = play.ready()
      frames(1)
      await ready
      frames(600, () => play.npcOf(id)!.kick.down === null)
      rested(id)
      frames(60)
      for (let k = 0; k < 8; k++) {
        standAt(id, at, placeOf(id, 'chest'))
        frames(10)
      }
      const theirs = room.scene.getObjectByName(`play-${id}`)!
      const depthInThem = createHandDepth(avatar().root, theirs)
      const depthInMe = createHandDepth(avatar().root, avatar().root)
      const worst = (now: Readonly<Record<'L' | 'R', HandDepth>>): HandDepth => (now.L.depth > now.R.depth ? now.L : now.R)
      const mark = marked()
      const { landed } = play.shoves
      expect(play.shove()).toBe(true)
      let them = { depth: 0, part: '-', frame: 0 }, own = { depth: 0, part: '-', frame: 0 }
      let eye = Infinity, camera = Infinity, heads = 0, contact = -1, off: [number, number] = [Infinity, Infinity], lost = ''
      for (let i = 0; i < SEEN; i++) {
        const before = { ...play.shoves }
        frames(1)
        if (contact < 0 && play.shoves.landed > before.landed) {
          contact = i
          off = handsOff()
        }
        const inThem = worst(depthInThem()), inMe = worst(depthInMe()), near = apart(id)
        if (inThem.depth > them.depth) them = { ...inThem, frame: i }
        if (inMe.depth > own.depth) own = { ...inMe, frame: i }
        eye = Math.min(eye, near.eye)
        if (view === 'first') camera = Math.min(camera, near.view)
        heads = Math.max(heads, near.depth)
        if (contact < 0 && marked() !== mark && !lost) lost = `${marked()} at ${i}`
      }
      const row = `${id} ${at} m ${view}: ${play.shoves.landed > landed ? `landed ${contact}, hands ${off.map(mm).join('/')} off` : 'MISSED'}, hand in them ${mm(them.depth)} ${them.part} q${them.frame}, in itself ${mm(own.depth)} ${own.part} q${own.frame}, head ${mm(eye)} from the eye, ${mm(camera)} from the camera, ${mm(heads)} in the player's; mark ${mark}${lost && ` -> ${lost}`}`
      console.log(`shove near: ${row}`)
      if (play.shoves.landed === landed || off[0] > ON_SKIN.first || off[1] > ON_SKIN.other || them.depth > HAND || own.depth > HAND || eye < EYE_CLEAR || camera < EYE_CLEAR || heads > 0 || lost) wrong.push(row)
    }
    room.setCameraMode('first')
    expect(wrong).toEqual([])
  }, 600000)

  // from its side (felled by a shove), and from where the player stood as it swept it down: over its legs
  it.each((['elder_m', 'average_f'] as const).flatMap((id) => (['side', 'legs'] as const).map((from) => [id, from] as const)))('%s on the floor, from its %s: the player goes down and the shove lands on the region marked, which answers', async (id, from) => {
    const { room, play, frames, avatar, marked } = bench
    // the player's own body with its head, which the first person hides
    room.setCameraMode('third')
    frames(2)
    const depthInMe = createHandDepth(avatar().root, avatar().root)
    room.setCameraMode('first')
    const { node, phase, fell, beside, reset } = fellerOf(bench, id)
    const wrong: string[] = []
    for (const [away, look] of from === 'side' ? ([[0.5, 'thoracic'], [0.7, 'thoracic'], [0.7, 'pelvis'], [0.7, 'head']] as const) : ([[0.4, 'chest'], [0.55, 'thoracic'], [0.7, 'chest'], [0.7, 'lumbar']] as const)) {
      reset()
      frames(900, () => phase() === null)
      await fell(from === 'side' ? 'shove' : 'sweep')
      frames(300, () => phase() === 'lie')
      const axis = node('head').sub(node('pelvis')).setY(0).normalize()
      beside(away, look === 'chest' ? node('shoulderL').add(node('shoulderR')).multiplyScalar(0.5).addScaledVector(axis, -0.1) : node(look), from === 'side' ? axis.clone().set(axis.z, 0, -axis.x) : axis.negate())
      frames(3)
      const { landed } = play.shoves
      const depthInThem = createHandDepth(avatar().root, room.scene.getObjectByName(`play-${id}`)!)
      const start = node('pelvis')
      expect(play.shove()).toBe(true)
      // (one the arm does not get to over the body gives way to the next, as with a punch: the mark goes there as it is thrown)
      frames(1)
      const mark = marked()
      let depth = 0, own = 0, off: [number, number] = [Infinity, Infinity], contact = -1, region = '', reaction = '-', air = 0, after = 0, eye = Infinity, camera = Infinity, short = 0
      for (let i = 1; i < 110 && (contact < 0 || i < contact + 25); i++) {
        frames(1)
        const now = depthInThem()
        const mine = depthInMe()
        own = Math.max(own, mine.L.depth, mine.R.depth)
        depth = Math.max(depth, now.L.depth, now.R.depth)
        const near = apart(id)
        eye = Math.min(eye, near.eye)
        camera = Math.min(camera, near.view)
        if (contact < 0) short = avatar().aimed?.shortBy ?? short
        // from the contact to the arms on their way back
        if (contact >= 0 && i <= contact + PRESSED) after = Math.max(after, inAir())
        if (contact >= 0 || play.shoves.landed === landed) continue
        contact = i
        off = handsOff()
        air = inAir()
        region = play.fight.punch?.region ?? '-'
        reaction = play.npcOf(id)!.kick.groundKicked ?? '-'
      }
      const slid = node('pelvis').sub(start).setY(0).length()
      const row = `${id} lying, ${away} m from its ${from}, look ${look}: marked ${mark}, ${contact < 0 ? 'MISSED' : `landed ${contact}`} on ${region}, hands ${off.map(mm).join('/')} off, ${mm(depth)} in, ${mm(own)} in itself, the other hand ${mm(air)} in the air (${mm(after)} after), reaction ${reaction}, slid ${mm(slid)}, head ${mm(eye)} from the eye, ${mm(camera)} from the camera, short ${mm(short)}, ${phase()}`
      console.log(`shove near: ${row}`)
      if (contact < 0 || region !== mark || off[0] > ON_LYING || air > OTHER_LYING.contact || after > OTHER_LYING.after || depth > ((from === 'legs' ? LEGS_DEBT[`${id} ${away} ${look}`] : undefined) ?? HAND) || own > HAND || reaction === '-' || camera < EYE_CLEAR) wrong.push(row)
    }
    expect(wrong).toEqual([])
  }, 600000)
})
