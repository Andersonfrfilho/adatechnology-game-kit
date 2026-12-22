import { skeleton as pure } from '@adatechnology/game-characters'
import type { HoldFrame } from '@adatechnology/game-contracts'


import type { HeldTool } from './held-tool'
import type { Mannequin } from './mannequin'

/**
 * A tool in the hands of a mannequin (PR 4 of the animation plan): the tool is placed from the body's shoulders through its blow (`HeldTool.place`, the placement the game gives a tool
 * on a body), the arm of each hand that holds it reaches for its grip by the skeleton's own inverse kinematics (`pure.createArmIk`: every range of the joints binds, a grip out of
 * reach is reported, never cut quietly), the fingers close on the haft (`pure.closureOf`: they wrap it and never go through it), and the model hangs on the wrist of the working
 * hand by the grip's own frame, so it goes wherever the hand goes. Nothing is made after the rig is: `apply` is the frame.
 */
export type HeldRig = {
  readonly tool: HeldTool
  /** How near each arm came to its grip in the last `apply` (metres, radians); a hand the tool does not ask for keeps zeros. */
  readonly reach: { readonly R: pure.ArmReach; readonly L: pure.ArmReach }
  /** How closed the support fist is on its handle in the last `apply` (0 open: the arm fell short of it, 1 closed on it); 0 for a tool held in one hand. */
  readonly closed: () => number
  /**
   * Poses the arms and the fingers of `pose` on the tool for the share (0..1) of its blow and poses `posed` again. `pose` and `posed` are the body's after its clip, standing
   * (`pure.poseSkeleton` with the floor): the pose's root height is replaced by the one the body stood at, so the arms reach in the world the feet are in.
   */
  apply(pose: Float64Array, posed: pure.PosedSkeleton, motion: object | null, share: number): void
  dispose(): void
}

/** `v` turned by the unit quaternion (x, y, z, w) into `out`. */
const rotate = (x: number, y: number, z: number, w: number, vx: number, vy: number, vz: number, out: Float64Array): void => {
  const tx = 2 * (y * vz - z * vy)
  const ty = 2 * (z * vx - x * vz)
  const tz = 2 * (x * vy - y * vx)
  out[0] = vx + w * tx + y * tz - z * ty
  out[1] = vy + w * ty + z * tx - x * tz
  out[2] = vz + w * tz + x * ty - y * tx
}

/** How far (metres) the support hand may be from its grip and still close on it, and how far it is when it has let go. */
const HOLDS = 0.01
const LETS_GO = 0.04
/** How far (radians) the hand's turn may be from the grip's and still close. */
const HOLDS_TURN = 0.08

/** The way a body faces in its own frame (`pure` bodies look to +z): the frames of a tool look down -z, so they are turned half round about y. */
const FACING: readonly [number, number, number, number] = [0, 1, 0, 0]
const SIDES = ['R', 'L'] as const

