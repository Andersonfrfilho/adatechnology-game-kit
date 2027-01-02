import { softTissueGait } from '../mannequin/soft-tissue'
import { skeleton as pure } from '@adatechnology/game-characters'
import type { BenchChange, ModuleArea, ModuleControl, ModuleHost, ModuleLayer, ModuleMetric, TestableModule } from '@adatechnology/game-contracts'
import { discardObject3D } from '@adatechnology/game-shapes-three'

import { CHEST_PROFILES, PROFILES_BY_SEX } from '../mannequin/chest-profiles'
import type { ChestProfile } from '../mannequin/chest-profiles'
import { createHeldRig } from '../mannequin/held-tool-rig'
import { createObstacleStage, isObstacleMoveId } from './mannequin-obstacle'
import type { MannequinObstacles } from './mannequin-obstacle'
import type { HeldRig } from '../mannequin/held-tool-rig'
import type { MannequinTools, ToolChoice } from '../mannequin/held-tool'
import { HRA_ANATOMY_CREDIT } from '../mannequin/anatomy/credits'
import { ANATOMY_CREDITS, BODY_LEVELS, createMannequin, defaultHairOf, hairCutOf, hairCutsFor, wearerOf } from '../mannequin'
import type { HairStyle, Mannequin } from '../mannequin'
import { ASSISTED_ACTIONS, ASSISTED_PREFIX, ASSISTED_SWAP, assistedDistanceRefs, assistedPhaseOf } from '../avatar/assisted'
import { groundSweepOf, knownReachOf, reachOf, rowCentres, seedReach } from './mannequin-layout'
import { createOffFrame } from '../runtime/off-frame'
import { SHOOT_9MM, createMannequinShooter } from './mannequin-shoot'
import { createAimReadout } from './mannequin-aim-readout'
import { createMannequinPlay, PLAY_BOUT } from './mannequin-play'
import type { MannequinPlay, MannequinPlayerSlot } from './mannequin-play'
import { WOUND_OTHER, WOUND_PLAYER, WOUND_STROLL } from './mannequin-wounds'
import { STREET_CONTROL, createStreetMode, streetControlOf } from './mannequin-street'
import type { MannequinStreet, StreetGround } from './mannequin-street'
import { MANNEQUIN_BODY_GROUPS, mannequinGridOf, mannequinMeasuresOf, mannequinRowOf } from './mannequin-bodies'
import type { MannequinBody, MannequinBodyGroup, MannequinChild } from './mannequin-bodies'
import { rankedRatiosOf } from './ranked-ratios'
import type { THREE_NS, Three } from '../three'

export const MANNEQUIN_AREA_ID = 'mannequin_area'
/** The bench's button that enters and leaves the play mode, and its choice of the player's body. */
export const PLAY_TOGGLE = 'play'
/** The bench's button that turns the player's fighting hand (`MannequinPlay.setHandedness`). */
export const HAND_TOGGLE = 'handedness'
export const PLAY_BODY = 'play_body'
export { mannequinGridOf, mannequinMeasuresOf, mannequinRowOf, MANNEQUIN_BODY_GROUPS } from './mannequin-bodies'
export type { MannequinBody, MannequinBodyGroup, MannequinChild } from './mannequin-bodies'
export type MannequinBodyId = string
/** A body played on the floor: its ground volume and the ground clip (its keys carry the anchors `placeGroundFrame` holds every frame). */
type GroundFloor = { readonly volume: pure.ground.GroundVolume; readonly animation: pure.ground.GroundAnimation }
const measuresOfBody = mannequinMeasuresOf
/** The build class the row names a body by: the thin and full ends of the table, the normal class between them; the child is its own class. */
const buildClassOf = (body: MannequinBody): string => (body.id === 'child' ? 'child' : /^thin/.test(body.id) ? 'thin' : /^(full|android|gynoid)/.test(body.id) ? 'full' : 'medium')
/** The label under a body, three lines: stature, sex, age and build class; muscularity, fat distribution when it is named, and the build factor; BMI and mass (mass over stature squared, and the mass itself). */
export const bodyLabel = (body: MannequinBody): [string, string, string] => {
  const m = measuresOfBody(body)
  const fat = body.fatDistribution ? `  fat ${body.fatDistribution}` : ''
  return [`${body.stature.toFixed(2)} m  ${body.sex === 'male' ? 'M' : 'F'}  ${body.age} y  build ${buildClassOf(body)}`, `muscle ${body.muscularity}${fat}  (build x ${body.build.toFixed(2)})`, `BMI ${(m.mass / (m.stature * m.stature)).toFixed(1)}  mass ${m.mass.toFixed(0)} kg`]
}

/** How far the camera stands from the middle of the row per metre of the row's half width: the ratio of the first framing (eye 7.5 m back for a row 3.62 m to each side). */
const VIEW_DISTANCE_PER_HALF_WIDTH = 7.5 / 3.62
/** The eye never comes nearer than this to the row, metres. */
const VIEW_MIN_DISTANCE = 7.5
/** The board behind the row reaches this far beyond the outer bodies, metres. */
const BOARD_MARGIN = 1
/**
 * The grazing light (a reading layer: a surface that turns fast shows as a line in it): the sun at this intensity from the side (+x) or from above, nearly parallel to the front of the
 * bodies, with the room's other lights at this share of theirs; where it comes from and points, metres.
 */
const GRAZING_INTENSITY = 3
const OTHER_LIGHTS_SHARE = 0.08
const GRAZING_AIM: readonly [number, number, number] = [0, 0.88, 0]
const GRAZING_FROM: Record<'grazing_side' | 'grazing_top', readonly [number, number, number]> = { grazing_side: [4, 0.88, 0.6], grazing_top: [0.3, 6, 1.2] }
const BOARD_BEHIND = 0.9
const BOARD_HEIGHT = 3.4

const TEXT = {
  en: { group: 'Characters', name: 'Anatomical mannequin', category: 'Animation category', sequence: 'Animation', skill: 'Skill (punch speed)', skills: { untrained: 'Untrained', trained: 'Trained' }, groupOfBodies: 'Group of bodies', body: 'Body on the stage', hair: 'Hair', level: 'Body level', level_name: 'Level', levels: { skin: 'Complete mannequin', combined: 'Bones, muscles and organs', organs: 'Organs (and translucent bones)', muscles: 'Muscles (and bones)', skeleton: 'Skeleton (bones)' }, speed: 'Speed', axes: 'Joint axes and limits', centre_of_mass: 'Centre of mass', support: 'Support polygon', trails: 'Hand and foot trails', grazing_side: 'Grazing light from the side', grazing_top: 'Grazing light from above', caption: 'Now', time: 'Sequence time', weapon: 'Weapon', hands: 'Hands', handed: 'Handedness', blow: 'Blow', right: 'Right-handed', left: 'Left-handed', oneHand: 'One hand', twoHands: 'Two hands', nothing: 'none (this animation has no tool)', bodyA: 'Body A (interaction)', attack: 'Attack (fight)', defence: 'Defence (fight)', bodyB: 'Body B (interaction)', testGrid: 'Test the whole grid', grid: 'Grid check', anatomy_credits: 'Anatomy credits', preparing: 'preparing', preparing_metric: 'Preparing' },
  'pt-BR': { group: 'Personagens', name: 'Boneco anatômico', category: 'Categoria da animação', sequence: 'Animação', skill: 'Habilidade (velocidade do soco)', skills: { untrained: 'Sem treino', trained: 'Treinado' }, groupOfBodies: 'Grupo de corpos', body: 'Corpo no palco', hair: 'Cabelo', level: 'Nível do corpo', level_name: 'Nível', levels: { skin: 'Boneco completo', combined: 'Ossos, músculos e órgãos', organs: 'Órgãos (e ossos translúcidos)', muscles: 'Músculos (e ossos)', skeleton: 'Esqueleto (ossos)' }, speed: 'Velocidade', axes: 'Eixos e limites das juntas', centre_of_mass: 'Centro de massa', support: 'Polígono de apoio', trails: 'Rastros de mãos e pés', grazing_side: 'Luz rasante pelo lado', grazing_top: 'Luz rasante de cima', caption: 'Agora', time: 'Tempo da sequência', weapon: 'Arma', hands: 'Mãos', handed: 'Lateralidade', blow: 'Golpe', right: 'Destro', left: 'Canhoto', oneHand: 'Uma mão', twoHands: 'Duas mãos', nothing: 'nenhuma (esta animação não usa ferramenta)', bodyA: 'Corpo A (interação)', attack: 'Ataque (luta)', defence: 'Defesa (luta)', bodyB: 'Corpo B (interação)', testGrid: 'Testar a grade inteira', grid: 'Teste da grade', anatomy_credits: 'Créditos da anatomia', preparing: 'preparando', preparing_metric: 'Preparando' },
} as const

