/**
 * What a wounded body can still do, by where the wounds are (owner, 2026-12-27: a body hurt in a leg, a hand, an arm, the belly or the head runs, walks and holds differently). Pure: it adds up the
 * wounds of each region of one body and says how it walks, runs, holds, aims and stands; the gait and the hands read it, nothing here moves a body. Any cause: a bullet, a blade, a blow, a fall.
 *
 * | Where | Light | Grave (a broken bone) | Missing |
 * |---|---|---|---|
 * | thigh, shin, foot | limps on that side, runs slower | does not run, drags the leg; both legs: crawls | a foot: drags; more: crawls |
 * | forearm, hand | holds weaker | drops what it holds, holds nothing | the same, for good |
 * | upper arm | the aim shakes | cannot hold a weapon up: the other hand, reloads one handed | the same, and holds nothing |
 * | stomach, ribs, pelvis | walks bent, a hand on it, slower | the most of it | |
 * | head, jaw, neck | staggers for a time | the longest | |
 *
 * The chest alone changes nothing. The thresholds (`light`, `grave`) are entered at one severity and left at a lower one, so nothing flickers at the border. The numbers are `data/wound-capabilities.json`.
 */
import type { SegmentKind } from '@adatechnology/game-contracts'

import { REGION_HIT_POINTS } from '../body/regions'
import { SEGMENT_TREE, segmentsBelow } from '../body/segment-tree'
import type { SegmentId, SegmentSide } from '../body/segment-tree'
import data from '../data/wound-capabilities.json'
import type { AimRegion } from '../skeleton/aim-region'
import type { BoneBreak } from './bone-strike'
import type { DamageCharacter } from './damage-character'

/** A place a wound can be: a segment of the damage model, or a region of the aim (the torso split into chest, stomach and ribs). */
export type WoundRegion = SegmentId | AimRegion
export type WoundTreatment = 'bandage' | 'splint'
/** What opened the wound; a fall is `blunt`. */
export type WoundCause = 'bullet' | 'cut' | 'blunt'

type Band = { /** Severity it starts at. */ readonly enter: number; /** And ends at: lower. */ readonly leave: number }
type Healing = { /** Severity healed a second under the grave threshold. */ readonly light: number; /** And over it. */ readonly grave: number }
type Flesh = { readonly base: number; readonly perJoule: number; readonly most: number }

export type WoundRules = {
  readonly light: Band
  readonly grave: Band
  /** Shares of the speed: walking and running at the worst limp, dragging a leg, crawling. `crawlWithout`: losing one of these is enough to crawl. */
  readonly leg: { readonly limpWalk: number; readonly limpRun: number; readonly dragWalk: number; readonly crawl: number; readonly crawlWithout: readonly SegmentKind[] }
  readonly hand: { /** Share of the grip left at the worst light wound. */ readonly lightStrength: number }
  readonly arm: { /** Shake of the aim at the worst light wound, 0 to 1. */ readonly lightShake: number }
  /** Shares of the speed at the most bent; the hand that goes on the middle of the belly. */
  readonly trunk: { readonly walk: number; readonly run: number; readonly hand: SegmentSide }
  /** Seconds a blow to the head staggers for, from the lightest wound there to the worst, however many blows made it; no stagger is longer. */
  readonly head: { readonly leastSeconds: number; readonly mostSeconds: number }
  /** How much worse the other side has to be for the limp, or the hand on the trunk, to change sides. */
  readonly sideMargin: number
  readonly healing: Readonly<Record<'none' | WoundTreatment, Healing>>
  /** A new wound of less than this leaves the treatment of its region on. */
  readonly treatmentHolds: number
  /** Severity of what a round or a blow did to a long bone. */
  readonly bone: Readonly<Record<BoneBreak, number>>
  /** Severity a bullet leaves at least where the bones are small and fill the place. */
  readonly smallBones: Partial<Readonly<Record<SegmentKind, number>>>
  /** Severity of the flesh alone, by the energy left in it. */
  readonly flesh: Readonly<Record<WoundCause, Flesh>>
  /** Severity of a segment with no hit points left and its bone whole (`readBody`). */
  readonly hitPointsLost: number
}
export type WoundRulesPatch = { readonly [K in keyof WoundRules]?: WoundRules[K] extends number ? number : Partial<WoundRules[K]> }

