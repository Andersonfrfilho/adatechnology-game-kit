import { setLegs } from './bipod'
import type * as THREE_NS from 'three'
import type { LightBudget } from '@adatechnology/game-render-three'
import type { AttachmentDef, FittedAttachment } from '@adatechnology/game-weapons'
import type { WeaponModel } from '../types'
import type { ModelKit } from '../kit'
import { handgunPlace } from './handgun-places'
import { mountFrame } from './mount-frames'
import { ATTACHMENT_MODELS } from './registry'
import type { AttachmentModel, AttachmentModelRegistry, LaserRaycast } from './types'

export interface FitAttachmentOptions {
  /** The accessories of the game by id: where each gets its `model`, size and light or laser. */
  readonly catalogue: ReadonlyMap<string, AttachmentDef>
  /** Builders that replace or add to the ones the kit ships (see `ATTACHMENT_MODELS`). */
  readonly overrides?: AttachmentModelRegistry
  /** How far the laser beam goes, asked every frame. */
  readonly raycast?: LaserRaycast
  /** Asked every frame: false hides the models of the accessories the rig drew (the bench layer). */
  readonly isDrawn?: () => boolean
  /** Asked every frame: false puts the light and laser out whatever they are set to (the bench layer for the beams). */
  readonly areBeamsOn?: () => boolean
  /** The host's light budget: the weapon light is a source of it. Without it the light is a `SpotLight` of its own (deprecated, removed in the next major). */
  readonly lights?: LightBudget
}

/** The accessories drawn on one model: it follows the list of fitted parts. */
export interface AttachmentRig {
  /** Puts the models of what is fitted on the weapon and takes the others off: shows or hides what ships on it, switches the lights and lasers. */
  sync(fitted: readonly FittedAttachment[]): void
  /** Call every frame. */
  update(): void
  /** Ids of the accessories that have a model on the weapon now. */
  readonly drawn: readonly string[]
  /** The model of one of them, and where it stands on the weapon as it was built, in the wrapper's frame. */
  piece(id: string): { readonly model: AttachmentModel; readonly at: readonly [number, number, number] } | undefined
  dispose(): void
}

/** The interfaces of a handgun's own parts, which go where the gun is measured to have the place (`handgunPlace`). */
const HANDGUN_INTERFACES: ReadonlySet<string> = new Set(['pistol_rail', 'pistol_thread', 'pistol_optic'])

interface Drawn {
  readonly model: AttachmentModel
  readonly mount: string
  readonly at: readonly [number, number, number]
}

const toModel = (made: AttachmentModel | THREE_NS.Object3D): AttachmentModel => ('object' in made ? made : { object: made })

/** The factory flash hider sits where a muzzle device screws on: it is not drawn under one. */
const MUZZLE_DEFAULT = 'muzzle_default'
const STOCK = 'stock'
/** The band of a tube clamp, and the length an accessory without `dims` is taken to have on one, metres. */
const CLAMP_BAND = 0.018
const CLAMPED_LENGTH = 0.08
/** The housing of a light made into a forend, metres: its size, and where its middle is behind and over the place. */
const HOUSING = { length: 0.045, height: 0.014, width: 0.034, back: 0.03, up: 0.001 } as const

/**
 * Draws the accessories of `fitted` on the model: the ones the builder drew with the weapon (`parts.fittings`) show or hide with the list, the others are built by the registry
 * (`overrides` over `ATTACHMENT_MODELS`) at the frame of their mount and hang from the wrapper (not from `inner`, whose stretch to the real length would stretch them).
 */
