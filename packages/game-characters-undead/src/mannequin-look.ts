import { createRng } from '@adatechnology/game-characters'

import agesData from './data/ages.json'
import crowdData from './data/crowd.json'

/**
 * How an undead body looks as the mannequin (owner, 2026-12-21: the horde drawn by the new body; "every zombie is the same clone"): plain data the drawing (`game-characters-three`,
 * `HordeLook`) bakes, one kind of body per entry. A horde is the street's people turned: both sexes, statures and builds of adults, several cuts and colours of hair (and bald), the
 * living skin tones (light to dark) under the pallor of a body whose blood has stopped (greyed, greened, the lids darker), and the clothes they died in (colour regions of the skin:
 * the mannequin has no garments on the GPU yet) in the colours of the game's civilians (`palette` of `data/crowd.json`, `jogo.js` CIVIL_COR). The joint discs take a darker shade of the
 * same skin: a uniform dried-blood red at every joint read as bracelets, not wounds.
 * Declared design values (chosen against the street's light; no source measures an undead), held inside the kit's anthropometry (`tests/mannequin-look.test.ts`): statures between the
 * sex's P5 and P95 (ANSUR II, `variants.statureMm`), builds whose BMI (`bmiOfBuild`) lies between the sex's lowest record and its obese class centre (past it the class tables only extrapolate).
 */
export type UndeadHair = 'none' | 'fade' | 'norwood_3' | 'norwood_6' | 'long_loose' | 'ponytail' | 'bun' | 'bob' | 'afro'

export type UndeadMannequinLook = {
  readonly sex: 'male' | 'female'
  readonly age?: number
  readonly muscularity?: 'weak' | 'medium' | 'strong'
  readonly handCurl?: number
  readonly stature: number
  readonly build: number
  readonly hair: UndeadHair
  readonly colors: { readonly body: number; readonly lid: number; readonly joint: number; readonly hair: number; readonly eye?: number; readonly pupil?: number; readonly tooth?: number; readonly lip?: number; readonly gum?: number }
  readonly clothes: { readonly upper: number; readonly lower: number; readonly torn: number; readonly sleeves?: 'long'; readonly gloves?: number }
  /** The outfit of the crowd's pack it is drawn for, and what it wears over the clothes. */
  readonly outfit?: string
  readonly wear?: { readonly uniform?: { readonly cloth: number; readonly gear?: number; readonly head?: 'cap' | 'helmet'; readonly kneePads?: boolean }; readonly vest?: { readonly color: number; readonly dark: number } }
  /** How far gone the body is and where it is torn (`Decay` of `game-characters-three`). */
  readonly decay?: UndeadDecay
  /** The same body at each age of the infection, in the order of the ages. */
  readonly stages?: readonly UndeadDecay[]
}

export type UndeadDecay = {
  readonly amount: number
  readonly seed: number
  readonly wounds: number
  readonly firstWound?: number
  readonly filth?: number
  readonly gaunt?: number
  readonly fed?: number
  readonly blood?: { readonly fresh: number; readonly dry: number }
  readonly tone?: { readonly color: number; readonly share: number }
}

/** What each age does to a body (design values): how far the rot is, its rags, the flesh gone from it, its wounds past its own, the share of them with a bloody mouth and how far its skin goes to the tone of the dead. */
const STAGE: Readonly<Record<string, { readonly amount: number; readonly filth: number; readonly gaunt: number; readonly wounds: number; readonly fed: number; readonly tone: number }>> = {
  fresh: { amount: 0.72, filth: 0.75, gaunt: 0, wounds: 0, fed: 0.4, tone: 0 },
  recent: { amount: 0.9, filth: 0.9, gaunt: 0.15, wounds: 1, fed: 0.5, tone: 0.3 },
  old: { amount: 1, filth: 1, gaunt: 0.55, wounds: 2, fed: 0.35, tone: 0.55 },
  decrepit: { amount: 1, filth: 1, gaunt: 1, wounds: 3, fed: 0.1, tone: 0.75 },
}
const TONES = [0x94a084, 0x7b744a, 0x8c7c5e] as const
/** Someone who turned minutes ago: one bite, clean clothes, a clean face. From afar only the walk tells. The first body of each sex, while it is fresh. */
const JUST_TURNED = { amount: 0.3, filth: 0.1, wounds: 1, firstWound: 2, fed: 0 } as const
/** The same of one seen to turn: pale to the grey of the dead already. */
const TURNED = { amount: 0.42, filth: 0.25, wounds: 0, tone: { color: TONES[0], share: 0.5 } } as const
const MOST_WOUNDS = 8

const stagesOf = (seed: number, wounds: number, tone: number, isJustTurned: boolean): UndeadDecay[] =>
  agesData.ages.map(({ id, freshBloodColor, dryBloodColor }) => {
    const stage = STAGE[id]
    if (!stage) throw new Error(`undead looks: no stage for the age "${id}"`)
    return {
      amount: stage.amount, filth: stage.filth, gaunt: stage.gaunt, fed: stage.fed, seed, wounds: Math.min(MOST_WOUNDS, wounds + stage.wounds),
      blood: { fresh: Number.parseInt(freshBloodColor, 16), dry: Number.parseInt(dryBloodColor, 16) }, tone: { color: tone, share: stage.tone },
      ...(isJustTurned && id === 'fresh' ? JUST_TURNED : {}),
    }
  })

