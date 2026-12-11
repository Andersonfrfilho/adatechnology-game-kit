/**
 * The hands and the weapon in the room (`planHands` of game-player, the owner's rules of 2026-11-24 and 2026-11-25): a thing picked up in one hand goes in the free hand and the
 * weapon stays in its own; a thing that takes both hands, or a two-handed weapon, first puts the weapon away in a slot the body wears (`slots`), swings a long gun onto its sling,
 * or tosses it to the floor as the world item it is. Each move is seen (`planTakeSequence`): the weapon goes off the hand, then the hand reaches the thing, closes on it and lifts it.
 * When the hands let go, what was holstered comes back to the hand; a gun on its sling hangs there until `drawBack` (the H key). The room says what is in each hand and does the
 * moving; this decides, keeps the time and remembers.
 */
import type * as THREE_NS from 'three'
import type { HandPose, HandTargets, HostEvent } from '@adatechnology/game-contracts'
import { BACK_SLOT, SLING_SLOT, createTakeTimeline, drawBackOf, edgeGripOf, gripOfItem, interactionHandsFor, isHeldAsBar, planDrawSequence, planHands, planStow, planTakeSequence } from '@adatechnology/game-player'
import type { BodyHand, HandsMove, HandsPlan, HandsTiming, ItemGrip, ItemGripOptions, Pose, TakeProgress, TakeTimeline } from '@adatechnology/game-player'
import { weaponHandsOf } from '@adatechnology/game-weapons'

import type { Arsenal, FittedAttachment } from '@adatechnology/game-weapons'

import { takeMotionOf } from './take-motion'
import type { TakePhase } from './take-motion'

/** The slots the body wears when the page names none: a holster at the hip, the belt (a second handgun or knife tucked in it) and the long gun's own sling. */
export const DEFAULT_BODY_SLOTS: readonly string[] = ['hip', 'belt', 'sling']

/**
 * What the room is told, for the player, the log and the modules that draw weapons on the body. `toss` is the start of a `drop`, seen; `drop` is the weapon on the floor; `gone` a
 * weapon taken off the body by `clear`, at once.
 */
export type HeldHandsReport = {
  readonly type: 'holster' | 'sling' | 'toss' | 'drop' | 'draw' | 'gone'
  readonly weapon: string
  readonly hand: BodyHand
  readonly slot?: string
  /** `drop`: false when there was no item to drop. */
  readonly fell?: boolean
  /** The weapon hand on its grip as the weapon leaves it, and how long the move takes. */
  readonly from?: HandPose
  readonly seconds?: number
}

/** The `holster` event a report is for a module that draws the weapons on the body, or null (`drop`: the world item is on the floor now). */
export const holsterEventOf = (report: HeldHandsReport): HostEvent | null => {
  if (report.type === 'drop') return null
  const on = report.type !== 'draw' && report.type !== 'gone'
  const slot = report.type === 'toss' ? 'ground' : (report.slot ?? '')
  return { type: 'holster', weapon: report.weapon, slot, on, ...(report.from ? { from: report.from } : {}), ...(report.seconds === undefined ? {} : { seconds: report.seconds }) }
}

/** A long gun with a sling fitted carries it: wherever the body has places for weapons, it hangs on it; a body with none (`[]`) drops everything. */
export const withSling = (slots: readonly string[]): readonly string[] => (slots.length > 0 && !slots.includes(SLING_SLOT) ? [...slots, SLING_SLOT] : slots)

/** Put away on purpose, a long gun is slung across the back by its own sling (spec 025 A4): the back is a place of the sling, whatever the body wears; a body with none drops everything. */
export const withSlingAcrossTheBack = (slots: readonly string[]): readonly string[] => (slots.length > 0 && !slots.includes(BACK_SLOT) ? [...slots, BACK_SLOT] : slots)

