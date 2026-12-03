import type { GroundField } from './ground'
import type { RandomStream } from './random'

/** What an explosion leaves on the ground, as data: the renderer builds the meshes (L443-476). */
export interface ScorchMark {
  readonly kind: 'scorch'
  readonly x: number
  readonly z: number
  readonly radius: number
  /** Which of the three scorch textures. */
  readonly variant: number
  readonly lift: number
  readonly rotation: number
}

export interface DirtMark {
  readonly kind: 'dirt'
  readonly x: number
  readonly z: number
  readonly radius: number
  readonly lift: number
  readonly rotation: number
}

/** A piece of broken asphalt on the rim of a crater. */
export interface RockMark {
  readonly kind: 'rock'
  readonly x: number
  readonly y: number
  readonly z: number
  readonly scale: readonly [number, number, number]
  readonly rotation: readonly [number, number, number]
  readonly plate: boolean
  readonly color: number
  /** The colour as linear RGB when the piece is of the host's ground (`GroundRim`), drawn as the ground's own pieces are; `color` stays for hosts that read only it. */
  readonly rgb?: readonly [number, number, number]
}

/** A crater's rim torn from the host's ground: its pieces small, in its layers' colours, and laid outside the hole so they never cover it. */
export interface GroundRim {
  /** Metres from the blast the nearest edge of a piece may reach: the hole's radius. */
  readonly from: number
  /** Longest side (m) a piece may have. */
  readonly maxSide: number
  readonly heightAt: (x: number, z: number) => number
  /** One piece's colour, linear RGB. */
  readonly tone: () => readonly [number, number, number]
}

export interface BloodMark {
  readonly kind: 'blood'
  readonly x: number
  readonly y: number
  readonly z: number
  readonly scaleX: number
  readonly scaleZ: number
  readonly rotation: number
}

/** A scratch a dragged piece leaves on the floor (`VfxWorld.scrape`): a thin strip along the drag, lighter or darker than the floor. */
export interface ScrapeMark {
  readonly kind: 'scrape'
  /** Middle of the strip, on the floor. */
  readonly x: number
  readonly y: number
  readonly z: number
  readonly length: number
  readonly width: number
  /** Turn of the strip about the vertical: 0 runs along +x. */
  readonly rotation: number
  readonly color: number
}

export type Mark = ScorchMark | DirtMark | RockMark | BloodMark | ScrapeMark

export type MarkEvent = { readonly type: 'add'; readonly mark: Mark } | { readonly type: 'clear' }

export interface MarkStore {
  readonly entries: Mark[]
  /** Goes up on every mark added or cleared. */
  readonly version: number
  readonly bloodCount: number
  readonly scrapeCount: number
  /** The counter that lifts each decal a hair higher than the last (the Lab's `decalY`). */
  lift: number
  add(mark: Mark): void
  clear(): void
  /** Tells a renderer the moment a mark is made (the ground it conforms to is the ground of that moment) or taken away. */
  subscribe(listener: (event: MarkEvent) => void): () => void
}

const BLOOD_LIMIT = 450
/** Scratches kept on the floor; past it the oldest goes, so dragging furniture all day costs no more than this. */
export const SCRAPE_LIMIT = 400
const SCORCH_VARIANTS = 3
const RIM_COLORS = [0x2b2c2f, 0x3a3836] as const

