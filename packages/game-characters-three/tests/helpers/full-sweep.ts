/**
 * The heavy sweeps of the mannequin walk every body, head, item or sequence only in the daily run (owner, 2026-12-21: the sweeps were 95% of the package's CI job; CLAUDE.md
 * section 9 and 4). A push runs the SAME test on one sample, the adult of the middle; `CHARACTERS_FULL_SWEEP=1` (set by `tools/gpu/nightly-gpu.mjs`, or by hand:
 * `CHARACTERS_FULL_SWEEP=1 pnpm --filter @adatechnology/game-characters-three exec vitest run <file>`) walks all of them. No assertion depends on the mode: only the list changes.
 */
export const FULL_SWEEP = process.env.CHARACTERS_FULL_SWEEP === '1'

/** Every entry in the daily run, only the sample on a push. */
export const sweptOver = <T>(all: readonly T[], sample: readonly T[]): readonly T[] => (FULL_SWEEP ? all : sample)

/** Every item in the daily run; on a push every `STRIDE`th one and the ones of the known list (which must keep failing). */
const STRIDE = 16
/** A hand-picked run (`SWEEP_IDS`, `SWEEP_FROM`, `SWEEP_LIMIT`) already chose its list: the sample must not cut it again. */
const NARROWED = ['SWEEP_IDS', 'SWEEP_FROM', 'SWEEP_LIMIT'].some((name) => process.env[name] !== undefined && process.env[name] !== '')
export const itemsSwept = <T extends { readonly id: string }>(all: readonly T[], known: ReadonlySet<string>): readonly T[] =>
  FULL_SWEEP || NARROWED ? all : all.filter((item, at) => at % STRIDE === 0 || known.has(item.id))
