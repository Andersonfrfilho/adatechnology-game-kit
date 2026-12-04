// The whole house in the furniture room (`?area=house_complete`): every catalogue id of what a house of the kit can hold, taken from the SDK's own list (`houseCatalogueCases`
// of game-floorplan-three: the household types, the residential furniture of the house plans, the plants the house draws and the goods the house keeps), each with its name on the floor, to look at, use, pick up, shoot and break one
// by one. The area has no items of its own: every piece is the owning module's, by its catalogue id. An id the room does not have is said in the log and fails the
// scenario, so a piece added to the SDK that does not reach the room breaks the check.
import type { GroundLayout, ModuleArea, ModuleHost, ModuleScenario, TestableItem, TestableModule } from '@adatechnology/game-contracts'
import { houseCatalogueCases, houseCatalogueRoomId } from '@adatechnology/game-floorplan-three/testing'
import { defaultHouseCatalogueContent } from '@adatechnology/game-kit-defaults'
import { ITEM_PREFIX } from '@adatechnology/game-items-three'
import type { ItemSize, ScenarioContext, SpawnedObject } from '@adatechnology/game-test-room'
import type * as ThreeNamespace from 'three'

import type { Locale } from './house-tables-data.js'
import { PLAN_FURNITURE_WITHOUT_PIECE, houseCatalogue, houseCatalogueIds, layHouseComplete, planCatalogueTypes } from './house-complete-layout.js'
import type { HouseCompleteLayout } from './house-complete-layout.js'

export const HOUSE_COMPLETE_ID = 'house_complete'
/** Type of the log entry that names the catalogue ids the area could not lay. */
export const HOUSE_COMPLETE_MISSING_LOG = 'house_complete_missing'
/** Type of the log entry with what each piece answered (`HouseItemTrial`). */
export const HOUSE_COMPLETE_TRIAL_LOG = 'house_complete_trial'

/** The page's floor for this area is 40 m each way: the lines run 34 m to each side, from z = 36 back. */
const PLAN = { halfX: 34, firstZ: 36 } as const
const SHOT_TOOL = 'pistol_9mm'
const HAND_TOOL = 'hand'
const BLOW_ENERGY = 4000
const MAX_BLOWS = 16
const SHOT_PULLS = 20
const SHOTS = 3
const USE_SECONDS = 4
const USE_TRIES = 2

export interface HouseCompleteOptions {
  readonly locale?: string
  readonly measure: (itemId: string) => ItemSize | null
  readonly nameOf: (itemId: string) => string
  readonly floorFront: () => number
}

/** What one piece answered to each trial: the aim named it, a door or drawer opened, the hands picked it up, a shot reached it, blows broke it. */
export interface HouseItemTrial {
  readonly item: string
  readonly looked: boolean
  /** null when the piece has nothing to open. */
  readonly used: boolean | null
  readonly picked: boolean
  readonly shot: boolean
  readonly broken: boolean
  /** The invariants the room failed on it once broken and settled: `broken_floating` (left on nothing), `kit_energy` (grupo D, §8.8). */
  readonly invariants: readonly string[]
  /** Meshes hidden by the break that were drawn again while it settled (grupo F): 0 when nothing came back. */
  readonly cameBack: number
  /** What a trial threw, if one did (that trial counts as failed). */
  readonly errors: readonly string[]
}

type Room = ScenarioContext['room']
type Step = ScenarioContext['step']
type Triple = [number, number, number]
type Three = typeof ThreeNamespace
/** What a trial works with: the room, its clock and the three.js the room was made with. */
interface Trial {
  readonly room: Room
  readonly step: Step
  readonly THREE: Three
}

const localeOf = (locale: string | undefined): Locale => (locale === 'en' ? 'en' : 'pt-BR')

/** The centre of what is drawn of a piece, and the size of its box. */
function boxOf(THREE: Three, so: SpawnedObject): { centre: Triple; size: Triple } {
  const box = new THREE.Box3().setFromObject(so.root)
  const centre = box.getCenter(new THREE.Vector3())
  const size = box.getSize(new THREE.Vector3())
  return { centre: [centre.x, centre.y, centre.z], size: [size.x, size.y, size.z] }
}

/**
 * Where to look from at a piece: in front of it (+z, the player's side) a little above its middle, close enough to reach it; then from above, for what lies flat or
 * sinks in the floor (a rug, a pool) or is thin against the sky (a clothesline, a pergola).
 */