export function fitAttachmentModels(model: WeaponModel, fitted: readonly FittedAttachment[], kit: ModelKit, options: FitAttachmentOptions): AttachmentRig {
  const registry: AttachmentModelRegistry = { ...ATTACHMENT_MODELS, ...options.overrides }
  const { parts, root, inner } = model
  const factoryMagazine = parts.mag ? [...parts.mag.children] : []
  const muzzleRest = parts.muzzle ? parts.muzzle.position.x : 0
  const drawn = new Map<string, Drawn>()
  const hiddenBy = new Map<THREE_NS.Object3D, Set<string>>()
  const switchedOn = new Map<string, boolean>()

  const hide = (id: string, objects: readonly THREE_NS.Object3D[]): void => {
    for (const object of objects) {
      const owners = hiddenBy.get(object) ?? new Set<string>()
      owners.add(id)
      hiddenBy.set(object, owners)
      object.visible = false
    }
  }
  const unhide = (id: string, objects: readonly THREE_NS.Object3D[]): void => {
    for (const object of objects) {
      const owners = hiddenBy.get(object)
      owners?.delete(id)
      if (!owners || owners.size === 0) {
        hiddenBy.delete(object)
        object.visible = true
      }
    }
  }
  const take = (id: string): void => {
    const entry = drawn.get(id)
    if (!entry) return
    drawn.delete(id)
    switchedOn.delete(id)
    entry.model.object.removeFromParent()
    unhide(id, entry.model.hides ?? [])
    if (parts.uglMuzzle && entry.model.muzzle === parts.uglMuzzle) delete parts.uglMuzzle
    entry.model.dispose?.()
  }
  const place = (part: FittedAttachment, attachment: AttachmentDef): void => {
    const builder = registry[attachment.model] ?? registry[attachment.id]
    const own = attachment.interfaces.some((name) => HANDGUN_INTERFACES.has(name)) ? handgunPlace(kit.THREE, model, part.mount) : undefined
    const spot = own ? undefined : parts.places?.[part.mount]
    let frame = own ?? mountFrame(model, part.mount as Parameters<typeof mountFrame>[1])
    const half = (attachment.dims?.length ?? CLAMPED_LENGTH) / 2
    if (frame && spot?.clamp) frame = { ...frame, position: [frame.position[0] + half, frame.position[1], frame.position[2]] }
    if (!builder || !frame) return
    const made = builder({ kit, model, attachment, fitted: part, frame, raycast: options.raycast, lights: options.lights, factoryMagazine, slide: parts.ugl })
    if (!made) return
    const entry = toModel(made)
    if (spot?.clamp) kit.cylinderX(entry.object, spot.clamp.radius, CLAMP_BAND, kit.M.dark, CLAMP_BAND - half, 0, -frame.position[2])
    const pump = spot?.on === 'pump' && entry.hangsFrom !== 'pump' ? parts.pump : undefined
    // the forend made with the light in it: its housing joins the two, reaching back under the forend and no further than where the hand is
    if (pump) kit.box(entry.object, HOUSING.length, HOUSING.height, HOUSING.width, kit.M.dark, -HOUSING.back, HOUSING.up, 0)
    const forend = entry.hangsFrom === 'pump' ? parts.pump : undefined
    const parent = entry.hangsFrom === 'magazine' && parts.mag ? parts.mag : entry.hangsFrom === 'inner' ? inner : forend ?? pump ?? (own?.on === 'slide' && parts.slide ? parts.slide : root)
    if (parent === forend) entry.object.scale.set(1 / inner.scale.x, 1 / inner.scale.y, 1 / inner.scale.z)
    if (parent === root) entry.object.position.set(...frame.position)
    // what rides on the slide is put where it was measured, and is not stretched with the gun
    if (parent === parts.slide) {
      root.updateWorldMatrix(true, true)
      entry.object.position.copy(parent.worldToLocal(root.localToWorld(entry.object.position.set(...frame.position))))
      entry.object.scale.set(1 / inner.scale.x, 1 / inner.scale.y, 1 / inner.scale.z)
    }
    // what rides on the pump is put where the builder says, in the model's units (the pivot rests at its origin), and is not stretched with the gun
    if (spot && pump && parent === pump) {
      entry.object.position.set(...spot.position)
      entry.object.scale.set(1 / inner.scale.x, 1 / inner.scale.y, 1 / inner.scale.z)
    }
    entry.object.name ||= `attachment:${attachment.id}`
    parent.add(entry.object)
    hide(attachment.id, entry.hides ?? [])
    if (entry.muzzle) parts.uglMuzzle = entry.muzzle
    drawn.set(attachment.id, { model: entry, mount: part.mount, at: frame.position })
  }

  /** Another stock or forend moves places other accessories hang from (the swivels, the tube clamp). */
  const isMover = (id: string): boolean => {
    const attachment = options.catalogue.get(id)
    return attachment?.replaces === 'forend' || attachment?.stock !== undefined
  }
  const movers = (ids: Iterable<string>): string => [...ids].filter(isMover).sort().join()
  /** The order the movers are put on in; they come off in the reverse one, so each gives back what it found. */
  const rank = (part: FittedAttachment): number => (part.mount === STOCK ? 0 : isMover(part.id) ? 1 : 2)

  const shine = (): void => {
    const isDrawn = options.isDrawn?.() ?? true
    const beams = options.areBeamsOn?.() ?? true
    for (const [id, entry] of drawn) {
      entry.model.object.visible = isDrawn
      // the layer of the beams is of what shines: the legs of a bipod are not in it
      entry.model.setOn?.((beams || options.catalogue.get(id)?.legs !== undefined) && switchedOn.get(id) === true)
    }
  }

  const sync = (list: readonly FittedAttachment[]): void => {
    const wanted = new Map(list.map((part) => [part.id, part]))
    // another stock or forend moves the swivels and the tube clamp: what hangs there is drawn again after it
    if (movers(drawn.keys()) !== movers(wanted.keys())) for (const [id, entry] of [...drawn].reverse()) if (isMover(id) || entry.mount === 'sling' || entry.mount === 'rail_right') take(id)
    for (const id of [...drawn.keys()]) if (!wanted.has(id) || drawn.get(id)?.mount !== wanted.get(id)?.mount) take(id)
    for (const [id, objects] of Object.entries(parts.fittings ?? {})) {
      if (id === MUZZLE_DEFAULT) continue
      for (const object of objects) {
        object.visible = wanted.has(id)
        setLegs(object, wanted.get(id)?.on === true)
      }
    }
    for (const object of parts.fittings?.[MUZZLE_DEFAULT] ?? []) object.visible = !list.some((part) => part.mount === 'muzzle')
    // what a drawn accessory hides stays hidden, whatever the lines above showed again
    for (const object of hiddenBy.keys()) object.visible = false
    for (const part of [...list].sort((a, b) => rank(a) - rank(b))) {
      const attachment = options.catalogue.get(part.id)
      if (!attachment || drawn.has(part.id) || parts.fittings?.[part.id]) continue
      if (part.integral === true && attachment.kind === 'optic') continue
      place(part, attachment)
    }
    for (const id of drawn.keys()) switchedOn.set(id, wanted.get(id)?.on === true)
    shine()
    if (parts.muzzle) parts.muzzle.position.x = muzzleRest + [...drawn.values()].reduce((sum, entry) => sum + (entry.model.muzzleOffset ?? 0), 0) / inner.scale.x
  }

  sync(fitted)
  return {
    sync,
    update() {
      shine()
      for (const entry of drawn.values()) entry.model.update?.()
    },
    get drawn() {
      return [...drawn.keys()]
    },
    piece: (id) => drawn.get(id),
    dispose() {
      for (const id of [...drawn.keys()].reverse()) take(id)
    },
  }
}