/** What death does to every one of them: clouded corneas, stained teeth, lips and gums without blood. */
const DEAD_FACE = { eye: 0x8f8a6c, pupil: 0x4b4c40, tooth: 0x8f7f55, lip: 0x4a322c, gum: 0x4a2322 } as const

/** A colour of the civilians' clothes palette. */
const cloth = (index: number): number => crowdData.palette[index % crowdData.palette.length]!
// Keep shirts distinct from the pallor palette, even in warm light.
const shirts = [0x8a877c, 0x4d5d6b, 0x6d3a30, 0x4a5c4c, 0x46597a, 0x3e4a5c, 0x77705c, 0x5b3a36, 0x393d46]
const trousers = [0x303840, 0x35393a, 0x55513f, 0x453a30, 0x2f4058]

export const UNDEAD_MANNEQUIN_LOOKS: readonly UndeadMannequinLook[] = [
  // light skins under the pallor
  { sex: 'male', stature: 1.76, build: 1, hair: 'fade', colors: { body: 0x8a9078, lid: 0x5e5f50, joint: 0x6a6e5a, hair: 0x2a2018 }, clothes: { upper: cloth(1), lower: cloth(5), torn: 0 } },
  { sex: 'female', stature: 1.63, build: 0.95, hair: 'long_loose', colors: { body: 0x9a8f80, lid: 0x66605a, joint: 0x786e62, hair: 0x6a4a2a }, clothes: { upper: cloth(2), lower: cloth(8), torn: 0 } },
  { sex: 'male', stature: 1.84, build: 1.17, hair: 'norwood_6', colors: { body: 0x95947e, lid: 0x63604f, joint: 0x72705e, hair: 0x7a7468 }, clothes: { upper: cloth(7), lower: cloth(0), torn: 0 } },
  { sex: 'female', stature: 1.56, build: 1.17, hair: 'bun', colors: { body: 0xa09a86, lid: 0x6a6456, joint: 0x7c7666, hair: 0x9a8058 }, clothes: { upper: cloth(3), lower: cloth(8), torn: 0 } },
  // brown skins
  { sex: 'male', stature: 1.69, build: 0.9, hair: 'norwood_3', colors: { body: 0x766c58, lid: 0x4e4638, joint: 0x5a5242, hair: 0x18140f }, clothes: { upper: cloth(4), lower: cloth(1), torn: 0 } },
  { sex: 'female', stature: 1.7, build: 0.88, hair: 'ponytail', colors: { body: 0x7e705c, lid: 0x52483a, joint: 0x605444, hair: 0x221a12 }, clothes: { upper: cloth(6), lower: cloth(0), torn: 0 } },
  { sex: 'male', stature: 1.8, build: 1.1, hair: 'none', colors: { body: 0x6e6a52, lid: 0x48443a, joint: 0x54503e, hair: 0x18140f }, clothes: { upper: cloth(8), lower: cloth(4), torn: 0 } },
  // dark skins
  { sex: 'male', stature: 1.72, build: 1.05, hair: 'afro', colors: { body: 0x504a3c, lid: 0x34302a, joint: 0x3e3a30, hair: 0x121010 }, clothes: { upper: cloth(2), lower: cloth(5), torn: 0 } },
  { sex: 'female', stature: 1.66, build: 1.05, hair: 'bob', colors: { body: 0x5a5242, lid: 0x3a342c, joint: 0x464034, hair: 0x141210 }, clothes: { upper: cloth(7), lower: cloth(8), torn: 0 } },
  { sex: 'female', stature: 1.59, build: 0.92, hair: 'afro', colors: { body: 0x625a48, lid: 0x403a30, joint: 0x4c4638, hair: 0x1a1612 }, clothes: { upper: cloth(1), lower: cloth(3), torn: 0 } },
]

/** The cuts that read as hair of the dead: the full round ones (bob, afro) hold a shape no unwashed hair keeps. */
const MATTED: Readonly<Record<'male' | 'female', readonly UndeadHair[]>> = {
  male: ['fade', 'none', 'norwood_3', 'long_loose', 'fade'],
  female: ['long_loose', 'ponytail', 'long_loose', 'bun', 'none'],
}

/** A bounded cast for GPU batching. Shuffle independently so clothing, build, complexion and age are not tied to one another.
 * One stream per scene, independent of the combat, spawn and physics draws. */
