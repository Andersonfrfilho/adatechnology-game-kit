/**
 * What the body wears: a garment is drawn on the part of the body it covers (torso, arms, legs, feet, head, eyes, hands, back), fitted to that part's own measure read at rest,
 * and it rides the bone, so it follows every pose and both views (the head's, the hands' and the arms' own hiding takes it with them). Shared by every body made by
 * `createPlayerAvatar`: a host only says which garment (`Garment`) goes on and which comes off.
 */
import type * as THREE_NS from 'three'

import type { RichRig } from '../rich/animator'

export type OutfitSlot = 'torso' | 'arms' | 'legs' | 'feet' | 'head' | 'eyes' | 'hands' | 'back'

export type Garment = { readonly id: string; readonly slots: readonly OutfitSlot[]; readonly color: number }

/** A piece of a garment drawn on the body: the slot it covers and its mesh. */
export type OutfitPart = { readonly slot: OutfitSlot; readonly mesh: THREE_NS.Mesh }

export type Outfit = {
  /** Puts the garment on; whatever is worn on the same slots comes off first. */
  wear(garment: Garment): void
  /** Takes the garment off; false when it is not worn. */
  takeOff(id: string): boolean
  /** The ids of what is worn, in the order put on. */
  readonly worn: readonly string[]
  /** The pieces drawn for a worn garment (for tests and hosts that measure them). */
  partsOf(id: string): readonly OutfitPart[]
  /** The colour a worn garment gives to the slot, or undefined when nothing covers it (the first-person arms take it). */
  colorOf(slot: OutfitSlot): number | undefined
}

/** How far outside the skin a garment stands (m), so it never shares a plane with it. */
const CLEARANCE = 0.012

/** How much wider a worn garment is than the body part it covers. */
const SHELL_GROWTH = 1.1

type Build = { readonly part: OutfitPart; readonly parent: THREE_NS.Object3D }

/** What hides a part from the eye in first person: a garment on that part is hidden with it. */
export type OutfitHiders = { readonly head: (object: THREE_NS.Object3D) => void; readonly arms: (object: THREE_NS.Object3D) => void }