/** `limp`: favours `side`. `drag`: that leg is dragged. `crawl`: it does not stand. */
export type WoundGait = 'normal' | 'limp' | 'drag' | 'crawl'
export type HandCapability = {
  /** False: it lets go of what it has and takes nothing. */
  readonly canHold: boolean
  /** Goes up by one each time a wound takes the hold: a reader that sees it change drops the item now. */
  readonly dropCount: number
  /** Share of the grip, 0 to 1. */
  readonly strength: number
}
export type ArmCapability = { /** Can hold a weapon up. */ readonly canRaise: boolean; /** 0 to 1. */ readonly aimShake: number }

export type BodyCapabilities = {
  /** `speed`: share of the healthy run's; 0 when it cannot run. */
  readonly run: { readonly isAllowed: boolean; readonly speed: number }
  /** `severity` of the limp, 0 to 1 (1 dragging or crawling); `speed`: share of the healthy walk's. */
  readonly walk: { readonly gait: WoundGait; readonly side: SegmentSide | null; readonly severity: number; readonly speed: number }
  readonly hands: Readonly<Record<SegmentSide, HandCapability>>
  readonly arms: Readonly<Record<SegmentSide, ArmCapability>>
  /** How many hands can work a weapon: both, one, none. */
  readonly reload: 'both' | 'oneHanded' | 'none'
  /** `bent` 0 to 1; `hand`: the one that goes on the wound, null when none can or there is none. */
  readonly trunk: { readonly bent: number; readonly hand: SegmentSide | null }
  /** Seconds of stagger left. */
  readonly stagger: number
}

export type WoundCapabilities = {
  /** One object for the body's life, changed in place. */
  readonly capabilities: BodyCapabilities
  readonly rules: WoundRules
  /** The severity there now, 0 to 1. */
  severityAt(region: WoundRegion): number
  /** A wound on top of what is there (`woundSeverityOf`); from `treatmentHolds` on it undoes the treatment of that region. */
  wound(region: WoundRegion, severity: number): void
  /** The segment and everything below it are gone, for good. */
  lose(segment: SegmentId): void
  /** Dresses the region: it heals at that treatment's rate until it is hit again. */
  treat(region: WoundRegion, treatment: WoundTreatment): void
  /** Staggers for `seconds` (`head.mostSeconds` at most), or for what is left when that is longer. */
  stagger(seconds: number): void
  /** Reads the body of the damage model after a hit: only what is new since the last read counts, so what healed stays healed. After the body's own `reset`, reset this too. */
  readBody(body: WoundedBody): void
  /** Heals and steadies; costs nothing on a body with no wound. */
  step(dt: number): void
  reset(): void
}
export type WoundedBody = Pick<DamageCharacter, 'spec' | 'segments' | 'detail' | 'limping' | 'stunSeconds' | 'state' | 'regionHitPoints'>

const DEFAULTS = data as unknown as WoundRules & { readonly source: string }

/** The kit's numbers with the game's over them, section by section. */
export const resolveWoundRules = (patch: WoundRulesPatch = {}): WoundRules => {
  const { source: _source, ...base } = DEFAULTS
  const entries = Object.entries(base).map(([key, value]) => {
    const own = patch[key as keyof WoundRules]
    return [key, typeof value === 'object' && typeof own === 'object' ? { ...value, ...own } : (own ?? value)]
  })
  return Object.fromEntries(entries) as WoundRules
}
export const DEFAULT_WOUND_RULES: WoundRules = resolveWoundRules()