export type HeldHandsHost<TCarried extends { readonly weaponId: string }> = {
  /** The player's working hand (`ModuleHost.dominantHand`): the empty hand that takes a thing first. Default 'R'. */
  readonly dominant?: () => BodyHand
  readonly arsenal: Pick<Arsenal, 'weapons' | 'rules'> & Partial<Pick<Arsenal, 'attachments'>>
  /** The accessories on the weapon in `hand` now (`WeaponState.attachments`): a long gun hangs by a sling only when one is fitted (spec 025 A4). None when left out. */
  fitted?(hand: BodyHand): readonly FittedAttachment[]
  /** The hotbar: a weapon dropped leaves it (it is on the floor now), and comes back when it is picked up. */
  readonly loadout: string[]
  /** The items of the room: the one whose `weapon` is the dropped weapon falls at the feet. */
  readonly catalog: readonly { readonly id: string; readonly name?: string; readonly weapon?: string }[]
  /** What each hand holds now (`L` null with nothing in the left hand). */
  inHand(): { readonly R: string; readonly L: string | null }
  /** Puts `weapon` in `hand`; null leaves the hand bare. */
  equip(hand: BodyHand, weapon: string | null): void
  /** Where a hand holds the weapon in it now (the module's hand targets), for the move to start from the hand. */
  handPose?(hand: BodyHand): HandPose | null
  /** The world object the weapon in hand was picked up as (null: a weapon of the hotbar): kept aside while it is put away, put down with its damage when it drops. */
  readonly carried: { get(): TCarried | null; set(carried: TCarried | null): void; putDown(): void }
  /** Puts an item of the catalogue at the feet. */
  place(item: { readonly itemId: string; readonly name: string }): void
  report(event: HeldHandsReport): void
  /** The slots the body wears; default `DEFAULT_BODY_SLOTS`. */
  readonly slots?: readonly string[] | undefined
  /** Seconds of each move; default `HANDS_TIMING` of game-player. */
  readonly timing?: HandsTiming
  /** True with no body whose hands could be seen (no shoulders): every move then happens at once. */
  instant?(): boolean
  /** True while the use of the thing taken holds it up in both hands by its side edges (`RoomUsePlayer.byEdges`): `grip` and `gripOn` are then the edge grips (`edgeGripOf`). */
  byEdges?(): boolean
}

/** Every move at once: a room with no body has no hands to see moving. */
export const INSTANT_HANDS: HandsTiming = { stow: 0, sling: 0, drop: 0, reach: 0, close: 0, lift: 0, draw: 0 }

/** A thing to take: where it lies now and its box; `taken` makes it held, once the fingers closed on it. */
export type TakeRequest = {
  readonly item: () => Pose | null
  readonly size: readonly [number, number, number]
  /** The middle of its carry handle in its own frame, from its middle (metres): the hand takes it there and it hangs (`gripOnHandle` of game-player). */
  readonly handle?: readonly [number, number, number] | null
  /** The way the carry handle runs, a unit vector in the thing's own axes (`PieceLift.bar`). */
  readonly handleDirection?: readonly number[]
  /** A bar the fist holds it by without it hanging (a pan's handle, a glass's stem). */
  readonly part?: { readonly center: readonly number[]; readonly direction: readonly number[] } | null
  /** What the fist closes on across the middle of each of its own axes (`PieceLift.sections`): a broom's handle, not its head. */
  readonly sections?: ItemGripOptions['sections']
  /** It stands on its base (`TestableItem.upright`): the hand carries it upright, its +y along the thumb. */
  readonly upright?: boolean
  /** How far along a long bar (m) the support hand closes from the working one (`ItemDef.supportGrip`). */
  readonly supportDistance?: number
  /** It goes into the mouth (`holdOptionsOf`): a short one is held toward its base (`ItemGripOptions.intoTheMouth`). */
  readonly intoTheMouth?: boolean
  readonly taken: () => void
}

export type CarryParams = {
  readonly shoulder: (hand: BodyHand) => readonly number[] | null
  /** Eye world position in first person, or null in third person. */
  readonly eye?: readonly number[] | null
  readonly yaw: number
  /** The targets of the weapon in hand, kept for the other hand: asked only while a thing is taken or held. */
  readonly tool: () => HandTargets | null
  readonly turn?: { readonly yaw: number; readonly tilt: number }
}

