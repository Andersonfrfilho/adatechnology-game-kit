import type * as THREE_NS from 'three'
import type { MountKind } from '@adatechnology/game-weapons'

import type { FramedModel, MountFrame } from './mount-frames'

/** How far a piece stands off what it is on, so no two faces share a plane, and how far behind the front of the rail or the rear sight it begins, metres. */
const GAP = { rail: 0.0004, guard: 0.004, sight: 0.003, slide: 0.002, top: 0.0003 } as const
/** The step the underside of the gun is read at, how much lower than the dust cover the trigger guard is at least, metres, and how many reads in a row make a dust cover (the tip of a recoil rod ahead of the frame is one or two). */
const READ = { step: 0.002, guard: 0.008, run: 6 } as const
const FAR = 0.5
/** Room an optic needs along a slide, metres: a slide with less behind the port (or a gun whose barrel is not under it) takes it on the barrel. */
const OPTIC = 0.046

/**
 * Where a handgun's own accessories go, measured on the gun as it is drawn, in the frame of its root: `muzzle` the front of the slide or of the barrel, whichever is ahead; `rail_bottom` the
 * underside of the dust cover from the trigger guard forward; `rail_top` the top of the slide ahead of the rear sight, or of the barrel of a gun whose barrel stands in the open. `position` is the rear end of what goes
 * there, on the middle plane; undefined where the gun has no such place.
 */
export const handgunPlace = (THREE: typeof THREE_NS, model: FramedModel, mount: MountKind): (MountFrame & { readonly on: 'root' | 'slide' }) | undefined => {
  const { root, parts } = model
  const { slide, trigger, muzzle } = parts
  if (!slide || !trigger) return undefined
  root.updateWorldMatrix(true, true)
  const inverse = root.matrixWorld.clone().invert()
  const boxOf = (part: THREE_NS.Object3D): THREE_NS.Box3 => {
    const out = new THREE.Box3(), one = new THREE.Box3()
    part.traverseVisible((object) => {
      const mesh = object as THREE_NS.Mesh
      if (!mesh.isMesh) return
      mesh.geometry.computeBoundingBox()
      out.union(one.copy(mesh.geometry.boundingBox!).applyMatrix4(inverse.clone().multiply(mesh.matrixWorld)))
    })
    return out
  }
  const under = (object: THREE_NS.Object3D | null, part: THREE_NS.Object3D): boolean => {
    for (let at = object; at; at = at.parent) if (at === part) return true
    return false
  }
  const ray = new THREE.Raycaster()
  const turn = root.getWorldQuaternion(new THREE.Quaternion())
  const met = (x: number, from: 1 | -1): { readonly y: number; readonly onSlide: boolean } | null => {
    ray.set(root.localToWorld(new THREE.Vector3(x, from * FAR, 0)), new THREE.Vector3(0, -from, 0).applyQuaternion(turn))
    const hit = ray.intersectObject(root, true).find(({ object }) => object.visible)
    return hit ? { y: hit.point.clone().applyMatrix4(inverse).y, onSlide: under(hit.object, slide) } : null
  }
  const slideBox = boxOf(slide)
  const frame = (on: 'root' | 'slide', x: number, y: number): MountFrame & { readonly on: 'root' | 'slide' } => ({ mount, on, position: [x, y, 0], barrelRadius: 0, receiverWidth: slideBox.max.z - slideBox.min.z, receiverHeight: slideBox.max.y - slideBox.min.y, hasRail: true, side: 0 })
  const bore = muzzle ? muzzle.getWorldPosition(new THREE.Vector3()).applyMatrix4(inverse) : null
  if (mount === 'muzzle') return bore ? frame('root', Math.max(slideBox.max.x, bore.x) + GAP.slide, bore.y) : undefined
  if (mount === 'rail_bottom') {
    // forward from the trigger until the guard is behind; on until the frame ends
    const reads: [number, number][] = []
    for (let x = boxOf(trigger).max.x; x < slideBox.max.x; x += READ.step) {
      const read = met(x, -1)
      if (!read || read.onSlide) break
      reads.push([x, read.y])
    }
    const heights = reads.map(([, y]) => y)
    const top = Math.max(...heights.slice(0, 1 - READ.run).map((_, i) => Math.min(...heights.slice(i, i + READ.run))))
    // the grooves of the rail stand lower than its floor: the piece lies on the lowest of them
    const cover = reads.filter(([, y]) => Math.abs(y - top) < READ.guard)
    const from = (cover[0]?.[0] ?? Infinity) + GAP.guard
    const low = Math.min(...cover.filter(([x]) => x >= from).map(([, y]) => y))
    return low === Infinity ? undefined : frame('root', from, low - GAP.rail)
  }
  if (mount !== 'rail_top') return undefined
  const sights = (parts.sights ?? []).map(boxOf).sort((a, b) => a.min.x - b.min.x)
  const rear = sights[0]
  // a barrel in the open ahead of a short slide (a gas-operated gun) carries the optic: the slide runs without it
  const open = bore !== null && bore.x - slideBox.max.x > OPTIC
  const start = open ? slideBox.max.x + GAP.slide : (rear ? rear.max.x : slideBox.min.x) + GAP.sight
  let top = -Infinity
  for (let x = start; x <= start + OPTIC; x += READ.step) top = Math.max(top, met(x, 1)?.y ?? -Infinity)
  return top === -Infinity ? undefined : frame(open ? 'root' : 'slide', start, top + GAP.top)
}
