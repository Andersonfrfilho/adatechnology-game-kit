import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { expect, it, vi } from 'vitest'

import { armCoverOfCentre, ownDrawnBy } from './helpers/own-view'
import { openPunchBench } from './helpers/punch-bench'

/**
 * In the first person the guard is drawn wide of the view (`createViewGuard`), and a blow the held guard stops still meets it: the rules read the guard where it really is, and the arms are back in it
 * at the contact, so the fist is blocked on a glove that is there, not in the air.
 */

const lead = vi.hoisted(() => [] as string[])
vi.mock('../src/test-area/mannequin-npc', async (real) => ({ ...(await real<object>()), LEAD_STRIKES: lead }))

const ID = 'average_f'
/** How far the drawn glove's middle may be from the knuckles that it stops, metres. */
const ON_GLOVE = 0.1
/** The most a hand of the player goes in a frame coming back to meet the blow, metres. */
const STEP = 0.12
/** The most of the central rectangle the arms may cover once the blow is over, share. */
const MOST = 0.08

it.each(['jab', 'punch_right'])('a %s on the held guard is blocked on the glove as drawn, and the guard opens again', async (strike) => {
  lead.splice(0, lead.length, strike)
  const { play, room, frames, avatar, bodyOf } = await openPunchBench({ perTest: true })
  room.setCameraMode('first')
  room.camera.aspect = 16 / 9
  room.camera.updateProjectionMatrix()
  expect(play.cast(ID, 'fighter', 'block')).toBe(true)
  frames(120)
  const at = play.strikeReach('jab') - 0.1
  const stand = (from: number): void => {
    const body = bodyOf(ID)
    const [x, z] = [body.x + Math.sin(body.yaw) * from, body.z + Math.cos(body.yaw) * from]
    room.look([x, 1.6, z], [x - Math.sin(body.yaw) * 3, 1.6, z - Math.cos(body.yaw) * 3])
  }
  stand(3.4)
  frames(2)
  expect(play.act('jab')).toBe(true)
  frames(40)
  avatar().guard(true)
  stand(at)
  frames(20)

  const hands = ['wristL', 'wristR'].map((name) => avatar().mannequin.nodes.get(name)!)
  const last = hands.map((node) => node.position.clone())
  let step = 0, hand: 'L' | 'R' = 'L'
  for (let i = 0; i < 600 && !play.npcOf(ID)!.lastBlow; i++) {
    stand(at)
    frames(1)
    hand = play.npcOf(ID)!.striking?.hand ?? hand
    hands.forEach((node, k) => {
      step = Math.max(step, node.position.distanceTo(last[k]!))
      last[k]!.copy(node.position)
    })
  }
  const blow = play.npcOf(ID)!.lastBlow!

  const { skeleton } = play.npcOf(ID)!
  const posed = pure.createPosedSkeleton(skeleton)
  pure.poseSkeleton(skeleton, play.shownPoseOf(ID)!, posed)
  const k = skeleton.index.get(`middleMCP${hand}`)! * 3
  const body = bodyOf(ID)
  const p = posed.position
  const knuckle = new THREE.Vector3(body.x + p[k]! * Math.cos(body.yaw) + p[k + 2]! * Math.sin(body.yaw), p[k + 1]!, body.z - p[k]! * Math.sin(body.yaw) + p[k + 2]! * Math.cos(body.yaw))
  avatar().root.updateMatrixWorld(true)
  const mine = hand === 'R' ? 'L' : 'R'
  const nodeAt = (name: string): THREE.Vector3 => avatar().mannequin.nodes.get(name)!.getWorldPosition(new THREE.Vector3())
  const glove = nodeAt(`wrist${mine}`).add(nodeAt(`middleMCP${mine}`)).multiplyScalar(0.5)
  const gap = knuckle.distanceTo(glove)
  console.log(`view guard block: ${blow.id} ${blow.outcome}, knuckles ${(gap * 100).toFixed(1)} cm from the drawn glove, a hand at most ${(step * 100).toFixed(1)} cm a frame`)
  expect(blow.outcome).toBe('blocked')
  expect(gap).toBeLessThan(ON_GLOVE)
  expect(step).toBeLessThan(STEP)

  // the blow over (and before the next one): the arms are wide again
  stand(3.4)
  frames(90)
  const { camera } = room
  camera.position.copy(avatar().viewEye())
  camera.updateMatrixWorld(true)
  const cover = armCoverOfCentre(camera, ownDrawnBy(avatar(), camera))
  console.log(`view guard block: after the ${blow.id} the arms cover ${(cover * 100).toFixed(1)} % of the centre`)
  expect(cover).toBeLessThan(MOST)
}, 170000)
