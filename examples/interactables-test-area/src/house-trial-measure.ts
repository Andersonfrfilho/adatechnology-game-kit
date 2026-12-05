// What the whole-house trials measure of a piece after a blow: where a blow lands, whether the piece is broken, whether its material could be broken by those blows at all
// and which meshes were drawn again. No runtime import: the room, the three.js and the material rules are lent, so a test of the measure loads nothing of the area.
import type * as ThreeNamespace from 'three'

export type Triple = [number, number, number]

/** The part of the room the measure reads (the real room is lent as it is): the test of the measure needs no area and no package. */
export interface TrialRoom {
  spawned(): ReadonlyArray<{ readonly objectId: string }>
  readonly world: {
    raycast(origin: Triple, direction: Triple, maxDistance?: number): { readonly object: string; readonly point: readonly number[] } | null
    state(id: string): {
      readonly parts: ReadonlyArray<{ readonly id: string; readonly status: string; readonly maxHp: number }>
      readonly joints: ReadonlyArray<{ readonly open: boolean; readonly openedBy?: string }>
      readonly groups: ReadonlyArray<readonly string[]>
    } | null
    serializeObject(id: string): { readonly spec: { readonly parts: readonly { readonly id: string; readonly material: string }[] } } | null
  }
}
type Room = TrialRoom

/** Metres past the aimed point a ray is cast: the surface of a hollow piece is behind or in front of the point its box says. */
const RAY_REACH = 4

export const isLive = (room: Room, objectId: string): boolean => room.spawned().some((so) => so.objectId === objectId)

/**
 * Where the aim ray, from the eye through the target, meets the drawn surface of the piece, and the way it goes: the target of a hollow piece (a mesh centre, a grid point of
 * its box) is air, a blow there lands on nothing. The target itself when the ray reaches nothing of the piece.
 */
export function surfaceHitOf(room: Room, objectId: string, eye: Triple, target: Triple): { point: Triple; direction: Triple } {
  const reach = Math.hypot(target[0] - eye[0], target[1] - eye[1], target[2] - eye[2])
  const direction: Triple = reach > 0 ? [(target[0] - eye[0]) / reach, (target[1] - eye[1]) / reach, (target[2] - eye[2]) / reach] : [0, 0, -1]
  const hit = room.world.raycast(eye, direction, reach + RAY_REACH)
  if (hit?.object !== objectId) return { point: target, direction }
  return { point: [hit.point[0], hit.point[1], hit.point[2]], direction }
}

/**
 * Where the ray from `eye` through `target` first meets what the piece draws (a visible mesh, its triangles): the surface a round meets, null when the ray crosses only the air of the drawing.
 * The kit turns off `raycast` on the meshes it batches (the pointer must not hit the drawing), so each visible mesh is asked through the prototype, on the layers the caster sees.
 */
export function drawnHitOf(THREE: typeof ThreeNamespace, root: ThreeNamespace.Object3D, eye: Triple, target: Triple): Triple | null {
  const direction = new THREE.Vector3(target[0] - eye[0], target[1] - eye[1], target[2] - eye[2]).normalize()
  const caster = new THREE.Raycaster(new THREE.Vector3(...eye), direction)
  const shown = (node: ThreeNamespace.Object3D | null): boolean => node === null || (node.visible && shown(node.parent))
  root.updateMatrixWorld(true)
  const hits: ThreeNamespace.Intersection[] = []
  root.traverse((node) => {
    const mesh = node as ThreeNamespace.Mesh
    if (!mesh.isMesh || !shown(mesh) || !mesh.layers.test(caster.layers)) return
    THREE.Mesh.prototype.raycast.call(mesh, caster, hits)
  })
  const first = hits.sort((one, other) => one.distance - other.distance)[0]
  return first ? [first.point.x, first.point.y, first.point.z] : null
}

/** Triangles taken from each mesh of a piece, evenly along its index: the drawing of a sparse piece (leaves, a lattice) is found by its own faces, not by the box around them. */
const TRIANGLES_PER_MESH = 8
const MAX_DRAWN_TARGETS = 64

/** The middles of drawn triangles of the piece, spread over each visible mesh: points that are on what is drawn. */
export function drawnTargetsOf(THREE: typeof ThreeNamespace, root: ThreeNamespace.Object3D): Triple[] {
  root.updateMatrixWorld(true)
  const found: Triple[] = []
  const corner = new THREE.Vector3()
  root.traverse((node) => {
    const mesh = node as ThreeNamespace.Mesh
    const position = mesh.geometry?.getAttribute('position')
    if (!mesh.isMesh || !mesh.visible || !position) return
    const index = mesh.geometry.getIndex()
    const triangles = Math.floor((index ? index.count : position.count) / 3)
    const stride = Math.max(1, Math.floor(triangles / TRIANGLES_PER_MESH))
    for (let triangle = 0; triangle < triangles && found.length < MAX_DRAWN_TARGETS; triangle += stride) {
      const sum: Triple = [0, 0, 0]
      for (let vertex = 0; vertex < 3; vertex++) {
        corner.fromBufferAttribute(position, index ? index.getX(triangle * 3 + vertex) : triangle * 3 + vertex).applyMatrix4(mesh.matrixWorld)
        sum[0] += corner.x / 3
        sum[1] += corner.y / 3
        sum[2] += corner.z / 3
      }
      found.push(sum)
    }
  })
  return found
}

