# Contributing

## Language and naming

Everything in this repository is in **English**, except the Portuguese entries of the locale tables.

| Thing | Convention | Example |
|---|---|---|
| Package folder and npm name | kebab-case, scope `@adatechnology/`, prefix `game-` | `packages/game-camera`, `@adatechnology/game-camera` |
| IIFE global | PascalCase of the package name without the scope | `GameCamera` |
| Functions, methods, options, fields, variables | camelCase | `setMode`, `storageKey`, `aimDistance` |
| Types, interfaces | PascalCase | `CameraRig`, `PropItem` |
| Constants | UPPER_SNAKE_CASE | `DEFAULTS`, `TYPE_DEFS` |
| Data ids (type ids, mode ids, material ids, event actions, palette roles, group ids) | snake_case | `picture_small`, `move_population`, `fabric_main` |
| Files | kebab-case | `house-state.ts` |
| Commit messages, comments, docs | English | |

Data ids are values that end up in saved games, JSON or databases, so they are part of the public contract: renaming one is a breaking change.

### Portuguese

Portuguese lives **only** in locale files (`src/locale.ts`) and in the `Português` section at the end of each README (and in test names or fixtures
only where they assert a pt-BR string). A package that has user-facing default strings keeps them in a small locale table:

- `en` and `pt-BR` entries with the same keys;
- a `locale` option on the factory (default `en`; unknown locales fall back to `en`);
- `pt-BR` must read exactly like the original Portuguese strings of the game these packages came from.

Packages with no user-facing text (for example `game-infection`) have no locale table.

## Code

- TypeScript `strict`, `"type": "module"`, ESM output plus d.ts and an IIFE bundle (`tsup`).
- `three` is only a `peerDependency` and is imported **as a type**. The host passes its own `THREE` instance at runtime.
- No game-specific names, maps or texts. Behaviour is driven by options, callbacks and data.
- Exported types for every config object, returned API and callback.
- No runtime dependencies unless there is a strong reason.

## Tests

[vitest](https://vitest.dev). Put tests in `tests/*.test.ts`. DOM code is tested with `happy-dom` (`environment: 'happy-dom'` in the package's
`vitest.config.ts`); everything else runs in plain Node. When porting code, test against the original behaviour (same inputs, same outputs) and keep
the old test.

Before you push:

```sh
pnpm build && pnpm test && pnpm typecheck && pnpm lint
```

One test area end to end (the build of what its page loads, the unit tests of those packages, then the page in Chromium, which writes the prints to
`examples/<folder>/shots/`): `pnpm check:<area>`, e.g. `pnpm check:floorplan`. `pnpm check:area --list` lists the areas; `--no-browser` and
`--no-unit` leave a step out, `--room` builds the test room page again. It opens a browser, so it is run by hand on the machine with the GPU, never
on CI or in the pre-push (`tools/check-area/`).

### Git hooks

`pnpm install` points git at `.githooks/` (the `prepare` script), so the checks run before anything reaches CI:

- `pre-commit`: eslint on the staged JS/TS files (a second or two).
- `pre-push`: under a lock in `~/.cache/adatechnology-game-kit` shared by every worktree, so pushes from several sessions queue
  instead of sharing the cores:
  - CPU (`tools/pre-push/checks.mjs`, `cpu.lock`): the build of every package, but a package whose files and dependencies are the same as a build
    already made in any worktree is copied from a cache by content (`~/.cache/adatechnology-game-kit/pre-push/build`), so only what changed is built,
    in parallel; eslint on the changed files (everything when the lint rules change); typecheck and tests of the packages the branch changed since
    `origin/main`, several at once. A typecheck or test run that already passed with the same files is not run again. CI builds, typechecks, lints
    and tests every package on the pull request, and the merge waits for it. `PRE_PUSH_DEPENDENTS=1` also checks the packages that depend on the
    changed ones, `PRE_PUSH_ALL=1` every package, `PRE_PUSH_JOBS=n` sets how many packages test at once, `PRE_PUSH_NO_CACHE=1` ignores the cache.
    Each run prints the time of each step and adds a line to `~/.cache/adatechnology-game-kit/pre-push/times.ndjson`.
  - No browser or GPU suite: they run in the daily run on `main` (below); `node tools/gpu/browser-checks.mjs` runs a branch's by hand.
  - `PRE_PUSH_NO_LOCK=1` runs without waiting for the other pushes.
  - A push that only brings `main` in (a rebase onto `origin/main`, or `main` merged into the branch) skips the checks and CI validates it:
    `tools/pre-push/rebase-only.mjs` compares the branch's own change (its diff from the merge base with `origin/main`) on the remote with the one
    being pushed, ignoring only where hunks sit and blob ids. Any change of the branch's own runs the checks: a new commit, a conflict resolution
    that touches anything outside what came from `main`, or a conflict on the lines the branch changed. New branches and `PRE_PUSH_ALL=1` run them too.
  - git opens the connection to GitHub before the hook runs, and a long hook lets it drop (`error 141`). Run `pnpm verify:push` first: the same
    checks with no push, recorded for the commit; `git push` of that same tree on the same `origin/main` then skips the checks and just sends.
