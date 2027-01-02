import { ANTHROPOMETRY_REFERENCE, skeleton as pure, skinning } from '@adatechnology/game-characters'
import type { MannequinClothes } from '../mannequin/clothes'
import type { JointCover } from '../mannequin/joint-skin'

import { createUniform } from '../mannequin/uniform'
import type { UniformLook } from '../mannequin/uniform'
import type { CarryLook } from '../mannequin/carry-wear'

import { createMannequin, defaultHairOf } from '../mannequin'
import type { HairStyle, MannequinColors } from '../mannequin'
import type { CrowdSolve } from '../mannequin-gpu'
import { PRONE_CLIP, createMannequinAvatar } from '../avatar/mannequin-avatar'
import type { MannequinAvatar } from '../avatar/mannequin-avatar'
import { PRONE_CLIPS } from '../mannequin/prone-clips'
import type { Three } from '../three'

/**
 * The player's body as the mannequin, in a game (owner, 2026-12-21: "o boneco novo é o único corpo"): the skeleton of `game-characters` built from the body's measures, the rich mannequin drawn
 * from it and the avatar that walks it (`createMannequinAvatar`: the rest breathing, the walk and the run at the rate that keeps the feet on the floor, the crouch, the jump, the fall, the strikes,
 * the head hidden in first person). The same avatar the test room wears (CLAUDE.md §17), here with no room: the page puts `root` at the body's feet and calls `update` every frame.
 *
 * The ground clips (the prone breath of a body that is down) are solved off the frame (CLAUDE.md §14) through `solve` (the page's worker coordinator, `createOffFrame`); until they are back the
 * body that is down holds its last gait pose.
 */

/** The body the player is: its sex and, left out, the adult median of the sex (`ANTHROPOMETRY_REFERENCE`), a medium build and muscle. */
export type PlayerMannequinBody = {
  readonly sex: 'male' | 'female'
  /** Standing stature, metres (default the sex's median). */
  readonly stature?: number
  readonly age?: number
  readonly build?: number
  readonly muscularity?: pure.Muscularity
}

/** How the player's body looks. */
export type PlayerLook = Pick<PlayerMannequinOptions, 'colors' | 'hair' | 'clothes' | 'coverJoints' | 'uniform'> & { /** How its vest looks; given, it is worn from the start. */ readonly carry?: CarryLook }

export type PlayerMannequinOptions = {
  readonly THREE: Three
  /** Default the median adult man. */
  readonly body?: PlayerMannequinBody
  readonly colors?: Partial<MannequinColors>
  /** Default the body's usual cut (`defaultHairOf`). */
  readonly hair?: HairStyle
  /** Clothes painted on the skin (default none). */
  readonly clothes?: MannequinClothes
  /** Skin over the joints instead of the test body's balls and pins (`MannequinOptions.coverJoints`). */
  readonly coverJoints?: JointCover
  /** A uniform's pieces over those clothes (`createUniform`). */
  readonly uniform?: UniformLook
  /** Solves a ground clip's keys off the frame (`OffFrame.solve`); left out, they are solved on this thread one per macrotask. */
  readonly solve?: CrowdSolve
  /** It will crouch on one knee with a gun (`MannequinAvatar.setKneel`): those clips are asked for ahead too, the knee of the first side first. */
  readonly kneels?: readonly pure.Side[]
}

const ADULT_AGE = 30
/** The ground clips the player's body asks for ahead: the breath lying down. */
export const GROUND_AHEAD: readonly string[] = [PRONE_CLIP]

/** Solves on this thread, one job per macrotask (no coordinator given). */
export const solveHere: CrowdSolve = (_kind, _input, here, wanted, apply, settled) => {
  setTimeout(() => {
    if (wanted()) apply(here())
    settled()
  }, 0)
}

const KEY_DIGITS = 9
/**
 * What names a job: the same kind and input always give the same answer. Numbers count to `KEY_DIGITS` digits: engines differ in the last one of a power or an exponential, and an answer solved
 * by Node at build time was never found by the browser.
 */
export const solveKeyOf = (kind: { readonly id: string }, input: unknown): string =>
  `${kind.id} ${JSON.stringify(input, (_key, value: unknown) => (typeof value === 'number' ? Number(value.toPrecision(KEY_DIGITS)) : value))}`