const LEG = 0, HAND = 2, ARM = 4, TRUNK = 6, HEAD = 7, NOTHING = 8
const PART_OF_KIND: Readonly<Record<SegmentKind, number>> = {
  thigh: LEG, shin: LEG, foot: LEG, forearm: HAND, hand: HAND, upperArm: ARM, torso: TRUNK, pelvis: TRUNK, head: HEAD, jaw: HEAD, neck: HEAD,
}
type Place = { readonly id: WoundRegion; readonly kind: SegmentKind; readonly side: SegmentSide | null; readonly part: number }
/** The segments first, in the tree's order. */
const PLACES: readonly Place[] = [
  ...SEGMENT_TREE.map(({ id, kind, side }) => ({ id, kind, side: side ?? null, part: PART_OF_KIND[kind] + (side === 'R' ? 1 : 0) })),
  { id: 'chest', kind: 'torso', side: null, part: NOTHING },
  { id: 'stomach', kind: 'torso', side: null, part: TRUNK },
  { id: 'ribsL', kind: 'torso', side: 'L', part: TRUNK },
  { id: 'ribsR', kind: 'torso', side: 'R', part: TRUNK },
]
const INDEX: ReadonlyMap<string, number> = new Map(PLACES.map(({ id }, i) => [id, i]))
const indexOf = (region: WoundRegion): number => {
  const index = INDEX.get(region)
  if (index === undefined) throw new Error(`game-characters: unknown wound region "${region}"`)
  return index
}

const NONE = 0, LIGHT = 1, GRAVE = 2, MISSING = 3
const SIDES = ['L', 'R'] as const
const mix = (from: number, to: number, share: number): number => from + (to - from) * share
const other = (side: SegmentSide): SegmentSide => (side === 'L' ? 'R' : 'L')

export type WoundSeverityParams = {
  readonly region: WoundRegion
  readonly cause: WoundCause
  /** Left in the body, joules (`BulletWound.given`, `BluntBlow.energy`). */
  readonly energy: number
  /** What it did to the bone (`BoneStrike.grade`), when it met one. */
  readonly bone?: BoneBreak | null
  readonly rules?: WoundRules
}
/** How bad one wound is, 0 to 1: the flesh by its energy, or the bone when that is worse. */
export const woundSeverityOf = ({ region, cause, energy, bone, rules = DEFAULT_WOUND_RULES }: WoundSeverityParams): number => {
  const { base, perJoule, most } = rules.flesh[cause]
  const flesh = energy > 0 ? Math.min(most, base + perJoule * energy) : 0
  const small = cause === 'bullet' && energy > 0 ? (rules.smallBones[PLACES[indexOf(region)]!.kind] ?? 0) : 0
  return Math.max(flesh, small, bone ? rules.bone[bone] : 0)
}

type Writable<T> = { -readonly [K in keyof T]: T[K] extends object ? Writable<T[K]> : T[K] }

