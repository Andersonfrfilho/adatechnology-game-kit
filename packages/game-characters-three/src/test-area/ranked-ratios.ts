import type { skeleton as pure } from '@adatechnology/game-characters'

/**
 * The eight ranked body ratios that mark the sex (referencia-tracos-por-sexo.md, "O que modelar primeiro", ANSUR II, BMI 18.5-25): the value of the model's body and the sourced
 * mean of the sex. The wrist is the girth of the forearm at its distal station, the buttock girth is the hips girth, the hip breadth is the breadth over the trochanters.
 */
export type RankedRatio = { readonly id: string; readonly name: string; readonly male: number; readonly female: number; readonly of: (m: pure.BodyMeasures) => number }
export const RANKED_RATIOS: readonly RankedRatio[] = [
  { id: 'neck', name: 'neck / stature', male: 0.213, female: 0.196, of: (m) => m.girths.neck / m.stature },
  { id: 'bideltoid', name: 'bideltoid / hip', male: 1.478, female: 1.281, of: (m) => m.bideltoid / m.bitrochanteric },
  { id: 'biacromial', name: 'biacromial / hip', male: 1.261, female: 1.075, of: (m) => m.biacromial / m.bitrochanteric },
  { id: 'hip', name: 'hip / stature', male: 0.184, female: 0.208, of: (m) => m.bitrochanteric / m.stature },
  { id: 'buttock', name: 'buttock girth / stature', male: 0.534, female: 0.595, of: (m) => m.girths.hip / m.stature },
  { id: 'wrist', name: 'wrist / stature', male: 0.097, female: 0.093, of: (m) => m.sections.forearm.distal.girth / m.stature },
  { id: 'chest', name: 'chest / buttock girth', male: 1.027, female: 0.921, of: (m) => m.girths.chest / m.girths.hip },
  { id: 'waist', name: 'waist / hip girth', male: 0.874, female: 0.817, of: (m) => m.girths.waist / m.girths.hip },
]
/** The table under a body: the model's value and the sourced one of its sex. */
export const rankedRatiosOf = (m: pure.BodyMeasures): { name: string; model: number; sourced: number }[] =>
  RANKED_RATIOS.map((ratio) => ({ name: ratio.name, model: ratio.of(m), sourced: m.sex === 'male' ? ratio.male : ratio.female }))