/** `solve` with each job done once: bodies of the same measures that ask for the same thing get the one answer, now or when it comes; `known` holds answers solved ahead, by `solveKeyOf`. */
export const sharedSolve = (solve: CrowdSolve, known?: ReadonlyMap<string, unknown>): CrowdSolve => {
  type Waiting = { readonly wanted: () => boolean; readonly apply: (out: never) => void; readonly settled: () => void }
  const jobs = new Map<string, { done: boolean; out?: unknown; waiting: Waiting[] }>([...(known ?? [])].map(([key, out]) => [key, { done: true, out, waiting: [] }]))
  return (kind, input, here, wanted, apply, settled) => {
    // the fit of a skin is of one bake only, and its input is the whole mesh: naming it by its text took longer than solving it (14 s for eight bodies)
    if (kind.id === skinning.skinWeightsKind.id) return solve(kind, input, here, wanted, apply, settled)
    const key = solveKeyOf(kind, input)
    const asked = jobs.get(key)
    if (asked?.done) {
      if (wanted()) apply(asked.out as Parameters<typeof apply>[0])
      settled()
      return
    }
    const mine: Waiting = { wanted, apply, settled }
    if (asked) {
      asked.waiting.push(mine)
      return
    }
    const job: { done: boolean; out?: unknown; waiting: Waiting[] } = { done: false, waiting: [mine] }
    jobs.set(key, job)
    solve(
      kind,
      input,
      here,
      () => job.waiting.some((one) => one.wanted()),
      (out) => {
        job.done = true
        job.out = out
        for (const one of job.waiting) if (one.wanted()) one.apply(out as never)
      },
      () => {
        if (!job.done) jobs.delete(key)
        for (const one of job.waiting.splice(0)) one.settled()
      },
    )
  }
}

/** The skeleton of a body from its measures (`bodyMeasuresOf`), the defaults filled in. */
export const playerSkeletonOf = (body: PlayerMannequinBody = { sex: 'male' }): pure.Skeleton =>
  pure.buildSkeleton(
    pure.bodyMeasuresOf({
      sex: body.sex,
      stature: body.stature ?? ANTHROPOMETRY_REFERENCE.body.referenceStatureMm[body.sex] / 1000,
      age: body.age ?? ADULT_AGE,
      build: body.build ?? 1,
      muscularity: body.muscularity ?? 'medium',
    }),
  )

/**
 * The animation of the catalogue for a body by id: the clips of `bodyAnimationsOf` (read once), the kicks once their keys are there, the ground clips (their keys asked off the frame by the
 * caller before they are played).
 */
export const animationsFor = (skeleton: pure.Skeleton): ((id: string) => pure.BodyAnimation | pure.ground.GroundAnimation | undefined) => {
  const catalogue = new Map<string, pure.BodyAnimation | pure.ground.GroundAnimation>()
  for (const animation of pure.bodyAnimationsOf(skeleton)) catalogue.set(animation.id, animation)
  let ground: Map<string, pure.ground.GroundAnimation> | null = null
  return (id) => {
    if (pure.isKickClip(id)) return pure.kickKeysReady(skeleton, id) ? pure.kickAnimationOf(skeleton, id) : undefined
    const found = catalogue.get(id)
    if (found) return found
    ground ??= new Map(pure.ground.groundAnimationsOf(skeleton).map((animation) => [animation.id, animation]))
    return ground.get(id)
  }
}

