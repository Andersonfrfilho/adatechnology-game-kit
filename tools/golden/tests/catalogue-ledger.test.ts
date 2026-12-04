import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { catalogueLedgerGone, catalogueLedgerProblem, checkCatalogueLedger, readCatalogueLedger, writeLoweredLedger } from '../src'
import type { CatalogueCase, CatalogueGuard } from '../src'

const GUARD: CatalogueGuard = { name: 'interaction', unit: 'defects', updateVariable: 'UPDATE_INTERACTION' }

function ledgerFile(content: Record<string, number>): string {
  const file = join(mkdtempSync(join(tmpdir(), 'catalogue-ledger-')), 'ledger.json')
  writeFileSync(file, JSON.stringify(content))
  return file
}

const item = (id: string, count: number): CatalogueCase => ({ id, count, detail: `${id}: measured ${count}` })
const check = (file: string, cases: readonly CatalogueCase[], update?: boolean): string[] => [
  ...checkCatalogueLedger({ file, cases, guard: GUARD, ...(update === undefined ? {} : { update }) }).problems,
]

describe('checkCatalogueLedger', () => {
  it('passes a clean case and a recorded case at its count', () => {
    expect(check(ledgerFile({ old: 3 }), [item('clean', 0), item('old', 3)])).toEqual([])
  })

  it('fails a recorded case that got worse, with the measured detail', () => {
    const problems = check(ledgerFile({ worse: 1 }), [item('worse', 2)])
    expect(problems).toEqual(['worse: interaction went from 1 to 2 defects\nworse: measured 2'])
  })

  it('fails a new case with any defect, and passes a new clean one', () => {
    const problems = check(ledgerFile({}), [item('new', 1), item('fresh', 0)])
    expect(problems).toEqual(['new: new case with 1 interaction defects (a new case must have none)\nnew: measured 1'])
  })

  it('fails a case that got better until the ledger is lowered, naming the guard\'s variable', () => {
    const problems = check(ledgerFile({ better: 5 }), [item('better', 4)])
    expect(problems).toEqual(['better: now 4 interaction defects, the ledger still allows 5: lower it with UPDATE_INTERACTION=1'])
  })

  it('fails a ledger entry whose case left the catalogue (an old id)', () => {
    expect(check(ledgerFile({ gone: 2 }), [])).toEqual(['gone: in the ledger but no longer in the catalog: drop it with UPDATE_INTERACTION=1'])
  })

  it('updates only downwards: lowers, drops clean and gone ids, never adds a case nor raises a count', () => {
    const file = ledgerFile({ better: 5, worse: 1, fixed: 2, gone: 3 })
    check(file, [item('better', 4), item('worse', 9), item('fixed', 0), item('new', 3)], true)
    expect(readCatalogueLedger(file)).toEqual({ better: 4, worse: 1 })
  })

  it('still reports a new and a worse case while updating: the update never hides a regression', () => {
    const file = ledgerFile({ worse: 1 })
    const problems = check(file, [item('worse', 9), item('new', 3)], true)
    expect(problems.join('\n')).toMatch(/worse: interaction went from 1 to 9 defects/)
    expect(problems.join('\n')).toMatch(/new: new case with 3/)
    expect(problems).toHaveLength(2)
  })

  it('writes the ledger sorted, so the diff of a lowered ledger is the lowered ids only', () => {
    const file = ledgerFile({ zeta: 2, alpha: 2 })
    check(file, [item('zeta', 1), item('alpha', 1)], true)
    expect(readFileSync(file, 'utf8')).toBe('{\n  "alpha": 1,\n  "zeta": 1\n}\n')
  })

  it('reads a missing ledger as empty: every case is new', () => {
    expect(readCatalogueLedger(join(tmpdir(), 'no-such-ledger-024.json'))).toEqual({})
  })
})

describe('catalogueLedgerProblem (one check per item, for it.each)', () => {
  it('gives the same verdict per item as the whole check', () => {
    const ledger = { worse: 1, better: 5, same: 2 }
    const cases = [item('worse', 2), item('better', 4), item('same', 2), item('new', 1), item('clean', 0)]
    const perItem = cases.map((entry) => catalogueLedgerProblem({ ledger, entry, guard: GUARD })).filter((problem) => problem !== undefined)
    expect(perItem).toEqual(check(ledgerFile(ledger), cases))
  })
})

describe('the final test of a per-item guard', () => {
  it('names the old ids and writes the lowered ledger, as the whole check does', () => {
    const ledger = { better: 5, gone: 2 }
    const cases = [item('better', 3), item('new', 1)]
    expect(catalogueLedgerGone({ ledger, ids: cases.map((entry) => entry.id), guard: GUARD })).toEqual([
      'gone: in the ledger but no longer in the catalog: drop it with UPDATE_INTERACTION=1',
    ])
    const file = ledgerFile(ledger)
    writeLoweredLedger({ file, ledger, cases })
    expect(readCatalogueLedger(file)).toEqual({ better: 3 })
  })
})