export type MannequinTestOptions = {
  readonly locale?: string
  /** The child preset of the people catalogue (`AGE_PRESETS`, id `child`): the ranges the child of the row is taken from. Without it the row holds the adults only. */
  readonly child?: MannequinChild
  /** The melee weapons and tools a body may hold in the animations that swing them (`createMannequinTools` of game-weapons-three): without it the bodies play those animations empty-handed. */
  readonly tools?: MannequinTools
  /** What draws a solid of the 'Obstáculo' control (the page gives the kit's `wallPiece`); without it the area has no obstacle control. */
  readonly obstacles?: MannequinObstacles
  /** What lays the street of the play mode's walkers (the page gives game-kit-scene's `attachStreetStretch`); without it they cross the room's floor. */
  readonly streetGround?: StreetGround
  /** The room's player body (`TestRoom.setAvatar`, passed in by the page: the module imports no room): with it the area has a play mode ('Jogar' on the bench, `play`). */
  readonly playerAvatar?: MannequinPlayerSlot
  /**
   * The mannequin is the room's body from the start, not only after 'Jogar': in this area the bodies about and the pair are laid and the player's body is the mannequin. The digit row
   * throws the strikes and the actions (the room's tool bar gives way to them). 'Jogar / sair' leaves it for the room's own body until pressed again or the area is opened anew. Needs `playerAvatar`.
   */
  readonly defaultBody?: boolean
  /** Writes the region of the body under the aim below the crosshair, with a dot on the point of contact (`createAimReadout`): a reading for tests, off by default. */
  readonly aimReadout?: boolean
  /** Who may kick whom in the groin with the front kick (`MannequinPlayOptions.groinKick`). */
  readonly groinKick?: pure.GroinKickRule | null
  /** Whether two that fight grab each other when they are too close (`MannequinPlayOptions.clinch`). */
  readonly clinch?: boolean
}
export type MannequinTestModule = TestableModule & {
  /** For the room page and the checks: pauses at `seconds` of the sequence. */
  seek(seconds: number): void
  select(sequenceId: string): void
  /** Picks the obstacle of the 'Obstáculo' control by id (`none`, `low_box`, `parapet`, `ledge`, `wall`, `beam`); a no-op in a module made without `obstacles`. */
  setObstacle(id: string): void
  /** The group that draws the obstacle, or null with none (for the checks). */
  readonly obstacleGroup: import('three').Object3D | null
  /** The skill level the strikes play at (the area's "Habilidade" control), for the prints of each level. */
  setSkill(level: pure.SkillLevel): void
  durationOf(sequenceId: string): number
  /** Hides or shows the stage mannequin and its caption (the caption alone with `caption`), for prints of the row or of one body. */
  setStageVisible(visible: boolean, caption?: boolean): void
  /** Hides or shows the row of bodies and their labels (for prints of one body). */
  setRowVisible(visible: boolean): void
  /** The weapons and tools the bodies may hold in this animation, with their blows (empty without `tools`). */
  toolsIn(sequenceId: string): readonly ToolChoice[]
  /** Picks what the bodies hold (the controls' own path): the weapon, its blow, the hands and the handedness. */
  setTool(change: { weapon?: string; blow?: string; hands?: 1 | 2; handed?: 'R' | 'L' }): void
  /** Seconds into the animation of the moment its blow lands (its `impact` event), or half its length for one with none. */
  impactOf(sequenceId: string): number
  /** Whether the row plays the selected sequence with the stage (the default) or stands at rest (for prints of the row at rest, and while a check poses it itself). */
  setRowPlays(plays: boolean): void
  /** Where the stage body stands along z, metres: in front of the row, past the farthest any row body goes in any sequence, and the stage body's own reach. */
  readonly stageZ: number
  /** The farthest from its own axis each row body (skin included) goes in any animation of the catalogue, metres, in row order: the row's spacing is made of these. */
  readonly rowReaches: readonly number[]
  /** Turns every body (the row's and the stage's) about its own vertical axis, radians: the camera stays, so every print is from the same side of the stage. */
  turn(yaw: number): void
  /** Changes the hair cut of this body of the row (the stage's follows the `hair` control). */
  setRowHair(id: MannequinBodyId, style: HairStyle): void
  /** Swaps the row for the bodies of this group (current, heights, ages, fat, muscle); the stage keeps its body when the group has it, else the average man. */
  setGroup(group: MannequinBodyGroup): void
  readonly bodyGroup: MannequinBodyGroup
  /** Puts this body of the row on the stage. */
  setBody(id: MannequinBodyId): void
  /** Shows only these row bodies, side by side centred on x = 0, `spacing` metres apart (labels under them unless `labels` is false). */
  arrange(ids: readonly MannequinBodyId[], spacing: number, labels?: boolean): void
  /** Puts the whole row back where the area laid it: every body shown at its own place, spaced by its reach, with its label. */
  resetRow(): void
  /** Sets the body level (an index of `BODY_LEVELS`: skeleton, muscles, organs, complete mannequin) on the stage and the row. */
  setLevel(level: number): void
  /** The ids of the body levels, in the slider's order. */
  readonly levelIds: readonly string[]
  /** The stature of a body of the row, metres (for framing prints). */
  statureOf(id: MannequinBodyId): number
  /** Hides or shows the heads (with the face and hair) of the row bodies and of the stage body. */
  setHeadsVisible(visible: boolean): void
  /** Turns both hips of every row body by the given angles (degrees, the skeleton's hip slots); zero for both is the rest pose. */
  poseRowHips(flexion: number, abduction: number): void
  /** The eight ranked sex ratios of a body of the row: the model's value and the sourced one of its sex. */
  ratiosOf(id: MannequinBodyId): { name: string; model: number; sourced: number }[]
  /** The labels under the row bodies, in row order. */
  readonly rowLabels: readonly THREE_NS.Sprite[]
  readonly sequenceIds: readonly string[]
  /** The ids of the row bodies, in row order (`row[i]` is the body `rowIds[i]`). */
  readonly rowIds: readonly MannequinBodyId[]
  readonly stage: Mannequin | null
  readonly row: readonly Mannequin[]
  /** The interactions between two bodies (category `interactions`), in selector order. */
  readonly interactionIds: readonly string[]
  /** Plays an interaction between bodies `a` and `b` of the grid (ids of `gridIds`; the current ones when left out) on the stage, in place of the stage body. */
  selectInteraction(id: string, a?: MannequinBodyId, b?: MannequinBodyId): void
  /**
   * The assisted mode: the two bodies of the pair wait in the rest pose, breathing, and this plays one action (an id of `assistedActionIds`) on them: the body that acts (A until
   * `swapActor`) does it, the other answers, and both are back to the wait when it ends. Also what the bench's `act_<id>` buttons call.
   */
  act(actionId: string): void
  swapActor(): void
  readonly assistedActionIds: readonly string[]
  /** The assisted mode as it is now (null outside it): the action, which body acts (`a` or `b`) and where in its time it is. */
  readonly assisted: { readonly action: string; readonly actor: 'a' | 'b'; readonly phase: 'in' | 'play' | 'out' | 'idle'; readonly distance: number } | null
  /** The two bodies of the interaction on the stage, their staging (placements, animations) and the group that turns them, or null outside the category. */
  readonly pair: { readonly bodies: readonly Mannequin[]; readonly staged: pure.interaction.StagedInteraction; readonly group: THREE_NS.Group } | null
  /** Every body of every group once (the grid the interaction check runs on), by id. */
  readonly gridIds: readonly MannequinBodyId[]
  /**
   * Runs the interaction check (`checkInteraction` of game-characters) of `ids` (every interaction by default) on the whole grid of bodies, every ordered pair, a pair per frame
   * (what the "test the whole grid" button does); resolves with one report per interaction.
   */
  checkGrid(ids?: readonly string[]): Promise<readonly pure.interaction.InteractionReport[]>
  /**
   * Resolves when nothing the area asked for is still being solved: the joint reach of the row (asked when the row is laid; `play.ready()` does not wait for it), the keys of the ground clip picked (`select`) for every body, and the staging of the interaction or action
   * picked (`selectInteraction`, `act`). Those are solved off the frame (the page's worker coordinator, or one job per macrotask without one): until they come the bodies stand at
   * rest and the status line says how many are ready. A check that reads the keys or the pair right after picking awaits it first.
   */
  ready(): Promise<void>
  /** What is being solved now (`preparando 3/10`), or '' with nothing pending. */
  readonly preparing: string
  /** The play mode (the player walks as a mannequin among others and acts on the one in front), or null in a module made without `playerAvatar`. */
  readonly play: MannequinPlay | null
  /** The street of the play mode (the bench's `street`: 10, 30 or 60 walkers crossing it, the bumps): `mannequin-street.ts`. */
  readonly street: MannequinStreet | null
}

/**
 * The anatomical mannequin area (spec 027 T1.3c): a row of mannequins of the extremes and a stage where one plays an animation of the catalogue (`game-characters` skeleton
 * `bodyAnimationsOf`: the demo sequences, the ported attack clips and the sweep of every joint, picked by category and animation) in a loop with a caption. The whole row plays the same sequence in place, at the same time, speed and pause as the stage body
 * (unless `setRowPlays(false)`). The bodies are spaced by the measured reach of each (the farthest any joint goes over every sequence, plus its skin), so no sweep enters a
 * neighbour's, and the stage stands in front of the row at the distance of the row's farthest reach plus its own: stage and row never share space. The reading layers are the
 * bench's layers. Everything drawn comes from the pure skeleton.
 */
/**
 * One skeleton per body, made once for the page: the keys solved for a body (its ground and kick clips) are cached on its skeleton, so the stage, the row and the pair share
 * them, and so does the area made again (opened in another room, or its module made anew): the 28 ground clips of the bodies about took 40 s to solve again on every opening.
 * The bodies are finite (the grid of bodies, `mannequinGridOf`, and the children the page passes), but a page that keeps making children of new measures would add one each:
 * past `SKELETONS_KEPT` the oldest goes, and `clearMannequinSkeletons` empties it.
 */
const SKELETONS = new Map<string, pure.Skeleton>()
/** Skeletons kept by `skeletonOfMannequinBody`: the grid with room to spare (the oldest goes first). */
export const SKELETONS_KEPT = 64

/** The page's skeleton of `body` (see `SKELETONS`): the same object for the same body until it is pushed out or cleared. */
export const skeletonOfMannequinBody = (body: MannequinBody): pure.Skeleton => {
  const key = JSON.stringify(body)
  let made = SKELETONS.get(key)
  if (!made) {
    made = pure.buildSkeleton(measuresOfBody(body))
    SKELETONS.set(key, made)
    if (SKELETONS.size > SKELETONS_KEPT) SKELETONS.delete(SKELETONS.keys().next().value!)
  }
  return made
}

/** Empties the page's skeletons (and with them the keys solved on them); answers how many there were. */
export const clearMannequinSkeletons = (): number => {
  const count = SKELETONS.size
  SKELETONS.clear()
  return count
}