- Either hook can be skipped once with `--no-verify`.

### GPU daily run

The suites that open the whole test room (`test-room`, `scene`, `cost`, `leak`) and the frame budgets (`tools/gpu/perf-gate.mjs`) run once a day on
`main`, not on every push: the service runs `tools/gpu/nightly-launcher.mjs` (a copy that `install-nightly.sh` leaves in `~/.cache/adatechnology-game-kit/`, so it
never depends on the folder it was installed from), which fetches and checks out the newest `origin/main` in `~/.cache/adatechnology-game-kit/nightly-worktree` and runs the
`tools/gpu/nightly-gpu.mjs` of that commit (the list of steps is always main's, even from a stale or bare checkout; `node tools/gpu/nightly-launcher.mjs <repo> --dry-run`
only prints the commit and the steps, without touching the worktree; with no network the fetch is retried 3 times and the run goes on with the local `origin/main`). It waits
until the machine is idle and on the charger, builds it and runs them under the GPU lock, comparing the frame times with the last `main` that passed on
this machine. Each run writes `~/Documents/personal/adatechnology-game-kit-shots/nightly/YYYY-MM-DD/` (`summary.md`, one log per step, `STATUS`) and a
failure raises a desktop notice. The same local run (user timer `game-kit-nightly-gpu`, not CI) walks the mannequin's heavy sweeps over every body, head, item and sequence (`characters-full-sweep` step: `CHARACTERS_FULL_SWEEP=1`, files listed
in `FULL_SWEEP_FILES` of `nightly-gpu.mjs`); a push's CI runs the same tests on one sample (`packages/game-characters-three/tests/helpers/full-sweep.ts`). From any worktree up to date with main:

```sh
sh tools/gpu/systemd/install-nightly.sh       # turn it on (run it again to refresh the unit and the launcher copy): user systemd timer, every day at 04:30 (a missed run runs at the next boot)
sh tools/gpu/systemd/install-nightly.sh now   # run it now, as the timer would (journalctl --user -u game-kit-nightly-gpu -f)
sh tools/gpu/systemd/install-nightly.sh off   # turn it off
systemctl --user list-timers game-kit-nightly-gpu.timer   # when it runs next
```

`NIGHTLY_MAX_LOAD`, `NIGHTLY_WAIT_MIN`, `NIGHTLY_REF` and `NIGHTLY_REPORTS` change the load it waits below, how long it waits, the ref it measures and
where the reports go.

