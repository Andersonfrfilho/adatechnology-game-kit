// The joints of an assembled object: touching body pieces fixed with the body's joint, the body kept in one piece, each movable part hung on the nearest body piece.
import type { JointKind } from '@adatechnology/game-contracts'
import type { ObjectSpec, PartDestruction } from '@adatechnology/game-interactables'

import { boxGap, boxVolume } from './geometry'
import type { RecordedPrimitive } from './geometry'
import type { AssembledPiece, BodyPiece, MoverPiece } from './pieces'

/** Gap two body pieces may have and still be fixed to each other, metres. */
const TOUCH = 0.01
/** Most joints one body piece takes from its touching neighbours. */
const DEGREE_MAX = 5
/** The joint between two stretches of one member: the bars of reinforced concrete, the steel itself of a pipe. */
const STRETCH_JOINT: Readonly<{ reinforced: JointKind; plain: JointKind }> = { reinforced: 'rebar', plain: 'weld' }

export interface AssembledJoint {
  a: string
  b: string
  kind: JointKind
  /** `a` hangs from `b` only while `b` stands (`JointSpec.tears`): a fitting on the body it is fixed to. */
  tears?: true
}

/** The joint of two touching body pieces: a fitting is always `a` and hangs from the other (`JointSpec.tears`), never holding it up. */
function bodyJoint(a: BodyPiece, b: BodyPiece, kind: JointKind): AssembledJoint {
  if (a.fitting === b.fitting) return { a: a.id, b: b.id, kind }
  const [hanging, host] = a.fitting ? [a, b] : [b, a]
  return { a: hanging.id, b: host.id, kind, tears: true }
}

interface JointsParams {
  spec: ObjectSpec
  pieces: readonly BodyPiece[]
  movers: readonly MoverPiece[]
  statics: readonly RecordedPrimitive[]
}

/** Union-find over the body pieces. */
function createGroups(ids: readonly string[]): { find: (id: string) => string; join: (a: string, b: string) => void } {
  const parent = new Map(ids.map((id) => [id, id]))
  const find = (id: string): string => {
    const up = parent.get(id) ?? id
    if (up === id) return id
    const root = find(up)
    parent.set(id, root)
    return root
  }
  return { find, join: (a, b) => void parent.set(find(a), find(b)) }
}

export function jointsOf({ spec, pieces, movers, statics }: JointsParams): AssembledJoint[] {
  const body: Partial<Omit<PartDestruction, 'piece'>> = spec.destruction ?? {}
  const cage = body.reinforcement
  const bodyKind = (body.joint ?? 'screw') as JointKind
  const memberOf = (piece: AssembledPiece) => piece.indices.map((i) => statics[i].member).find((member) => member !== undefined)
  const kindOf = (a: AssembledPiece, b: AssembledPiece): JointKind => {
    const member = memberOf(a)
    if (member !== undefined && member === memberOf(b)) return cage ? STRETCH_JOINT.reinforced : STRETCH_JOINT.plain
    if (a.material.includes('glass') || b.material.includes('glass')) return 'clip'
    // a cushion lies on its frame, tied at most: foam joined to anything else holds by a tie
    if ((a.material === 'foam') !== (b.material === 'foam')) return 'tie'
    // in a reinforced body the bars hold only the concrete together: what is fixed to it (a meter box, a cross arm) is bolted on
    // in masonry on mortar, what is not masonry (a wooden post, a steel grate) is pegged or bolted to it, never mortared
    const foreign = a.material !== body.material || b.material !== body.material
    return (cage || bodyKind === 'mortar') && foreign ? 'bolt' : bodyKind
  }
  const joints: AssembledJoint[] = []
  const degree = new Map<string, number>()
  const groups = createGroups(pieces.map((p) => p.id))
  const edges: { a: BodyPiece; b: BodyPiece; gap: number }[] = []
  for (let i = 0; i < pieces.length; i++)
    for (let j = i + 1; j < pieces.length; j++) {
      const gap = boxGap(pieces[i].box, pieces[j].box)
      if (gap <= TOUCH) edges.push({ a: pieces[i], b: pieces[j], gap })
    }
  edges.sort((x, y) => x.gap - y.gap || Math.min(boxVolume(y.a.box), boxVolume(y.b.box)) - Math.min(boxVolume(x.a.box), boxVolume(x.b.box)))
  for (const e of edges) {
    if ((degree.get(e.a.id) ?? 0) >= DEGREE_MAX || (degree.get(e.b.id) ?? 0) >= DEGREE_MAX) continue
    degree.set(e.a.id, (degree.get(e.a.id) ?? 0) + 1)
    degree.set(e.b.id, (degree.get(e.b.id) ?? 0) + 1)
    groups.join(e.a.id, e.b.id)
    joints.push(bodyJoint(e.a, e.b, kindOf(e.a, e.b)))
  }
  joints.push(...bridgesOf(pieces, groups, kindOf))
  for (const m of movers) {
    const host = hostOf(pieces, m)
    if (host) joints.push({ a: m.id, b: host.id, kind: (m.tag.joint ?? 'hinge') as JointKind })
  }
  return joints
}

/** Keeps the body in one piece: links separate groups through their closest pair, until one is left. */
function bridgesOf(pieces: readonly BodyPiece[], groups: ReturnType<typeof createGroups>, kindOf: (a: BodyPiece, b: BodyPiece) => JointKind): AssembledJoint[] {
  const bridges: AssembledJoint[] = []
  while (new Set(pieces.map((p) => groups.find(p.id))).size > 1) {
    let best: { a: BodyPiece; b: BodyPiece; gap: number } | undefined
    for (const a of pieces)
      for (const b of pieces) {
        if (groups.find(a.id) === groups.find(b.id)) continue
        const gap = boxGap(a.box, b.box)
        if (!best || gap < best.gap) best = { a, b, gap }
      }
    if (!best) break
    groups.join(best.a.id, best.b.id)
    bridges.push(bodyJoint(best.a, best.b, kindOf(best.a, best.b)))
  }
  return bridges
}

/** The body piece a movable part hangs on: the nearest, the biggest at the same gap. */
function hostOf(pieces: readonly BodyPiece[], mover: MoverPiece): BodyPiece | undefined {
  let best = pieces[0]
  let bestScore = Infinity
  for (const h of pieces) {
    const score = boxGap(mover.box, h.box) * 1000 - Math.log(boxVolume(h.box))
    if (score < bestScore) {
      bestScore = score
      best = h
    }
  }
  return best
}