export function createMannequinTestModule(options: MannequinTestOptions = {}): MannequinTestModule {
  let MANNEQUIN_ROW = mannequinRowOf(options.child)
  const text = TEXT[(options.locale ?? 'pt-BR') as keyof typeof TEXT] ?? TEXT['pt-BR']
  const chest = { female: 'auto' as ChestProfile | 'auto', male: 'auto' as ChestProfile | 'auto', spacing: 0, lowerCurve: 1, volume: 1, motion: 1, glutes: 1 }
  let intimateParts = true
  const settings = { skill: pure.DEFAULT_SKILL as pure.SkillLevel, sequence: 'walk', body: 'average_m' as MannequinBodyId, hair: defaultHairOf(MANNEQUIN_ROW.find((entry) => entry.id === 'average_m')!) as HairStyle, level: BODY_LEVELS.length - 1, group: 'current' as MannequinBodyGroup, speed: 1, time: 0, paused: false, weapon: '', hands: 2 as 1 | 2, handed: 'R' as 'R' | 'L', blow: '' }
  let host: ModuleHost | null = null
  /** Where the player ends once this area is opened (its view's eye): the bodies about are laid round the player only when it has got there. */
  let awaitedAt: { x: number; z: number } | null = null
  /**
   * Whether the row and the stage are in the host's scene. The host attaches every module it loads, whichever area is open, so the bodies are laid only when the host opens
   * this module's area (`area()`) and taken away when it clears for another (`onClear`): another area of the same room never shows them.
   */
  let shown = false
  let stage: Mannequin | null = null
  let stageSkeleton: pure.Skeleton | null = null
  let compiled: pure.CompiledSequence | null = null
  /** The floor of the stage's animation: null stands the body on its soles, a ground volume puts the whole body on the floor (a ground clip: crouch, kneel, sit). */
  let stageFloor: GroundFloor | null = null
  let rowFloors: (GroundFloor | null)[] = []
  let caption = ''
  let label: THREE_NS.Sprite | null = null
  let row: Mannequin[] = []
  // the row plays too: one skeleton, compiled sequence, pose and posed state per body, made once (apply allocates nothing per frame)
  let rowSkeletons: pure.Skeleton[] = []
  let rowCompiled: pure.CompiledSequence[] = []
  let rowPoses: Float64Array[] = []
  let rowPosed: pure.PosedSkeleton[] = []
  let rowRest: pure.PosedSkeleton[] = []
  let rowPlays = true
  // the weapon in the hands: one rig per body that holds it (the stage's and the row's), made with the body and taken away with it
  let stageRig: HeldRig | null = null
  let rowRigs: (HeldRig | null)[] = []
  let compiledDuration = 1
  let rowReaches: number[] = []
  /** How far each row body goes along z in the selected animation, metres: the stage stands past the farthest of these. */
  let rowDepths: number[] = []
  /** The standing sweep of each row body over the catalogue (joints only) and its skin, metres: what the reach is made of before the selected ground clip adds its travel. */
  let rowJoints: number[] = []
  let rowSkins: number[] = []
  let rowX: number[] = []
  const posed: { value: pure.PosedSkeleton | null } = { value: null }
  const pose: { value: Float64Array | null } = { value: null }
  let board: THREE_NS.Mesh | null = null
  let rowLabels: THREE_NS.Sprite[] = []
  let yaw = 0
  // ---- interactions between two bodies: the stage holds a pair instead of one body ---------------------------------------------------------------------------------
  const INTERACTIONS = pure.interaction.BODY_INTERACTIONS
  const GRID = mannequinGridOf(options.child)
  const gridBody = (id: MannequinBodyId): MannequinBody => GRID.find((entry) => entry.id === id) ?? GRID[0]!
  const pairSettings = {
    interaction: INTERACTIONS[1]!.id,
    a: 'average_m' as MannequinBodyId,
    b: GRID.some((entry) => entry.id === 'average_f') ? 'average_f' : 'average_m',
    attack: pure.interaction.DUEL_ATTACKS[0]!,
    defence: 'receive' as pure.interaction.DuelDefenceChoice,
  }
  /** Every interaction the area checks: the declared ones and each duel (attack x defence); the fight plays as one entry (`DUEL_ID`), its attack and defence picked apart. */
  const CHECKED = [...INTERACTIONS, ...pure.interaction.DUEL_INTERACTIONS]
  /** The interaction an entry of the selector plays: the fight is the duel of the attack and defence picked, at the skill picked. */
  const interactionOf = (id: string): pure.interaction.BodyInteraction =>
    id === pure.interaction.DUEL_ID ? pure.interaction.duelInteraction(pairSettings.attack, pairSettings.defence, settings.skill) : (INTERACTIONS.find((entry) => entry.id === id) ?? INTERACTIONS[0]!)
  /** Whether the stage plays an interaction (the category `interactions` is picked). */
  let pairMode = false
  /** The assisted mode (null outside it): the action pressed, when it was pressed on the pair's clock, which body takes which role and each body's wait pose (at rest, the head towards the other). */
  let assist: { actionId: string; startedAt: number; order: number[]; idle: Float64Array[]; phase: 'in' | 'play' | 'out' | 'idle' } | null = null
  /** The distance the pair keeps in the assisted mode, read once for these two bodies and skill (it asks the five strikes what they want). */
  let assistDistance: { key: string; value: number } | null = null
  let actorIsA = true
  let pair: { bodies: Mannequin[]; skeletons: pure.Skeleton[]; staged: pure.interaction.StagedInteraction; group: THREE_NS.Group; poses: Float64Array[]; posed: pure.PosedSkeleton[] } | null = null
  /** The key of the staging the pair plays now (`StageWant.key`). */
  let pairKey = ''
  /** The pair faces across x (seen side on from the front camera); `turn` turns the pair about the stage's centre on top of it. */
  const PAIR_YAW = Math.PI / 2
  let gridStatus = ''
  const skeletonOfBody = skeletonOfMannequinBody
  const skeletonOf = (id: MannequinBodyId): pure.Skeleton => skeletonOfBody(MANNEQUIN_ROW.find((entry) => entry.id === id)!)

  // ---- the heavy solves off the frame (CLAUDE.md §14): a ground clip's keys and an interaction's staging take 0.05 to 27 s a body ----------------------------------------
  const offFrame = createOffFrame(() => host?.workers, 'mannequin area')
  /** The fall clips of the bodies about, asked as they come in, have a count of their own too: neither `ready()` nor `play.ready()` waits for them. */
  const aheadFrame = createOffFrame(() => host?.workers, 'mannequin area')
  /** The fallback here solves on the area's own skeletons, reusing the postures a body already solved. */
  const solveOff = offFrame.solve
  /** The ground clips asked for each body and not back yet. */
  const asked = new WeakMap<pure.Skeleton, Set<string>>()
  /**
   * How many of these bodies (each once) still lack the keys of the ground clip `id` (0 for an animation that is not a ground clip, or keys already there); the missing ones are
   * asked for off the frame (once each), and the area moves on (`groundArrived`) as each comes back.
   */
  const askGround = (skeletons: readonly pure.Skeleton[], id: string): number => {
    let missing = 0
    for (const skeleton of new Set(skeletons)) {
      if (!pure.ground.isGroundAnimation(animationById(skeleton, id)) || pure.ground.groundKeysReady(skeleton, id)) continue
      missing++
      let mine = asked.get(skeleton)
      if (!mine) {
        mine = new Set()
        asked.set(skeleton, mine)
      }
      if (mine.has(id)) continue
      mine.add(id)
      const ids = mine
      solveOff(
        pure.groundKeysKind,
        { measures: skeleton.measures, clip: id },
        () => ({ clip: id, keys: (animationById(skeleton, id) as pure.ground.GroundAnimation).keys }),
        () => settings.sequence === id,
        (out) => {
          pure.ground.seedGroundKeys(skeleton, out.clip, out.keys)
          groundArrived()
        },
        () => ids.delete(id),
      )
    }
    return missing
  }
  /** The reach has an off-frame count of its own: `ready()` waits for it, the play mode (`play.ready()`) does not. */
  const reachFrame = createOffFrame(() => host?.workers, 'mannequin area')
  /** The row bodies whose joint reach is asked for and not back yet. */
  const reachAsked = new WeakSet<pure.Skeleton>()
  /** The joint reach of each row body that lacks it asked for off the frame (once each); the row is laid again once all are back (`reachArrived`). */
  const askReach = (): void => {
    for (const skeleton of new Set(rowSkeletons)) {
      if (knownReachOf(skeleton) !== undefined || reachAsked.has(skeleton)) continue
      reachAsked.add(skeleton)
      reachFrame.solve(
        pure.jointReachKind,
        { measures: skeleton.measures },
        () => reachOf(skeleton),
        () => rowSkeletons.includes(skeleton),
        (out) => {
          seedReach(skeleton, out)
          reachArrived()
        },
        () => reachAsked.delete(skeleton),
      )
    }
  }
  /**
   * A body's joint reach came back: once every row body has its own, the row and what stands in front of it are laid again by them, in one move (the keys of the clip playing
   * keep their travel). Until then the row keeps the provisional reaches.
   */
  const reachArrived = (): void => {
    if (rowSkeletons.length === 0 || rowSkeletons.some((skeleton) => knownReachOf(skeleton) === undefined)) return
    const joints = rowSkeletons.map((skeleton) => knownReachOf(skeleton)!)
    if (joints.every((joint, i) => joint === rowJoints[i])) return
    rowJoints = joints
    reserveRow()
    // with a pair on the stage the label is the pair's: only the pair and its label move with the row
    if (!pairMode) return placeStage()
    if (stage) stage.root.position.z = stageZOf()
    if (pair) pair.group.position.z = stageZOf()
    if (label) label.position.z = stageZOf()
  }
  /** What the status line says while something is solved (`preparando 3/10`), '' with nothing pending. */
  let preparing = ''
  const setPreparing = (words: string): void => {
    if (words === preparing) return
    preparing = words
    caption = ''
  }
  /** The status of the ground clip picked: how many of the bodies on show (the stage's and the row's, each once) have its keys. */
  const groundStatus = (): void => {
    if (pairMode) return
    const bodies = [...new Set([...(stageSkeleton ? [stageSkeleton] : []), ...rowSkeletons])].filter((skeleton) => pure.ground.isGroundAnimation(animationById(skeleton, settings.sequence)))
    const ready = bodies.filter((skeleton) => pure.ground.groundKeysReady(skeleton, settings.sequence)).length
    setPreparing(ready < bodies.length ? `${text.preparing} ${ready}/${bodies.length}` : '')
  }
  // --- the animation catalogue: the category and the animation selectors read it; the demo sequences are one category of it -------------------------------
  const locale: 'en' | 'pt-BR' = options.locale === 'en' ? 'en' : 'pt-BR'
  /** The obstacle in front of the stage body and the move that crosses it (the control 'Obstáculo'). */
  const obstacle = options.obstacles ? createObstacleStage(options.obstacles, locale) : null
  /** Why the stage body does not do the obstacle move (it stays at rest), or null. */
  let notice: string | null = null
  const sequencesOf = (skeleton: pure.Skeleton): readonly pure.BodyAnimation[] => [...pure.bodyAnimationsOf(skeleton, settings.skill), ...pure.ground.groundAnimationsOf(skeleton)]
  /** The ground volume of a body and the clip when the animation puts the whole body on the floor, else null (the soles). */
  const floorOf = (skeleton: pure.Skeleton, animation: pure.BodyAnimation | pure.ground.GroundAnimation): GroundFloor | null =>
    pure.ground.isGroundAnimation(animation) ? { volume: pure.ground.groundOf(skeleton).volume, animation } : null
  /** The catalogue as the selectors list it (the sweep of every joint is the same animation in every body: its keys come from the shared ranges). */
  const CATALOGUE = sequencesOf(skeletonOf(settings.body))
  const sequenceIds = CATALOGUE.map((animation) => animation.id)
  const categoryOf = (id: string): pure.AnimationCategory => (isObstacleMoveId(id) ? 'locomotion' : (CATALOGUE.find((animation) => animation.id === id)?.category ?? 'demo'))
  const animationOptions = (category: pure.AnimationCategory) => [
    ...CATALOGUE.filter((animation) => animation.category === category).map((animation) => ({ id: animation.id, name: animation.name[locale] })),
    // the moves that cross (or climb) the obstacle picked, listed with the locomotion
    ...(category === 'locomotion' && obstacle ? obstacle.moves.map((move) => ({ id: move.id, name: move.name })) : []),
  ]
  const categoryOptions = [
    ...pure.animationCategoriesIn(CATALOGUE).map((category) => ({ id: category, name: pure.ANIMATION_CATEGORIES[category][locale] })),
    { id: 'interactions', name: pure.ANIMATION_CATEGORIES.interactions[locale] },
  ]
  const interactionOptions = [...INTERACTIONS.map((interaction) => ({ id: interaction.id, name: interaction.name[locale] })), { id: pure.interaction.DUEL_ID, name: pure.interaction.DUEL_NAME[locale] }]
  const attackOptions = pure.interaction.DUEL_ATTACKS.map((attack) => ({ id: attack, name: CATALOGUE.find((animation) => animation.id === attack)?.name[locale] ?? attack }))
  const defenceOptions = pure.interaction.DUEL_DEFENCES.map((defence) => ({ id: defence, name: pure.interaction.DUEL_DEFENCE_NAMES[defence][locale] }))
  const animationById = (skeleton: pure.Skeleton, id: string): pure.BodyAnimation => {
    const all = sequencesOf(skeleton)
    if (isObstacleMoveId(id)) return all.find((animation) => animation.id === 'idle') ?? all[0]!
    return all.find((animation) => animation.id === id) ?? all[0]!
  }
  /** What the stage plays for `skeleton`: the obstacle move when it is the one picked (solved for the body, so the row, which would solve it for every body, plays the rest pose), else the animation. */
  const stageAnimationOf = (skeleton: pure.Skeleton, id: string): pure.BodyAnimation => {
    const kind = obstacle?.kindOf(id) ?? null
    if (!kind || !obstacle) {
      notice = null
      return animationById(skeleton, id)
    }
    const made = obstacle.animationFor(skeleton, animationById(skeleton, id), kind)
    notice = made?.notice ?? null
    return made?.animation ?? animationById(skeleton, id)
  }
  /** A category picked: the animation selector lists that category's animations and the first one plays. */
  const pickCategory = (category: pure.AnimationCategory): void => {
    if (category === 'interactions') return selectInteraction(pairSettings.interaction)
    if (pairMode) {
      leavePair()
      const first = animationOptions(category)[0]
      host?.bench?.patch('sequence', { options: animationOptions(category), value: first?.id ?? settings.sequence })
      if (first) select(first.id)
      return
    }
    if (categoryOf(settings.sequence) === category) return
    const first = animationOptions(category)[0]
    if (first) select(first.id)
  }

  const layerFlags = (): Record<string, boolean> => ({
    axes: host?.bench?.layer('axes') ?? false,
    centreOfMass: host?.bench?.layer('centre_of_mass') ?? false,
    support: host?.bench?.layer('support') ?? false,
    trails: host?.bench?.layer('trails') ?? false,
  })
  const applyLayers = (): void => {
    const flags = layerFlags()
    for (const mannequin of [...row, ...(stage ? [stage] : []), ...(pair?.bodies ?? [])]) mannequin.setLayers(flags)
    applyGrazing()
  }

  /** The body level of the slider (`BODY_LEVELS`, in order) on every body of the bench: the row's and the stage's. */
  const levelId = (): string => BODY_LEVELS[Math.round(settings.level)]!.id
  const applyLevel = (): void => {
    // the muscles over the organs are their own level ('combined'), not a toggle
    for (const mannequin of [...row, ...(stage ? [stage] : []), ...(pair?.bodies ?? [])]) mannequin.setLevel(levelId(), { intimateParts })
  }

  /** What the grazing layers changed, to put back: the room's lights' intensities and the sun's position, intensity and aim. */
  const dimmed = new Map<THREE_NS.Light, number>()
  let sun: { light: THREE_NS.DirectionalLight; position: THREE_NS.Vector3; intensity: number; aim: THREE_NS.Vector3 } | null = null
  const putBack = (): void => {
    for (const [light, intensity] of dimmed) light.intensity = intensity
    dimmed.clear()
    if (sun) {
      sun.light.position.copy(sun.position)
      sun.light.intensity = sun.intensity
      sun.light.target.position.copy(sun.aim)
      sun = null
    }
  }
  /**
   * The grazing layers: the room's sun (the lights have one owner, the LightBudget, which has no directional light, so none is made here) is moved to the side (+x) or above, nearly parallel to
   * the front of the bodies, at a strong intensity, with the room's other lights at a small share of theirs; off, everything back as it was.
   */
  const applyGrazing = (): void => {
    if (!host) return
    const mode = host.bench?.layer('grazing_side') ? 'grazing_side' : host.bench?.layer('grazing_top') ? 'grazing_top' : null
    if (!mode) return putBack()
    let root: THREE_NS.Object3D = host.scene as THREE_NS.Object3D
    while (root.parent) root = root.parent
    root.traverse((object) => {
      const light = object as THREE_NS.Light
      if (!light.isLight) return
      const directional = light as THREE_NS.DirectionalLight
      if (directional.isDirectionalLight && !sun) {
        sun = { light: directional, position: directional.position.clone(), intensity: directional.intensity, aim: directional.target.position.clone() }
      }
      if (sun?.light === light) return
      if (!dimmed.has(light)) dimmed.set(light, light.intensity)
      light.intensity = dimmed.get(light)! * OTHER_LIGHTS_SHARE
    })
    if (sun) {
      sun.light.position.set(...GRAZING_FROM[mode])
      sun.light.target.position.set(...GRAZING_AIM)
      sun.light.target.updateMatrixWorld()
      sun.light.intensity = GRAZING_INTENSITY
    }
  }

  const drawLabel = (THREE: Three, target: THREE_NS.Sprite | null, words: string | readonly string[]): void => {
    if (!target) return
    const canvas = document.createElement('canvas')
    canvas.width = 512
    const lines = typeof words === 'string' ? [words] : words
    canvas.height = 36 + lines.length * 40
    const context = canvas.getContext('2d')
    if (context) {
      context.fillStyle = 'rgba(20,20,20,0.75)'
      context.fillRect(0, 0, 512, canvas.height)
      context.fillStyle = '#ffffff'
      context.font = '30px sans-serif'
      lines.forEach((line, k) => context.fillText(line, 12, 44 + k * 40))
    }
    const material = target.material as THREE_NS.SpriteMaterial
    material.map?.dispose()
    material.map = new THREE.CanvasTexture(canvas)
    material.needsUpdate = true
  }

  /** The height scale behind the bodies: a slate board with a line every 10 cm, bolder every 50 cm, and the height written at every 50 cm each 1.2 m along it. */
  const buildBoard = (THREE: Three, scene: THREE_NS.Object3D): void => {
    const width = rowExtent() + 2 * BOARD_MARGIN
    const pixelsPerMetre = 220
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(width * pixelsPerMetre)
    canvas.height = Math.round(BOARD_HEIGHT * pixelsPerMetre)
    const context = canvas.getContext('2d')
    if (context) {
      context.fillStyle = '#5d6672'
      context.fillRect(0, 0, canvas.width, canvas.height)
      const yOf = (metres: number): number => canvas.height - metres * pixelsPerMetre
      for (let cm = 0; cm <= BOARD_HEIGHT * 100; cm += 10) {
        const major = cm % 50 === 0
        context.strokeStyle = major ? '#ffffff' : 'rgba(255,255,255,0.45)'
        context.lineWidth = major ? 3 : 1.5
        context.beginPath()
        context.moveTo(0, yOf(cm / 100))
        context.lineTo(canvas.width, yOf(cm / 100))
        context.stroke()
        if (major && cm > 0) {
          context.font = 'bold 30px sans-serif'
          context.fillStyle = '#ffffff'
          for (let x = 0.6; x < width; x += 1.2) context.fillText(`${(cm / 100).toFixed(1)} m`, x * pixelsPerMetre, yOf(cm / 100) - 6)
        }
      }
    }
    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    const material = new THREE.MeshBasicMaterial({ map: texture, color: context ? 0xffffff : 0x5d6672 })
    board = new THREE.Mesh(new THREE.PlaneGeometry(width, BOARD_HEIGHT), material)
    board.name = 'height-scale'
    board.position.set(0, BOARD_HEIGHT / 2, -BOARD_BEHIND)
    scene.add(board)
  }

  /** The row's width from the outer edge of the first body to the outer edge of the last, metres. */
  const rowExtent = (): number => (rowX.length > 0 ? rowX[rowX.length - 1]! - rowX[0]! + rowReaches[0]! + rowReaches[rowReaches.length - 1]! : 0)
  /** The stage in front of the row: past the farthest any row body goes (the labels hang below the floor, out of the way) and the stage body's own reach. */
  const stageZOf = (): number => {
    const own = rowDepths[MANNEQUIN_ROW.findIndex((entry) => entry.id === settings.body)]
    return own === undefined ? 0 : Math.max(...rowDepths) + own
  }
  /** Whether the row waits at rest for the keys of the ground clip picked (asked for off the frame). */
  let rowPending = false
  const compileRow = (): void => {
    // the stage's body first: its keys are the ones looked at
    rowPending = askGround([...(MANNEQUIN_ROW.some((entry) => entry.id === settings.body) ? [skeletonOf(settings.body)] : []), ...rowSkeletons], settings.sequence) > 0
    if (rowPending) {
      rowCompiled = []
      rowFloors = rowSkeletons.map(() => null)
      row.forEach((mannequin, i) => mannequin.apply(rowRest[i]!))
    } else {
      rowCompiled = rowSkeletons.map((skeleton) => pure.compileSequence(skeleton, animationById(skeleton, settings.sequence)))
      rowFloors = rowSkeletons.map((skeleton, i) => floorOf(skeleton, rowCompiled[i]!.sequence as pure.BodyAnimation))
    }
    reserveRow()
    groundStatus()
  }
  /** The stage body, its label and the obstacle placed in front of the row. */
  const placeStage = (): void => {
    if (stage) stage.root.position.z = stageZOf()
    if (stageSkeleton) label?.position.set(0, stageSkeleton.measures.stature + 0.3, stageZOf())
    obstacle?.place(stageZOf(), yaw)
  }
  /** A body's keys came back: the row plays once every row body has them (laid again by the clip's travel, the stage in front of it), the stage body once it has its own. */
  const groundArrived = (): void => {
    if (!shown || pairMode) return
    if (rowPending && askGround(rowSkeletons, settings.sequence) === 0) {
      compileRow()
      placeStage()
    }
    if (!compiled && stage) compileStage()
    groundStatus()
  }
  /**
   * What each row body reserves, from the animation that is playing: the standing sweep and the skin, and the travel of the ground clip over the floor (a roll goes metres from the
   * mark). The row is spaced by it along x and the stage stands past it along z, so no body's sweep enters another's whichever animation plays. The bodies, labels and board follow
   * when they are laid.
   */
  const reserveRow = (): void => {
    const sweeps = rowFloors.map((floor, i) => (floor ? groundSweepOf(rowSkeletons[i]!, floor.animation) : { x: 0, z: 0 }))
    rowReaches = rowJoints.map((joint, i) => Math.max(joint, sweeps[i]!.x) + rowSkins[i]!)
    rowDepths = rowJoints.map((joint, i) => Math.max(joint, sweeps[i]!.z) + rowSkins[i]!)
    rowX = rowCentres(rowReaches)
    if (rowLabels.length !== row.length) return
    row.forEach((mannequin, i) => {
      mannequin.root.position.x = rowX[i]!
      rowLabels[i]!.position.x = rowX[i]!
    })
    if (host && board) {
      // the new board stays as the old one was: the play mode keeps it put away
      const { visible } = board
      removeBoard(host.scene as THREE_NS.Object3D)
      buildBoard(host.THREE as Three, host.scene as THREE_NS.Object3D)
      board!.visible = visible
    }
  }
  const removeBoard = (scene: THREE_NS.Object3D): void => {
    if (!board) return
    scene.remove(board)
    ;(board.material as THREE_NS.MeshBasicMaterial).map?.dispose()
    discardObject3D(board)
    board = null
  }

  // --- the weapon in hand: the selectors list what the animation's blows use ------------------------------------------------------------------------------
  const choicesNow = () => options.tools?.toolsFor(settings.sequence) ?? []
  const choiceNow = () => choicesNow().find((entry) => entry.id === settings.weapon)
  /** A selector with nothing to pick (an animation no tool plays) holds one entry that names that: the bench lists at least one. */
  const orNone = (list: { id: string; name: string }[]): { id: string; name: string }[] => (list.length > 0 ? list : [{ id: '', name: text.nothing }])
  const blowOptions = () => orNone((choiceNow()?.blows ?? []).map((blow) => ({ id: blow.id, name: blow.name[locale] })))
  const handsOptions = () => orNone((choiceNow()?.hands ?? []).map((count) => ({ id: String(count), name: count === 1 ? text.oneHand : text.twoHands })))
  const handedOptions = () => [{ id: 'R', name: text.right }, { id: 'L', name: text.left }]
  const weaponOptions = () => orNone(choicesNow().map((entry) => ({ id: entry.id, name: entry.name[locale] })))
  /** The choices a new animation, weapon or hand count leaves valid: the weapon the animation uses, the hands it is held in, the blow it makes. */
  const settleTool = (): void => {
    const choices = choicesNow()
    if (!choices.some((entry) => entry.id === settings.weapon)) settings.weapon = choices[0]?.id ?? ''
    const choice = choiceNow()
    if (choice && !choice.hands.includes(settings.hands)) settings.hands = choice.hands[0]!
    if (choice && !choice.blows.some((blow) => blow.id === settings.blow)) settings.blow = choice.blows[0]?.id ?? ''
  }
  const patchTool = (): void => {
    host?.bench?.patch('weapon', { options: weaponOptions(), value: settings.weapon })
    host?.bench?.patch('hands', { options: handsOptions(), value: choiceNow() ? String(settings.hands) : '' })
    host?.bench?.patch('blow', { options: blowOptions(), value: settings.blow })
  }
  const holdRig = (skeleton: pure.Skeleton, mannequin: Mannequin): HeldRig | null =>
    options.tools && choiceNow() ? createHeldRig(skeleton, mannequin, options.tools.create(host?.THREE, settings.weapon, settings.handed, settings.hands)) : null
  const clearRigs = (): void => {
    stageRig?.dispose()
    stageRig = null
    for (const rig of rowRigs) rig?.dispose()
    rowRigs = []
  }
  /** The bodies of the row take the weapon of the settings (or lose it). */
  const rebuildRowRigs = (): void => {
    for (const rig of rowRigs) rig?.dispose()
    rowRigs = row.map((mannequin, index) => holdRig(rowSkeletons[index]!, mannequin))
  }
  /** The bodies get the weapon of the settings (or lose it when the animation has none). */
  const rebuildRigs = (): void => {
    settleTool()
    stageRig?.dispose()
    stageRig = null
    if (stage && stageSkeleton) stageRig = holdRig(stageSkeleton, stage)
    rebuildRowRigs()
  }
  const share = (time: number): number => {
    const phase = time / compiledDuration
    return phase - Math.floor(phase)
  }

  /** The bodies of the chosen group, their labels and the height board, laid out by the reach of each. */
  const buildRow = (THREE: Three, scene: THREE_NS.Object3D): void => {
    rowLabels = []
    rowSkeletons = MANNEQUIN_ROW.map((body) => skeletonOf(body.id))
    rowPoses = rowSkeletons.map((skeleton) => pure.createPose(skeleton))
    rowPosed = rowSkeletons.map((skeleton) => pure.createPosedSkeleton(skeleton))
    rowRest = rowSkeletons.map((skeleton) => {
      const rest = pure.createPosedSkeleton(skeleton)
      pure.poseSkeleton(skeleton, pure.createPose(skeleton), rest)
      return rest
    })
    row = MANNEQUIN_ROW.map((_, index) => {
      const mannequin = createMannequin(rowSkeletons[index]!, { THREE, chestProfile: 'auto', hair: defaultHairOf(MANNEQUIN_ROW[index]!) })
      mannequin.apply(rowRest[index]!)
      return mannequin
    })
    // how far each body goes from its axis in any sequence: the joints' reach over the sequences, plus the skin, read on the drawn body at rest (its box beyond its joints at rest)
    const box = new THREE.Box3()
    // the reach over every animation takes 2 to 3 s a body: the row is spaced by a provisional reach that covers it (by stature) and by the animations' once every body's comes back (`askReach`)
    rowJoints = rowSkeletons.map((skeleton) => knownReachOf(skeleton) ?? pure.provisionalReachOf(skeleton))
    rowSkins = row.map((mannequin, index) => {
      mannequin.root.updateMatrixWorld(true)
      box.setFromObject(mannequin.root)
      const restReach = pure.restReachOf(rowSkeletons[index]!)
      return Math.max(0, Math.max(-box.min.x, box.max.x, -box.min.z, box.max.z) - restReach)
    })
    compileRow()
    askReach()
    settleTool()
    rowRigs = row.map((mannequin, index) => holdRig(rowSkeletons[index]!, mannequin))
    buildBoard(THREE, scene)
    row.forEach((mannequin, index) => {
      const x = rowX[index]!
      mannequin.root.position.set(x, 0, 0)
      scene.add(mannequin.root)
      // the label hangs below the floor line in front of the feet (never over them), readable from the front camera
      const text = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false }))
      text.scale.set(1, 156 / 512, 1)
      text.position.set(x, -0.17, 0.55)
      text.renderOrder = 30
      scene.add(text)
      drawLabel(THREE, text, bodyLabel(MANNEQUIN_ROW[index]!))
      rowLabels.push(text)
    })
  }

  const clearRow = (scene: THREE_NS.Object3D): void => {
    for (const rig of rowRigs) rig?.dispose()
    rowRigs = []
    for (const mannequin of row) {
      scene.remove(mannequin.root)
      mannequin.dispose()
    }
    row = []
    rowSkeletons = []
    rowCompiled = []
    rowFloors = []
    rowPoses = []
    rowPosed = []
    rowRest = []
    rowReaches = []
    rowDepths = []
    rowJoints = []
    rowSkins = []
    rowX = []
    for (const sprite of rowLabels) {
      scene.remove(sprite)
      ;(sprite.material as THREE_NS.SpriteMaterial).map?.dispose()
      discardObject3D(sprite)
    }
    rowLabels = []
    removeBoard(scene)
  }

  /** A group of bodies picked: the row is rebuilt with its bodies, the body selector lists them, and the stage keeps its body when the group has it. */
  const pickGroup = (group: MannequinBodyGroup): void => {
    settings.group = group
    MANNEQUIN_ROW = mannequinRowOf(options.child, group)
    if (!MANNEQUIN_ROW.some((entry) => entry.id === settings.body)) settings.body = 'average_m'
    if (!host) return
    host.bench?.patch('body', { options: MANNEQUIN_ROW.map((entry) => ({ id: entry.id, name: entry.id })), value: settings.body })
    useBody(settings.body)
    if (!shown) return
    const THREE = host.THREE as Three
    const scene = host.scene as THREE_NS.Object3D
    clearRow(scene)
    buildRow(THREE, scene)
    buildStage(THREE, scene)
    applyLevel()
  }

  const buildStage = (THREE: Three, scene: THREE_NS.Object3D): void => {
    stageRig?.dispose()
    stageRig = null
    if (stage) {
      scene.remove(stage.root)
      stage.dispose()
    }
    stageSkeleton = skeletonOf(settings.body)
    stage = createMannequin(stageSkeleton, { THREE, hair: settings.hair, chestProfile: chest[stageSkeleton.measures.sex], chestVolume: chest.volume, chestSpacing: chest.spacing, chestLowerCurve: chest.lowerCurve, chestMotion: chest.motion, gluteVolume: chest.glutes })
    stage.root.position.set(0, 0, stageZOf())
    stage.root.rotation.y = yaw
    stage.root.visible = !pairMode
    label?.position.set(0, stageSkeleton.measures.stature + 0.3, stageZOf())
    scene.add(stage.root)
    posed.value = pure.createPosedSkeleton(stageSkeleton)
    pose.value = pure.createPose(stageSkeleton)
    compileStage()
    applyLayers()
    applyLevel()
  }
  /**
   * The stage body takes the animation picked: compiled now when its keys are there, else it stands at rest until they come back (`groundArrived`), with the weapon of the
   * animation in its hands once it plays.
   */
  const compileStage = (): void => {
    if (!stage || !stageSkeleton || !posed.value || !pose.value) return
    stageRig?.dispose()
    stageRig = null
    settings.time = 0
    const buildObstacle = (): void => {
      if (obstacle && host) obstacle.build(host.THREE as Three, host.scene as THREE_NS.Object3D, stageSkeleton!, stageZOf(), yaw, obstacle.kindOf(settings.sequence) ?? obstacle.move)
    }
    if (askGround([stageSkeleton], settings.sequence) > 0) {
      compiled = null
      stageFloor = null
      buildObstacle()
      pose.value.set(pure.createPose(stageSkeleton))
      pure.poseSkeleton(stageSkeleton, pose.value, posed.value)
      stage.apply(posed.value)
      groundStatus()
      return
    }
    compiled = pure.compileSequence(stageSkeleton, stageAnimationOf(stageSkeleton, settings.sequence))
    buildObstacle()
    stageFloor = floorOf(stageSkeleton, compiled.sequence as pure.BodyAnimation)
    compiledDuration = Math.max(1e-6, (compiled.sequence as pure.BodyAnimation).duration)
    settleTool()
    stageRig = holdRig(stageSkeleton, stage)
  }

  // The preview uses the guard's three-second breathing cycle and stays in phase when seeking.
  const inhaleAt = (seconds: number): number => (1 - Math.cos((2 * Math.PI * seconds) / 3)) / 2
  const step = (dt: number): void => {
    const tissueSeconds = settings.paused ? 0 : dt
    if (pair) {
      if (!settings.paused) settings.time += dt * settings.speed
      let words = ''
      const inhale = inhaleAt(settings.time)
      if (assist) {
        // the wait is the rest pose breathing, the head towards the other body; a press settles the bodies into the action's first pose, plays it and settles them back to the wait
        const when = assistedPhaseOf(settings.time - assist.startedAt, pair.staged.interaction.duration)
        assist.phase = when.phase
        for (let i = 0; i < pair.bodies.length; i++) {
          const role = assist.order.indexOf(i)
          const pose = pair.poses[i]!
          const idle = assist.idle[i]!
          const sampled = pure.sampleSequence(pair.staged.compiled[role]!, when.local, pose)
          for (let slot = 0; slot < pose.length; slot++) pose[slot] = idle[slot]! + (pose[slot]! - idle[slot]!) * when.weight
          pure.poseSkeleton(pair.skeletons[i]!, pose, pair.posed[i]!)
          pair.bodies[i]!.apply(pair.posed[i]!, inhale, 0, 0, tissueSeconds)
          pair.bodies[i]!.setEyelids(sampled.lids)
          if (role === 0 && when.phase === 'play') words = sampled.label
        }
      }
      for (let i = 0; i < pair.bodies.length && !assist; i++) {
        const sampled = pure.sampleSequence(pair.staged.compiled[i]!, settings.time, pair.poses[i]!)
        pure.poseSkeleton(pair.skeletons[i]!, pair.poses[i]!, pair.posed[i]!)
        pair.bodies[i]!.apply(pair.posed[i]!, inhale, 0, 0, tissueSeconds)
        pair.bodies[i]!.setEyelids(sampled.lids)
        if (i === 0) words = sampled.label
      }
      // while the action pressed is solved the caption says so
      if (preparing) words = preparing
      if (words !== caption) {
        caption = words
        const interaction = pair.staged.interaction
        if (host) drawLabel(host.THREE as Three, label, preparing || `${interaction.name[locale]}: ${interaction.captions[words]?.[locale] ?? words}`)
      }
      return
    }
    if (pairMode) {
      // the pair's staging is solved off the frame: the stage is empty until it is back
      if (preparing !== caption) {
        caption = preparing
        if (host) drawLabel(host.THREE as Three, label, preparing)
      }
      return
    }
    if (!stage || !pose.value || !posed.value || !stageSkeleton) return
    if (!compiled) {
      // the stage body stands at rest until its keys come back; the caption says how many bodies have theirs
      if (preparing !== caption) {
        caption = preparing
        if (host) drawLabel(host.THREE as Three, label, preparing)
      }
      return
    }
    if (!settings.paused) settings.time += dt * settings.speed
    const inhale = inhaleAt(settings.time)
    const { lids, label: words } = pure.sampleSequence(compiled, settings.time, pose.value)
    pure.poseSkeleton(stageSkeleton, pose.value, posed.value, stageFloor === null ? pure.standOf(compiled.sequence) : false)
    if (stageFloor) pure.ground.placeGroundFrame(stageFloor.volume, stageFloor.animation, settings.time, posed.value)
    stageRig?.apply(pose.value, posed.value, stageRig.tool.motionOf(settings.blow) ?? null, share(settings.time))
    // Two footfalls per locomotion cycle, with a small delay after contact. Seeking samples the same deformation as playback.
    const gait = softTissueGait(settings.sequence)
    const phase = gait ? (2 * Math.PI * settings.time) / compiled.sequence.duration : 0
    const bounce = gait * Math.sin(2 * phase - 0.65)
    const sway = gait * Math.sin(phase - 0.35)
    stage.apply(posed.value, inhale, bounce, sway, tissueSeconds)
    stage.setEyelids(lids)
    // while the row waits for its keys the caption says how many bodies have theirs
    const wanted = preparing || (notice ?? obstacle?.tooHigh() ?? words)
    if (wanted !== caption) {
      caption = wanted
      const animation = compiled.sequence as pure.BodyAnimation
      if (host) drawLabel(host.THREE as Three, label, preparing || (notice ?? obstacle?.tooHigh() ?? `${animation.name[locale] ?? animation.id}: ${pure.captionOf(animation, words, locale)}`))
    }
    if (!rowPlays || rowPending) return
    for (let i = 0; i < row.length; i++) {
      const rowBody = row[i]!
      const rowLids = pure.samplePose(rowCompiled[i]!, settings.time, rowPoses[i]!)
      pure.poseSkeleton(rowSkeletons[i]!, rowPoses[i]!, rowPosed[i]!, rowFloors[i] === null ? pure.standOf(rowCompiled[i]!.sequence) : false)
      if (rowFloors[i]) pure.ground.placeGroundFrame(rowFloors[i]!.volume, rowFloors[i]!.animation, settings.time, rowPosed[i]!)
      rowRigs[i]?.apply(rowPoses[i]!, rowPosed[i]!, rowRigs[i]!.tool.motionOf(settings.blow) ?? null, share(settings.time))
      rowBody.apply(rowPosed[i]!, inhale, bounce, sway, tissueSeconds)
      rowBody.setEyelids(rowLids)
    }
  }

  /** The obstacle control: the move that crosses the obstacle is listed with the locomotion and plays; no obstacle (or none that a move crosses) takes the list back to the walk. */
  const pickObstacle = (id: string): void => {
    if (!obstacle || !obstacle.pick(id)) return
    const THREE = host?.THREE as Three
    const scene = host?.scene as THREE_NS.Object3D
    const wasMove = isObstacleMoveId(settings.sequence)
    host?.bench?.patch('sequence', { options: animationOptions(categoryOf(wasMove ? 'walk' : settings.sequence)) })
    if (obstacle.moves.length > 0) select(obstacle.moves[0]!.id)
    else if (wasMove) select('walk')
    else if (host && shown) buildStage(THREE, scene)
    caption = ''
  }

  // ---- the play mode: the player walks as a mannequin among others (the row, the stage and the board are put away meanwhile) ------------------------------------------------
  const playMode: MannequinPlay | null = options.playerAvatar
    ? createMannequinPlay({ locale, host: () => (shown || playMode?.active ? host : null), slot: options.playerAvatar, solve: solveOff, ready: offFrame.ready, solveAhead: aheadFrame.solve, grid: GRID, skeletonOf: skeletonOfBody, skill: () => settings.skill, aimReadout: options.aimReadout ? createAimReadout(locale, () => host) : undefined, groinKick: options.groinKick, clinch: options.clinch, strikeStreet: (blow) => street?.strike(blow) ?? null, streetReaches: (blow) => street?.reaches(blow) ?? false, animationOf: (skeleton, id) => (pure.isKickClip(id) ? (pure.kickKeysReady(skeleton, id) ? pure.kickAnimationOf(skeleton, id) : undefined) : sequencesOf(skeleton).find((animation) => animation.id === id)) })
    : null
  // the street: walkers crossing in front of the player and the bumps, a mode of the play mode (its body, cameras and push): `mannequin-street.ts`
  const street: MannequinStreet | null = playMode ? createStreetMode({ play: playMode, host: () => host, ...(options.streetGround ? { ground: options.streetGround } : {}), grid: GRID, skeletonOf: skeletonOfBody, animationOf: (skeleton, id) => sequencesOf(skeleton).find((animation) => animation.id === id), solve: solveOff }) : null
  /** Shows or puts away what the area lays for its other modes: the row with its labels, the board, the stage body or pair, the caption and the obstacle. */
  const setClutter = (visible: boolean): void => {
    for (const object of [...row.map((mannequin) => mannequin.root), ...rowLabels, board, pair?.group, label, obstacle?.group]) if (object) object.visible = visible
    if (stage) stage.root.visible = visible && !pairMode
  }
  /** The player left the play mode by 'Jogar / sair': `defaultBody` does not put it back until it is pressed again or the area is opened anew. */
  let left = false
  const togglePlay = (): void => {
    if (!playMode) return
    if (playMode.active) playMode.exit()
    else playMode.enter()
    left = !playMode.active
    setClutter(!playMode.active)
  }
  /** `defaultBody`: puts the mannequin in as the room's body when this area is open (with the bodies about). */
  const keepBody = (): void => {
    if (!options.defaultBody || left || !playMode || playMode.active || !host) return
    if (shown) {
      // opening, the player is moved to the view after the area is laid: the bodies are laid round it where it ends
      const player = host.player()
      if (awaitedAt && Math.hypot(player.position[0] - awaitedAt.x, player.position[2] - awaitedAt.z) > 0.5) return
      awaitedAt = null
      playMode.enter()
      setClutter(false)
    }
  }

  // the bench's 9 mm: a ray from the camera at whatever mannequin is aimed at (mannequin-shoot.ts)
  const shooter = createMannequinShooter({ host: () => (shown || playMode?.active ? host : null) })

  const onChange = (change: BenchChange): void => {
    const THREE = host?.THREE as Three
    const scene = host?.scene as THREE_NS.Object3D
    if (change.kind === 'layer') return applyLayers()
    if (change.kind === 'action') {
      if (change.id === 'restart') settings.time = 0
      if (change.id === PLAY_TOGGLE) return togglePlay()
      if (change.id === WOUND_STROLL) return playMode?.toggleStroll()
      if (change.id === SHOOT_9MM) return void shooter.shoot()
      // the bout needs the play mode and its bodies about: entered first, the bout starts once they are laid
      if (change.id === PLAY_BOUT) {
        if (!playMode?.active) togglePlay()
        return void playMode?.toggleBout()
      }
      // the hand the player fights with (right-handed, orthodox; left-handed, southpaw), in play: the same as Shift+H
      if (change.id === HAND_TOGGLE) return void playMode?.setHandedness(playMode.handedness === 'right' ? 'left' : 'right')
      // in play the action buttons act on the body in front of the player, and the swap turns who acts
      if (change.id === ASSISTED_SWAP) return playMode?.active ? playMode.toggleTheyAct() : swapActor()
      if (change.id.startsWith(ASSISTED_PREFIX)) return void (playMode?.active ? playMode.act(change.id.slice(ASSISTED_PREFIX.length)) : act(change.id.slice(ASSISTED_PREFIX.length)))
      if (change.id === 'test_grid') void checkGrid()
      return
    }
    const value = change.value
    switch (change.id) {
      case PLAY_BODY:
        return playMode?.setBody(String(value))
      case WOUND_PLAYER:
      case WOUND_OTHER:
        return playMode?.setWound(change.id, String(value))
      case STREET_CONTROL:
        return street?.pick(String(value), () => setClutter(false))
      case 'obstacle':
        return pickObstacle(String(value))
      case 'category':
        return pickCategory(String(value) as pure.AnimationCategory)
      case 'sequence':
        if (pairMode) return selectInteraction(String(value))
        settings.sequence = String(value)
        compileRow()
        settleTool()
        patchTool()
        rebuildRowRigs()
        if (shown) buildStage(THREE, scene)
        return
      case 'skill':
        settings.skill = String(value) as pure.SkillLevel
        compileRow()
        if (shown) buildStage(THREE, scene)
        if (pairMode && shown) buildPair(THREE, scene)
        return
      case 'attack':
        pairSettings.attack = String(value)
        if (pairMode && shown) buildPair(THREE, scene)
        return
      case 'defence':
        pairSettings.defence = String(value) as pure.interaction.DuelDefenceChoice
        if (pairMode && shown) buildPair(THREE, scene)
        return
      case 'group':
        return pickGroup(String(value) as MannequinBodyGroup)
      case 'body_a':
        pairSettings.a = String(value)
        if (pairMode && shown) buildPair(THREE, scene)
        return
      case 'body_b':
        pairSettings.b = String(value)
        if (pairMode && shown) buildPair(THREE, scene)
        return
      case 'body':
        useBody(String(value) as MannequinBodyId)
        if (shown) buildStage(THREE, scene)
        return
      case 'intimate_parts':
        intimateParts = value === true
        return applyLevel()
      case 'chest_lower_curve':
      case 'chest_spacing':
      case 'glute_volume':
      case 'female':
      case 'male':
      case 'chest_volume':
      case 'chest_motion': {
        if (change.id === 'chest_lower_curve') chest.lowerCurve = Number(value)
        else if (change.id === 'chest_spacing') chest.spacing = Number(value)
        else if (change.id === 'glute_volume') chest.glutes = Number(value)
        else if (change.id === 'chest_volume') chest.volume = Number(value)
        else if (change.id === 'chest_motion') chest.motion = Number(value)
        else {
          const profile = String(value) as ChestProfile | 'auto'
          if (profile !== 'auto' && !PROFILES_BY_SEX[change.id].includes(profile)) return
          chest[change.id] = profile
          if (stageSkeleton?.measures.sex !== change.id) return
        }
        if (shown && !pairMode) {
          const time = settings.time
          buildStage(THREE, scene)
          settings.time = time
          step(0)
        }
        return
      }
      case 'hair':
        settings.hair = String(value) as HairStyle
        stage?.setHair(settings.hair)
        return
      case 'level':
        settings.level = Number(value) - 1
        return applyLevel()
      case 'speed':
        settings.speed = Number(value)
        return
      case 'weapon':
        settings.weapon = String(value)
        settings.blow = ''
        break
      case 'hands':
        settings.hands = Number(value) === 1 ? 1 : 2
        break
      case 'handed':
        settings.handed = value === 'L' ? 'L' : 'R'
        break
      case 'blow':
        settings.blow = String(value)
        return
      default:
        return
    }
    // the weapon, the hands or the handedness changed: the bodies take the new weapon (its model and its grip), the selectors follow
    if (!shown) return
    rebuildRigs()
    patchTool()
  }

  const select = (sequenceId: string): void => {
    // an animation of another category (from the page or a check): both selectors follow it
    const category = categoryOf(sequenceId)
    if (pairMode) {
      leavePair()
      host?.bench?.patch('category', { value: category })
      host?.bench?.patch('sequence', { options: animationOptions(category), value: sequenceId })
    } else if (category !== categoryOf(settings.sequence)) {
      host?.bench?.patch('category', { value: category })
      host?.bench?.patch('sequence', { options: animationOptions(category), value: sequenceId })
    }
    settings.sequence = sequenceId
    compileRow()
    settleTool()
    patchTool()
    rebuildRowRigs()
    if (host && shown) buildStage(host.THREE as Three, host.scene as THREE_NS.Object3D)
  }

  const choice = (id: string, name: string, ids: readonly string[], fallback: string): ModuleControl => ({ kind: 'choice', id, name, options: ids.map((optionId) => ({ id: optionId, name: optionId })), default: fallback })
  const bodyOf = (id: MannequinBodyId): MannequinBody => MANNEQUIN_ROW.find((entry) => entry.id === id)!
  const language = (options.locale ?? 'pt-BR') as 'en' | 'pt-BR'
  /** Puts a body on the stage's settings: the selector offers the cuts that fit it, and the cut chosen stays if it fits, otherwise the body's own. */
  const useBody = (id: MannequinBodyId): void => {
    settings.body = id
    const body = bodyOf(id)
    if (!hairCutsFor(wearerOf(body)).includes(settings.hair)) settings.hair = defaultHairOf(body)
    host?.bench?.patch('hair', { options: hairOptions(body), value: settings.hair })
  }
  /** The cuts that fit a body, named in the locale. */
  const hairOptions = (body: MannequinBody): { id: string; name: string }[] => hairCutsFor(wearerOf(body)).map((id) => ({ id, name: hairCutOf(id).name[language] ?? id }))

  /** Takes the pair off the stage (its bodies disposed) and leaves the stage body as it was. */
  const clearPair = (scene: THREE_NS.Object3D): void => {
    if (!pair) return
    scene.remove(pair.group)
    for (const body of pair.bodies) body.dispose()
    discardObject3D(pair.group)
    pair = null
    pairKey = ''
  }
  /** The staging of an interaction for two bodies: the cache's key, the interaction, which body takes each role (`order[role]` is the pair's index) and the job that solves it. */
  type StageWant = { readonly key: string; readonly interaction: pure.interaction.BodyInteraction; readonly order: readonly number[]; readonly job: pure.StageInteractionJob; readonly assisted: string | null }
  /** The interactions staged, by `StageWant.key` (the interaction, the bodies in role order and the distance): a second press of the same action is instant. */
  const stagedCache = new Map<string, pure.interaction.StagedInteraction>()
  /** At most this many stagings are kept (the oldest goes first). */
  const STAGED_KEPT = 48
  const stagingAsked = new Set<string>()
  /** The interaction an entry of the selector plays, as plain data (the staging in a worker): the fight is the duel of the attack and defence picked, at the skill picked. */
  const refOf = (id: string): pure.InteractionRef =>
    id === pure.interaction.DUEL_ID
      ? { kind: 'duel', attack: pairSettings.attack, defence: pairSettings.defence, skill: settings.skill, stance: 'guard' }
      : { kind: 'catalogue', id: (INTERACTIONS.find((entry) => entry.id === id) ?? INTERACTIONS[0]!).id }
  const bodyIds = (): MannequinBodyId[] => [gridBody(pairSettings.a).id, gridBody(pairSettings.b).id]
  /** The interaction picked in the selector, at the distance it declares, A in the first role. */
  const declaredWant = (skeletons: readonly pure.Skeleton[]): StageWant => {
    const ref = refOf(pairSettings.interaction)
    return { key: JSON.stringify([ref, bodyIds(), 'declared']), interaction: interactionOf(pairSettings.interaction), order: [0, 1], job: { interaction: ref, measures: skeletons.map((skeleton) => skeleton.measures) }, assisted: null }
  }
  /** The action of the assisted mode, on the distance the pair keeps for every action (the mean the five strikes ask for), the acting body in the first role. */
  const assistedWant = (skeletons: readonly pure.Skeleton[]): StageWant => {
    const action = ASSISTED_ACTIONS.find((entry) => entry.id === assist!.actionId)!
    const order = actorIsA ? [0, 1] : [1, 0]
    const ids = bodyIds()
    const distanceKey = `${ids[0]}|${ids[1]}|${settings.skill}`
    const ref = action.refOf(settings.skill, pairSettings.defence)
    const distance = assistDistance?.key === distanceKey ? assistDistance.value : { meanOf: assistedDistanceRefs(settings.skill), measures: skeletons.map((skeleton) => skeleton.measures) }
    return {
      key: JSON.stringify([ref, order.map((index) => ids[index]), distanceKey]),
      interaction: action.interactionOf(settings.skill, pairSettings.defence),
      order,
      job: { interaction: ref, measures: order.map((index) => skeletons[index]!.measures), distance },
      assisted: distanceKey,
    }
  }
  /** The staging wanted, from the cache; or null, asked for off the frame (once), with `then` called when it is back. */
  const stagedOrAsk = (want: StageWant, skeletons: readonly pure.Skeleton[], then: () => void): pure.interaction.StagedInteraction | null => {
    const hit = stagedCache.get(want.key)
    if (hit) return hit
    setPreparing(`${text.preparing} 0/1`)
    if (stagingAsked.has(want.key)) return null
    stagingAsked.add(want.key)
    solveOff(
      pure.stageInteractionKind,
      want.job,
      () => {
        const distance = want.job.distance
        return pure.interaction.stagedKeysOf(
          pure.interaction.stageInteraction(want.interaction, want.order.map((index) => skeletons[index]!), typeof distance === 'object' ? pure.meanDistanceOf(distance) : distance),
        )
      },
      () => true,
      (solved) => {
        if (want.assisted && assistDistance?.key !== want.assisted) assistDistance = { key: want.assisted, value: solved.distance }
        stagedCache.set(want.key, pure.interaction.stagedInteractionOf(want.interaction, want.order.map((index) => skeletons[index]!), solved))
        if (stagedCache.size > STAGED_KEPT) stagedCache.delete(stagedCache.keys().next().value!)
        // the status: another staging still asked for keeps it, a single body's clip shows its own
        if (!pairMode) groundStatus()
        else if (stagingAsked.size <= 1) setPreparing('')
        then()
      },
      () => stagingAsked.delete(want.key),
    )
    return null
  }
  /** The two bodies of the interaction, staged by game-characters (placed, contacts solved against each other, heads turned), on the stage in place of the stage body. */
  const buildPair = (THREE: Three, scene: THREE_NS.Object3D): void => {
    clearPair(scene)
    const bodies = [gridBody(pairSettings.a), gridBody(pairSettings.b)]
    const skeletons = bodies.map(skeletonOfBody)
    const want = assist ? assistedWant(skeletons) : declaredWant(skeletons)
    // the staging is solved off the frame: the stage stays empty until it is back
    const staged = stagedOrAsk(want, skeletons, () => {
      if (host && shown && pairMode && !pair) buildPair(host.THREE as Three, host.scene as THREE_NS.Object3D)
    })
    if (stage) stage.root.visible = false
    if (!staged) return
    pairKey = want.key
    const group = new THREE.Group()
    group.name = 'interaction-pair'
    group.position.set(0, 0, stageZOf())
    group.rotation.y = PAIR_YAW + yaw
    const mannequins = skeletons.map((skeleton, i) => {
      const mannequin = createMannequin(skeleton, { THREE, chestProfile: 'auto', hair: defaultHairOf(bodies[i]!) })
      const placement = staged.participants[want.order.indexOf(i)]!.placement
      mannequin.root.position.set(placement.x, 0, placement.z)
      mannequin.root.rotation.y = placement.yaw
      group.add(mannequin.root)
      return mannequin
    })
    scene.add(group)
    pair = { bodies: mannequins, skeletons, staged, group, poses: skeletons.map((skeleton) => pure.createPose(skeleton)), posed: skeletons.map((skeleton) => pure.createPosedSkeleton(skeleton)) }
    label?.position.set(0, Math.max(...skeletons.map((skeleton) => skeleton.measures.stature)) + 0.3, stageZOf())
    caption = ''
    settings.time = 0
    if (assist) play(staged, want.order)
    applyLayers()
    applyLevel()
    step(0)
  }
  /** Back to one body on the stage: the pair goes, the stage body shows, the row plays with it again. */
  const leavePair = (): void => {
    if (!pairMode) return
    pairMode = false
    assist = null
    setPreparing('')
    if (host) clearPair(host.scene as THREE_NS.Object3D)
    if (stage) stage.root.visible = true
    rowPlays = true
  }
  /**
   * Stages the action pressed on the pair, on the distance the pair keeps (the bodies stay where they are): the acting body takes the first role. A staging not solved yet is
   * asked for off the frame and the bodies wait at rest until it is back.
   */
  const restage = (): void => {
    if (!pair || !assist) return
    const want = assistedWant(pair.skeletons)
    const staged = stagedOrAsk(want, pair.skeletons, () => {
      // back: played if it is still the action wanted and the pair is not playing it already
      if (pair && assist && pairKey !== want.key && assistedWant(pair.skeletons).key === want.key) restage()
    })
    if (!staged) {
      // the wait until it is back: the rest pose of the bodies where they stand
      if (assist.idle.length === 0) assist.idle = [0, 1].map((index) => pure.createPose(pair!.skeletons[index]!))
      assist.startedAt = Number.NEGATIVE_INFINITY
      assist.phase = 'idle'
      return
    }
    pairKey = want.key
    play(staged, want.order)
  }
  /** The pair plays a staging of the assisted mode: placed by it, from the wait. */
  const play = (staged: pure.interaction.StagedInteraction, order: readonly number[]): void => {
    if (!pair || !assist) return
    order.forEach((index, role) => {
      const { x, z, yaw } = staged.participants[role]!.placement
      pair!.bodies[index]!.root.position.set(x, 0, z)
      pair!.bodies[index]!.root.rotation.y = yaw
    })
    // the wait, by body: the rest pose (arms down, head and eyes straight: the bodies face each other, so they look at each other)
    assist.idle = [0, 1].map((index) => pure.createPose(pair!.skeletons[index]!))
    pair.staged = staged
    assist.order = [...order]
    assist.startedAt = settings.time
    assist.phase = 'in'
    caption = ''
  }
  /** The assisted mode: plays one action on the pair (entering the pair first when it is not on the stage). */
  const act = (actionId: string): void => {
    const action = ASSISTED_ACTIONS.find((entry) => entry.id === actionId)
    if (!action) return
    if (action.group === 'combat') {
      pairSettings.attack = action.id
      host?.bench?.patch('attack', { value: action.id })
    }
    const interactionId = action.group === 'combat' ? pure.interaction.DUEL_ID : action.id
    if (assist) assist.actionId = action.id
    else assist = { actionId: action.id, startedAt: 0, order: [0, 1], idle: [], phase: 'idle' }
    if (pair) {
      pairSettings.interaction = interactionId
      host?.bench?.patch('sequence', { value: interactionId })
      restage()
    } else selectInteraction(interactionId)
  }
  /** Changes which body of the pair acts; the action in hand plays again with the roles turned. */
  const swapActor = (): void => {
    actorIsA = !actorIsA
    if (assist && pair) restage()
  }
  /** Plays an interaction on the stage: the pair replaces the stage body and the row stands at rest beside it. */
  const selectInteraction = (id: string, a?: MannequinBodyId, b?: MannequinBodyId): void => {
    // a duel by its own id (`duel.<attack>.<defence>`) picks the fight with that attack and defence
    const [head, attack, defence] = id.split('.')
    if (head === pure.interaction.DUEL_ID && attack && defence) {
      pairSettings.attack = attack
      pairSettings.defence = defence as pure.interaction.DuelDefenceChoice
      host?.bench?.patch('attack', { value: attack })
      host?.bench?.patch('defence', { value: defence })
      id = pure.interaction.DUEL_ID
    }
    pairSettings.interaction = id
    if (a) pairSettings.a = a
    if (b) pairSettings.b = b
    if (!pairMode) {
      pairMode = true
      setPreparing('')
      host?.bench?.patch('category', { value: 'interactions' })
    }
    host?.bench?.patch('sequence', { options: interactionOptions, value: id })
    rowPlays = false
    row.forEach((mannequin, i) => mannequin.apply(rowRest[i]!))
    if (host && shown) buildPair(host.THREE as Three, host.scene as THREE_NS.Object3D)
  }
  /**
   * The interaction check on the whole grid (every body of every group, every ordered pair, both roles), a pair per frame so the page keeps drawing; the status line and the
   * console list the failing pairs (interaction, pair, check, frame, body, joint).
   */
  const checkGrid = (ids: readonly string[] = CHECKED.map((interaction) => interaction.id)): Promise<readonly pure.interaction.InteractionReport[]> => {
    const bodies = GRID.map((body) => ({ id: body.id, skeleton: pure.buildSkeleton(measuresOfBody(body)) }))
    const chosen = CHECKED.filter((interaction) => ids.includes(interaction.id))
    const jobs = chosen.flatMap((interaction) => bodies.flatMap((a) => bodies.map((b) => ({ interaction, a, b }))))
    const reports = new Map(chosen.map((interaction) => [interaction.id, { interaction: interaction.id, pairs: 0, frames: 0, refused: 0, failures: [] as pure.interaction.InteractionFailure[] }]))
    let done = 0
    return new Promise((resolve) => {
      const next = (): void => {
        const job = jobs[done]
        if (!job) {
          const all = [...reports.values()]
          const failing = new Set(all.flatMap((report) => report.failures.map((failure) => `${failure.interaction} | ${failure.pair}`)))
          gridStatus = `${all.reduce((sum, report) => sum + report.pairs, 0)} pairs, ${all.reduce((sum, report) => sum + report.frames, 0)} frames, ${failing.size} failing pairs`
          for (const report of all) for (const failure of report.failures) console.warn(pure.interaction.failureLine(failure))
          resolve(all)
          return
        }
        const report = reports.get(job.interaction.id)!
        report.pairs++
        const staged = pure.interaction.stageInteraction(job.interaction, [job.a.skeleton, job.b.skeleton])
        report.frames += pure.interaction.checkStaged(staged, [job.a.id, job.b.id], report.failures)
        done++
        gridStatus = `${done}/${jobs.length}`
        setTimeout(next, 0)
      }
      gridStatus = `0/${jobs.length}`
      setTimeout(next, 0)
    })
  }

  /** Lays the row, the caption and the stage in the host's scene: the host is opening this module's area. */
  const show = (): void => {
    if (!host || shown) return
    const THREE = host.THREE as Three
    const scene = host.scene as THREE_NS.Object3D
    shown = true
    buildRow(THREE, scene)
    void street?.warm() // its bodies baked for the GPU off the frame, before the street is laid (CLAUDE.md §14)
    label = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false }))
    label.scale.set(2.4, 0.3, 1)
    label.position.set(0, 2.3, 0)
    label.renderOrder = 30
    scene.add(label)
    buildStage(THREE, scene)
    applyLevel()
    if (pairMode) buildPair(THREE, scene)
  }
  /** Takes the row, the caption and the stage out of the host's scene (and its lights back): the host clears for another area, or the module is detached. */
  const hide = (): void => {
    if (!host || !shown) return
    street?.stop()
    playMode?.exit()
    left = false
    const scene = host.scene as THREE_NS.Object3D
    shown = false
    clearPair(scene)
    clearRow(scene)
    clearRigs()
    obstacle?.clear(scene)
    if (stage) scene.remove(stage.root)
    stage?.dispose()
    stage = null
    caption = ''
    putBack()
    if (label) {
      scene.remove(label)
      ;(label.material as THREE_NS.SpriteMaterial).map?.dispose()
      discardObject3D(label)
      label = null
    }
  }

  return {
    id: MANNEQUIN_AREA_ID,
    name: text.name,
    group: text.group,
    ground: { surface: 'concrete_slab' },
    items: () => [],
    area: (): ModuleArea => {
      show()
      const eye: [number, number, number] = [0, 1.4, Math.max(VIEW_MIN_DISTANCE, (VIEW_DISTANCE_PER_HALF_WIDTH * rowExtent()) / 2 + stageZOf())]
      awaitedAt = { x: eye[0], z: eye[2] }
      return { placements: [], view: { eye, target: [0, 0.95, stageZOf() / 2] } }
    },
    controls: (): ModuleControl[] => [
      ...(playMode?.controls(PLAY_TOGGLE, PLAY_BODY) ?? []),
      ...(street ? [streetControlOf(language)] : []),
      { kind: 'number', id: 'level', name: text.level, min: 1, max: BODY_LEVELS.length, step: 1, default: BODY_LEVELS.length },
      { kind: 'choice', id: 'category', name: text.category, options: categoryOptions, default: categoryOf('walk') },
      { kind: 'choice', id: 'sequence', name: text.sequence, options: animationOptions(categoryOf('walk')), default: 'walk' },
      ...(obstacle ? ([{ kind: 'choice', id: 'obstacle', name: language === 'en' ? 'Obstacle' : 'Obstáculo', options: obstacle.options, default: 'none' }] as ModuleControl[]) : []),
      { kind: 'choice', id: 'skill', name: text.skill, options: pure.SKILL_LEVELS.map((level) => ({ id: level, name: text.skills[level] })), default: pure.DEFAULT_SKILL },
      choice('group', text.groupOfBodies, MANNEQUIN_BODY_GROUPS, 'current'),
      choice('body', text.body, MANNEQUIN_ROW.map((entry) => entry.id), 'average_m'),
      ...(options.tools
        ? ([
            { kind: 'choice', id: 'weapon', name: text.weapon, options: weaponOptions(), default: settings.weapon },
            { kind: 'choice', id: 'blow', name: text.blow, options: blowOptions(), default: settings.blow },
            { kind: 'choice', id: 'hands', name: text.hands, options: handsOptions(), default: choiceNow() ? String(settings.hands) : '' },
            { kind: 'choice', id: 'handed', name: text.handed, options: handedOptions(), default: settings.handed },
          ] as ModuleControl[])
        : []),
      ...(['female', 'male'] as const).map((sex): ModuleControl => ({
        kind: 'choice', id: sex, default: chest[sex],
        name: language === 'en' ? (sex === 'female' ? 'Breast shape' : 'Pectoral shape') : (sex === 'female' ? 'Formato dos seios' : 'Formato do peitoral'),
        options: [{ id: 'auto', name: language === 'en' ? 'Match body' : 'Automático pelo corpo' }, ...PROFILES_BY_SEX[sex].map(id => ({ id, name: CHEST_PROFILES[id][language === 'en' ? 'en' : 'pt'] }))],
      })),
      { kind: 'boolean', id: 'intimate_parts', name: language === 'en' ? 'Show intimate parts' : 'Mostrar partes íntimas', default: intimateParts },
      { kind: 'number', id: 'chest_lower_curve', name: language === 'en' ? 'Lower breast curve (Lifted)' : 'Curva inferior dos seios (Elevados)', min: 0, max: 3, step: 0.1, default: chest.lowerCurve },
      { kind: 'number', id: 'chest_spacing', name: language === 'en' ? 'Breast spacing' : 'Distância entre os seios', min: -0.2, max: 0.3, step: 0.05, default: chest.spacing },
      { kind: 'number', id: 'chest_volume', name: language === 'en' ? 'Chest volume' : 'Volume do peito', min: 0.6, max: 1.6, step: 0.1, default: chest.volume },
      { kind: 'number', id: 'chest_motion', name: language === 'en' ? 'Chest motion' : 'Balanço do peito', min: 0, max: 2, step: 0.1, default: chest.motion },
      { kind: 'number', id: 'glute_volume', name: language === 'en' ? 'Gluteal volume (female)' : 'Volume dos glúteos (fem.)', min: 0, max: 1.6, step: 0.1, default: chest.glutes },
      { kind: 'choice', id: 'hair', name: text.hair, options: hairOptions(bodyOf(settings.body)), default: settings.hair },
      { kind: 'number', id: 'speed', name: text.speed, min: 0, max: 3, step: 0.25, default: 1 },
      { kind: 'action', id: 'restart', name: 'restart' },
      { kind: 'action', id: SHOOT_9MM, name: locale === 'en' ? 'Shoot 9 mm (.)' : 'Atirar 9 mm (.)' },
      choice('body_a', text.bodyA, GRID.map((entry) => entry.id), pairSettings.a),
      choice('body_b', text.bodyB, GRID.map((entry) => entry.id), pairSettings.b),
      { kind: 'choice', id: 'attack', name: text.attack, options: attackOptions, default: pairSettings.attack },
      { kind: 'choice', id: 'defence', name: text.defence, options: defenceOptions, default: pairSettings.defence },
      ...ASSISTED_ACTIONS.map((action): ModuleControl => ({ kind: 'action', id: ASSISTED_PREFIX + action.id, name: `${action.group === 'combat' ? (locale === 'en' ? 'Fight' : 'Luta') : locale === 'en' ? 'Social' : 'Social'}: ${action.name[locale]}` })),
      { kind: 'action', id: ASSISTED_SWAP, name: locale === 'en' ? 'Swap who acts (A/B)' : 'Trocar quem age (A/B)' },
      { kind: 'action', id: HAND_TOGGLE, name: locale === 'en' ? 'Fight left-handed / right-handed (Shift+H)' : 'Lutar canhoto / destro (Shift+H)' },
      { kind: 'action', id: 'test_grid', name: text.testGrid },
    ],
    layers: (): ModuleLayer[] => (['axes', 'centre_of_mass', 'support', 'trails', 'grazing_side', 'grazing_top'] as const).map((id) => ({ id, name: text[id], default: false })),
    metrics: (): ModuleMetric[] => [
      { id: 'time', name: text.time, unit: 's', digits: 2, read: () => settings.time },
      { id: 'level_name', name: text.level_name, read: () => text.levels[levelId() as keyof typeof text.levels] ?? levelId() },
      { id: 'caption', name: text.caption, read: () => caption },
      { id: 'grid_check', name: text.grid, read: () => gridStatus },
      // what is solved off the frame now (a ground clip's keys, a staging): '' with nothing pending
      { id: 'preparing', name: text.preparing_metric, read: () => preparing },
      ...(playMode ? [playMode.metric] : []),
      // CC BY 4.0 asks for the credit wherever the pieces are shown: the bones are BodyParts3D's
      { id: 'anatomy_credits', name: text.anatomy_credits, read: () => levelId() === 'organs' ? `${ANATOMY_CREDITS.attribution} · ${HRA_ANATOMY_CREDIT}` : ANATOMY_CREDITS.attribution },
    ],
    seek(seconds: number) {
      settings.paused = true
      settings.time = seconds
      step(0)
    },
    select,
    setSkill: (level) => onChange({ kind: 'control', id: 'skill', value: level }),
    durationOf: (sequenceId) => sequencesOf(skeletonOf(settings.body)).find((animation) => animation.id === sequenceId)?.duration ?? CHECKED.find((interaction) => interaction.id === sequenceId)?.duration ?? (sequenceId === pure.interaction.DUEL_ID ? interactionOf(sequenceId).duration : 0),
    toolsIn: (sequenceId) => options.tools?.toolsFor(sequenceId) ?? [],
    setTool(change) {
      if (change.weapon !== undefined) {
        settings.weapon = change.weapon
        settings.blow = ''
      }
      if (change.blow !== undefined) settings.blow = change.blow
      if (change.hands !== undefined) settings.hands = change.hands
      if (change.handed !== undefined) settings.handed = change.handed
      if (!shown) return
      rebuildRigs()
      patchTool()
    },
    impactOf: (sequenceId) => {
      const animation = sequencesOf(skeletonOf(settings.body)).find((entry) => entry.id === sequenceId)
      return animation ? (animation.events.find((event) => event.type === 'impact')?.t ?? animation.duration / 2) : 0
    },
    setStageVisible(visible, caption = visible) {
      if (stage) stage.root.visible = visible && !pairMode
      if (pair) pair.group.visible = visible
      if (label) label.visible = caption
    },
    setRowVisible(visible) {
      for (const mannequin of row) mannequin.root.visible = visible
      for (const sprite of rowLabels) sprite.visible = visible
    },
    setRowPlays(plays) {
      rowPlays = plays
      if (!plays) row.forEach((mannequin, i) => mannequin.apply(rowRest[i]!))
    },
    get stageZ() {
      return stageZOf()
    },
    get rowReaches() {
      return rowReaches
    },
    setObstacle: pickObstacle,
    get obstacleGroup() {
      return obstacle?.group ?? null
    },
    turn(next) {
      yaw = next
      for (const mannequin of [...row, ...(stage ? [stage] : [])]) mannequin.root.rotation.y = next
      obstacle?.place(stageZOf(), next)
      if (pair) pair.group.rotation.y = PAIR_YAW + next
    },
    arrange(ids, spacing, labels = true) {
      MANNEQUIN_ROW.forEach((body, i) => {
        const k = ids.indexOf(body.id)
        const shown = k >= 0
        row[i]!.root.visible = shown
        rowLabels[i]!.visible = shown && labels
        if (!shown) return
        const x = (k - (ids.length - 1) / 2) * spacing
        row[i]!.root.position.x = x
        rowLabels[i]!.position.x = x
      })
    },
    resetRow() {
      row.forEach((mannequin, i) => {
        mannequin.root.visible = true
        mannequin.root.position.x = rowX[i]!
        rowLabels[i]!.visible = true
        rowLabels[i]!.position.x = rowX[i]!
      })
    },
    setLevel(level) {
      settings.level = level
      applyLevel()
    },
    levelIds: BODY_LEVELS.map((entry) => entry.id),
    statureOf: (id) => bodyOf(id).stature,
    setHeadsVisible(visible) {
      for (const mannequin of [...row, ...(stage ? [stage] : []), ...(pair?.bodies ?? [])]) for (const id of ['head', 'jaw', 'eyeL', 'eyeR']) mannequin.nodes.get(id)!.visible = visible
    },
    poseRowHips(flexion, abduction) {
      MANNEQUIN_ROW.forEach((body, i) => {
        const skeleton = skeletonOf(body.id)
        const pose = pure.createPose(skeleton)
        for (const hip of ['hipL', 'hipR']) {
          pose[pure.poseSlot(skeleton, hip, 'flexion')] = flexion
          pose[pure.poseSlot(skeleton, hip, 'abduction')] = abduction
        }
        const posed = pure.createPosedSkeleton(skeleton)
        pure.poseSkeleton(skeleton, pose, posed)
        row[i]!.apply(posed)
      })
    },
    ratiosOf: (id) => rankedRatiosOf(measuresOfBody(MANNEQUIN_ROW.find((entry) => entry.id === id)!)),
    setRowHair(id, style) {
      row[MANNEQUIN_ROW.findIndex((body) => body.id === id)]?.setHair(style)
    },
    setBody(id) {
      useBody(id)
      if (host && shown) buildStage(host.THREE as Three, host.scene as THREE_NS.Object3D)
    },
    get rowLabels() {
      return rowLabels
    },
    sequenceIds,
    get rowIds() {
      return MANNEQUIN_ROW.map((body) => body.id)
    },
    setGroup: pickGroup,
    get bodyGroup() {
      return settings.group
    },
    get stage() {
      return stage
    },
    interactionIds: CHECKED.map((interaction) => interaction.id),
    selectInteraction,
    act,
    swapActor,
    assistedActionIds: ASSISTED_ACTIONS.map((action) => action.id),
    get assisted() {
      return assist ? { action: assist.actionId, actor: actorIsA ? ('a' as const) : ('b' as const), phase: assist.phase, distance: assistDistance?.value ?? 0 } : null
    },
    get pair() {
      return pair
    },
    gridIds: GRID.map((body) => body.id),
    checkGrid,
    ready: () => Promise.all([offFrame.ready(), reachFrame.ready()]).then(() => undefined),
    get preparing() {
      return preparing
    },
    play: playMode,
    street,
    get row() {
      return row
    },
    attach(lent) {
      host = lent
      const stopChange = lent.bench?.onChange(onChange)
      const stopShooter = shooter.listen()
      const stopFrame = lent.onFrame((dt) => {
        keepBody()
        if (playMode?.active) {
          playMode.step(dt)
          return street?.step(dt)
        }
        if (street?.active) street.stop()
        if (!shown) return
        step(dt)
        if (dimmed.size > 0 || sun) applyGrazing()
      })
      const stopClear = lent.onClear?.(() => {
        // the body of the player goes with the area (this area's own goes in `hide`)
        if (!shown) playMode?.exit()
        awaitedAt = null
        hide()
      })
      return () => {
        stopChange?.()
        stopShooter()
        stopFrame()
        stopClear?.()
        hide()
        host = null
      }
    },
  }
}