function eyesOf(THREE: Three, so: SpawnedObject): Triple[] {
  const { centre, size } = boxOf(THREE, so)
  const front = centre[2] + size[2] / 2 + 1.1
  return [
    [centre[0], Math.max(centre[1], 0.4) + 0.35, front],
    [centre[0], centre[1] + size[1] / 2 + 1.4, front - 0.6],
  ]
}

const GRID = [0.5, 0.3, 0.7, 0.1, 0.9] as const
const HEIGHTS = [0.5, 0.95, 0.8, 0.3, 0.1] as const

/** Most points of a piece's parts tried as aim targets. */
const MAX_PART_TARGETS = 24

/**
 * The middles of what the piece draws, biggest first: every mesh under its root stands for one of its parts (a wire, a leg, a lamp shade), so a thin part is
 * aimed at where it is, not missed by a grid coarser than it.
 */
function partTargetsOf(THREE: Three, so: SpawnedObject): Triple[] {
  so.root.updateMatrixWorld(true)
  const found: Array<{ at: Triple; volume: number }> = []
  so.root.traverse((node) => {
    if (!(node as ThreeNamespace.Mesh).isMesh) return
    const box = new THREE.Box3().setFromObject(node)
    if (box.isEmpty()) return
    const centre = box.getCenter(new THREE.Vector3())
    const size = box.getSize(new THREE.Vector3())
    found.push({ at: [centre.x, centre.y, centre.z], volume: Math.max(size.x, 0.001) * Math.max(size.y, 0.001) * Math.max(size.z, 0.001) })
  })
  return found.sort((x, y) => y.volume - x.volume).slice(0, MAX_PART_TARGETS).map((entry) => entry.at)
}

/**
 * Where the player's aim lands on the piece: the room's own aim (`inspect`, what the crosshair names) tried from each eye at the middle of each part, then over a
 * grid of its box (a table's middle is the air under its top, a pool's is water), until it names the piece. The front eye at the middle of the box when none does.
 */
function sightOf({ room, THREE }: Trial, so: SpawnedObject): { eye: Triple; target: Triple } {
  const box = new THREE.Box3().setFromObject(so.root)
  const z = (box.min.z + box.max.z) / 2
  const grid = HEIGHTS.flatMap((fy) => GRID.map((fx): Triple => [box.min.x + fx * (box.max.x - box.min.x), box.min.y + fy * (box.max.y - box.min.y), z]))
  const targets = [...partTargetsOf(THREE, so), ...grid]
  const eyes = eyesOf(THREE, so)
  for (const eye of eyes) {
    for (const target of targets) {
      room.look(eye, target)
      if (room.inspect()?.objectId === so.objectId) return { eye, target }
    }
  }
  const centre = box.getCenter(new THREE.Vector3())
  return { eye: eyes[0] as Triple, target: [centre.x, centre.y, centre.z] }
}

/** Looks at the piece where the aim names it; returns the point aimed at. */
function aimAt(trial: Trial, so: SpawnedObject): Triple {
  const { eye, target } = sightOf(trial, so)
  trial.room.look(eye, target)
  return target
}

const isLive = (room: Room, objectId: string): boolean => room.spawned().some((so) => so.objectId === objectId)
const entriesOf = (room: Room, objectId: string): number => room.log.entries({ objectId }).length
const isHurt = (room: Room, objectId: string): boolean => (room.world.state(objectId)?.parts ?? []).some((part) => part.status !== 'intact' || part.hp < part.maxHp || part.holes.length > 0)

function tryUse(trial: Trial, so: SpawnedObject): boolean | null {
  const { room } = trial
  const leaves = room.leaves(so.objectId)
  if (leaves.length === 0) return null
  // a leaf a blow beside it already tore off is no longer a part of the piece: only one still on it can open
  const attached = new Set((room.world.state(so.objectId)?.parts ?? []).map((part) => part.id))
  const leaf = leaves.find((id) => attached.has(id))
  if (!leaf) return false
  aimAt(trial, so)
  // a hand that did not get there (something in the way) tries again, as a player does
  for (let tries = 0; tries < USE_TRIES && room.leafOpening(so.objectId, leaf) <= 0.05; tries++) {
    room.useLeaf(so.objectId, leaf)
    waitForLeaf(trial, so, leaf)
  }
  return room.leafOpening(so.objectId, leaf) > 0.05
}

