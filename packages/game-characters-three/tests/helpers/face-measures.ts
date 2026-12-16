import * as THREE from 'three'

import type { Mannequin } from '../../src/mannequin'

/**
 * The face of a built mannequin measured as an anthropometrist measures a face, on the drawn skin and at rest, in the head joint's frame (metres): rays from in front on the
 * middle line give the profile, rays from the side give the breadths. Only the skin of the face counts: the head's surface, the nose and the lips (the ears, brows, lids, eyes,
 * the mouth's cavity and the hair are left out, as the calliper leaves them). Landmarks after Farkas, "Anthropometry of the Head and Face" (2nd ed., 1994):
 * - v (vertex): the top of the head; gn (gnathion): the lowest point of the chin on the middle line;
 * - n (nasion): the deepest point of the profile between the forehead and the nose; g (glabella): the most prominent point of the profile above it, before the forehead;
 * - sto (stomion): where the lips meet; li: the lower lip's front; sl (sublabiale): the deepest point of the profile between the lower lip and the chin, behind the rule laid
 *   on both (the profile's front hull);
 * - zy-zy: the greatest breadth of the face in front of the jaw's hinge between the gonion's and the zygion's height; go-go: the greatest breadth below the gonion. The calliper
 *   finds the zygion and the gonion by touch, on the bone; here their heights are the drawing's own (`Face.landmarks`), the breadths are read off the skin.
 * - the nasofrontal angle: at the nasion, between the glabella and the dorsum's point halfway down to the pronasale (AM08's G-N-Nd).
 */
export type FaceMeasured = {
  readonly vertexToGnathion: number
  readonly nasionToGnathion: number
  readonly bizygomatic: number
  readonly bigonial: number
  /** n-gn over zy-zy, times 100 (the morphological facial index). */
  readonly facialIndex: number
  /** How far the glabella stands in front of the nasion (z). */
  readonly glabellaProjection: number
  /** Glabella-nasion-dorsum, degrees. */
  readonly nasofrontal: number
  /** sl-gn. */
  readonly chinHeight: number
  /** n-gn over v-gn: the face's share of the head's height (the rest is the neurocranium above the nasion). */
  readonly faceOfHead: number
  readonly landmarks: { readonly v: number; readonly n: number; readonly g: number; readonly sto: number; readonly sl: number; readonly gn: number }
}

const FACE_PIECES = /^(cranium|nose-bridge|nose-tip|nose-wing|lip-upper|lip-lower)$/
const STEP = 0.0005
/** A turn of the profile counts when it stands out of the last one by this much: under it are the ripples of the drawn spheres' facets. */
const TURN = 0.0005

/** The heights of the face's landmarks the drawing put on the head (the cranium's `userData.landmarks`, head joint's frame). */
export type FaceLandmarks = Readonly<Record<'v' | 'g' | 'n' | 'zy' | 'sn' | 'sto' | 'go' | 'sl' | 'gn', number>>
export const landmarksOf = (mannequin: Mannequin): FaceLandmarks => mannequin.nodes.get('head')!.children.find((child) => child.name === 'cranium')!.userData.landmarks as FaceLandmarks