export function createMarkStore(): MarkStore {
  const entries: Mark[] = []
  let version = 0
  let bloodCount = 0
  let scrapeCount = 0
  const listeners = new Set<(event: MarkEvent) => void>()
  return {
    entries,
    get version() {
      return version
    },
    get bloodCount() {
      return bloodCount
    },
    get scrapeCount() {
      return scrapeCount
    },
    lift: 0,
    add(mark) {
      if (mark.kind === 'scrape' && scrapeCount >= SCRAPE_LIMIT) {
        // the oldest scratch goes (the renderer reuses its slot in the same order)
        entries.splice(entries.findIndex((m) => m.kind === 'scrape'), 1)
        scrapeCount--
      }
      entries.push(mark)
      if (mark.kind === 'blood') bloodCount++
      if (mark.kind === 'scrape') scrapeCount++
      version++
      for (const listener of listeners) listener({ type: 'add', mark })
    },
    clear() {
      entries.length = 0
      bloodCount = 0
      scrapeCount = 0
      this.lift = 0
      version++
      for (const listener of listeners) listener({ type: 'clear' })
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}

function nextLift(store: MarkStore): number {
  return store.lift++ % 20
}

/** `scorch` (L458): a burn mark; the texture and the turn are drawn in that order. */
export function addScorch(store: MarkStore, random: RandomStream, x: number, z: number, radius: number): void {
  const variant = Math.floor(random.next() * SCORCH_VARIANTS)
  const lift = 0.03 + nextLift(store) * 0.001
  const rotation = random.next() * 6
  store.add({ kind: 'scorch', x, z, radius, variant, lift, rotation })
}

function addRimRocks(store: MarkStore, ground: GroundField | undefined, random: RandomStream, x: number, z: number, radius: number): void {
  const count = Math.round(6 + radius * 7)
  for (let index = 0; index < count; index++) {
    const angle = (index / count) * Math.PI * 2 + random.between(-0.15, 0.15)
    const distance = radius * random.between(0.95, 1.3)
    const size = random.between(0.12, 0.26) * Math.min(1.6, 0.6 + radius * 0.4)
    const px = x + Math.cos(angle) * distance
    const pz = z + Math.sin(angle) * distance
    const plate = random.next() < 0.6
    const color = RIM_COLORS[random.next() < 0.5 ? 0 : 1]
    const tiltX = random.between(-0.5, 0.5)
    const tiltZ = random.between(-0.6, 0.2)
    store.add({
      kind: 'rock',
      x: px,
      y: (ground?.heightAt(px, pz) ?? 0) + size * 0.12,
      z: pz,
      scale: [size * 2, size * 0.35, size * 1.4],
      rotation: [tiltX, angle, tiltZ],
      plate,
      color,
    })
  }
}

/** Pieces of the host's ground on a rim for each rock of the catalogue's rim: smaller, so more of them. */
const GROUND_RIM_PIECES_PER_ROCK = 2
/** How far past the hole's edge the rim pieces spread, in radii of the hole. */
const GROUND_RIM_SPREAD = 0.35
/** Half the widest reach of a rim piece seen from above, in its `size`: the half-diagonal of its 2 x 1.4 footprint. */
const RIM_PIECE_REACH = Math.hypot(1, 0.7)

function addGroundRimRocks(store: MarkStore, random: RandomStream, spec: { x: number; z: number; radius: number; rim: GroundRim }): void {
  const { x, z, radius, rim } = spec
  const count = Math.round((6 + radius * 7) * GROUND_RIM_PIECES_PER_ROCK)
  for (let index = 0; index < count; index++) {
    const angle = (index / count) * Math.PI * 2 + random.between(-0.15, 0.15)
    const size = random.between(0.4, 1) * (rim.maxSide / 2)
    const distance = rim.from + size * RIM_PIECE_REACH + rim.from * GROUND_RIM_SPREAD * random.next()
    const px = x + Math.cos(angle) * distance
    const pz = z + Math.sin(angle) * distance
    const plate = random.next() < 0.6
    const rgb = rim.tone()
    const tiltX = random.between(-0.5, 0.5)
    const tiltZ = random.between(-0.6, 0.2)
    store.add({
      kind: 'rock',
      x: px,
      y: rim.heightAt(px, pz) + size * 0.12,
      z: pz,
      scale: [size * 2, size * 0.35, size * 1.4],
      rotation: [tiltX, angle, tiltZ],
      plate,
      color: rgbToHex(rgb),
      rgb,
    })
  }
}

/** Linear RGB as an sRGB hex, as a host that reads only `color` (and sets it as sRGB) shows the same colour. */
const rgbToHex = (rgb: readonly [number, number, number]): number =>
  rgb.reduce((hex, channel) => {
    const linear = Math.min(1, Math.max(0, channel))
    const srgb = linear <= 0.0031308 ? linear * 12.92 : 1.055 * linear ** (1 / 2.4) - 0.055
    return (hex << 8) | Math.round(srgb * 255)
  }, 0)

/**
 * `crater` (L460-468): digs the ground (always), then, when marks are on, lays the dirt, and broken asphalt around the rim, or, with `rim`, the host's ground torn in small
 * pieces outside the hole.
 */
export function addCrater(store: MarkStore, ground: GroundField | undefined, random: RandomStream, spec: { x: number; z: number; radius: number; depth: number; marks: boolean; rim?: GroundRim }): void {
  ground?.dent(random, spec.x, spec.z, spec.radius, spec.depth)
  if (!spec.marks) return
  const rotation = random.next() * 6
  store.add({ kind: 'dirt', x: spec.x, z: spec.z, radius: spec.radius * 1.02, lift: 0.045, rotation })
  if (spec.rim) addGroundRimRocks(store, random, { x: spec.x, z: spec.z, radius: spec.radius, rim: spec.rim })
  else addRimRocks(store, ground, random, spec.x, spec.z, spec.radius)
}

/** `bloodSplat` (L471-475). */
export function addBloodSplat(store: MarkStore, ground: GroundField | undefined, random: RandomStream, spec: { x: number; z: number; radius: number }): void {
  if (store.bloodCount > BLOOD_LIMIT) return
  const y = (ground?.heightAt(spec.x, spec.z) ?? 0) + 0.03 + nextLift(store) * 0.0008
  const scaleX = spec.radius * random.between(1.6, 2.4)
  const scaleZ = spec.radius * random.between(1.2, 2)
  store.add({ kind: 'blood', x: spec.x, y, z: spec.z, scaleX, scaleZ, rotation: random.next() * 6 })
}

/** A scratch on the floor where a piece was dragged, lifted a hair over the floor like the other decals. */
export function addScrape(store: MarkStore, spec: Omit<ScrapeMark, 'kind'>): void {
  store.add({ kind: 'scrape', ...spec, y: spec.y + 0.002 + nextLift(store) * 0.0002 })
}