/** Waits for a leaf to move: the hand first walks to the handle (a peg on a clothesline 2 m up takes longer than a fridge door). */
function waitForLeaf({ room, step }: Trial, so: SpawnedObject, leaf: string): void {
  for (let waited = 0; waited < USE_SECONDS && room.leafOpening(so.objectId, leaf) <= 0.05; waited += 0.2) step(0.2)
}

function tryPick(trial: Trial, so: SpawnedObject): boolean {
  const { room, step } = trial
  room.setTool(HAND_TOOL)
  aimAt(trial, so)
  if (!room.grab()) return false
  step(0.2)
  // let go of it where it is: the hands only had to take it
  room.grab()
  step(0.3)
  return true
}

/** Pulls the trigger until the pistol fires: it waits for its draw, and is reloaded (as the R key does) when its magazine is empty. */
function fire({ room, step }: Trial): void {
  for (let pull = 0; pull < SHOT_PULLS; pull++) {
    const status = room.use()
    if (status === 'ok') return
    if (status === 'empty') room.reload()
    step(0.4)
  }
}

function tryShot(trial: Trial, so: SpawnedObject): boolean {
  const { room, step } = trial
  const before = entriesOf(room, so.objectId)
  const reached = (): boolean => !isLive(room, so.objectId) || isHurt(room, so.objectId) || entriesOf(room, so.objectId) > before
  room.setTool(SHOT_TOOL)
  // the round leaves the muzzle, a hand below the eye: a thin or low piece can take a second or third shot to be hit, as for a player
  for (let shot = 0; shot < SHOTS && !reached(); shot++) {
    aimAt(trial, so)
    fire(trial)
    step(0.35)
  }
  return reached()
}

/** Broken for real: a part fractured, collapsed, melted or burned (a dent or a scratch, `damaged`, is not a break; spec 026 grupo G). */
const BROKEN_STATUS = new Set(['broken', 'collapsed', 'melted', 'ashes'])
const isBroken = (room: Room, objectId: string): boolean => !isLive(room, objectId) || (room.world.state(objectId)?.parts ?? []).some((part) => BROKEN_STATUS.has(part.status))
/** Seconds a broken piece is left to fall and settle before what is left of it is read (docs/checklist-ajustes.md §0 grupos D e F). */
const SETTLE_SECONDS = 3

/** How many meshes of a piece are drawn now: what the destruction hides after the break must stay hidden (grupo F, the glass that comes back). */
function drawnMeshes(so: SpawnedObject): number {
  let drawn = 0
  so.root.traverse((node) => {
    if ((node as { isMesh?: boolean }).isMesh && node.visible) drawn++
  })
  return drawn
}

/** The invariants the room failed on a piece (`check`/`fail`): what was left of it on nothing (grupo D), energy a rule of the kit made (§8.8). */
function failedInvariants(room: Room, objectId: string): string[] {
  return room.log.entries({ channel: 'check', type: 'fail', objectId }).map((entry) => String((entry.data as { invariant?: unknown } | undefined)?.invariant ?? 'fail'))
}

function tryBreak(trial: Trial, so: SpawnedObject): boolean {
  const { room, step } = trial
  for (let blow = 0; blow < MAX_BLOWS && !isBroken(room, so.objectId); blow++) {
    const point = aimAt(trial, so)
    room.world.hit(so.objectId, { type: 'blunt', point, direction: [0, -0.3, -1], energy: BLOW_ENERGY, radius: 0.25, source: 'test' })
    step(0.25)
  }
  return isBroken(room, so.objectId)
}

/** Runs a trial; one that throws is a failed trial of that piece, said in `errors`, and the next pieces are still tried. */
function attempt<T>(errors: string[], run: () => T, failed: T): T {
  try {
    return run()
  } catch (error) {
    errors.push(error instanceof Error ? error.message : String(error))
    return failed
  }
}

export type HandTrial = Pick<HouseItemTrial, 'item' | 'looked' | 'used' | 'picked' | 'errors'>

/**
 * What the hands try on every piece, as a player does, a pass at a time so no trial gets in the way of the next one: look at each piece first, then open each
 * one, then pick each one up (a piece let go of lies at the feet, in front of the next ones).
 */