export const createWoundCapabilities = (options: { readonly rules?: WoundRulesPatch } = {}): WoundCapabilities => {
  const rules = resolveWoundRules(options.rules)
  const severity = new Float64Array(PLACES.length)
  const level = new Uint8Array(PLACES.length)
  const healing: Healing[] = PLACES.map(() => rules.healing.none)
  /** What `readBody` last saw of each segment. */
  const seen = new Float64Array(SEGMENT_TREE.length)
  const seenLimp = { L: false, R: false }
  /** The worst level of each part, and how far into the light band it is (1 from grave on). */
  const partLevel = new Uint8Array(NOTHING + 1)
  const partShare = new Float64Array(NOTHING + 1)
  let trunkAt = -1
  let isCrawler = false
  const now: Writable<BodyCapabilities> = {
    run: { isAllowed: true, speed: 1 },
    walk: { gait: 'normal', side: null, severity: 0, speed: 1 },
    hands: { L: { canHold: true, dropCount: 0, strength: 1 }, R: { canHold: true, dropCount: 0, strength: 1 } },
    arms: { L: { canRaise: true, aimShake: 0 }, R: { canRaise: true, aimShake: 0 } },
    reload: 'both',
    trunk: { bent: 0, hand: null },
    stagger: 0,
  }

  const settle = (i: number): void => {
    if (level[i] === MISSING) return
    const s = severity[i]!, was = level[i]!
    if (s >= rules.grave.enter || (was === GRAVE && s > rules.grave.leave)) level[i] = GRAVE
    else if (s >= rules.light.enter || (was !== NONE && s > rules.light.leave)) level[i] = LIGHT
    else level[i] = NONE
  }
  const readParts = (): void => {
    partLevel.fill(NONE)
    partShare.fill(0)
    let worst = -1
    for (let i = 0; i < PLACES.length; i++) {
      if (level[i] === NONE) continue
      const { part } = PLACES[i]!
      partLevel[part] = Math.max(partLevel[part]!, level[i]!)
      partShare[part] = Math.max(partShare[part]!, level[i]! >= GRAVE ? 1 : Math.min(1, severity[i]! / rules.grave.enter))
      if (part === TRUNK && (worst < 0 || severity[i]! > severity[worst]!)) worst = i
    }
    const stays = trunkAt >= 0 && worst >= 0 && level[trunkAt] !== NONE && severity[worst]! < severity[trunkAt]! + rules.sideMargin
    if (!stays) trunkAt = worst
  }
  const cannotStand = (): boolean => {
    if (isCrawler || (partLevel[LEG]! >= GRAVE && partLevel[LEG + 1]! >= GRAVE)) return true
    for (let i = 0; i < SEGMENT_TREE.length; i++) if (level[i] === MISSING && rules.leg.crawlWithout.includes(PLACES[i]!.kind) && PLACES[i]!.part < HAND) return true
    return false
  }
  /** The worse leg; the one it favours already, while the other is not worse by the margin. */
  const worseLeg = (): SegmentSide | null => {
    const left = partLevel[LEG]!, right = partLevel[LEG + 1]!
    if (left === NONE && right === NONE) return null
    const isGraveL = left >= GRAVE, isGraveR = right >= GRAVE
    if (isGraveL !== isGraveR) return isGraveL ? 'L' : 'R'
    const more = partShare[LEG + 1]! - partShare[LEG]!
    if (now.walk.side && left !== NONE && right !== NONE && Math.abs(more) < rules.sideMargin) return now.walk.side
    return more > 0 ? 'R' : 'L'
  }
  const readLegs = (): void => {
    const { walk, run } = now
    const { leg, trunk } = rules
    const bent = partShare[TRUNK]!
    const slowed = mix(1, trunk.walk, bent)
    const isDown = cannotStand()
    walk.side = worseLeg()
    const isDragging = partLevel[LEG]! >= GRAVE || partLevel[LEG + 1]! >= GRAVE
    let limpWalk = 1, limpRun = 1
    for (let part = LEG; part < HAND; part++) {
      if (partLevel[part]! >= GRAVE) continue
      limpWalk *= mix(1, leg.limpWalk, partShare[part]!)
      limpRun *= mix(1, leg.limpRun, partShare[part]!)
    }
    walk.gait = isDown ? 'crawl' : isDragging ? 'drag' : walk.side ? 'limp' : 'normal'
    walk.severity = isDown || isDragging ? 1 : Math.max(partShare[LEG]!, partShare[LEG + 1]!)
    walk.speed = slowed * (isDown ? leg.crawl : isDragging ? leg.dragWalk * limpWalk : limpWalk)
    run.isAllowed = !isDown && !isDragging
    run.speed = run.isAllowed ? limpRun * mix(1, trunk.run, bent) : 0
  }
  const readArms = (): void => {
    let able = 0
    for (let k = 0; k < 2; k++) {
      const hand = now.hands[SIDES[k]!], arm = now.arms[SIDES[k]!]
      const canHold = partLevel[HAND + k]! < GRAVE
      if (hand.canHold && !canHold) hand.dropCount++
      hand.canHold = canHold
      hand.strength = canHold ? mix(1, rules.hand.lightStrength, partShare[HAND + k]!) : 0
      arm.canRaise = partLevel[ARM + k]! < GRAVE
      arm.aimShake = arm.canRaise ? rules.arm.lightShake * partShare[ARM + k]! : 1
      if (canHold && arm.canRaise) able++
    }
    now.reload = able === 2 ? 'both' : able === 1 ? 'oneHanded' : 'none'
  }
  const canUse = (side: SegmentSide): boolean => now.hands[side].canHold && now.arms[side].canRaise
  const readTrunk = (): void => {
    now.trunk.bent = partShare[TRUNK]!
    const wanted = trunkAt < 0 ? null : (PLACES[trunkAt]!.side ?? rules.trunk.hand)
    now.trunk.hand = wanted === null || canUse(wanted) ? wanted : canUse(other(wanted)) ? other(wanted) : null
  }
  const refresh = (): void => {
    readParts()
    readLegs()
    readArms()
    readTrunk()
  }

  const add = (i: number, amount: number, least = 0): void => {
    if (!(amount > 0) || level[i] === MISSING) return
    severity[i] = Math.min(1, Math.max(severity[i]! + amount, least))
    if (amount >= rules.treatmentHolds) healing[i] = rules.healing.none
    settle(i)
    if (PLACES[i]!.part === HEAD && level[i] !== NONE) stagger(mix(rules.head.leastSeconds, rules.head.mostSeconds, severity[i]!))
  }
  const stagger = (seconds: number): void => {
    if (seconds > now.stagger) now.stagger = Math.min(seconds, rules.head.mostSeconds)
  }
  const remove = (segment: SegmentId): void => {
    for (const id of [segment, ...segmentsBelow(segment)]) {
      const i = indexOf(id)
      severity[i] = 1
      level[i] = MISSING
    }
  }
  /** The body's own rule says it limps on `side`: when no wound there says so yet, the worst of them (else the thigh) is raised to a light one. */
  const limpOn = (side: SegmentSide): void => {
    let worst = -1
    for (let i = 0; i < SEGMENT_TREE.length; i++) {
      if (PLACES[i]!.part !== LEG + (side === 'R' ? 1 : 0)) continue
      if (level[i] !== NONE) return
      if (worst < 0 || severity[i]! > severity[worst]!) worst = i
    }
    add(worst, rules.light.enter - severity[worst]!, rules.light.enter)
  }
  const reset = (): void => {
    severity.fill(0)
    level.fill(NONE)
    healing.fill(rules.healing.none)
    seen.fill(0)
    seenLimp.L = seenLimp.R = false
    trunkAt = -1
    isCrawler = false
    now.stagger = 0
    refresh()
  }

  return {
    capabilities: now,
    rules,
    severityAt: (region) => severity[indexOf(region)]!,
    wound(region, amount) {
      add(indexOf(region), amount)
      refresh()
    },
    lose(segment) {
      remove(segment)
      refresh()
    },
    treat(region, treatment) {
      healing[indexOf(region)] = rules.healing[treatment]
    },
    stagger,
    readBody(body) {
      const regions = body.detail === 'regions' ? body.regionHitPoints() : null
      body.segments.forEach((segment, i) => {
        if (!segment.attached) {
          if (level[i] !== MISSING) remove(segment.id)
          return
        }
        // far away only the region has hit points: its first segment stands for it
        const region = segment.region
        const isRoot = segment.kind === 'head' || segment.kind === 'upperArm' || segment.kind === 'thigh'
        const left = Math.min(segment.hp / segment.max, regions && isRoot && region !== 'torso' ? regions[region] / REGION_HIT_POINTS[region] : 1)
        const read = segment.status === 'broken' ? rules.bone.broken : rules.hitPointsLost * Math.min(1, 1 - left)
        add(i, read - seen[i]!, segment.status === 'broken' ? read : 0)
        seen[i] = read
      })
      for (const side of SIDES) {
        const limps = body.limping.includes(side)
        if (limps && !seenLimp[side]) limpOn(side)
        seenLimp[side] = limps
      }
      const isLegGone = body.segments.some(({ kind, status, attached }) => PART_OF_KIND[kind] === LEG && (status === 'broken' || !attached))
      // a broken leg makes that body crawl; here one alone is dragged: only a body that crawls for another reason (a crawler, cut in two) does
      const isCutInTwo = level[indexOf('torso')] === MISSING
      isCrawler = body.state().body?.crawl === true && (!isLegGone || isCrawler || isCutInTwo || body.spec.crawling === true)
      stagger(body.stunSeconds)
      refresh()
    },
    step(dt) {
      if (!(dt > 0)) return
      if (now.stagger > 0) now.stagger = Math.max(0, now.stagger - dt)
      let isHealing = false
      for (let i = 0; i < PLACES.length; i++) {
        if (severity[i] === 0 || level[i] === MISSING) continue
        const rate = level[i] === GRAVE ? healing[i]!.grave : healing[i]!.light
        if (rate <= 0) continue
        severity[i] = Math.max(0, severity[i]! - rate * dt)
        settle(i)
        isHealing = true
      }
      if (isHealing) refresh()
    },
    reset,
  }
}
