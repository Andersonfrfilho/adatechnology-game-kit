import { ANTHROPOMETRY_REFERENCE, skeleton as pure } from '@adatechnology/game-characters'

/**
 * The bodies the mannequin area shows, as typed data (§2): one list per group of bodies, each group the extremes and the middle of one axis (height, age, fat, muscle). The numbers come from
 * the sourced tables (`ANTHROPOMETRY_REFERENCE.body`), none is written here:
 * - height: the P5 and P95 of the stature of the whole ANSUR II sample of each sex (A2) and the median of the normal-BMI class in the middle;
 * - age: the child of the people catalogue (age 6), the adolescent (15: CDC 2000 stature-for-age P50, S30; build and proportions of the age by the measures), the adult, the elder (75: the adult median
 *   less the stature lost since 30, Sorkin et al. 1999, S31; the weak muscle step of the people catalogue, declared: the muscle loss of older people, Mitchell et al. 2012, S32, is a rate, and no mass is compared to it);
 *   the elder keeps the BMI of an adult (the measures have no BMI of old age), so it is a short adult with less muscle, not yet the fuller trunk of real old age;
 * - fat: the thinnest build the sections accept, the normal class, and the obese end of the table with the fat on the abdomen (`android`) and on the hips and thighs (`gynoid`);
 * - muscle: the three steps of the people catalogue, weak, medium, strong.
 * The adolescent is the measures' interpolation between the 12-year row and the adult (no proportions of its own). A kyphosis of the elder is not made: the skeleton has no posture axis for it (the spine rests straight), left pending.
 */
export type MannequinChild = {
  readonly heightMetres: readonly [number, number]
  readonly build: readonly [number, number]
}
export type MannequinBody = {
  readonly id: string
  /** Standing stature, metres. */
  readonly stature: number
  readonly sex: 'male' | 'female'
  readonly age: number
  readonly build: number
  readonly muscularity: pure.Muscularity
  /** Where the fat goes; left out it is the typical one of the sex. */
  readonly fatDistribution?: pure.FatDistribution
}
export type MannequinBodyGroup = 'current' | 'heights' | 'ages' | 'fat' | 'muscle'
export const MANNEQUIN_BODY_GROUPS: readonly MannequinBodyGroup[] = ['current', 'heights', 'ages', 'fat', 'muscle']

const { bmi: BMI_TABLE, referenceStatureMm: MEDIAN_STATURE_MM, variants: VARIANTS } = ANTHROPOMETRY_REFERENCE.body
type Sex = 'male' | 'female'
const SEXES: readonly Sex[] = ['female', 'male']
const SUFFIX: Readonly<Record<Sex, string>> = { female: 'f', male: 'm' }
const THINNEST: Readonly<Record<Sex, number>> = {
  male: pure.buildOfBmi(BMI_TABLE.floor.male, 'male'),
  female: pure.buildOfBmi(BMI_TABLE.floor.female, 'female'),
}
const FULLEST: Readonly<Record<Sex, number>> = {
  male: pure.buildOfBmi(BMI_TABLE.classCentres.male[3]!, 'male'),
  female: pure.buildOfBmi(BMI_TABLE.classCentres.female[3]!, 'female'),
}
const ADULT_AGE = 30
const ELDER_AGE = 75
const middle = (range: readonly [number, number]): number => (range[0] + range[1]) / 2
/** Linear between the keys, held at the ends. */
const lerpAt = (keys: readonly number[], values: readonly number[], at: number): number => {
  const next = keys.findIndex((key) => key >= at)
  if (next <= 0) return values[Math.max(0, next)] ?? values[values.length - 1]!
  const t = (at - keys[next - 1]!) / (keys[next]! - keys[next - 1]!)
  return values[next - 1]! + (values[next]! - values[next - 1]!) * t
}