/** Falls whose pace is still to be read, and the milliseconds between two of them (a frame at 60 Hz). */
const fallsToWarm: { readonly skeleton: pure.Skeleton; readonly clip: string }[] = []
const WARM_EVERY = 16
const warmNextFall = (): void => {
  const next = fallsToWarm.shift()
  if (fallsToWarm.length > 0) setTimeout(warmNextFall, WARM_EVERY)
  if (next) pure.fallRateOf(next.skeleton, next.clip)
}
/** Reads the pace of fall `clip` ahead of the first blow that throws the body down it (8 to 19 ms a body and clip, `fallRateOf`): one fall a frame. Any other clip has none. */
const warmFall = (skeleton: pure.Skeleton, clip: string): void => {
  if (!pure.isFallClip(clip)) return
  fallsToWarm.push({ skeleton, clip })
  if (fallsToWarm.length === 1) setTimeout(warmNextFall, WARM_EVERY)
}
/** Hands the keys of a ground clip solved off the frame to their body, the pace of a fall read soon after. */
export const giveGroundKeys = (skeleton: pure.Skeleton, out: { readonly clip: string; readonly keys: readonly pure.ground.GroundSequenceKey[] }): void => {
  pure.ground.seedGroundKeys(skeleton, out.clip, out.keys)
  warmFall(skeleton, out.clip)
}

/** Asks the keys of ground clip `id` of `skeleton` off the frame (once per call: the caller asks each once). */
export const askGroundKeys = (skeleton: pure.Skeleton, id: string, animationOf: (id: string) => pure.BodyAnimation | pure.ground.GroundAnimation | undefined, solve: CrowdSolve, wanted: () => boolean, settled: () => void = () => undefined): void => {
  if (pure.ground.groundKeysReady(skeleton, id)) {
    warmFall(skeleton, id)
    settled()
    return
  }
  solve(
    pure.groundKeysKind,
    { measures: skeleton.measures, clip: id },
    () => ({ clip: id, keys: (animationOf(id) as pure.ground.GroundAnimation).keys }),
    wanted,
    (out) => giveGroundKeys(skeleton, out),
    settled,
  )
}

/** Asks the keys of kick clip `id` of `skeleton` off the frame: until they are there the body does not throw it (`MannequinAvatar.strike` answers null). */
export const askKickKeys = (skeleton: pure.Skeleton, id: string, solve: CrowdSolve, wanted: () => boolean = () => true, settled: () => void = () => undefined): void => {
  if (pure.kickKeysReady(skeleton, id)) {
    settled()
    return
  }
  solve(
    pure.kickKeysKind,
    { measures: skeleton.measures, clip: id },
    () => ({ clip: id, keys: pure.solveKickKeys(skeleton, id) }),
    wanted,
    (out) => pure.seedKickKeys(skeleton, out.clip, out.keys),
    settled,
  )
}

/** The ground clips of a body with a handgun in the hand of `side`: down on a knee, lying on the elbows, and the crawl. */
export const armedGroundClips = (side: pure.Side): readonly string[] => {
  const hand = side === 'R' ? 'r' : 'l'
  return [...pure.ground.aimKneelClips(hand), ...pure.ground.aimProneClips(hand), PRONE_CLIPS.crawl]
}

/** The player's body as the mannequin (see the file's note). `dispose` gives its meshes back (CLAUDE.md §8). */
export const createPlayerMannequin = (options: PlayerMannequinOptions): MannequinAvatar => {
  const body = options.body ?? { sex: 'male' }
  const skeleton = playerSkeletonOf(body)
  const mannequin = createMannequin(skeleton, {
    THREE: options.THREE,
    chestProfile: 'auto',
    shadow: true,
    hair: options.hair ?? defaultHairOf({ sex: body.sex, age: body.age ?? ADULT_AGE }),
    ...(options.colors ? { colors: options.colors } : {}),
    ...(options.clothes ? { clothes: options.clothes } : {}),
    ...(options.coverJoints ? { coverJoints: options.coverJoints } : {}),
  })
  mannequin.root.name = 'player-mannequin'
  const uniform = options.uniform ? createUniform(options.THREE, mannequin, options.uniform) : null
  const animationOf = animationsFor(skeleton)
  let alive = true
  const solve = options.solve ?? solveHere
  const kneels = (options.kneels ?? []).flatMap(armedGroundClips)
  for (const id of [...kneels, ...GROUND_AHEAD]) askGroundKeys(skeleton, id, animationOf, solve, () => alive)
  const avatar = createMannequinAvatar({ THREE: options.THREE, skeleton, mannequin, sex: body.sex, animationOf, steps: true })
  const dispose = avatar.dispose.bind(avatar)
  return Object.assign(avatar, {
    dispose() {
      alive = false
      uniform?.dispose()
      dispose()
    },
  })
}
