import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createHeadsApart } from './helpers/heads-apart'
import { openPunchBench } from './helpers/punch-bench'

/**
 * A body that shoves the player as the player's punch goes down to its hips keeps its head out of the player's (owner, 2026-12-23: "ninguém atravessa ninguém"): it leans in over its palms and the player comes
 * down with the punch, and the elder's head went 3.5 cm into the player's. It shoves or not by a roll, so the cases of `mannequin-head-room-approach.test.ts` passed by luck: here it is told to.
 */
/** The nearest the head may come to the eye: the camera's near plane is at 5 cm. */
const EYE_CLEAR = 0.06
/** How far the closed fist may be from the skin drawn at the contact (`mannequin-punch-stoop.test.ts`), metres. */
const ON_SKIN = 0.02
const CONTACT_BY = 120
const AFTER = 40
/** How many frames into the punch the body throws its shove: its lean comes before the contact, and at it. */
const LATER = [1, 7, 13] as const

describe('a punch at the hips of a body that shoves the player', () => {
  it.each(([['elder_m', 'punch_right'], ['elder_m', 'uppercut'], ['average_f', 'uppercut'], ['tall_m', 'punch_right']] as const).flatMap(([id, strike]) => LATER.map((later) => [id, strike, later] as const)))('%s, %s, shoving %i frames into it: its head stays out of the player\'s and the fist is on the skin', async (id, strike, later) => {
    const bench = await openPunchBench({ perTest: true })
    const apart = createHeadsApart(bench)
    const { dom, play, frames, avatar, placeOf, standAt, rested, fistGap } = bench
    // it shoves when told to, and not before
    play.setKickRoll(() => 0.99)
    expect(play.cast(id, 'untrained')).toBe(true)
    rested(id)
    frames(30)
    standAt(id, 0.5, placeOf(id, 'stomach'))
    frames(4)
    // the player's guard held brings the body's up
    dom.dispatchEvent(new MouseEvent('mousedown', { button: 2, bubbles: true }))
    frames(40)
    window.dispatchEvent(new MouseEvent('mouseup', { button: 2 }))
    frames(6)
    standAt(id, 0.5, placeOf(id, 'pelvis'))
    frames(4)
    const { contacts } = play.fight
    expect(play.act(strike)).toBe(true)
    const { hand } = avatar().fight.fistOf(avatar().fight.strike!)!
    let depth = 0, eye = Infinity, fist = Infinity
    for (let i = 0, since = -1; i < CONTACT_BY && since < AFTER; i++) {
      if (i === later) expect(play.shoveFrom(id)).toBe(true)
      frames(1)
      const heads = apart(id)
      depth = Math.max(depth, heads.depth)
      eye = Math.min(eye, heads.eye)
      if (since >= 0 || play.fight.contacts > contacts) since++
      if (since === 0) fist = fistGap(hand)
    }
    console.log(`head room, shoving: ${id} ${strike}, ${later} frames in: ${(depth * 100).toFixed(1)} cm in the player's, ${(eye * 100).toFixed(1)} cm from the eye, fist ${(fist * 100).toFixed(1)} cm off the skin`)
    expect(depth).toBe(0)
    expect(eye).toBeGreaterThanOrEqual(EYE_CLEAR)
    expect(fist).toBeLessThanOrEqual(ON_SKIN)
  }, 600000)
})

/** How far each body's knuckles are from the player's skin as its shove lands from half a metre, metres (measured before its head had that room, 14.9, 8.4 and 10.5 cm): its hips going back would leave the palms short of the player. */
const PALMS = { tall_m: 0.155, average_f: 0.09, elder_m: 0.11 } as const
const LIMBS = /^(clavicle|shoulder|elbow|wrist|hip|knee|ankle|neck|head)/

describe('a shove with no punch of the player coming', () => {
  it.each(Object.entries(PALMS))('%s: its palms get as near to the player as ever', async (id, near) => {
    const { play, room, frames, avatar, rested, placeOf, standAt } = await openPunchBench({ perTest: true })
    room.setCameraMode('third')
    expect(play.cast(id, 'untrained')).toBe(true)
    play.setKickRoll(() => 0.99)
    rested(id)
    frames(30)
    standAt(id, 0.5, placeOf(id, 'pelvis'))
    frames(6)
    const { atPlayer } = play.shoves
    expect(play.shoveFrom(id)).toBe(true)
    frames(60, () => play.shoves.atPlayer > atPlayer)
    expect(play.shoves.atPlayer).toBe(atPlayer + 1)
    const body = room.scene.getObjectByName(`play-${id}`)!
    const { root } = avatar()
    body.updateMatrixWorld(true)
    root.updateMatrixWorld(true)
    const palms = ['L', 'R'].map((side) => body.getObjectByName(`middleMCP${side}`)!.getWorldPosition(new THREE.Vector3()))
    const triangle = new THREE.Triangle(), closest = new THREE.Vector3()
    const trunk: THREE.Mesh[] = []
    const visit = (node: THREE.Object3D): void => {
      if (LIMBS.test(node.name)) return
      if ((node as THREE.Mesh).isMesh) trunk.push(node as THREE.Mesh)
      node.children.forEach(visit)
    }
    visit(root)
    let gap = Infinity
    for (const { geometry, matrixWorld } of trunk) {
      const position = geometry.getAttribute('position'), { index } = geometry
      for (let t = 0; t < (index ? index.count : position.count); t += 3) {
        ;[triangle.a, triangle.b, triangle.c].forEach((corner, n) => corner.fromBufferAttribute(position, index ? index.getX(t + n) : t + n).applyMatrix4(matrixWorld))
        for (const palm of palms) gap = Math.min(gap, triangle.closestPointToPoint(palm, closest).distanceTo(palm))
      }
    }
    console.log(`shove alone: ${id}: knuckles ${(gap * 100).toFixed(1)} cm from the player's skin as it lands`)
    expect(gap).toBeLessThanOrEqual(near)
  }, 600000)
})