export const measureFace = (mannequin: Mannequin, hingeZ: number): FaceMeasured => {
  const at = landmarksOf(mannequin)
  const head = mannequin.nodes.get('head')!
  const pieces: THREE.Mesh[] = []
  for (const child of head.children) {
    const mesh = child as THREE.Mesh
    if (!mesh.isMesh || !FACE_PIECES.test(mesh.name)) continue
    const copy = new THREE.Mesh(mesh.geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))
    copy.position.copy(mesh.position)
    copy.quaternion.copy(mesh.quaternion)
    copy.scale.copy(mesh.scale)
    copy.updateMatrixWorld(true)
    pieces.push(copy)
  }
  const ray = new THREE.Raycaster()
  const hit = (origin: THREE.Vector3, direction: THREE.Vector3): THREE.Vector3 | undefined => {
    ray.set(origin, direction)
    return ray.intersectObjects(pieces, false)[0]?.point
  }
  const box = new THREE.Box3()
  for (const piece of pieces) box.expandByObject(piece)
  const ahead = box.max.z + 0.1
  const profile: { y: number; z: number }[] = []
  for (let y = box.max.y; y >= box.min.y; y -= STEP) {
    const p = hit(new THREE.Vector3(0, y, ahead), new THREE.Vector3(0, 0, -1))
    if (p && p.z > hingeZ) profile.push({ y, z: p.z })
  }
  const v = profile[0]!.y
  const gn = profile[profile.length - 1]!.y
  // the nose's tip is the most prominent point of the face. From it the profile turns, up and down, at its landmarks: the extremes of the profile, each standing out of the
  // last by more than `TURN` (the facets of the drawn spheres make ripples under that)
  const tip = profile.reduce((a, b) => (b.z > a.z ? b : a))
  const turns = (from: number, step: 1 | -1): { y: number; z: number }[] => {
    const found: { y: number; z: number }[] = []
    let rising = false
    let best = profile[from]!
    for (let i = from + step; i >= 0 && i < profile.length; i += step) {
      const p = profile[i]!
      if (rising ? p.z > best.z : p.z < best.z) best = p
      else if (Math.abs(p.z - best.z) > TURN) {
        found.push(best)
        rising = !rising
        best = p
      }
    }
    return found
  }
  const at0 = profile.indexOf(tip)
  // going up: the nasion (deepest), the glabella (most prominent); going down: the subnasale, the upper lip, the stomion, the lower lip, the sublabiale, the pogonion
  const [n = tip, g = n] = turns(at0, -1)
  const [, , sto = tip, li = sto] = turns(at0, 1)
  // below the lower lip's front, the profile's front hull (the line a rule laid on the profile touches): the sublabiale is the point farthest behind it, the deepest of
  // the hollow between the lip and the chin as the calliper's rule lies on both (a receding chin has no turn of its own)
  const below = profile.slice(profile.indexOf(li))
  const hull: { y: number; z: number }[] = []
  for (const p of below) {
    // keep the hull bulging forward: drop the last point while it lies behind the line from the one before it to p
    while (hull.length >= 2) {
      const [a, b] = [hull[hull.length - 2]!, hull[hull.length - 1]!]
      if (b.z >= a.z + ((p.z - a.z) * (a.y - b.y)) / (a.y - p.y)) break
      hull.pop()
    }
    hull.push(p)
  }
  const depthBehind = (p: { y: number; z: number }): number => {
    for (let k = 1; k < hull.length; k++) {
      const [a, b] = [hull[k - 1]!, hull[k]!]
      if (p.y <= a.y && p.y >= b.y) return a.z + ((b.z - a.z) * (a.y - p.y)) / Math.max(a.y - b.y, STEP / 10) - p.z
    }
    return 0
  }
  const sl = below.reduce((x, p) => (depthBehind(p) > depthBehind(x) ? p : x), li)
  const prn = tip
  const widest = (lo: number, hi: number): number => {
    let best = 0
    for (let y = lo; y <= hi; y += STEP * 4)
      for (let z = hingeZ; z <= box.max.z; z += STEP * 4) {
        const p = hit(new THREE.Vector3(1, y, z), new THREE.Vector3(-1, 0, 0))
        if (p) best = Math.max(best, p.x)
      }
    return 2 * best
  }
  const bizygomatic = widest(at.go, at.zy)
  const bigonial = widest(gn, at.go)
  const dorsum = profile.reduce((a, b) => (Math.abs(b.y - (n.y + prn.y) / 2) < Math.abs(a.y - (n.y + prn.y) / 2) ? b : a))
  const angle = (p: { y: number; z: number }, q: { y: number; z: number }): number =>
    (Math.acos(((p.y - n.y) * (q.y - n.y) + (p.z - n.z) * (q.z - n.z)) / (Math.hypot(p.y - n.y, p.z - n.z) * Math.hypot(q.y - n.y, q.z - n.z))) * 180) / Math.PI
  const nasionToGnathion = n.y - gn
  for (const piece of pieces) (piece.material as THREE.Material).dispose()
  return {
    vertexToGnathion: v - gn,
    nasionToGnathion,
    bizygomatic,
    bigonial,
    facialIndex: (100 * nasionToGnathion) / bizygomatic,
    glabellaProjection: g.z - n.z,
    nasofrontal: g === n ? 180 : angle(g, dorsum),
    chinHeight: sl.y - gn,
    faceOfHead: nasionToGnathion / (v - gn),
    landmarks: { v, n: n.y, g: g.y, sto: sto.y, sl: sl.y, gn },
  }
}
