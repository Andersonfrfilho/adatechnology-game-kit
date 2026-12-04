import { existsSync, readFileSync, writeFileSync } from 'node:fs'

/** How many defects each catalogue case had when a guard was turned on. It only shrinks. */
export type CatalogueLedger = Readonly<Record<string, number>>

export interface CatalogueCase {
  readonly id: string
  /** How many defects of the guard's class the case has now. */
  readonly count: number
  /** What the defects are, for the failure message (the predicate and the measured number). */
  readonly detail: string
}

/** What a guard calls its defects in the messages, and the variable that lowers its ledger. */
export interface CatalogueGuard {
  /** Name of the guard's class of defect: `z-fighting`. */
  readonly name: string
  /** Plural noun the messages count the defects in: `face pairs`. */
  readonly unit: string
  /** What one case of the catalogue is called in the messages (`case` when left out): `piece`. */
  readonly item?: string
  /** Environment variable that lowers the ledger after a fix: `UPDATE_ZFIGHT`. */
  readonly updateVariable: string
}

export interface CheckCatalogueLedgerParams {
  /** JSON file of the ledger, next to the package's other fixtures. */
  readonly file: string
  readonly cases: readonly CatalogueCase[]
  readonly guard: CatalogueGuard
  /** Lower the counts that went down and drop the cases that are clean or gone. Never adds a case nor raises a count. */
  readonly update?: boolean
}

export interface CheckCatalogueLedgerResult {
  /** One line per broken promise: a new case with defects, a case that got worse, a ledger that must come down, an entry with no case. */
  readonly problems: readonly string[]
}

export interface CatalogueLedgerProblemParams {
  readonly ledger: CatalogueLedger
  readonly entry: CatalogueCase
  readonly guard: CatalogueGuard
}

export function readCatalogueLedger(file: string): CatalogueLedger {
  if (!existsSync(file)) return {}
  return JSON.parse(readFileSync(file, 'utf8')) as CatalogueLedger
}

function lowered(ledger: CatalogueLedger, cases: readonly CatalogueCase[]): Record<string, number> {
  const next: Record<string, number> = {}
  for (const entry of cases) {
    const kept = Math.min(entry.count, ledger[entry.id] ?? 0)
    if (kept > 0) next[entry.id] = kept
  }
  return Object.fromEntries(Object.entries(next).sort(([a], [b]) => a.localeCompare(b)))
}

/** Where one case breaks the ledger's promise, if it does: the check a guard runs per item (`it.each`). */
export function catalogueLedgerProblem(params: CatalogueLedgerProblemParams): string | undefined {
  const { entry, guard } = params
  const item = guard.item ?? 'case'
  const allowed = params.ledger[entry.id]
  if (allowed === undefined && entry.count > 0) return `${entry.id}: new ${item} with ${entry.count} ${guard.name} ${guard.unit} (a new ${item} must have none)\n${entry.detail}`
  if (allowed === undefined) return undefined
  if (entry.count > allowed) return `${entry.id}: ${guard.name} went from ${allowed} to ${entry.count} ${guard.unit}\n${entry.detail}`
  if (entry.count < allowed) return `${entry.id}: now ${entry.count} ${guard.name} ${guard.unit}, the ledger still allows ${allowed}: lower it with ${guard.updateVariable}=1`
  return undefined
}

export interface CatalogueLedgerGoneParams {
  readonly ledger: CatalogueLedger
  /** Every id of the catalogue now. */
  readonly ids: readonly string[]
  readonly guard: CatalogueGuard
}

/** The ledger entries whose case left the catalogue (an old id): the check the final test of a guard runs, after the per-item ones. */
export function catalogueLedgerGone(params: CatalogueLedgerGoneParams): string[] {
  const ids = new Set(params.ids)
  return Object.keys(params.ledger)
    .filter((id) => !ids.has(id))
    .map((id) => `${id}: in the ledger but no longer in the catalog: drop it with ${params.guard.updateVariable}=1`)
}

/** Writes the ledger lowered to the cases measured now: counts that went down come down, clean and gone ids leave; nothing is added or raised. */
export function writeLoweredLedger(params: { readonly file: string; readonly ledger: CatalogueLedger; readonly cases: readonly CatalogueCase[] }): void {
  writeFileSync(params.file, `${JSON.stringify(lowered(params.ledger, params.cases), null, 2)}\n`)
}

/**
 * The debt of a catalogue guard (CLAUDE.md §13, spec 024). The cases that already failed when the guard came in are written in a ledger that only goes
 * down: a new case must have no defect, a recorded one must not get worse, and one that got better fails until the ledger is lowered. The update only
 * lowers counts and drops cases; a new or worse case is still reported, so the update can never hide a regression.
 */
export function checkCatalogueLedger(params: CheckCatalogueLedgerParams): CheckCatalogueLedgerResult {
  const ledger = readCatalogueLedger(params.file)
  const { guard } = params
  if (params.update) {
    writeLoweredLedger({ file: params.file, ledger, cases: params.cases })
    const regressions = params.cases.filter((entry) => entry.count > (ledger[entry.id] ?? 0))
    return { problems: regressions.map((entry) => catalogueLedgerProblem({ ledger, entry, guard }) as string) }
  }
  const problems = params.cases.map((entry) => catalogueLedgerProblem({ ledger, entry, guard })).filter((problem): problem is string => problem !== undefined)
  return { problems: [...problems, ...catalogueLedgerGone({ ledger, ids: params.cases.map((entry) => entry.id), guard })] }
}