`tools/gpu/perf-gate.mjs` compares the frame times of the branch with `origin/main` measured on the same machine. A round is two runs of `perf.mjs`
of ~7.7 min (one when main's run is cached), four when a metric needs the repetition, plus up to 10 min of waiting for a quiet machine before each; it
prints that estimate (fixed, not measured) when it starts. Its variables: `PERF_GATE_BASE` (another commit than `origin/main`), `PERF_GATE_TOLERANCE`
(default 0.1) and `PERF_GATE_ABSOLUTE=1` (block on the absolute targets). In `~/.cache/adatechnology-game-kit/perf`, main is built in `base-worktree` before
any measure of it unless `base-built.sha` matches the expected commit and the worktree is on it with no edits; `times.ndjson` gets one line per round
with the minutes of each step, also printed at the end.

## Changesets and commits

- Every user-visible change needs a changeset (`pnpm changeset`). The first release of a package is a `minor` (0.1.0).
- Commits are small and logical, with English messages (conventional style is welcome: `feat(game-camera): ...`, `fix(...)`, `chore: ...`, `docs: ...`).
- A package ported from another codebase ships a `MIGRATION.md` with a complete old-name to new-name table (API names, options, fields and data ids).

### CI

- A pull request that changes only documentation (every path is a `.md`/`.mdx` file or an image under `specs/` or `docs/`, or a markdown file outside `packages/`, `tools/`, `examples/`, `.github/` and `.changeset/`; `tools/ci/docs-only.mjs`) runs `lint` (kit-audit and the tools' tests read docs) and skips the build, typecheck, tests, goldens, bench and layer check; `ci-ok` accepts only those skips.
- Doubt runs everything: an empty or unreadable file list, any config, source, test, script, `package.json`, lockfile, `.changeset/*.md`, package README or `.github/` file makes the pull request a normal one.
- `main` (every push) always runs the whole workflow; only `pull_request` events can skip jobs.
- CI runs `lint`, `typecheck`, the `test` jobs and a few more checks in parallel; the `ci-ok` job aggregates them into a single required check, and Release starts only after the whole workflow succeeds.
- The `test` jobs come from the `matrix` job in `.github/workflows/ci.yml`: packages in `SHARDS` run as N `vitest --shard` jobs, all the others are packed into `GROUPS` jobs balanced by `WEIGHTS` (seconds of `vitest run` measured on CI; 10 for a package not listed).
- If a package's tests get slow, split them: add it to the `SHARDS` map (for example `{"@adatechnology/game-vehicles-fleet":13}`). A sharded package's `vitest.config.ts` deals its files by the seconds each took on CI (`test-support/test-durations.json`, read by `test-support/weighted-sequencer.mjs`): the slowest first, each into the shard with the least time so far. Vitest's own `--shard` sorted the files by the hash of their path and cut them into blocks of the same number of files, whatever they cost: three of the heaviest files of `game-floorplan-three` fell in one shard (11 min) while another took 1. A file not in the list counts 5 s. **A single heavy file still sets the floor**: a file that is one big `it.each` over the fleet or the arsenal splits into several files, one slice each (see `packages/game-vehicles-three/tests/vehicle-colliders-surface-<n>.test.ts`, or `packages/game-weapons-three/tests/arm-joints-first.test.ts` and `-third.test.ts`, one per camera).
- Re-balance from what CI measured, after a run on a branch:

```bash
node tools/ci/weights.mjs --files <run-id> [<run-id> ...]   # job times, the slowest test files and the WEIGHTS map; nothing is written
node tools/ci/weights.mjs --update <run-id> [<run-id> ...]  # also rewrites WEIGHTS in ci.yml (packages in SHARDS are left out) and the file times of the sharded packages
```

  It needs `gh` logged in, reads the job logs of the runs given (the median over the runs; failed jobs are skipped) and prints the map. Give it two or three runs: a runner's speed varies by up to 1.5x between runs. A package that still shows up over about 5 minutes in a `group` job, or a shard over 5 minutes, goes into `SHARDS` or is split as above.
- Time budget: every `test` job ends with a step that adds a `::warning::` annotation ("Test job over budget") when the job took more than `TEST_BUDGET_SECONDS` (480, 8 minutes, set on the job in `ci.yml`). It only warns, never fails. When it shows up in a PR, re-balance with the commands above.

### Releasing

- Every change adds a changeset with a semver bump: `patch` (fixes), `minor` (features) or `major` (breaking). While a package is 0.x, a `minor` may contain breaking changes.
- After CI passes on `main`, the Release workflow runs `changeset version`: it bumps the versions, writes each package's `CHANGELOG.md` and bumps internal `@adatechnology/game-*` dependencies. It commits that as `chore(release): version packages` straight to `main`, publishes the changed packages to npm with provenance and pushes the git tags.
- The workflow needs the repository secret `NPM_TOKEN`: an npm automation token with publish rights on the `@adatechnology` scope. Without it the publish step fails.
- Consumers update with `pnpm up "@adatechnology/*" --latest`. Browser bundles are served from the CDN: `https://cdn.jsdelivr.net/npm/@adatechnology/<pkg>@<version>/dist/index.global.js`.