export type HeldHands = {
  /** The interaction starts: a thing of `massKg` and `size` (metres), or a number of hands (a push takes 2). With `take`, the hand goes on to take the thing once the weapons are off it. */
  begin(what: { readonly massKg: number; readonly size?: readonly number[] } | 1 | 2, take?: TakeRequest): HandsPlan
  /** The interaction ends (or a take is called off): what was holstered comes back; a slung gun stays on its sling, what fell stays on the floor. */
  end(): void
  /** Moves the steps on by the frame's `dt`. */
  update(dt: number): void
  /** Brings the weapons on the body back to the hands (the H key), all of them, those already on their way included. False with none there or with the hands taken. */
  drawBack(): boolean
  /**
   * Puts the weapons in the hands away on purpose (the stow button): each goes to the place the rules give it (a holster for a pistol, the sling for a long gun) with its move seen, or falls
   * to the floor with no place. They stay there until `drawBack`. False with nothing to put away, with the hands taken or a move going on.
   */
  stow(): boolean
  /** The room is cleared: every move stops, what an interaction holstered is back in hand at once and the weapons left on the body leave it (`gone`), their places free for the next ones. */
  clear(): void
  /** A take going on: the hands are on their way to the thing. */
  readonly busy: boolean
  /** Where the hand of a take is (`reach`, `close`, `lift`, then `hold`) and how far into it, or null with no take. */
  readonly phase: { readonly phase: TakePhase; readonly progress: number } | null
  /** The weapons on the body now (holstered or slung). */
  readonly away: readonly string[]
  /** The hand the current interaction takes, or null with none going on. */
  readonly hand: BodyHand | 'both' | null
  /** The slots the body wears (`hip`, `sling`, `back`...). */
  slots: readonly string[]
  /** The hands on the thing being taken or carried (null with none), and where the thing goes (`item`). Call once a frame before reading `targets` and `item`. */
  carry(params: CarryParams): HandTargets | null
  /** The targets the last `carry` gave. */
  readonly targets: HandTargets | null
  /** Where the middle of the thing held goes and its turn, from the last `carry`; null while it is not in the hands. */
  readonly item: Pose | null
  /** The thing is held by its carry handle and hangs from the hand (a bucket): it goes where `item` says in either hand, not at the hand's socket. */
  readonly hanging: boolean
  /** The hand whose grip seats the thing in the drawn hand: the hand of the take, or the working hand when a bar too long for one hand takes both; null with none. */
  readonly seatHand: BodyHand | null
  /** How the hand holds the thing taken (`gripOfItem` of game-player), or null with none: a use of the thing puts its palm where this puts the thing at the use's place. */
  readonly grip: ItemGrip | null
  /** How `hand` would hold the thing taken, whichever hand does (the mirror image of a use is played by the other hand's grip), or null with none. */
  gripOn(hand: 'R' | 'L'): ItemGrip | null
  /** Draws the carried thing on `layer` (the first-person layer in first person: framed with the arms that hold it), and back on the world's when the hands let go. */
  drawOn(root: THREE_NS.Object3D, layer: number): void
}

const gripOnHand = (take: TakeRequest, hand: 'R' | 'L'): ItemGrip =>
  gripOfItem(take.size, hand, { handle: take.handle ?? null, ...(take.handleDirection !== undefined ? { handleDirection: take.handleDirection } : {}), part: take.part ?? null, sections: take.sections ?? null, upright: take.upright === true, intoTheMouth: take.intoTheMouth === true })

const awayKey = (move: { readonly hand: BodyHand; readonly weapon: string }): string => `${move.hand}:${move.weapon}`

type Taking = { readonly request: TakeRequest; readonly grip: ItemGrip; readonly edges: { readonly R: ItemGrip; readonly L: ItemGrip }; held: boolean; from: Pose | null }

