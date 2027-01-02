/** Drawing presets. Projection is relative to the measured chest, offsets to the base of each side. */
export const CHEST_PROFILES = {
  measured: { pt: 'Original', en: 'Original', projection: 1, offset: 0, drop: 0, fullness: 1, motion: 1 },
  teardrop: { pt: 'Gota', en: 'Teardrop', projection: 1.38, offset: -0.34, drop: 0.12, fullness: 0.84, motion: 1 },
  round: { pt: 'Redondos', en: 'Round', projection: 1.48, offset: -0.35, drop: 0, fullness: 0.7, motion: 0.82 },
  lifted: { pt: 'Elevados', en: 'Lifted', projection: 1.53, offset: -0.08, drop: -0.34, fullness: 0.72, motion: 0.86 },
  asymmetric: { pt: 'Assimétricos', en: 'Asymmetric', projection: 1.32, offset: -0.31, drop: 0.08, fullness: 0.85, motion: 1 },
  relaxed: { pt: 'Flácidos', en: 'Relaxed', projection: 1.26, offset: -0.30, drop: 0.34, fullness: 0.93, motion: 1.23 },
  spaced: { pt: 'Espaçados', en: 'Wide set', projection: 1.35, offset: 0.04, drop: 0.07, fullness: 0.82, motion: 1 },
  lateral: { pt: 'Lateralizados', en: 'Outward', projection: 1.38, offset: 0.12, drop: 0.1, fullness: 0.86, motion: 1 },
  natural: { pt: 'Natural', en: 'Natural', projection: 0.78, offset: 0, drop: 0, fullness: 1, motion: 0.12 },
  lean: { pt: 'Magro', en: 'Lean', projection: 0.44, offset: 0, drop: 0, fullness: 1, motion: 0 },
  defined: { pt: 'Definido', en: 'Defined', projection: 1.45, offset: 0.04, drop: 0, fullness: 0.82, motion: 0.06 },
  muscular: { pt: 'Musculoso', en: 'Muscular', projection: 1.98, offset: 0, drop: 0, fullness: 0.69, motion: 0.08 },
  bulky: { pt: 'Musculoso com gordura', en: 'Muscular with fat', projection: 2.2, offset: 0, drop: 0.12, fullness: 0.76, motion: 0.42 },
  soft: { pt: 'Gordura e pouca musculatura', en: 'Soft', projection: 1.6, offset: 0.1, drop: 0.28, fullness: 0.91, motion: 0.65 },
  heavy: { pt: 'Gordura e volume alto', en: 'Full', projection: 2.32, offset: 0.16, drop: 0.4, fullness: 0.84, motion: 0.86 },
} as const
export type ChestProfile = keyof typeof CHEST_PROFILES
export const PROFILES_BY_SEX: Record<'female' | 'male', readonly ChestProfile[]> = {
  female: ['measured', 'natural', 'teardrop', 'round', 'lifted', 'asymmetric', 'relaxed', 'spaced', 'lateral'],
  male: ['measured', 'natural', 'lean', 'defined', 'muscular', 'bulky', 'soft', 'heavy'],
}

/** The row and stage use the same automatic choice for a given adult build. */
export const profileForBody = (body: { sex: 'male' | 'female'; build: number; muscularity: 'weak' | 'medium' | 'strong' }): ChestProfile => {
  if (body.sex === 'female') return 'teardrop'
  if (body.muscularity === 'strong') return body.build > 1.08 ? 'bulky' : body.build < 0.95 ? 'defined' : 'muscular'
  if (body.build > 1.08) return body.build > 1.15 ? 'heavy' : 'soft'
  return body.muscularity === 'weak' || body.build < 0.95 ? 'lean' : 'natural'
}
