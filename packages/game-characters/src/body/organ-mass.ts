/**
 * The reference mass of a body's organs (spec 027, niveis-musculos-orgaos.md, the organ level): ICRP Publication 89's Table 2.8 by sex and age (data/organ-mass.json, with its
 * source), and the volume they fill at the tissue's density. The organ level of the mannequin scales each organ so its drawn surface encloses this volume.
 */
import table from '../data/organ-mass.json'
import type { Sex } from '../skeleton/measures'

export type OrganMassId = keyof typeof table.organs
export const ORGAN_MASS_IDS = Object.keys(table.organs) as OrganMassId[]

type Row = readonly number[]
type Part = { readonly name: string; readonly density?: number | Row; readonly densityFemale?: Row; readonly contents?: boolean; readonly male?: Row; readonly female?: Row }

/** A row of Table 2.8 at an age: linear between its ages, the adult's from 20 on. */
const at = (row: Row, age: number): number => {
  const ages = table.ages
  if (age <= ages[0]!) return row[0]!
  for (let k = 1; k < ages.length; k++) {
    if (age <= ages[k]!) return row[k - 1]! + ((row[k]! - row[k - 1]!) * (age - ages[k - 1]!)) / (ages[k]! - ages[k - 1]!)
  }
  return row[row.length - 1]!
}

export type OrganMass = {
  /** Grams. */
  readonly mass: number
  /** Cubic metres: each part's mass over its density (the contents at `contentsDensity`). */
  readonly volume: number
}

/** The organ's ICRP 89 reference mass and volume for a body of `sex` and `age`; null for an organ of the other sex (the prostate of a woman, the uterus of a man). */
export const organMassOf = (organ: OrganMassId, sex: Sex, age: number): OrganMass | null => {
  const entry = table.organs[organ] as { readonly parts: readonly Part[] }
  let mass = 0
  let volume = 0
  for (const part of entry.parts) {
    const row = part[sex]
    if (!row) return null
    const grams = at(row, age)
    const rows = sex === 'female' && part.densityFemale ? part.densityFemale : part.density
    const density = part.contents ? table.contentsDensity : typeof rows === 'number' ? rows : at(rows!, age)
    mass += grams
    // g over g/cm3 is cm3; a cubic metre is 1e6 of them
    volume += grams / density / 1e6
  }
  return { mass, volume }
}