export const createHeldRig = (skeleton: pure.Skeleton, mannequin: Mannequin, tool: HeldTool): HeldRig => {
  const workingSide = tool.side
  const supportSide = workingSide === 'R' ? 'L' : 'R'
  const ik = { R: pure.createArmIk(skeleton, 'R'), L: pure.createArmIk(skeleton, 'L') }
  const palm = { R: pure.palmOfWrist(skeleton, 'R'), L: pure.palmOfWrist(skeleton, 'L') }
  const shoulder = { R: skeleton.index.get('shoulderR')!, L: skeleton.index.get('shoulderL')! }
  const girdle = { R: skeleton.parent[shoulder.R]!, L: skeleton.parent[shoulder.L]! }
  // the pocket the grips are measured in (`HoldFrame.position`) is at the acromion, over the glenohumeral centre the arm reaches from (`HoldFrame.joint`): carried by the girdle
  const pocketAbove = skeleton.measures.shoulderHeight - skeleton.measures.shoulderJointHeight
  const closures = { working: pure.closureOf(skeleton, workingSide, tool.hafts.working), support: tool.hafts.support ? pure.closureOf(skeleton, supportSide, tool.hafts.support) : null }
  const armLength = (side: 'R' | 'L'): number => skeleton.measures.upperArm + skeleton.measures.forearm + palm[side]
  const frames: { R: HoldFrame & { position: [number, number, number] }; L: HoldFrame & { position: [number, number, number] } } = {
    R: { position: [0, 0, 0], quaternion: [FACING[0], FACING[1], FACING[2], FACING[3]], reach: armLength('R'), joint: [0, 0, 0] },
    L: { position: [0, 0, 0], quaternion: [FACING[0], FACING[1], FACING[2], FACING[3]], reach: armLength('L'), joint: [0, 0, 0] },
  }
  const reach = { R: { positionError: 0, angleError: 0, iterations: 0 }, L: { positionError: 0, angleError: 0, iterations: 0 } }
  const wristPosition = new Float64Array(3)
  const wristQuaternion = new Float64Array(4)
  const gripAt: [number, number, number] = [0, 0, 0]
  const gripTurn: [number, number, number, number] = [0, 0, 0, 1]
  const inModel = new Float64Array(3)
  const inModelTurn = new Float64Array(4)
  let closed = 0
  const carried = new Float64Array(3)
  const supportAt: [number, number, number] = [0, 0, 0]
  const supportTurn: [number, number, number, number] = [0, 0, 0, 1]
  /** Solves the arm of `side` for the wrist in `wristPosition`/`wristQuaternion`. */
  const reachOf = (side: 'R' | 'L', pose: Float64Array): void => {
    const solved = ik[side].solve(pose, wristPosition, wristQuaternion, pure.HAND_FRAME[side].z)
    reach[side].positionError = solved.positionError
    reach[side].angleError = solved.angleError
    reach[side].iterations = solved.iterations
  }
  const wrist = mannequin.nodes.get(`wrist${workingSide}`)!
  // a tool placed on the body stands in the body's frame (the mannequin's root); any other hangs on the working wrist
  const holder = tool.placed ? mannequin.root : wrist
  holder.add(tool.model)

  /** The model on the working wrist: the frame of the grip (the hand's) in the model, inverted. */
  const hang = (): void => {
    if (tool.placed) {
      tool.model.position.copy(tool.placed.offset)
      tool.model.quaternion.copy(tool.placed.quaternion)
      return
    }
    const grip = tool.workingNow
    gripAt[0] = grip.offset.x
    gripAt[1] = grip.offset.y
    gripAt[2] = grip.offset.z
    gripTurn[0] = grip.quaternion.x
    gripTurn[1] = grip.quaternion.y
    gripTurn[2] = grip.quaternion.z
    gripTurn[3] = grip.quaternion.w
    // the wrist joint in the model's frame, then the model in the wrist's
    pure.wristOfHand(palm[workingSide], workingSide, gripAt, gripTurn, inModel, inModelTurn)
    const qx = -inModelTurn[0]!, qy = -inModelTurn[1]!, qz = -inModelTurn[2]!, qw = inModelTurn[3]!
    const px = inModel[0]!, py = inModel[1]!, pz = inModel[2]!
    // -rotate(conj(q), p)
    const tx = 2 * (qy * pz - qz * py)
    const ty = 2 * (qz * px - qx * pz)
    const tz = 2 * (qx * py - qy * px)
    tool.model.position.set(-(px + qw * tx + qy * tz - qz * ty), -(py + qw * ty + qz * tx - qx * tz), -(pz + qw * tz + qx * ty - qy * tx))
    tool.model.quaternion.set(qx, qy, qz, qw)
  }

  return {
    tool,
    reach,
    closed: () => closed,
    apply(pose, posed, motion, share) {
      // the arms reach in the world the feet stand in: the root height the standing pose used
      pose[1] = posed.angles[1]!
      for (const side of SIDES) {
        const at = shoulder[side] * 3
        const frame = frames[side]
        const joint = frame.joint!
        joint[0] = posed.position[at]!
        joint[1] = posed.position[at + 1]!
        joint[2] = posed.position[at + 2]!
        // the girdle's up (its turn of the reference y) times the acromion's height over the joint
        const q = girdle[side] * 4
        const qx = posed.orientation[q]!
        const qy = posed.orientation[q + 1]!
        const qz = posed.orientation[q + 2]!
        const qw = posed.orientation[q + 3]!
        frame.position[0] = joint[0] + pocketAbove * 2 * (qx * qy - qw * qz)
        frame.position[1] = joint[1] + pocketAbove * (1 - 2 * (qx * qx + qz * qz))
        frame.position[2] = joint[2] + pocketAbove * 2 * (qy * qz + qw * qx)
      }
      const targets = tool.place(frames[workingSide], tool.hands === 2 ? frames[supportSide] : null, motion, share)
      const worked = targets[workingSide]
      if (worked) {
        pure.wristOfHand(palm[workingSide], workingSide, worked.position, worked.quaternion, wristPosition, wristQuaternion)
        reachOf(workingSide, pose)
      }
      // the tool is carried by the working hand, so the support hand closes on the tool where it really is (the working arm may fall short of its target), not where it was meant to be
      const support = tool.hands === 2 ? tool.support : null
      const supportTarget = targets[supportSide]
      if (tool.placed && support && supportTarget) {
        // the tool is where it was placed: the support hand goes to its grip there
        pure.wristOfHand(palm[supportSide], supportSide, supportTarget.position, supportTarget.quaternion, wristPosition, wristQuaternion)
        reachOf(supportSide, pose)
      } else if (support && supportTarget) {
        pure.poseSkeleton(skeleton, pose, posed, false)
        hang()
        const wristAt = skeleton.index.get(`wrist${workingSide}`)! * 3
        const o = posed.orientation
        const q = wristAt / 3 * 4
        // world frame of the model: the working wrist's, then the model's own on it
        const lx = tool.model.position.x, ly = tool.model.position.y, lz = tool.model.position.z
        const wx = o[q]!, wy = o[q + 1]!, wz = o[q + 2]!, ww = o[q + 3]!
        const mx = wx * tool.model.quaternion.w + ww * tool.model.quaternion.x + wy * tool.model.quaternion.z - wz * tool.model.quaternion.y
        const my = wy * tool.model.quaternion.w + ww * tool.model.quaternion.y + wz * tool.model.quaternion.x - wx * tool.model.quaternion.z
        const mz = wz * tool.model.quaternion.w + ww * tool.model.quaternion.z + wx * tool.model.quaternion.y - wy * tool.model.quaternion.x
        const mw = ww * tool.model.quaternion.w - wx * tool.model.quaternion.x - wy * tool.model.quaternion.y - wz * tool.model.quaternion.z
        rotate(wx, wy, wz, ww, lx, ly, lz, carried)
        const px = posed.position[wristAt]! + carried[0]!, py = posed.position[wristAt + 1]! + carried[1]!, pz = posed.position[wristAt + 2]!+ carried[2]!
        rotate(mx, my, mz, mw, support.offset.x, support.offset.y, support.offset.z, carried)
        supportAt[0] = px + carried[0]!
        supportAt[1] = py + carried[1]!
        supportAt[2] = pz + carried[2]!
        const a = support.quaternion
        supportTurn[0] = mw * a.x + mx * a.w + my * a.z - mz * a.y
        supportTurn[1] = mw * a.y + my * a.w + mz * a.x - mx * a.z
        supportTurn[2] = mw * a.z + mz * a.w + mx * a.y - my * a.x
        supportTurn[3] = mw * a.w - mx * a.x - my * a.y - mz * a.z
        pure.wristOfHand(palm[supportSide], supportSide, supportAt, supportTurn, wristPosition, wristQuaternion)
        reachOf(supportSide, pose)
      }
      pure.applyClosure(closures.working, pose)
      // the support fist closes while its arm holds the tool (within `HOLDS` of the grip, the haft within `HOLDS_TURN` of the hand's axis) and opens as the arm falls short (past `LETS_GO`): a hand never closes on the air
      if (closures.support) {
        const arm = reach[supportSide]
        closed = arm.angleError < HOLDS_TURN ? Math.min(1, Math.max(0, (LETS_GO - arm.positionError) / (LETS_GO - HOLDS))) : 0
        pure.applyClosure(closures.support, pose, closed)
      }
      pure.poseSkeleton(skeleton, pose, posed, false)
      hang()
    },
    dispose() {
      holder.remove(tool.model)
      tool.dispose()
    },
  }
}