export const createOutfit = (THREE: typeof THREE_NS, rig: RichRig, root: THREE_NS.Object3D, hiders?: OutfitHiders): Outfit => {
  const node = (value: unknown): THREE_NS.Object3D => value as THREE_NS.Object3D
  const meshesOf = (parent: THREE_NS.Object3D): THREE_NS.Mesh[] => parent.children.filter((child) => (child as THREE_NS.Mesh).isMesh) as THREE_NS.Mesh[]
  const isShoe = (mesh: THREE_NS.Mesh): boolean => mesh.scale.z > 1.5
  root.updateWorldMatrix(true, true)

  /** The box of some meshes, in the local space of `space`, read now (at rest). */
  const boxIn = (space: THREE_NS.Object3D, meshes: readonly THREE_NS.Mesh[]): THREE_NS.Box3 => {
    const box = new THREE.Box3()
    const toSpace = space.matrixWorld.clone().invert()
    for (const mesh of meshes) {
      mesh.geometry.computeBoundingBox()
      const geometryBox = mesh.geometry.boundingBox
      if (geometryBox) box.union(geometryBox.clone().applyMatrix4(toSpace.clone().multiply(mesh.matrixWorld)))
    }
    return box
  }
  const skipping = [...rig.arms.map((arm) => node(arm.g)), node(rig.headG)]
  const torsoMeshes: THREE_NS.Mesh[] = []
  node(rig.upper).traverse((object) => {
    if ((object as THREE_NS.Mesh).isMesh) {
      let owner: THREE_NS.Object3D | null = object
      while (owner && owner !== node(rig.upper)) {
        if (skipping.includes(owner)) return
        owner = owner.parent
      }
      torsoMeshes.push(object as THREE_NS.Mesh)
    }
  })
  const headMeshes = meshesOf(node(rig.headG).children[0] ?? node(rig.headG))
  const torsoBox = boxIn(node(rig.upper), torsoMeshes)
  torsoBox.max.y = Math.min(torsoBox.max.y, boxIn(node(rig.upper), headMeshes).min.y + 0.03)
  const measure = {
    torso: torsoBox,
    head: boxIn(node(rig.headG).children[0] ?? node(rig.headG), headMeshes),
  }
  const handGroups = rig.arms.map((arm) => node(arm.el).children.find((child) => child.name.startsWith('hand_group')) as THREE_NS.Object3D | undefined)
  const handBoxes = handGroups.map((group) => (group ? new THREE.Box3().setFromObject(group).applyMatrix4(group.matrixWorld.clone().invert()) : null))

  const materialOf = (color: number): THREE_NS.MeshLambertMaterial => new THREE.MeshLambertMaterial({ color })
  const centre = (box: THREE_NS.Box3): THREE_NS.Vector3 => box.getCenter(new THREE.Vector3())
  const size = (box: THREE_NS.Box3): THREE_NS.Vector3 => box.getSize(new THREE.Vector3())

  const ellipsoid = (box: THREE_NS.Box3, material: THREE_NS.Material): THREE_NS.Mesh => {
    const dimensions = size(box)
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), material)
    mesh.position.copy(centre(box))
    mesh.scale.set(dimensions.x / 2 + CLEARANCE, dimensions.y / 2 + CLEARANCE, dimensions.z / 2 + CLEARANCE)
    return mesh
  }

  const hidden = new Map<string, THREE_NS.Mesh[]>()
  const builds = new Map<string, Build[]>()
  const garments = new Map<string, Garment>()
  const order: string[] = []

  const add = (id: string, slot: OutfitSlot, parent: THREE_NS.Object3D, mesh: THREE_NS.Mesh): void => {
    mesh.castShadow = true
    mesh.name = `outfit_${id}_${slot}`
    parent.add(mesh)
    if (slot === 'arms' || slot === 'hands') hiders?.arms(mesh)
    if (slot === 'head' || slot === 'eyes') hiders?.head(mesh)
    const list = builds.get(id) ?? []
    list.push({ part: { slot, mesh }, parent })
    builds.set(id, list)
  }

  /** A copy of a body mesh a little wider than it, so the garment has the exact shape of the part it covers (no length change, so the ends stay put). */
  const addShell = (id: string, slot: OutfitSlot, source: THREE_NS.Mesh, material: THREE_NS.Material): void => {
    if (!source.parent || source.scale.lengthSq() === 0) return
    const shell = new THREE.Mesh(source.geometry, material)
    shell.position.copy(source.position)
    shell.quaternion.copy(source.quaternion)
    shell.scale.set(source.scale.x * SHELL_GROWTH, source.scale.y, source.scale.z * SHELL_GROWTH)
    add(id, slot, source.parent, shell)
  }

  const dress = (garment: Garment): void => {
    const { id, color } = garment
    const material = materialOf(color)
    const wears = (slot: OutfitSlot): boolean => garment.slots.includes(slot)
    if (wears('torso')) for (const mesh of torsoMeshes) addShell(id, 'torso', mesh, material)
    if (wears('arms')) {
      for (const arm of rig.arms) for (const holder of [node(arm.g), node(arm.el)]) for (const mesh of meshesOf(holder)) addShell(id, 'arms', mesh, material)
    }
    if (wears('legs')) {
      for (const leg of rig.legs) for (const mesh of [...meshesOf(node(leg.g)), ...meshesOf(node(leg.kn)).filter((part) => !isShoe(part))]) addShell(id, 'legs', mesh, material)
    }
    if (wears('feet')) {
      const covered: THREE_NS.Mesh[] = []
      for (const leg of rig.legs) {
        const shoe = meshesOf(node(leg.kn)).find(isShoe)
        if (!shoe) continue
        const worn = new THREE.Mesh(shoe.geometry, material)
        worn.position.copy(shoe.position)
        worn.quaternion.copy(shoe.quaternion)
        worn.scale.copy(shoe.scale).multiplyScalar(1.14)
        shoe.visible = false
        covered.push(shoe)
        add(id, 'feet', node(leg.kn), worn)
      }
      hidden.set(id, covered)
    }
    if (wears('head')) {
      const head = measure.head
      const dimensions = size(head)
      const radius = dimensions.x / 2 + CLEARANCE
      const dome = new THREE.Mesh(new THREE.SphereGeometry(radius, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), material)
      dome.scale.set(1, 0.8, (dimensions.z * 0.5) / radius)
      dome.position.set(centre(head).x, head.max.y - radius * 0.8 + 0.01, centre(head).z - dimensions.z * 0.04)
      const brim = new THREE.Mesh(new THREE.BoxGeometry(radius * 1.4, 0.012, radius * 0.6), material)
      brim.position.set(centre(head).x, head.max.y - radius * 0.62, centre(head).z + dimensions.z * 0.42)
      const owner = node(rig.headG).children[0] ?? node(rig.headG)
      add(id, 'head', owner, dome)
      add(id, 'head', owner, brim)
    }
    if (wears('eyes')) {
      const owner = node(rig.headG).children[0] ?? node(rig.headG)
      const eye = owner.children.find((child) => child.name === 'eye')
      const at = eye ? eye.position : centre(measure.head)
      const frame = materialOf(color)
      for (const side of [-1, 1]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.005, 6, 14), frame)
        ring.position.set(at.x + side * 0.05, at.y, at.z + 0.02)
        add(id, 'eyes', owner, ring)
      }
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.006, 0.006), frame)
      bridge.position.set(at.x, at.y + 0.008, at.z + 0.02)
      add(id, 'eyes', owner, bridge)
    }
    if (wears('hands')) {
      handGroups.forEach((group, index) => {
        const box = handBoxes[index]
        if (group && box) add(id, 'hands', group, ellipsoid(box, material))
      })
    }
    if (wears('back')) {
      const torso = measure.torso
      const bag = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.42, 0.15), material)
      bag.position.set(centre(torso).x, torso.max.y - 0.3, torso.min.z - 0.075 - CLEARANCE)
      add(id, 'back', node(rig.upper), bag)
    }
  }

  const takeOff = (id: string): boolean => {
    if (!garments.has(id)) return false
    for (const { part, parent } of builds.get(id) ?? []) {
      parent.remove(part.mesh)
      ;(part.mesh.material as THREE_NS.Material).dispose()
    }
    for (const shoe of hidden.get(id) ?? []) shoe.visible = true
    builds.delete(id)
    hidden.delete(id)
    garments.delete(id)
    order.splice(order.indexOf(id), 1)
    return true
  }

  return {
    wear(garment) {
      for (const other of [...order]) {
        if (garments.get(other)!.slots.some((slot) => garment.slots.includes(slot))) takeOff(other)
      }
      takeOff(garment.id)
      garments.set(garment.id, garment)
      order.push(garment.id)
      dress(garment)
    },
    takeOff,
    get worn() {
      return [...order]
    },
    partsOf: (id) => (builds.get(id) ?? []).map((build) => build.part),
    colorOf(slot) {
      for (const id of [...order].reverse()) if (garments.get(id)!.slots.includes(slot)) return garments.get(id)!.color
      return undefined
    },
  }
}