export function drawUndeadLooks(seed: number): UndeadMannequinLook[] {
  const random = createRng(seed)
  const shuffled = <T>(values: readonly T[]): T[] => {
    const result = [...values]
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1))
      const value = result[i]!
      result[i] = result[j]!
      result[j] = value
    }
    return result
  }
  const skins = shuffled(UNDEAD_MANNEQUIN_LOOKS)
  const colours = shuffled(UNDEAD_MANNEQUIN_LOOKS.map((look) => look.colors.hair))
  const tops = [...shuffled(shirts), ...shuffled(shirts)]
  const result: UndeadMannequinLook[] = []
  for (const sex of ['male', 'female'] as const) {
    const bodies = UNDEAD_MANNEQUIN_LOOKS.filter((look) => look.sex === sex)
    const builds = shuffled(bodies.map((look) => look.build))
    const hair = shuffled(MATTED[sex])
    const muscle = shuffled(['weak', 'medium', 'medium', 'strong', 'strong'] as const)
    const low = Math.min(...bodies.map((look) => look.stature))
    const high = Math.max(...bodies.map((look) => look.stature))
    for (let i = 0; i < bodies.length; i++) {
      const age = 20 + Math.floor(random() * 49)
      const upper = tops[result.length]!
      // Dark denim, charcoal and earth tones. One colour per garment, with no random holes.
      const lower = trousers[Math.floor(random() * trousers.length)]!
      const amount = 0.75 + random() * 0.25
      const place = Math.floor(random() * 1000)
      const wounds = 3 + Math.floor(random() * 3)
      result.push({
        sex, age, stature: low + (high - low) * (i + random()) / bodies.length,
        build: builds[i]!, muscularity: muscle[i]!, hair: hair[i]!,
        handCurl: 0.85 + random() * 0.4,
        colors: { ...skins[result.length]!.colors, ...DEAD_FACE, hair: age > 52 && random() < 0.6 ? 0x827f76 : colours[result.length]! },
        clothes: { upper, lower, torn: 0 },
        decay: { amount, seed: place, wounds },
        stages: stagesOf(place, wounds, TONES[place % TONES.length]!, i === 0),
      })
    }
  }
  return shuffled(result)
}

/** The bodies of those who died at work (`outfits` of `data/crowd.json`): what stops a round on them is seen on them. */
const AT_WORK: readonly { readonly outfit: string; /** The outfit's colour in the pack, when left out. */ readonly upper?: number; readonly lower: number; readonly gloves?: number; readonly sleeves?: 'long'; readonly wear: NonNullable<UndeadMannequinLook['wear']> }[] = [
  { outfit: 'police', lower: 0x1a2030, wear: { uniform: { cloth: 0x1f2a44, head: 'cap' }, vest: { color: 0x23262c, dark: 0x16181c } } },
  { outfit: 'military', lower: 0x454c34, sleeves: 'long', wear: { uniform: { cloth: 0x4a5236, gear: 0x3a4030, head: 'helmet', kneePads: true }, vest: { color: 0x3f4630, dark: 0x2c3122 } } },
  // black structural gear with its yellow bands: the tan one reads as bare skin on a brown body
  { outfit: 'firefighter', upper: 0x2f302e, lower: 0x262724, sleeves: 'long', gloves: 0x2a2620, wear: { uniform: { cloth: 0x8a7c2c } } },
]

/** One body per working outfit, to go with `drawUndeadLooks`; the outfit's colour is the pack's. */
export function drawUndeadOutfits(seed: number): UndeadMannequinLook[] {
  const random = createRng(seed ^ 0x5eed)
  const bodies = UNDEAD_MANNEQUIN_LOOKS.filter((look) => look.sex === 'male')
  return AT_WORK.map(({ outfit, upper: worn, lower, gloves, sleeves, wear }, n) => {
    const upper = worn ?? crowdData.outfits.find(({ id }) => id === outfit)?.color
    if (upper === undefined || upper === null) throw new Error(`undead looks: no colour for the outfit "${outfit}"`)
    const body = bodies[(n + Math.floor(random() * bodies.length)) % bodies.length]!
    const place = Math.floor(random() * 1000)
    const stages = stagesOf(place, 3, TONES[n % TONES.length]!, false)
    return {
      ...body, age: 28 + Math.floor(random() * 20), muscularity: 'medium' as const, build: 1.05, hair: 'fade' as const, outfit, wear,
      colors: { ...body.colors, ...DEAD_FACE }, clothes: { upper, lower, torn: 0, ...(gloves === undefined ? {} : { gloves }), ...(sleeves ? { sleeves } : {}) }, decay: stages[0]!, stages,
    }
  })
}

/** A person's look, as a horde draws bodies (`HordeLook`): what `turnedLookOf` keeps of them. */
type PersonLook = { readonly colors?: Readonly<Record<string, number>> }
/** `person` once it has turned: the same body in the same clothes, minutes dead, with the face of the dead. It has no wound of its own: its bite is a mark of the drawing's. */
export const turnedLookOf = <Look extends PersonLook>(person: Look, seed = 1): Look & { readonly colors: Readonly<Record<string, number>>; readonly decay: UndeadDecay } => {
  const [fresh] = stagesOf(seed, JUST_TURNED.wounds, TONES[0], true)
  return { ...person, colors: { ...person.colors, ...DEAD_FACE }, decay: { ...fresh!, ...TURNED } }
}
