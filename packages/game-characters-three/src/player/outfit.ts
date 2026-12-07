/**
 * What the body wears: a garment is drawn on the part of the body it covers (torso, arms, legs, feet, head, eyes, hands, back), fitted to that part's own measure read at rest,
 * and it rides the bone, so it follows every pose and both views (the head's, the hands' and the arms' own hiding takes it with them). Shared by every body made by
 * `createPlayerAvatar`: a host only says which garment (`Garment`) goes on and which comes off. A garment that brings the drawn model of its item (`model`) shows that model
 * on a part of its own (a shoe, a hat, glasses, gloves, a bag); the trunk, arms and legs always wear the body's own shape in the item's colour.
 */
import type * as THREE_NS from 'three'

import type { RichRig } from '../rich/animator'
import { fitBag, fitGlasses, fitGlove, fitHat, fitHelmet, fitShoe } from './outfit-fit'
import { genericBag, genericGlasses, genericGlove, genericHat } from './outfit-generic'
import { fitArmsToHead } from './outfit-arms'
import { encloseHead } from './outfit-enclose'
import { createHemFitter } from './outfit-hem'
import { isShoe, measureBody, meshesOf, node, type BodyMeasure } from './outfit-measure'
import { OVER_OFFSET, shellOf, shortSleeveKeep } from './outfit-shell'
import { trianglesIn } from './outfit-surface'
import { tuckHair } from './outfit-tuck'

export type OutfitSlot = 'torso' | 'arms' | 'legs' | 'feet' | 'head' | 'eyes' | 'hands' | 'back'

export type Garment = {
  readonly id: string
  readonly slots: readonly OutfitSlot[]
  readonly color: number
  /** The drawn model of the item (its catalogue drawing, lying as drawn): worn as it is, fitted to the part, when the garment covers one part of the body. */
  readonly model?: THREE_NS.Object3D
  /** How far the sleeves go: `short` ends mid upper arm (a T-shirt). Default `long`. */
  readonly sleeves?: 'short' | 'long'
  /** `helmet`: a closed shell holding the whole head, fitted to every side of it with no brim (a full-face helmet); otherwise a hat stands on the crown. */
  readonly fit?: 'helmet'
}

/** A piece of a garment drawn on the body: the slot it covers and what is drawn (a shell, or the fitted model of the item). */
export type OutfitPart = { readonly slot: OutfitSlot; readonly object: THREE_NS.Object3D }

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
  /** The drawn model a worn garment brought, for the slot (the first-person hands wear the glove model too). */
  modelOf(slot: OutfitSlot): THREE_NS.Object3D | undefined
}

/** What hides a part from the eye in first person: a garment on that part is hidden with it. */
export type OutfitHiders = { readonly head: (object: THREE_NS.Object3D) => void; readonly arms: (object: THREE_NS.Object3D) => void }

type Build = { readonly part: OutfitPart; readonly parent: THREE_NS.Object3D }

/** How far above the eyes a hat's rim may come down to: the brow, metres. */
const BROW = 0.055
/**
 * The most hair a hat's crown is sized to hold off the bare head (m): a pressed layer round the sides, and over the top what the box of the drawn short cap stands over the skull
 * (7.3 cm, so no crown comes down on a short head of hair). A fuller head of hair, an afro, is pressed under the crown and comes out below the rim: it does not size the hat.
 */
const HAT_HAIR_SIDE = 0.012
const HAT_HAIR_TOP = 0.075
/** Behind the head: what the short cap stands behind the skull (2.7 cm) and a few millimetres more. */
const HAT_HAIR_BACK = 0.03

/** The head as a hat is fitted to: as drawn, but holding no more hair than `HAT_HAIR_SIDE`/`HAT_HAIR_TOP`/`HAT_HAIR_BACK` off the skin. */
const hatBox = (head: THREE_NS.Box3, skin: THREE_NS.Box3): THREE_NS.Box3 => {
  const box = head.clone()
  box.min.x = Math.max(box.min.x, skin.min.x - HAT_HAIR_SIDE)
  box.max.x = Math.min(box.max.x, skin.max.x + HAT_HAIR_SIDE)
  box.max.y = Math.min(box.max.y, skin.max.y + HAT_HAIR_TOP)
  box.min.z = Math.max(box.min.z, skin.min.z - HAT_HAIR_BACK)
  return box
}

/** How far each of the face's two eyes is from the middle (the builder draws them at +-0.058). */
const EYE_SPREAD = 0.058

/** A model is worn as itself only for an item that covers one part of the body. */
const MODEL_SLOTS: readonly OutfitSlot[] = ['feet', 'head', 'eyes', 'hands', 'back']

