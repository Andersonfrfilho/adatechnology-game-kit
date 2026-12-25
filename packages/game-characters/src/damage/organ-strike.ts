/**
 * What a bullet through an organ does to the body, as data. The names are the anatomy's (`ORGAN_COLORS` of the drawn organs, and the spinal cord). `harm` is what the wound takes at once,
 * a share of all the body can take; `downIn` is how long a body with that wound keeps standing, seconds: the blood it loses (or the breath) takes the rest of it in that time.
 *
 * The order is the forensic one (Patrick UW, "Handgun Wounding Factors and Effectiveness", FBI Academy, 1989): only the brain and the upper spinal cord fell at once; a destroyed heart
 * still leaves 10 to 15 s of oxygen in the brain; the lungs, the liver and the spleen bleed slower, the bowel slower still. The seconds are shortened for play, and are ours.
 */
export type OrganId = 'brain' | 'spinalCord' | 'heart' | 'lungs' | 'trachea' | 'bronchi' | 'oesophagus' | 'diaphragm' | 'liver' | 'stomach' | 'spleen' | 'pancreas' | 'kidneys' | 'smallIntestine' | 'largeIntestine' | 'bladder' | 'prostate'
export type OrganWound = { readonly harm: number; readonly downIn: number }

export const ORGAN_WOUNDS: Readonly<Record<OrganId, OrganWound>> = {
  brain: { harm: 1, downIn: 0 },
  spinalCord: { harm: 1, downIn: 0 },
  heart: { harm: 0.5, downIn: 5 },
  bronchi: { harm: 0.3, downIn: 10 },
  trachea: { harm: 0.3, downIn: 12 },
  liver: { harm: 0.3, downIn: 14 },
  lungs: { harm: 0.25, downIn: 18 },
  spleen: { harm: 0.2, downIn: 18 },
  kidneys: { harm: 0.2, downIn: 20 },
  pancreas: { harm: 0.15, downIn: 28 },
  diaphragm: { harm: 0.12, downIn: 40 },
  oesophagus: { harm: 0.1, downIn: 45 },
  stomach: { harm: 0.12, downIn: 40 },
  largeIntestine: { harm: 0.1, downIn: 50 },
  smallIntestine: { harm: 0.1, downIn: 50 },
  bladder: { harm: 0.08, downIn: 60 },
  prostate: { harm: 0.05, downIn: 80 },
}

export const isOrganId = (name: string): name is OrganId => name in ORGAN_WOUNDS

/** What all the organs of one shot do together: the harm at once (each takes its share of what the others left) and how much the body loses each second after. */
export const organHarmOf = (organs: readonly OrganId[]): { readonly harm: number; readonly perSecond: number } => {
  let left = 1, perSecond = 0
  for (const organ of organs) {
    const wound = ORGAN_WOUNDS[organ]
    left *= 1 - wound.harm
    if (wound.downIn > 0) perSecond += 1 / wound.downIn
  }
  return { harm: 1 - left, perSecond }
}
