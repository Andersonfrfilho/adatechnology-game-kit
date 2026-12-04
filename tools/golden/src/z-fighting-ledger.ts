import { checkCatalogueLedger, readCatalogueLedger } from './catalogue-ledger'
import type { CatalogueGuard } from './catalogue-ledger'

/** How many z-fighting face pairs each catalog case had when the guard was turned on. It only shrinks. */
export type ZFightingLedger = Readonly<Record<string, number>>

export interface ZFightingCase {
  readonly id: string
  readonly hits: number
  /** First hits, for the failure message: which meshes fight and where. */
  readonly detail: string
}

export interface CheckZFightingLedgerParams {
  /** JSON file of the ledger, next to the package's other fixtures. */
  readonly file: string
  readonly cases: readonly ZFightingCase[]
  /** Lower the counts that went down and drop the cases that are clean or gone. Never adds a case nor raises a count. */
  readonly update?: boolean
}

export interface CheckZFightingLedgerResult {
  /** One line per broken promise: a new piece with z-fighting, a piece that got worse, a ledger that must come down. */
  readonly problems: readonly string[]
}

const Z_FIGHTING: CatalogueGuard = { name: 'z-fighting', unit: 'face pairs', item: 'piece', updateVariable: 'UPDATE_ZFIGHT' }

export const readZFightingLedger = (file: string): ZFightingLedger => readCatalogueLedger(file)

/**
 * The z-fighting guard of a catalog. Pieces that already flickered when the guard came in are written in a ledger that only goes down
 * (like the typing debt of `CLAUDE.md` §10): every other piece, and every piece added later, must have no coincident faces at all.
 */
export function checkZFightingLedger(params: CheckZFightingLedgerParams): CheckZFightingLedgerResult {
  const cases = params.cases.map((c) => ({ id: c.id, count: c.hits, detail: c.detail }))
  return checkCatalogueLedger({ file: params.file, cases, guard: Z_FIGHTING, ...(params.update === undefined ? {} : { update: params.update }) })
}