/** The hand frame (x to the knuckles, y the back of the hand, the thumb at -z) in a body hand's own space: the fingers hang along -y; the left hand is the right one mirrored. */
const handHost = (THREE: typeof THREE_NS, isRight: boolean): THREE_NS.Matrix4 =>
  new THREE.Matrix4().makeBasis(new THREE.Vector3(0, -1, 0), new THREE.Vector3(isRight ? -1 : 1, 0, 0), new THREE.Vector3(0, 0, -1))

export type OutfitOptions = {
  readonly hiders?: OutfitHiders
  /** Where the face draws its eyes, in the head bone's space (the eye socket the camera sits at is lower): glasses sit on them, a hat's rim stays above. */
  readonly faceEye?: readonly [number, number, number]
}

export const createOutfit = (THREE: typeof THREE_NS, rig: RichRig, root: THREE_NS.Object3D, options: OutfitOptions = {}): Outfit => {
  const { hiders } = options
  const measure: BodyMeasure = measureBody(THREE, rig, root)
  const hidden = new Map<string, THREE_NS.Mesh[]>()
  const builds = new Map<string, Build[]>()
  const garments = new Map<string, Garment>()
  const owned = new Map<string, THREE_NS.Material>()
  const order: string[] = []
  /** What undoes a fit when the item comes off: the hair a covering pressed, the arms of glasses bent off the head. */
  const undos = new Map<string, () => void>()
  const undoOnTakeOff = (id: string, undo: () => void): void => {
    const earlier = undos.get(id)
    undos.set(id, earlier ? () => (earlier(), undo()) : undo)
  }
  const hems = createHemFitter(THREE, rig.legs.map((leg) => node(leg.kn)))
  /** The closed surface of the head (skull, face, ears; the hair is an open shell over it), in the head bone's space. */
  const headSurface = (): THREE_NS.Triangle[][] => {
    measure.headOwner.updateWorldMatrix(true, true)
    return measure.headMeshes.filter((mesh) => !measure.hair.includes(mesh)).map((mesh) => trianglesIn(THREE, mesh, measure.headOwner))
  }

  const add = (id: string, slot: OutfitSlot, parent: THREE_NS.Object3D, object: THREE_NS.Object3D): void => {
    object.name = `outfit_${id}_${slot}`
    // worn, it is drawn where the body is: a model held in first person was on the hands' layer, which the third-person camera does not see
    object.traverse((node) => {
      node.layers.mask = parent.layers.mask
    })
    if ((object as THREE_NS.Mesh).isMesh) object.castShadow = true
    parent.add(object)
    if (slot === 'arms' || slot === 'hands') hiders?.arms(object)
    if (slot === 'head' || slot === 'eyes') hiders?.head(object)
    builds.set(id, [...(builds.get(id) ?? []), { part: { slot, object }, parent }])
  }
  const addShell = (id: string, slot: OutfitSlot, source: THREE_NS.Mesh, material: THREE_NS.Material, options?: Parameters<typeof shellOf>[3]): void => {
    const shell = shellOf(THREE, source, material, options)
    if (shell && source.parent) add(id, slot, source.parent, shell)
  }

  const dressBody = (garment: Garment, material: THREE_NS.Material): void => {
    const { id } = garment
    const wears = (slot: OutfitSlot): boolean => garment.slots.includes(slot)
    const keepUpperArm = garment.sleeves === 'short' ? shortSleeveKeep : 1
    if (wears('torso')) {
      for (const mesh of measure.torsoMeshes) addShell(id, 'torso', mesh, material)
      for (const mesh of measure.hipMeshes) addShell(id, 'torso', mesh, material)
    }
    if (wears('arms')) {
      for (const arm of rig.arms) {
        for (const mesh of meshesOf(node(arm.g))) addShell(id, 'arms', mesh, material, { keep: mesh.geometry.type === 'CylinderGeometry' ? keepUpperArm : 1 })
        if (garment.sleeves !== 'short') for (const mesh of meshesOf(node(arm.el))) addShell(id, 'arms', mesh, material)
      }
    }
    if (wears('legs')) {
      for (const mesh of measure.hipMeshes) addShell(id, 'legs', mesh, material, { offset: OVER_OFFSET })
      for (const leg of rig.legs) for (const mesh of [...meshesOf(node(leg.g)), ...meshesOf(node(leg.kn)).filter((part) => !isShoe(part))]) addShell(id, 'legs', mesh, material)
    }
  }

  const dressFeet = (garment: Garment, material: THREE_NS.Material): void => {
    const covered: THREE_NS.Mesh[] = []
    rig.legs.forEach((leg, index) => {
      const foot = measure.shoes[index]
      if (!foot) return
      if (garment.model && garment.slots.length === 1) add(garment.id, 'feet', node(leg.kn), fitShoe(THREE, garment.model, foot.box))
      else {
        const worn = new THREE.Mesh(foot.mesh.geometry, material)
        worn.position.copy(foot.mesh.position)
        worn.quaternion.copy(foot.mesh.quaternion)
        worn.scale.copy(foot.mesh.scale).multiplyScalar(1.14)
        add(garment.id, 'feet', node(leg.kn), worn)
      }
      foot.mesh.visible = false
      covered.push(foot.mesh)
    })
    hidden.set(garment.id, covered)
  }

  const dressHeadAndFace = (garment: Garment, material: THREE_NS.Material): void => {
    const { id, model } = garment
    const single = model !== undefined && garment.slots.length === 1
    const socket = measure.headOwner.children.find((child) => child.name === 'eye')
    const eye = options.faceEye ? new THREE.Vector3(...options.faceEye) : socket ? socket.position : measure.head.getCenter(new THREE.Vector3())
    if (garment.slots.includes('head')) {
      const fitOne = (piece: THREE_NS.Object3D): THREE_NS.Object3D =>
        garment.fit === 'helmet' ? fitHelmet(THREE, piece, measure.skin, { lift: 0.012 }) : fitHat(THREE, piece, hatBox(measure.head, measure.skin), { lift: 0.012, rim: eye.y + BROW })
      const cover = single ? [fitOne(model)] : genericHat(THREE, hatBox(measure.head, measure.skin), material)
      for (const part of cover) add(id, 'head', measure.headOwner, part)
      measure.headOwner.updateWorldMatrix(true, true)
      const skin = headSurface()
      for (const part of cover) undoOnTakeOff(id, encloseHead(THREE, part, { skin, space: measure.headOwner, centre: measure.headCentre }))
      undoOnTakeOff(id, tuckHair(THREE, { hair: measure.hair, cover, space: measure.headOwner, centre: measure.headCentre, isOpen: garment.fit !== 'helmet', skin: skin.flat() }))
    }
    if (garment.slots.includes('eyes')) {
      const parts = single ? [fitGlasses(THREE, model, eye, { spread: EYE_SPREAD, frontOffset: 0.02 })] : genericGlasses(THREE, eye, material)
      const head = headSurface()
      for (const part of parts) {
        undoOnTakeOff(id, fitArmsToHead(THREE, part, head, measure.headCentre))
        add(id, 'eyes', measure.headOwner, part)
      }
    }
  }

  const dressHandsAndBack = (garment: Garment, material: THREE_NS.Material): void => {
    const { id, model } = garment
    const single = model !== undefined && garment.slots.length === 1
    if (garment.slots.includes('hands')) {
      measure.handGroups.forEach((group, index) => {
        const box = measure.handBoxes[index]
        if (!group || !box) return
        const host = handHost(THREE, index === 1)
        const inHandFrame = box.clone().applyMatrix4(host.clone().invert())
        add(id, 'hands', group, single ? fitGlove(THREE, model, inHandFrame, host) : genericGlove(THREE, box, material))
      })
    }
    if (garment.slots.includes('back')) {
      const torso = measure.torso
      const backZ = torso.min.z - 0.012
      add(id, 'back', node(rig.upper), single ? fitBag(THREE, model, { height: 0.42, x: (torso.min.x + torso.max.x) / 2, top: torso.max.y - 0.08, backZ }) : genericBag(THREE, torso, material))
    }
  }

  const dress = (garment: Garment): void => {
    const material = new THREE.MeshLambertMaterial({ color: garment.color })
    owned.set(garment.id, material)
    dressBody(garment, material)
    if (garment.slots.includes('feet')) dressFeet(garment, material)
    dressHeadAndFace(garment, material)
    dressHandsAndBack(garment, material)
  }

  const refitHems = (): void => hems.refit([...builds.values()].flat())

  const takeOff = (id: string): boolean => {
    if (!garments.has(id)) return false
    undos.get(id)?.()
    undos.delete(id)
    for (const { part, parent } of builds.get(id) ?? []) {
      parent.remove(part.object)
      hems.release(part.object)
    }
    for (const shoe of hidden.get(id) ?? []) shoe.visible = true
    owned.get(id)?.dispose()
    for (const map of [builds, hidden, garments, owned] as Map<string, unknown>[]) map.delete(id)
    order.splice(order.indexOf(id), 1)
    refitHems()
    return true
  }

  return {
    wear(garment) {
      for (const other of [...order]) {
        if (garments.get(other)!.slots.some((slot) => garment.slots.includes(slot))) takeOff(other)
      }
      takeOff(garment.id)
      const { model: _model, ...plain } = garment
      garments.set(garment.id, garment.model && garment.slots.length === 1 && MODEL_SLOTS.includes(garment.slots[0]!) ? garment : plain)
      order.push(garment.id)
      dress(garments.get(garment.id)!)
      refitHems()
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
    modelOf(slot) {
      for (const id of [...order].reverse()) if (garments.get(id)!.slots.includes(slot)) return garments.get(id)!.model
      return undefined
    },
  }
}