type Spec = Partial<Omit<MannequinBody, 'id' | 'sex'>>
const bodyOf = (name: string, sex: Sex, spec: Spec = {}): MannequinBody => ({
  id: `${name}_${SUFFIX[sex]}`,
  stature: MEDIAN_STATURE_MM[sex] / 1000,
  sex,
  age: ADULT_AGE,
  build: 1,
  muscularity: 'medium',
  ...spec,
})
const bothSexes = (name: string, spec: (sex: Sex) => Spec = () => ({})): MannequinBody[] => SEXES.map((sex) => bodyOf(name, sex, spec(sex)))
const statureOf = (sex: Sex, percentile: 'p5' | 'p95'): number => VARIANTS.statureMm[sex][percentile] / 1000
const elderStatureOf = (sex: Sex): number => (MEDIAN_STATURE_MM[sex] - lerpAt(VARIANTS.heightLoss.ages, VARIANTS.heightLoss[sex], ELDER_AGE)) / 1000
const adolescentOf = (sex: Sex): Spec => ({
  stature: VARIANTS.adolescent.statureMm[sex] / 1000,
  age: VARIANTS.adolescent.ageYears,
  build: pure.buildMedianOf(VARIANTS.adolescent.ageYears),
})
const childOf = (preset: MannequinChild): MannequinBody => ({
  id: 'child',
  stature: middle(preset.heightMetres),
  sex: 'male',
  age: 6,
  build: middle(preset.build),
  muscularity: 'medium',
})

const GROUPS: Readonly<Record<MannequinBodyGroup, (child: MannequinChild | undefined) => MannequinBody[]>> = {
  // today's row: thin, average, full and strong of each sex, the child in front when the people catalogue gives it
  current: (child) => [
    ...(child ? [childOf(child)] : []),
    ...SEXES.flatMap((sex) => [bodyOf('thin', sex, { build: THINNEST[sex] }), bodyOf('average', sex), bodyOf('full', sex, { build: FULLEST[sex] }), bodyOf('strong', sex, { muscularity: 'strong' })]),
  ],
  heights: () => SEXES.flatMap((sex) => [bodyOf('short', sex, { stature: statureOf(sex, 'p5') }), bodyOf('average', sex), bodyOf('tall', sex, { stature: statureOf(sex, 'p95') })]),
  ages: (child) => [
    ...(child ? [childOf(child)] : []),
    ...bothSexes('teen', adolescentOf),
    ...bothSexes('average'),
    ...bothSexes('elder', (sex) => ({
      stature: elderStatureOf(sex),
      age: ELDER_AGE,
      muscularity: 'weak',
    })),
  ],
  fat: () =>
    SEXES.flatMap((sex) => [
      bodyOf('thin', sex, { build: THINNEST[sex] }),
      bodyOf('average', sex),
      bodyOf('android', sex, {
        build: FULLEST[sex],
        fatDistribution: 'android',
      }),
      bodyOf('gynoid', sex, { build: FULLEST[sex], fatDistribution: 'gynoid' }),
    ]),
  muscle: () =>
    SEXES.flatMap((sex) =>
      ['weak', 'medium', 'strong'].map((step) =>
        bodyOf(step === 'medium' ? 'average' : step, sex, {
          muscularity: step as pure.Muscularity,
        }),
      ),
    ),
}

/** The bodies of one group (the child first when the composition layer gives the child preset of the people catalogue; the kit holds no child ranges of its own). */
export const mannequinRowOf = (childPreset?: MannequinChild, group: MannequinBodyGroup = 'current'): readonly MannequinBody[] => GROUPS[group](childPreset)
/** Every body of every group once: the grid the tests run on (the extremes and the middle of each axis). */
export const mannequinGridOf = (childPreset?: MannequinChild): readonly MannequinBody[] => {
  const seen = new Map<string, MannequinBody>()
  for (const group of MANNEQUIN_BODY_GROUPS) for (const body of mannequinRowOf(childPreset, group)) if (!seen.has(body.id)) seen.set(body.id, body)
  return [...seen.values()]
}

/** The measures of a body of the area: every field of the body goes to `bodyMeasuresOf`. */
export const mannequinMeasuresOf = (body: MannequinBody): pure.BodyMeasures =>
  pure.bodyMeasuresOf({
    stature: body.stature,
    sex: body.sex,
    age: body.age,
    build: body.build,
    muscularity: body.muscularity,
    ...(body.fatDistribution ? { fatDistribution: body.fatDistribution } : {}),
  })
