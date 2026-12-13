# kit-audit

Finds the pieces drawn by hand outside the SDK that owns them: a three.js primitive (`new THREE.BoxGeometry(...)` and the like) or a
`box`/`cylinder` part of a destructible spec, in a package or example that does not own that kind of piece, when the code around it names the
piece (a car outside `game-vehicles`, a wall outside `game-floorplan`, a table outside the household catalogue, a person outside
`game-characters`...). It is the check of the CLAUDE.md rule "Nada desenhado à mão quando o kit já tem".

```sh
node tools/kit-audit/audit.mjs                      # report
node tools/kit-audit/audit.mjs --check              # exit 1 on a new finding (CI runs this)
node tools/kit-audit/audit.mjs --json
node tools/kit-audit/audit.mjs --package game-weapons-three --domain vehicles
```

- `rules.json`: each domain (vehicles, structure, furniture, people, plants, items, weapons) with the packages that own it, how to build the piece
  from them (`use`) and the words that name it (English and Portuguese, without accents).
- `allowlist.json`: `allowed` are findings where the word means something else (a car's roof, a gun barrel), each with its reason; `pending` are
  the real findings already listed in `docs/pecas-fora-do-sdk.md`, each with its fix. `--check` fails only on a finding in neither list. When a
  pending piece is fixed, take its entry out.

## The own-frame-clock rule

CLAUDE.md §15 ("Um dono do tempo do quadro", spec 010): outside `game-runtime`, nothing times deferred work with its own clock. `clock.mjs`
flags (a) a new constant named `*_BUDGET_MS` / `*_SLICE_MS` and (b) `performance.now()` / `Date.now()` compared with, or added to, a deadline or
budget (`>= deadline`, `> until`, `+ budgetMs`). `audit.mjs --check` runs it; the tests are `node --test tools/kit-audit/tests/`.

Exempt by class, not by list: `game-runtime`; `game-workers` (§14); `bench/` code; `game-physics/src/work-budget.ts` (turns ms into units, reads no
clock); `drainDetached` in `game-contracts/src/frame.ts` (the one sanctioned clock of deferred work); timers and waits (the compared operand
names a wait, interval, cooldown, timeout... or is a stored expiry such as `msg.until`); and measurement or animation (a clock that is only
subtracted or used as a phase is never compared with a deadline). A `*_BUDGET_MS` / `*_SLICE_MS` constant is exempt by its uses, not its name:
when every use in its file is (part of) the arguments of a `drainDetached(...)` call or a `budgetMs: X` / `budgetMs = X` option or default, it is
only the budget of a detached drain. One other use (a `performance.now() + X` deadline, a comparison) keeps it flagged, and so does a constant
never used; fix the code (go through `drainDetached`) instead of listing it.

`clock-pending.json` (empty since C3) lists the hits a later task of spec 010 still removes (`file`, `match` on the line, `task`). `--check` prints them with
`file:line` and the pending count, and fails only on a hit that is in neither place; entries that no longer match are printed as `VELHA`.
`--strict-clocks` also fails while the list is not empty: that is the C3 gate at the end of phase 1.

## The must-drain rule

CLAUDE.md §15 ("Fila `mustDrain`", spec 017 trava 2): a queue registered with `mustDrain: true` drains whole, outside the frame deadline, so each one adds to the
worst frame by construction, and "a new queue does not enter that class without the owner's decision". The lock that no spelling bypasses is at run time
(`MUST_DRAIN_QUEUE_IDS` in `game-contracts`, checked by `budget.register` of `game-runtime`); `must-drain.mjs` is the early warning in the audit. It reads
`packages/*/src`, `examples/*` and `apps/*` (`.ts`, `.tsx`, `.js`, `.mjs`; not tests) and flags every `mustDrain` key whose value is not the literal `false`: a `true` for a
queue that is not an entry of `must-drain-allowed.json` (`queue`, `constant` in `DEFERRED_QUEUE_ID`, the only `package` that may, `reason`; the queue is read, exactly, from the
object literal around the key), and any value the rule cannot read (variable, ternary, shorthand, quoted or computed key, value on the next line). Comments (block ones included),
types (`mustDrain?: boolean`) and the plumbing of `game-runtime` are not registrations. `audit.mjs --check` runs it; a new entry is the owner's decision, written in `reason`.
Tests: `tests/must-drain.test.mjs`.

## The motion rules (size-blind-motion, own-integrator)

Regra 12 and `docs/analise-arquitetura-e-validacao-2026-11.md` (10.1, 10.2, 10.4 items 2 and 7): a motion rule written for one size and applied to any size
(a fixed rad/s on a 4 m board), and a hand-written integrator beside the rigid-body engine. `motion.mjs` reads `packages/*/src` (not tests, `dist`, shader
sources, `game-physics` or `game-physics-jolt`); each rule has a counted list that only shrinks.

```sh
node tools/kit-audit/audit.mjs --check --rule size-blind-motion   # exit 1 on a hit not in size-blind-motion.json, or an entry that matches nothing
node tools/kit-audit/audit.mjs --check --rule own-integrator      # same, against own-integrator.json
```

- `size-blind-motion`: a write to an angular velocity (`.ang.x +=`, `.ang.multiplyScalar(`, `angularVelocity[i] =`, `angularVelocity: [`, `SetAngularVelocity(`), a pose turn at a RATE (`.slerp(q, f)`, `.slerpQuaternions(a, b, f)`, `.rotateTowards(q, step)` whose fraction/step argument names a time step (`dt`, `delta`, `h`...) or holds a bare
  number other than 0 and 1; a blend by a progress fraction `k`, `w`, `ease(t)` is not a rate, the size is in the two poses), or a constant named `*_SPIN`, `*_NUDGE`, `*_TOPPLE`, `*TIP_TURN`, `*_SWAY` or `*AIM_GAIN` set to a number, whose right-hand side does not name a half-measure, reach, radius or
  inertia. Copies, zeroes and type declarations are not writes. An entry is `file` + `match` (the start of the line) + `anchor` (the function or constant, for the reader) + `risk` +
  `reference` (the row of 10.1/10.2); `count` covers equal lines.
- `own-integrator`: a line that advances a position, an angle or a speed by a velocity, spin, acceleration or gravity times a time step (`pos.y += vel.y * dt`,
  `addScaledVector(vel, dt)`, `vy -= GRAVITY * dt`). An entry is `file` + `anchor` (the enclosing function) + `lines` (how many such lines it holds): a new anchor, or more lines in a listed one, fails.
- A list entry is never added to pass the check: fix the code (hand the body to the engine; write the rule by the speed of the tip or by energy) and take the entry out, or the owner decides.
- Not seen: a limit written as a bare number in a comparison (the `isSlow` threshold of `fragments.ts`), a motion written without a time-step name, and any package outside `packages/*/src`.
  `audit.mjs --check` (CI) runs both rules too. Tests: `tests/motion.test.mjs`.

## The one-assembly rule

CLAUDE.md §17 (`specs/regras/17-mesma-montagem-em-todas-as-salas.md`): the same object is assembled by the same path of the SDK in every room, so a fix
reaches every room the object is shown in. `assembly.mjs` (run by `audit.mjs --check`) reads `assembly.json`:

- `catalogues`: for each catalogue, `raw` (regular expressions of its raw builder: the drawing of one object by type) and `assembly` (the files that may
  call it). Any other file of `packages/*/src`, `examples/*/src` or `apps/*/src` that calls the raw builder assembles the object by a path of its own.
- `sameObject`: a furniture type of the house plans that the house turns into a household object (`TYPE_MAP` of `game-floorplan-interactables`) and that
  the residential catalogue also lists (`furnitureSpec` draws it with the plan's builder) has two builders.
- Beside the furniture and household catalogues, the walls (lot wall, gate pillars, the top of the wall), the posts (house entrance post and mast, loose posts
  of primitives, catalogue poles and luminaires, pole promotion), the street (networks, kerbs, trees, parking, pavement) and the lot (ground zones, the house's
  paving, plants, parked vehicles) are catalogues too. There `raw` is the call that draws the thing and `assembly` the SDK files that may make it.
- `pending` and `sameObject.pending`: the cases that already existed when each catalogue came, each with its cause. A new path fails, and so does an entry that no longer matches.

```sh
node tools/kit-audit/assembly.mjs           # report
node tools/kit-audit/assembly.mjs --check   # exit 1 on a new path or a stale entry
```

## The every-action-animated rule

CLAUDE.md §18 (`specs/regras/18-toda-acao-tem-animacao.md`): every action has a body animation. `actions.mjs` (run by `audit.mjs --check`) reads the
actions from `Action` and `UseSpec` of `game-interactables`, the room's menu (`listActions`) and the `use.clip` of the goods catalogue, and checks them
against `action-animations.json`: `animated` (what the body does, and the file and name of the code that does it, which must be there) or `pending` (what
is missing). An item clip that is a hand use (`game-items`) or a liquid use (`game-fluids`) is animated by construction. A new action without animation
fails; a pending one that is gone or got its animation fails until it leaves the list.

```sh
node tools/kit-audit/actions.mjs            # report
node tools/kit-audit/actions.mjs --check
node --test tools/kit-audit/tests/*.test.mjs  # the tests of every rule (CI)
```

## The scene check

The words miss a box whose code names nothing, so `scene.mjs` reads the screen instead. Every builder of the kit marks the root it returns
with `markKitOrigin` of `game-contracts` (`userData.kitOrigin`: the package, the kind of piece, the catalogue id, and `standIn` for an item
still drawn as a simple shape); the room, the effects and the street mark their own roots. The check opens the built test room
(`examples/test-room/dist/test-room.html`, every module of the kit), then the room alone and each area, waits until the scene stops growing
and lists every visible mesh, line, point cloud or sprite with no marked ancestor: what was drawn on the spot.

```sh
node examples/test-room/build.mjs                    # the page it opens
node tools/kit-audit/scene.mjs                       # report, per area
node tools/kit-audit/scene.mjs --check               # exit 1 on an unmarked drawing not pending in allowlist.json (CI runs this)
node tools/kit-audit/scene.mjs --area weapons_area
```

`drawn` in `allowlist.json` lists the known ones (`area`: the area id, `room` or `*`; `match`: a regular expression on the path of names; `fix`).
A new piece of the kit marks its root in its builder; a host that draws something itself uses a piece of the kit instead.

## MCP server

`mcp.mjs` serves the same answers to an agent over MCP (stdio, no dependencies). The root `.mcp.json` registers it for Claude Code as `game-kit`:

| Tool | Answers |
|---|---|
| `kit_owner { piece }` | Which SDK gives a car, a wall, a table... and how to build it from there |
| `kit_origin { text, path? }` | The first commit that brought a name or a piece of code, its author, date, subject, PR and files |
| `kit_audit { package?, domain?, all? }` | The hand-drawn pieces outside their SDK (new, pending and, with `all`, allowed) |
| `kit_workers { platform?, cores?, work?, workers?, reserveCores?, maxWorkers? }` | How a project sets up the worker coordinator (`game-workers`, CLAUDE.md §14): workers per lane from `planWorkers`, the kit kinds that apply with their schedule, the simulation thread or not, what the host must serve (COOP/COEP) and the code to start it (`workers.mjs`) |

The words are a heuristic: a piece whose code names nothing (a bare `BoxGeometry` in a helper) is not seen, so review still looks at what a
test area or a bench draws.

## Custo de desenho por peça

`node tools/kit-audit/cost.mjs --check` abre a sala e cada área e soma, por peça marcada, chamadas de desenho (com sombra), triângulos e materiais. `budgets.json` guarda o limite por dono e, em `pending`, as peças já acima dele. O CI falha em peça nova acima do limite e em pendente que piorou. Ao reduzir uma peça, baixe o valor dela ou tire-a de `pending`.