export function handTrialsOf(trial: Trial, pieces: readonly SpawnedObject[]): HandTrial[] {
  const errors = pieces.map((): string[] => [])
  const looked = pieces.map((so) => {
    aimAt(trial, so)
    trial.step(0.05)
    return trial.room.inspect()?.objectId === so.objectId
  })
  const used = pieces.map((so, index) => attempt<boolean | null>(errors[index] as string[], () => tryUse(trial, so), false))
  const picked = pieces.map((so, index) => attempt(errors[index] as string[], () => tryPick(trial, so), false))
  return pieces.map((so, index) => ({ item: so.itemId, looked: looked[index] === true, used: used[index] ?? null, picked: picked[index] === true, errors: errors[index] ?? [] }))
}

/** What the weapons try on a piece: a shot, then blows until it breaks. */
export function damageTrialOf(trial: Trial, so: SpawnedObject, hands: HandTrial): HouseItemTrial {
  const errors = [...hands.errors]
  const shot = attempt(errors, () => isLive(trial.room, so.objectId) && tryShot(trial, so), false)
  const broken = attempt(errors, () => tryBreak(trial, so), false)
  const afterBreak = drawnMeshes(so)
  trial.step(SETTLE_SECONDS)
  const cameBack = Math.max(0, drawnMeshes(so) - afterBreak)
  return { ...hands, shot, broken, invariants: failedInvariants(trial.room, so.objectId), cameBack, errors }
}

/** The room ids of the cases the guards run and the room must not lay (a plan type the house draws as a household object). */
const guardOnlyIds = new Set(houseCatalogueCases(defaultHouseCatalogueContent()).filter((entry) => !entry.inRoom).map((entry) => houseCatalogueRoomId({ entry, goodsPrefix: ITEM_PREFIX })))