/** The hand and what it logs, as `pickAndLetGo` reads them. */
export interface HandRoom {
  grab(): boolean
  readonly log: { entries(filter: { channel: 'action'; type: string }): readonly unknown[] }
}

/** Seconds the hand is given to reach a piece and close on it, and the times it is asked to let go. */
const REACH_SECONDS = 3
const LET_GO_TRIES = 3

/**
 * Takes a piece in the hand and lets it go where it is: the hand reaches before it holds, and a grab asked while it reaches is refused, so the let-go waits for the
 * hold the log tells of (`grab`) and is told of too (`drop`). A piece taken and never let go stays in the hand: a round passes through what the hand holds.
 */
export function pickAndLetGo({ room, step }: { room: HandRoom; step: (seconds: number) => void }): boolean {
  const count = (type: string): number => room.log.entries({ channel: 'action', type }).length
  const taken = count('grab')
  const dropped = count('drop')
  if (!room.grab()) return false
  for (let waited = 0; waited < REACH_SECONDS && count('grab') === taken; waited += 0.1) step(0.1)
  if (count('grab') === taken) return true
  for (let tries = 0; tries < LET_GO_TRIES && count('drop') === dropped; tries++) {
    room.grab()
    step(0.3)
  }
  return true
}

/** How a piece is held together: the pieces it is in and the joints open that no tool opened. */
export interface Hold {
  readonly groups: number
  readonly openJoints: number
}

export function holdOf(room: Room, objectId: string): Hold {
  const state = room.world.state(objectId)
  return { groups: state?.groups.length ?? 0, openJoints: (state?.joints ?? []).filter((joint) => joint.open && joint.openedBy !== 'tool').length }
}

/** Broken for real: a part fractured, collapsed, melted or burned (a dent or a scratch, `damaged`, is not a break; spec 026 grupo G). */
const BROKEN_STATUS = new Set(['broken', 'collapsed', 'melted', 'ashes'])

/**
 * Broken: gone from the room, a part lost, or taken apart (a joint opened or a piece split off it): a steel fridge comes apart at its welds with no part marked broken.
 * `intact` is how it was held before the first blow.
 */
export function isBroken(room: Room, objectId: string, intact: Hold): boolean {
  if (!isLive(room, objectId)) return true
  const state = room.world.state(objectId)
  if ((state?.parts ?? []).some((part) => BROKEN_STATUS.has(part.status))) return true
  const hold = holdOf(room, objectId)
  return hold.groups > intact.groups || hold.openJoints > intact.openJoints
}

/** What the material rules say of a blow: the material of an id, and the hit points one blow of an energy takes off a part (`bluntBlowDamage` of game-destruction). */
export interface BlowRules<TPart extends { readonly id: string; readonly material: string }, TMaterial> {
  readonly materialOf: (id: string) => TMaterial | undefined
  readonly damageOf: (part: TPart, material: TMaterial, energy: number) => number
}

/**
 * Whether the material of the piece resists `blows` blows of `energy` joules: no part of it has fewer hit points than those blows take off it. A piece of concrete, stone or
 * thick steel that resists is not a defect when it does not break; one that does not resist and stays whole is. False when the world has nothing to say of the piece.
 */
export function resistsBlows<TPart extends { readonly id: string; readonly material: string }, TMaterial>({ room, objectId, rules, energy, blows }: { room: Room; objectId: string; rules: BlowRules<TPart, TMaterial>; energy: number; blows: number }): boolean {
  const specParts = room.world.serializeObject(objectId)?.spec.parts as readonly TPart[] | undefined
  const stateParts = room.world.state(objectId)?.parts
  if (!specParts || !stateParts || specParts.length === 0) return false
  return specParts.every((part) => {
    const material = rules.materialOf(part.material)
    const maxHp = stateParts.find((state) => state.id === part.id)?.maxHp
    if (!material || maxHp === undefined) return false
    return maxHp > rules.damageOf(part, material, energy) * blows
  })
}

/** A mark laid on a surface (an impact on a damaged part), not a part of the piece: a disc or a ring. */
const isDecal = (node: ThreeNamespace.Object3D): boolean => ['CircleGeometry', 'RingGeometry'].includes((node as ThreeNamespace.Mesh).geometry?.type)

/** The meshes of a piece that are hidden now, decals left out: what the destruction hid after the break. */
export function hiddenMeshes(root: ThreeNamespace.Object3D): Set<ThreeNamespace.Object3D> {
  const hidden = new Set<ThreeNamespace.Object3D>()
  root.traverse((node) => {
    if ((node as { isMesh?: boolean }).isMesh && !node.visible && !isDecal(node)) hidden.add(node)
  })
  return hidden
}

/** How many of the meshes hidden before are drawn again: the glass that comes back (grupo F). A mesh that was never hidden does not count, nor does a decal. */
export const drawnAgain = (hidden: ReadonlySet<ThreeNamespace.Object3D>): number => [...hidden].filter((node) => node.visible).length
