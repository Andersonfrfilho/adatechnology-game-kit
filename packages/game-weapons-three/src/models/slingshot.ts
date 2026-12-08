import { buildString } from './bow'
import type { ModelKit } from './kit'
import type { BuiltModel, ModelParts } from './types'

// Metres in the model's frame, as the bows': x along the shot (the ball flies to +x), y up, z to the right. The handle is at the origin, the fork stands over it and the bands run back to the pouch.

/** The fork: how high its tips are over the handle's top, how far each is from the middle, and the thickness of an arm. */
const FORK_RISE = 0.065
const FORK_SPAN = 0.058
const ARM_THICKNESS = 0.025
const ARM_WIDTH = 0.016
const HANDLE_RADIUS = 0.012
const HANDLE_LENGTH = 0.07
/** The steel ball of the load (9.5 mm). */
const BALL_RADIUS = 0.00475
/** Where the pouch rests with the bands slack (behind the fork tips), and how far the hand pulls it. */
const REST = 0.14
const DRAW = 0.28
const BAND_THICKNESS = 0.006
const POUCH = { across: 0.026, height: 0.032, thickness: 0.003 } as const

/** A slingshot: a Y frame with a latex band from each tip to a leather pouch holding a steel ball; the shooting hand pinches the pouch and draws it back, the other holds the handle. */
export function buildSlingshot(kit: ModelKit): BuiltModel {
  const { M, box, cylinderY, sphere } = kit
  const group = kit.group()
  const parts: ModelParts = { family: 'bow', kick: 0.1, glow: [], drawn: 'aim' }
  const forkBase = HANDLE_LENGTH / 2 - 0.005
  parts.bowGrip = [cylinderY(group, HANDLE_RADIUS, HANDLE_LENGTH, M.beech, 0, 0, 0, 12), sphere(group, HANDLE_RADIUS * 1.15, M.beech, 0, -HANDLE_LENGTH / 2, 0, 1)]
  box(group, ARM_THICKNESS, 0.02, ARM_WIDTH, M.beech, 0, forkBase + 0.006, 0)
  const armLength = Math.hypot(FORK_RISE, FORK_SPAN)
  const tilt = Math.atan2(FORK_SPAN, FORK_RISE)
  for (const sign of [1, -1] as const) {
    box(group, ARM_THICKNESS, armLength, ARM_WIDTH, M.beech, 0, forkBase + FORK_RISE / 2, (sign * FORK_SPAN) / 2, 0, 0, sign * tilt)
    box(group, ARM_THICKNESS * 0.7, 0.012, ARM_WIDTH * 1.2, M.rubber, 0, forkBase + FORK_RISE - 0.002, sign * (FORK_SPAN - 0.002), 0, 0, sign * tilt)
  }
  // the bands are tied on the tips and reach back to the pouch at the same height
  const tipY = forkBase + FORK_RISE
  const tips: [readonly [number, number, number], readonly [number, number, number]] = [[0, tipY, FORK_SPAN], [0, tipY, -FORK_SPAN]]
  const string = kit.pivot(group, -REST, tipY, 0)
  const setBands = buildString(kit, group, tips, [-REST, tipY, 0], { thickness: BAND_THICKNESS, material: M.tan })
  const pouch = kit.pivot(string, 0, 0, 0)
  box(pouch, POUCH.thickness, POUCH.height, POUCH.across, M.woodL, 0, 0, 0)
  const ball = kit.pivot(string, 0, 0, 0)
  sphere(ball, BALL_RADIUS, M.steelL, BALL_RADIUS + POUCH.thickness / 2, 0, 0, 1)
  const nock = new kit.THREE.Vector3()
  parts.string = string
  parts.arrow = ball
  parts.holdRight = kit.mark(string, 0, 0, 0)
  parts.holdLeft = kit.mark(group, 0, 0, 0)
  parts.muzzle = kit.mark(string, BALL_RADIUS * 2 + POUCH.thickness, 0, 0)
  parts.draw = (amount: number): void => {
    string.position.x = -REST - DRAW * amount
    setBands(nock.set(string.position.x, string.position.y, 0))
  }
  return { group, parts }
}