export const createHeldHands = <TCarried extends { readonly weaponId: string }>(host: HeldHandsHost<TCarried>): HeldHands => {
  let plan: HandsPlan | null = null
  let timeline: TakeTimeline | null = null
  let progress: TakeProgress | null = null
  let taking: Taking | null = null
  let targets: HandTargets | null = null
  let item: Pose | null = null
  /** Weapons off the hands and where, by hand and weapon (a pistol in each hand is two of the same id): kept to bring them back. */
  const away = new Map<string, HandsMove>()
  const stashed = new Map<string, TCarried>()
  let drawn: { readonly root: THREE_NS.Object3D; readonly layer: number } | null = null
  const setLayer = (root: THREE_NS.Object3D, layer: number): void => root.traverse((node) => node.layers.set(layer))
  const timingNow = (): HandsTiming | undefined => (host.instant?.() ? INSTANT_HANDS : host.timing)
  const stash = (weapon: string): void => {
    const carried = host.carried.get()
    if (carried?.weaponId !== weapon) return
    host.carried.set(null)
    stashed.set(weapon, carried)
  }
  /** The world object of the weapon falls at the feet: the one picked up, with its damage, or the catalogue's item for a weapon of the hotbar. */
  const drop = (weapon: string): boolean => {
    if (host.carried.get()?.weaponId === weapon) {
      host.carried.putDown()
      return true
    }
    const entry = host.catalog.find((candidate) => candidate.weapon === weapon)
    if (!entry) return false
    host.place({ itemId: entry.id, name: entry.name ?? weapon })
    if (host.loadout.includes(weapon)) host.loadout.splice(host.loadout.indexOf(weapon), 1)
    return true
  }
  /** A weapon leaves the hand: seen from where the hand holds it. */
  const leave = (move: HandsMove, seconds: number): void => {
    const from = host.handPose?.(move.hand) ?? null
    if (move.move === 'drop') {
      host.equip(move.hand, null)
      host.report({ type: 'toss', weapon: move.weapon, hand: move.hand, seconds, ...(from ? { from } : {}) })
      return
    }
    stash(move.weapon)
    host.equip(move.hand, null)
    away.set(awayKey(move), move)
    host.report({ type: move.move, weapon: move.weapon, hand: move.hand, slot: move.slot ?? '', seconds, ...(from ? { from } : {}) })
  }
  const arrive = (move: HandsMove): void => {
    away.delete(awayKey(move))
    host.equip(move.hand, move.weapon)
    const carried = stashed.get(move.weapon)
    stashed.delete(move.weapon)
    if (carried !== undefined) host.carried.set(carried)
  }
  /** What each step does as it begins and ends. */
  const advance = (dt: number): void => {
    if (!timeline) return
    const now = timeline.advance(dt)
    for (const step of now.started) {
      const seconds = Math.max(0, step.end - step.start)
      if (!step.move) continue
      if (step.kind === 'draw') host.report({ type: 'draw', weapon: step.move.weapon, hand: step.move.hand, slot: step.move.slot ?? '', seconds })
      else leave(step.move, seconds)
    }
    for (const step of now.ended) {
      if (step.kind === 'drop' && step.move) host.report({ type: 'drop', weapon: step.move.weapon, hand: step.move.hand, fell: drop(step.move.weapon) })
      if (step.kind === 'draw' && step.move) arrive(step.move)
      if (step.kind === 'close' && taking && !taking.held) {
        taking.held = true
        taking.from = taking.request.item()
        taking.request.taken()
      }
    }
    progress = now
    if (now.done) timeline = null
  }
  const startDraw = (moves: readonly HandsMove[]): void => {
    if (moves.length === 0) return
    timeline = createTakeTimeline(planDrawSequence(moves, timingNow()))
    advance(0)
  }
  /** Weapons still on their way back when something else starts: in hand at once. */
  const finishDraws = (): void => {
    if (!timeline) return
    for (const step of timeline.sequence.steps) if (step.kind === 'draw' && step.move && away.has(awayKey(step.move))) arrive(step.move)
    timeline = null
  }
  const weaponOf = (hand: BodyHand, id: string | null) => (id ? { id, ...weaponHandsOf(host.arsenal, id, host.fitted?.(hand)) } : null)
  /** The places of `slots` no weapon on the body takes now: one weapon each. */
  const freeOf = (slots: readonly string[]): readonly string[] => slots.filter((slot) => ![...away.values()].some((move) => move.slot === slot))
  const phaseOf = (): { phase: TakePhase; progress: number } | null => {
    if (!taking) return null
    const step = timeline ? progress?.step : null
    if (!taking.held) return step?.kind === 'reach' || step?.kind === 'close' ? { phase: step.kind, progress: progress?.progress ?? 0 } : null
    return step?.kind === 'lift' ? { phase: 'lift', progress: progress?.progress ?? 0 } : { phase: 'hold', progress: 1 }
  }
  const held: HeldHands = {
    slots: withSling(host.slots ?? DEFAULT_BODY_SLOTS),
    get hand() {
      return plan?.hand ?? null
    },
    get phase() {
      return phaseOf()
    },
    get busy() {
      return taking !== null && !taking.held
    },
    get away() {
      return [...away.values()].map((move) => move.weapon)
    },
    get targets() {
      return targets
    },
    get item() {
      return item
    },
    get hanging() {
      return taking?.grip.hanging === true
    },
    get seatHand() {
      if (!plan || !taking) return null
      if (plan.hand !== 'both') return plan.hand
      return isHeldAsBar(taking.request.size, taking.request.supportDistance) ? (host.dominant?.() ?? 'R') : null
    },
    get grip() {
      if (!taking) return null
      return host.byEdges?.() ? taking.edges[held.seatHand ?? 'R'] : taking.grip
    },
    gripOn(hand) {
      if (!taking) return null
      return host.byEdges?.() ? taking.edges[hand] : gripOnHand(taking.request, hand)
    },
    begin(what, take) {
      if (plan) held.end()
      finishDraws()
      const hands = typeof what === 'number' ? what : interactionHandsFor({ ...what, handle: !!take?.handle })
      const now = host.inHand()
      const next = planHands({ hands, weapons: { R: weaponOf('R', now.R), L: weaponOf('L', now.L) }, slots: freeOf(held.slots), dominant: host.dominant?.() ?? 'R' })
      plan = next
      const working: BodyHand = next.hand === 'both' ? (host.dominant?.() ?? 'R') : next.hand
      taking = take ? { request: take, grip: gripOnHand(take, working), edges: { R: edgeGripOf(take.size, 'R'), L: edgeGripOf(take.size, 'L') }, held: false, from: null } : null
      const timing = timingNow()
      timeline = createTakeTimeline(planTakeSequence(next, { ...(timing ? { timing } : {}), take: take !== undefined }))
      progress = null
      advance(0)
      return next
    },
    end() {
      const done = plan
      plan = null
      taking = null
      targets = null
      item = null
      timeline = null
      if (drawn && drawn.layer !== 0) setLayer(drawn.root, 0)
      drawn = null
      if (!done) return
      // the holstered weapons come back, seen; the slung ones hang until H, the dropped ones lie on the floor
      const back = drawBackOf(done).flatMap((entry) => {
        const move = away.get(awayKey(entry))
        return move && move.hand === entry.hand ? [move] : []
      })
      startDraw(back)
    },
    update(dt) {
      advance(dt)
    },
    stow() {
      if (plan || timeline) return false
      const now = host.inHand()
      const stowing = planStow({ weapons: { R: weaponOf('R', now.R), L: weaponOf('L', now.L) }, slots: freeOf(withSlingAcrossTheBack(held.slots)) })
      if (stowing.moves.length === 0) return false
      const timing = timingNow()
      timeline = createTakeTimeline(planTakeSequence(stowing, { ...(timing ? { timing } : {}), take: false }))
      progress = null
      advance(0)
      return true
    },
    clear() {
      // what an interaction put away comes back to the hand at once; what stays on the body leaves it
      held.end()
      finishDraws()
      for (const move of away.values()) host.report({ type: 'gone', weapon: move.weapon, hand: move.hand, slot: move.slot ?? '' })
      away.clear()
      stashed.clear()
    },
    drawBack() {
      if (plan || away.size === 0) return false
      startDraw([...away.values()])
      return true
    },
    carry(params) {
      targets = null
      item = null
      const phase = phaseOf()
      const hand = plan?.hand
      if (!phase || !taking || !hand) return null
      const lying = taking.held ? taking.from : taking.request.item()
      const motion = takeMotionOf({ hand, phase: phase.phase, progress: phase.progress, shoulder: params.shoulder, ...(params.eye ? { eye: params.eye } : {}), yaw: params.yaw, size: taking.request.size, item: lying, tool: params.tool(), ...(params.turn ? { turn: params.turn } : {}), ...(hand === 'both' ? { staff: { working: held.seatHand ?? 'R', support: gripOnHand(taking.request, held.seatHand === 'L' ? 'R' : 'L'), ...(taking.request.supportDistance !== undefined ? { supportDistance: taking.request.supportDistance } : {}) } } : {}) }, taking.grip)
      targets = motion?.targets ?? null
      item = motion?.item ?? null
      return targets
    },
    drawOn(root, layer) {
      if (drawn?.root === root && drawn.layer === layer) return
      setLayer(root, layer)
      drawn = { root, layer }
    },
  }
  return held
}