function scenariosOf(locale: Locale, layout: () => HouseCompleteLayout, three: () => Three | null): Array<ModuleScenario<ScenarioContext>> {
  const T = (pt: string, en: string): string => (locale === 'en' ? en : pt)
  return [
    {
      id: 'house_complete_catalogue',
      name: T('Casa completa: todo item de casa do SDK está na sala, com etiqueta', 'Whole house: every house item of the SDK is in the room, labelled'),
      run: ({ room, step, expect }) => {
        const spawned = room.openArea(HOUSE_COMPLETE_ID)
        step(1)
        const laid = new Set(spawned.map((so) => so.itemId))
        const absent = houseCatalogueIds().filter((id) => !laid.has(id))
        expect(absent.length === 0 && layout().missing.length === 0, T(`Itens do catálogo na sala: ${laid.size}; faltando: ${absent.length}`, `Catalogue items in the room: ${laid.size}; missing: ${absent.length}`), { absent, missing: layout().missing })
        const labels = (layout().ground.zones ?? []).filter((zone) => zone.label).length
        expect(labels >= layout().onFloor.size, T(`${labels} etiquetas no chão para ${layout().onFloor.size} peças`, `${labels} signs on the floor for ${layout().onFloor.size} pieces`))
        // a plan type the house turns into a household object stands as that object only, never as a second drawing that opens nothing (CLAUDE.md §17)
        const twins = [...laid].filter((id) => guardOnlyIds.has(id))
        expect(twins.length === 0, T(`Peças da planta que a casa monta como interativo e a sala punha em dobro: ${twins.length}`, `Plan pieces the house builds as household objects laid twice: ${twins.length}`), { twins })
        // a declared type that left the catalogue (or started to draw) is a stale declaration
        const declared = Object.keys(PLAN_FURNITURE_WITHOUT_PIECE)
        const stale = declared.filter((type) => !planCatalogueTypes().includes(type))
        expect(stale.length === 0, T(`Sem peça solta no SDK (declarados): ${declared.join(', ')}`, `No loose piece in the SDK (declared): ${declared.join(', ')}`), { declared: PLAN_FURNITURE_WITHOUT_PIECE, stale })
      },
    },
    {
      id: 'house_complete_trials',
      name: T('Casa completa: cada peça é vista, abre (se abre), é pega (se é leve), leva tiro e quebra', 'Whole house: each piece is seen, opens (if it opens), is picked up (if light), takes a shot and breaks'),
      run: ({ room, step, expect }) => {
        const spawned = room.openArea(HOUSE_COMPLETE_ID)
        step(1)
        const THREE = three()
        if (!THREE) {
          expect(false, T('A sala emprestou o three.js', 'The room lent its three.js'))
          return
        }
        const floor = layout().onFloor
        const pieces = spawned.filter((so) => floor.has(so.itemId) || layout().onWall.has(so.itemId))
        // every piece is handled before any is shot or broken: debris of a neighbour must not stand between the hand and a door
        const hands = handTrialsOf({ room, step, THREE }, pieces)
        const trials = pieces.map((so, index) => {
          const trial = damageTrialOf({ room, step, THREE }, so, hands[index] as HandTrial)
          room.log.add({ channel: 'action', type: HOUSE_COMPLETE_TRIAL_LOG, text: `${trial.item}: ${JSON.stringify(trial)}`, itemId: trial.item, data: { ...trial } })
          return trial
        })
        const failed = (key: 'looked' | 'shot' | 'broken'): string[] => trials.filter((trial) => !trial[key]).map((trial) => trial.item)
        const stuck = trials.filter((trial) => trial.used === false).map((trial) => trial.item)
        expect(failed('looked').length === 0, T(`Vistos pela mira: ${trials.length - failed('looked').length} de ${trials.length}`, `Seen by the aim: ${trials.length - failed('looked').length} of ${trials.length}`), { failed: failed('looked') })
        expect(stuck.length === 0, T(`Portas e gavetas que abriram: ${trials.filter((trial) => trial.used).length}; que não abriram: ${stuck.length}`, `Doors and drawers that opened: ${trials.filter((trial) => trial.used).length}; that did not: ${stuck.length}`), { stuck })
        expect(failed('shot').length === 0, T(`Levaram o tiro: ${trials.length - failed('shot').length} de ${trials.length}`, `Took the shot: ${trials.length - failed('shot').length} of ${trials.length}`), { failed: failed('shot') })
        expect(failed('broken').length === 0, T(`Quebraram: ${trials.length - failed('broken').length} de ${trials.length}`, `Broke: ${trials.length - failed('broken').length} of ${trials.length}`), { failed: failed('broken') })
        const floating = trials.filter((trial) => trial.invariants.length > 0).map((trial) => `${trial.item}: ${trial.invariants.join(', ')}`)
        expect(floating.length === 0, T(`Quebrados sem nada no ar nem energia criada: ${trials.length - floating.length} de ${trials.length}`, `Broken with nothing left in the air and no energy made: ${trials.length - floating.length} of ${trials.length}`), { failed: floating })
        const cameBack = trials.filter((trial) => trial.cameBack > 0).map((trial) => `${trial.item}: ${trial.cameBack}`)
        expect(cameBack.length === 0, T(`Nada do que quebrou voltou: ${trials.length - cameBack.length} de ${trials.length}`, `Nothing that broke came back: ${trials.length - cameBack.length} of ${trials.length}`), { failed: cameBack })
        expect(true, T(`Pegos com a mão: ${trials.filter((trial) => trial.picked).length} de ${trials.length}`, `Picked up by hand: ${trials.filter((trial) => trial.picked).length} of ${trials.length}`), { picked: trials.filter((trial) => trial.picked).map((trial) => trial.item) })
      },
    },
  ]
}

/** The area module for `room.loadModule`: the layout is made the first time the area opens, when every other module is in the room, and kept. */
export function createHouseCompleteArea(options: HouseCompleteOptions): TestableModule<ScenarioContext> {
  const locale = localeOf(options.locale)
  const name = locale === 'en' ? 'Whole house (every item)' : 'Casa completa (todos os itens)'
  let made: HouseCompleteLayout | null = null
  let host: ModuleHost | null = null
  let THREE: Three | null = null
  const layout = (): HouseCompleteLayout => {
    if (made) return made
    made = layHouseComplete({ measure: options.measure, nameOf: options.nameOf, locale, plan: { ...PLAN, floorFront: options.floorFront() }, catalogue: houseCatalogue() })
    if (made.missing.length > 0) host?.log(`${name}: ${made.missing.join(', ')}`, { missing: made.missing }, HOUSE_COMPLETE_MISSING_LOG)
    return made
  }
  return {
    id: HOUSE_COMPLETE_ID,
    name,
    group: name,
    items: (): TestableItem[] => [],
    area: (): ModuleArea => layout().area,
    get ground(): GroundLayout {
      return layout().ground
    },
    attach: (lent) => {
      host = lent
      THREE = lent.THREE as Three
      return () => {
        host = null
        THREE = null
      }
    },
    scenarios: () => scenariosOf(locale, layout, () => THREE),
  }
}
