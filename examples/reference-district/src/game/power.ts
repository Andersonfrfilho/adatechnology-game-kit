import type { PoleAttachments, UrbanKit } from '@adatechnology/game-urban'

import type { PolePoint } from './roads'

/** Every street pole of the district: the concrete distribution pole that carries the power line (medium voltage, secondary, telecom) and the street light. */
export const STREET_POLE = 'concrete_distribution'
/** One pole in this many of a line carries a transformer (a Brazilian street has one every three to five poles), counted from the line's second pole. */
export const TRANSFORMER_EVERY = 3
/** The longest span a line runs between two poles (metres): a gap wider than this (a station left out on a crossing road or the river) ends the line there. */
export const MAX_SPAN = 48

/** A street pole on its line, with or without the transformer. */
export type PowerPole = PolePoint & { readonly transformer: boolean }

/** The poles of each street in order along it, cut where two consecutive poles stand farther apart than `MAX_SPAN`: the runs the spans join. */
export function powerRunsOf(poles: readonly PolePoint[]): PowerPole[][] {
  const runs: PowerPole[][] = []
  for (const line of [...new Set(poles.map((pole) => pole.line))]) {
    const own = poles.filter((pole) => pole.line === line)
    const alongX = own.every((pole) => pole.z === own[0]?.z)
    const sorted = [...own].sort((a, b) => (alongX ? a.x - b.x : a.z - b.z))
    let run: PowerPole[] = []
    sorted.forEach((pole, index) => {
      const previous = run[run.length - 1]
      if (previous && Math.hypot(pole.x - previous.x, pole.z - previous.z) > MAX_SPAN) {
        runs.push(run)
        run = []
      }
      run.push({ ...pole, transformer: index % TRANSFORMER_EVERY === 1 })
    })
    if (run.length > 0) runs.push(run)
  }
  return runs
}

/** Where the conductors rest on a street pole of the district. */
export function attachmentsOf(urban: UrbanKit, pole: PolePoint & { readonly transformer?: boolean }): PoleAttachments {
  return urban.power.attachments(STREET_POLE, { x: pole.x, z: pole.z, ry: pole.ry, transformer: pole.transformer ?? false })
}
