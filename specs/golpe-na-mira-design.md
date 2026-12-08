# Golpe na mira — design (strike onto the aim point at the weapon's real reach)

Status: design, not code. Base: `fix/fio-para-frente` @ `6e9e6a650` (green). Failed attempt: `wip/golpe-na-mira` @ `2041da885`
(logs `~/.cache/gk-bugs-tmp/fio/r1..r5.txt`). Rules read: CLAUDE.md, `specs/regras/05`, `15`, `16`, and §19 (`specs/regras/19-contrato-de-arma.md`,
on `fix/lista-bugs-varredura`, commits a8dbbf18b..f6a6f126f; not yet on this branch).

## 0. Owner requirement (restated as testable facts)

For every melee attack (every family blow), 1p and 3p, right/left-handed, one/two hands, aim high/level/low:

| # | Fact at the clip's `impact` event | Measured as |
|---|---|---|
| R1 | the striking part (edge / head / point) is on the aim line | ≤ 5 cm off the line |
| R2 | at distance `d = min(surface, reach)` where `reach` is what the body **delivers** (shoulder + arm + tool + commit, from the model) | `|along − d| ≤ 2 cm`, and `reach` is maximal: the same pose at `d + 3 cm` is refused by the arm trial |
| R3 | aimed past reach: swing through air at `reach`, no stretch | hands ≤ 2 cm on the haft, elbow inside its range |
| R4 | surface nearer: blow shortens (choke / haft), never through the surface nor the own body | ≤ 2 cm past the surface; tool segment never inside head sphere / torso capsule |
| R5 | edge/head/point leads through the strike window (clip `strike` phase → `impact`) | `edge · headVelocity > 0.5` (existing `edge-forward.test.ts`) |
| R6 | 3p body commits: hips + chest turn, weight forward, follow-through | pelvis/chest yaw and pelvis forward at impact > 0, back to rest after `recover` |
| R7 | hands on the haft ≤ 2 cm, tool out of the head, edge leads (existing suites stay green) | `melee-grip`, `melee-hands-first`, `melee-hold*`, `edge-forward`, `left-handed-third` |
| R8 | no per-frame allocation (§15), no per-weapon magic numbers (§16), data in `game-weapons` (§19) | no-alloc test; catalogue test |

## 1. Why the attempt failed — root causes with evidence

### C1. The carry was an eased offset over the stroke, so the head's velocity at impact was the carry's, not the stroke's
`wip:box-fx.ts carryOntoAim` (diff lines ~206-244) computes a turn+shift that puts the authored impact pose on the aim, then applies it with
`strikeWeight()` = smoothstep from `windUp` (0) to `impact` (1) and back to 0 at `followThrough`. Between strike start and impact the weight goes
0→1, so the drawn position is `authored(t) + w(t)·shift`; its derivative is `authored'(t) + w'(t)·shift`. With `shift` of 0.4–0.76 m (the
authored blows sit by the shoulder: wip comment at `carryOntoAim`) and `w'` peaking mid-strike, the carry term dominates. `edge-forward.test.ts:182-233`
measures the head's displacement from the clip's strike phase to impact → r3/r4: knife `edge -0.53,0.84,0.10` vs way `-0.26,0.24,…` (lead < 0.5).
"Carrying the whole strike" (weight 1 from windUp) moves the jump into the wind-up but the turn part still rotates about the grip with weight → same.
**Root:** the strike target was applied as a time-varying correction on top of a path authored in another frame. Any eased correction breaks R5.

### C2. 1p has no reach model; the carry used the 3p body's shoulders while the 1p arms are a different rig
- `game-test-room/src/body-frames.ts:44-56` `holdFrame` always returns the **avatar's** shoulder joint and `armLength` (also in 1p).
- The 1p arms are their own rig in camera space: `presets/first-person-arms.json` shoulder `[0.16,-0.36,0.18]` (18 cm behind the eye), upper 0.32,
  fore 0.30, `reachBend [1.35,0.95]`, `reachShift 0.42` (`first-person/arms.ts:294-298, 446-449`). They expose no trial (`FirstPersonArms`, `first-person/types.ts:113-137`).
- `room.ts:4358` `trialReach` always asks the 3p avatar (`avatar.trialReach(targets, reachView)`), and `box-fx.ts:769` only asks the arm in 3p.
- So in 1p the tool is placed for a shoulder the 1p arms do not have, nobody checks the 1p arms can reach it, and the 1p hands just stop short:
  r1/r3/r4 "a fist off the haft (L blow 1, frame 15): 0.11–0.51 m"; r2 "the left palm leaves the shaft"; r5 1p chops 0.44–0.60 m off the aim.
  wip's `SHOULDER_LEASH` lunge in `arms.ts` was a leash length, not a reach model (the hand still stopped short).
**Root:** the body that decides where the tool goes (avatar) is not the body that holds it in 1p (camera rig), and no API makes them agree.

### C3. "Reach" has three definitions; the advertised one is the longest, the delivered one the shortest
- `HoldFrame.reach` = `armReach.length()` = stretched bones + palm ≈ 0.593 m (`arm-reach.ts` `length`, `body-frames.ts:55`, `BODY_HOLD.reach 0.593`).
- The IK caps the wrist at `min(lockLimit, limitOf)` (`arm-reach.ts:306-307`) and `limitOf` uses the **view bend** whenever a view is passed
  (`arm-reach.ts:190-193`, `bendLimit` set at `:566`). The room passes `reachView` in **both** cameras (`room.ts:1687, 1706, 4358`), so for a
  one-hand tool (no `slideL`) the working arm stops at `√(u²+f²+2uf·cos 1.35)` + palm ≈ **0.47 m** — exactly the magic `TOOL_REACH = 0.47`
  in `box-fx.ts:29` that `keepInReach` uses (`:318`). Two-hand tools (`slideL` set) skip the bend, so they reach ~0.57.
- wip's `armReach.lunge()` measured lean + chest turn + step **all at max, along the figure's forward**, while `commitTo` applies each only "if it
  brings the shoulder nearer", lean first (often undone for high aims), turn capped by `excess/radius`, step capped by `excess` — and measured
  against the figure's forward, not toward the target. So `reach + lunge` was an upper bound the solver never delivers (r5 3p: 0.05–0.08 m short;
  1p chops 0.44–0.60 m short because the one-hand view bend still applied there).
- The hit itself uses a fourth number: `room.ts meleeUse` rays to `u.reach` from weapon data (`action.reach`, e.g. katana 1.1, hatchet 0.7),
  and `game-player/src/player.ts:313` uses `meleeRangeBase + item.reach`.
**Root:** no single function answers "how far does this body deliver this hand", and nothing ties the drawn impact to the hit distance.

## 2. Design

### 2.1 Principles (each answers one cause)
1. **Decide the strike target once**, at the clip's `strike` phase start, by asking the **body's own IK trial** for the impact pose (C3). The
   answer is frozen for the rest of the blow and published to the host, which lands the hit on that same point (one reach, drawn = hit).
2. **Build the strike as a rigid swing in a frame anchored at that point** — never as an offset added to an authored path (C1). Edge lead is a
   property of the construction, not of tuning.
3. **One reach function per body**, used by the solver as its cap *and* by the trial/envelope (C3). The 1p rig gets the same API and, during a
   strike, takes its shoulders from the body (C2).

### 2.2 Timeline of one blow (phases come from the clip, nothing duplicated in weapon data)
Phases are the clip's own events (`game-characters-people/src/data/attack-clips.json`: `phase windup`, `phase strike`, `impact`, `phase recover`).
The wip copied them into `melee-families.json` (`strike.windUp/impact/followThrough`) — that is a second source; drop it.

```
use ─▶ windup ───────────▶ strike ─────────────▶ impact ──▶ follow-through ──▶ recover ──▶ rest
       ready→stroke start   rigid swing about       P          same swing          blend back
       (free, authored)     the pivot, θ: θw→0      (frozen)   θ: 0→−θf            to rest
       target provisional   target FROZEN at strike start      (or stop/rebound on a surface)
```
- `HostEvent 'motion'` (game-contracts `module.ts:322`) gains `phases?: { strike: number; impact: number; recover: number }` (seconds from start).
  The room fills it from the clip it plays (`room.ts:2320-2321`, it already knows `clip` and `avatar.strike()` returns the seconds to impact). A helper
  `clipPhases(clipId)` in `game-characters-people` reads the events once (no per-frame work).
- **Windup** (`0 → strike`): the tool goes from the ready/rest pose to the stroke's start pose (θ = θw) with the current blend machinery
  (`blowWeight`/rest blend in `box-fx.ts:744-756`). The stroke frame follows the live aim here (provisional target, same decision function, no freeze),
  so there is no pop when it freezes. R5 is not asserted in this window.
- **Strike → impact → follow-through**: pose = `stroke(frame, θ(t))`, 100 % stroke, no blending, no carry.
- **Recover**: blend from the follow-through end back to rest (existing blend).

### 2.3 Where the target is decided — `decideStrike` (once per blow)
Pure function in **`game-weapons`** (`src/strike-decision.ts`, Vec3 tuples, no three.js, §2):

```ts
export interface StrikeQuery {
  readonly ray: { readonly origin: Vec3; readonly direction: Vec3 }   // the crosshair's ray (eye in 1p, shoulder boom in 3p: ModuleHost.aimTarget)
  readonly surface: number | null       // distance along the ray to what the crosshair is on, null = open air
  readonly bounds: { readonly near: number; readonly far: number }    // from the envelope (2.5): bisection bracket only, never the answer
  readonly fits: (distance: number) => StrikeFit                     // the body's trial for the impact pose at that distance (closure in -three)
}
export type StrikeFit = 'fits' | 'too-far' | 'too-near'
export interface StrikeDecision {
  readonly distance: number             // along the ray: the impact point P
  readonly onSurface: boolean           // P is the surface (contact → stop/rebound/bite), else air
  readonly choke: number                // 0 = full tool, 1 = the shortest grip the haft allows (2.7)
  readonly commitStep: number           // metres the hips step forward at impact (2.6), 0 when the arm+turn+lean reach
}
export function decideStrike(query: StrikeQuery, out: StrikeDecision /* mutable scratch */): StrikeDecision
```
Algorithm: `want = surface ?? +∞`; if `fits(min(want, far))` → done. Else bisection (≤ 8 probes, 5 mm) between `near` and `min(want, far)`
for the farthest `fits`. If even `near` is `too-near` (target inside the body's comfort), raise `choke` (2.7) and re-probe. `commitStep` is the
smallest step (bisected the same way, from 0 to the body's step range) at which the far pose fits.
`fits` (in `game-weapons-three`) builds the **impact pose** of the stroke (2.4) at that distance, turns it into `HandTargets` (`targetsInto`, no alloc)
with `strike: { weight: 1, commitStep }`, and calls the **body** trial (`ModuleHost.trialReach(targets, 'body')`, 2.5): `fits` iff every asked hand
lands ≤ 2 cm / 0.05 rad from its target **and** the tool segment clears the head sphere and torso capsule (`clearOfHead` geometry, reused as a test,
not as a correction). The trial *is* the solver, so `reach` equals what the IK delivers by construction (C3). Cost: ≤ ~16 trials once per blow,
with scratch objects — allowed by §15 (not per frame).

The decision is published: new `ModuleHost.setStrikeSource(source)` (same pattern as `setMuzzleSource`, game-contracts) with
`StrikeSource = () => { point: Vec3; distance: number; onSurface: boolean } | null`. The room's `land()` (`room.ts:2357-2363`) reads it and
rays `eye → point` with max distance `distance + contact tolerance` instead of `u.reach` (C3, drawn = hit). A tool with no source (shovel, guns,
bare hands, hosts without the module) keeps today's `u.reach`.

### 2.4 How the stroke path is built — `StrikeFrame` + rigid swing
New `game-weapons-three/src/fx/strike-stroke.ts` (replaces wip `carryOntoAim`/`strikeOnCarried`/`swingIn`/`gripInReachInto`; reuses wip `fx/strike-point.ts`).

**Measured once at equip** (already in wip, keep): `strikePointOf(model, part)` (edge: middle of the far quarter on the `bladeEdge` side;
head: middle of the far quarter; point: far tip), the working and support grip points (`Hold` anchors), the edge normal in model space (+z with
`bladeEdge`, the `edge` of `WeaponItemModel`).

**Frame at decision** (frozen at strike start; provisional during windup):
- `pivot` = the live shoulder joint of the working arm (`holdFrame().joint`) for `pivot: 'shoulder'`, the midpoint of both joints for `'shoulders'`.
- `P = ray.origin + distance·ray.direction`; `r̂ = (P − pivot)/|P − pivot|`, `R = |P − pivot|`.
- `ĉ` = the sweep direction at impact: the attack's `stroke.sweep` (`{right, up}` in the striker's view, today's `MOTION_SWEEPS` in
  `melee-families.ts`) turned into world with the body's yaw and the aim's pitch, made ⟂ `r̂`. Mirrored for a left hand (right → −right).
- `n̂ = r̂ × ĉ` (swing axis).
- Tool orientation at impact `Q_imp`: model length axis (+x) → `r̂` turned by the tilt `α` about `n̂` (2.7, 0 by default); model edge axis (+z) → `ĉ`;
  `y = z × x`. For `with: 'point'` (thrust) the length axis → `ray.direction` and the edge axis → world up made ⟂.

**Stroke at swing angle θ** (θ > 0 before impact, 0 at impact, < 0 after):
- arc (revised in task 11): the tool turns `Rot(θ)·Q_imp` — `θ` is the tool's **whole** turn (`windUpTurn` is measured as the tool's turn between the clip's
  strike and impact shares, `attack-strokes-measured.test.ts`) — and the grip sweeps about the pivot by `θ − λ(θ)` only, `λ(θ) = wristLag·(θ/θw)²`
  (`wristLag` is measured as the part of that turn the grip's arc does not make): `grip(θ) = pivot + Rot(θ − λ(θ))·(gripAtImpact − pivot)`. `λ` is 0 at
  impact with zero derivative, so the velocity there is `ω × r` and the edge (`ĉ`) leads exactly. The first build turned the tool by `θ + λ` and the
  grip by `θ` (the lag counted twice): an axe's head started 3.6 rad back about the grip, near the pivot's far side, and the chord the edge must lead
  (edge-forward, strike start → impact) ran almost radial (lead 0.1–0.4). With the lag counted once the chord stays within 60° of the edge for every
  edged arc of the families (`strike-stroke.test.ts`); a blunt arc (the bat's 2.7 rad) is only held to lead at the impact.
- thrust: `strikePoint(s) = P − ray.direction·s`, `s: sw → 0 → −sf` (`stroke.windUpTurn` read as a share of the arm's extension range from the envelope).
- `θ(t)`: from `θw = stroke.windUpTurn` at strike start to 0 at impact, accelerating (`θ = θw·(1 − u)²`, `u` = share of strike→impact), then
  decelerating to `−θf` at the end of the follow-through.
- Optional radial unfold `R(θ) = R − e·(θ/θw)²` (`stroke.extension`, a share of the elbow range, not metres): `dR/dθ = 0` at impact, so the
  velocity there stays exactly `ω × r`.

**Why the edge leads by construction:** in the strike window the tool is rigidly attached to a rotation about `n̂` through the pivot, plus the
pivot's own motion (2.6). Velocity of the striking part = `θ̇ n̂ × r + pivot'`; with `λ = 0, α = 0` the edge normal is `ĉ = n̂ × r̂` rotated with the
tool, so `edge · velocity/|velocity| = ωR / √((ωR)² + |pivot'⊥|²)` ≥ 0.99 for ωR ≈ 10–15 m/s and a body commit of ≤ 1 m/s. With a choke tilt α
the lead is `cos α`: α is capped at 60° (2.7) so R5's 0.5 holds. No eased term exists between strike start and follow-through.

**Why "beyond reach swings at full reach":** `R` is the decided distance from the pivot; the arc keeps the striking part at `R` from the
(moving) pivot, the grip at `R − L_tool`, which the trial accepted at impact. Nothing stretches; the far target is simply not reached.

**Pivot motion:** `pivot(t)` is read live from `holdFrame()` every frame (the body commit moves it, 2.6). The commit is a pure function of the
decision and the phase, applied identically in the trial and the live body, so at `impact` the live pivot equals the one the trial used and the
striking part lands on `P` exactly (R1, R2).

**What happens to `TOOL_MOTIONS`:** the four family motions (`KNIFE_SLASH`, `KNIFE_STAB`, `ONE_HAND_CHOP`, `BAT_SWING`, `TWO_HAND_CHOP`) stop
driving the strike; they keep driving the windup shape (the stroke start pose is blended from their key at the clip's strike share) so the
artistic wind-up is kept. `edgeLeadRoll` is no longer used for families (roll comes from `Q_imp`); it stays for the shovel. The shovel's
`dig/fill/swing` are untouched (no `strike` in its data).

### 2.5 Reach: one source of truth per body
**3p body (`game-characters-three/src/player/arm-reach.ts`)** — owner of the arm.
- Extract `wristCap(side): number` = the exact value `reachOnce` clamps to (`min(lockLimit, limitOf)` + protraction cap) and use it in
  `reachOnce`, `turnChest`, `protract`, `slideOnShaft` (today the same expression is re-derived at `:191`, `:207`, `:299`, `:306-307`, `:412`).
- New `HandTargets.strike?: { readonly weight: number; readonly commitStep: number }` (game-contracts `hands.ts`, replaces wip's `lunge`):
  with `weight > 0` the view bend is off for **both** arms (`bendLimit = null`, the elbow capped by `elbowMin` only), as `slideL` already does for
  two-hand tools. A blow is the arm thrown out; the view bend is a 1p readability rule for a tool held, not for a blow. Same flag in `apply` and
  `trial` → same answer.
- New `ArmReach.envelope(side, strike: boolean): { near: number; far: number }` — computed from `wristCap` + palm + the commit's measured
  shoulder travel (2.6, measured by applying `applyCommit` at its range and reading the joint, then restoring — the same function the reach uses).
  It only seeds `decideStrike.bounds`. Lent as `HoldFrame.strike?: { near: number; far: number }` (game-contracts) by `body-frames.ts:55`.
- `HoldFrame.reach` keeps its meaning (stretched length, used by `reachScale` for every hold and goldens); it is **not** used for strikes any more.
- `box-fx.ts` `TOOL_REACH` (0.47) is deleted: `keepInReach` uses `wristCap` through `HoldFrame.strike.far` outside a strike and is not run inside
  the strike window (the stroke is already in reach by decision).

**1p arms (`game-characters-three/src/first-person/arms.ts`)** — same package, owner of the 1p rig.
- New `FirstPersonArms.trial(targets, camera): Readonly<Record<'R'|'L', HandPose>>` — runs `drawArm`'s IK into scratch poses without touching
  the drawn bones (same code path: extract `solveArmInto(arm, pose, view, out)` used by `drawArm` and `trial`).
- New `FirstPersonArmsState.body?: { shoulder(side): Vector3 /* world */ }`. While `targets.strike.weight > 0`, each drawn shoulder is blended
  toward the **body's** shoulder joint expressed in camera space (weight = `strike.weight`), and `reachBend` is off (as 3p). The 1p bones are longer
  than the body's (0.32 + 0.30 + wrist vs ≈ 0.55 + palm), so from the body's shoulder they reach every grip the body trial accepted. At rest
  (`weight = 0`) nothing changes: the tuned 1p rest pose and its goldens stay.
- The room passes `body` from `avatar.shoulder(side)` (it already updates the avatar in 1p: `room.ts:1706` reaches the body in both views).

**ModuleHost (game-contracts `module.ts:638`)**: `trialReach(targets, who?: 'drawn' | 'body')`. `'body'` (decision) always asks the avatar;
`'drawn'` (default, today's behaviour for `askTheArm`) asks the arms the player sees: the avatar in 3p, `firstPersonArms.trial` in 1p
(`room.ts:4358`). `askTheArm` (`box-fx.ts:268-282, 769`) then also runs in 1p with `'drawn'`, so the 1p support hand is turned onto the haft by
what the 1p wrist gives (C2).

### 2.6 3p body commit (and its 1p counterpart)
Owner of the animation: `game-characters-three` (`player/avatar.ts`), §18.
- New `applyCommit(state, rig)` in `player/strike-commit.ts`, pure over the rig with saved/restored channels (like `turnChest`): hips yaw and
  chest yaw toward the working side through the strike (`commit.hipTurn`, `commit.chestTurn` as shares of the body's ranges `ARM_REACH.chestTurn`
  and a new `BODY_COMMIT.hipTurn` measured from the rig's joint limits), chest pitch toward `P` (`commit.lean` share of the spine range; for a low
  aim this is the bend `room.ts bodyReach` fakes today), pelvis forward along the horizontal aim by `commitStep` (0 … `BODY_COMMIT.stepRange`,
  the stride from the rig's leg lengths, not a guess), and the follow-through: the turn carries on past impact to `followTurn` share, back to
  neutral in `recover`.
- Weight `w(t)`: 0 at windup start, rises through windup (loading: hips turned *away*, the clip already does part of it), 1 at impact, follows
  the follow-through, 0 at recover end — from `phases` only.
- `avatar.update` applies it before `armReach.apply`; `trialReach` applies it at `w = 1` with the decision's `commitStep` → the trial sees the
  exact body the frame at impact will have (C3's "lunge optimistic" cannot recur: there is no separate estimate).
- Driven by `HandTargets.strike` (the module already sends targets every frame); `commit` amounts by attack come from the contract (2.8) via
  the `motion` event → the room → `avatar.strike(clip, { commit, commitStep })`.
- 1p: the camera does not step (owner decision pending, §6); the 1p shoulders already follow the body's (2.5), so the 1p reach equals the 3p reach
  and the hit is camera-independent.

### 2.7 Too near: choke, tilt, haft — and never through
When the surface is nearer than the arc's natural `R` (the `fits` probe says `too-near`: the grip would land behind the elbow's flexion limit or
the tool would cross the torso/head):
1. **Choke** (two-hand tools and one-hand hafts with a handle longer than a fist): the grips slide toward the head along the handle mark
   (`Hold.slideLeft` segment, the handle marks of the model: no number) by `choke`; `L_tool` shrinks by the same. Probed by `decideStrike`.
2. **Tilt** `α` about `n̂` (the wrist breaks, the tool more upright in the swing plane) up to 60°: lead `cos α ≥ 0.5`.
3. **Haft/pommel**: still `too-near` → `with` falls back to the grip end (an attack contract may declare `closeWith: 'haft' | 'pommel'`), the stroke
   shortens to a thrust of the haft. Pending owner decision whether this is wanted or the blow is simply refused (§6).
After a contact (`onSurface`): `θ` stops at 0 (`afterContact: 'stop'`), rebounds (`'rebound'`, back along the arc by the contract's share) or
holds (`'bite'`, axes in wood — §19 clash physics, out of scope here, the hook is the data field). The follow-through never passes through
the surface (R4). In air the follow-through plays.

### 2.8 Data shape in `game-weapons` (§19 per-weapon contract)
`melee-families.json` grows **attacks** (keeping `blows` order), the wip's `strike.windUp/impact/followThrough` are **removed** (phases come
from the clip). New types in `src/melee-attacks.ts`, exported from `index.ts`:

```ts
export type StrikePart = 'edge' | 'head' | 'point'                    // wip type, kept
export type StrokePath = 'arc' | 'thrust'
export type StrokePivot = 'shoulder' | 'shoulders'                    // one arm's joint / midpoint of both (trunk)
export interface StrokeShape {
  readonly path: StrokePath
  readonly pivot: StrokePivot
  readonly sweep: { readonly right: number; readonly up: number }      // was MOTION_SWEEPS; sweepOf() reads it from here
  readonly windUpTurn: number    // arc: radians about the swing axis at strike start | thrust: share of the arm's extension range drawn back
  readonly followTurn: number    // same unit, after impact
  readonly wristLag: number      // radians the tool trails at strike start, released by impact (0 for a thrust)
  readonly extension: number     // share of the elbow range unfolded through the strike (0 = arm straight through it)
}
export interface BodyCommit {      // shares of the body's own ranges (BODY_COMMIT / ARM_REACH), never metres or per-weapon numbers
  readonly hipTurn: number
  readonly chestTurn: number
  readonly lean: number
  readonly followTurn: number
  readonly step: 'when-short' | 'never'
}
export interface MeleeAttack {
  readonly id: string                    // 'slash' | 'stab' | 'chop' | 'bat_swing' | 'swing' … (the motion name today)
  readonly button: 'primary' | 'secondary'
  readonly clip: string                  // body clip (ATTACK_CLIPS id): its events are the phases
  readonly seconds: number
  readonly with: StrikePart
  readonly damage: 'slash' | 'blunt' | 'pierce'
  readonly stroke: StrokeShape
  readonly commit: BodyCommit
  readonly afterContact: 'stop' | 'rebound' | 'bite'
  readonly closeWith?: 'haft' | 'pommel'
}
export interface MeleeFamily { /* existing fields */ readonly attacks: readonly MeleeAttack[] }   // `blows` derived from attacks (clip, motion=id, seconds)
```
- Values are per **family** (§19 "padrão da família"), never per weapon. Their source (§16): `sweep` = today's `MOTION_SWEEPS`; `windUpTurn`,
  `followTurn`, `wristLag` measured once by a script from the current authored `TOOL_MOTIONS` (angle of the head about the pivot between the clip's
  strike share and impact share, and impact → follow-through), recorded with the script in the PR; `commit` shares from the clip's existing hip/chest
  turns (`attack-clips.json`) so the procedural layer only adds the missing part.
- Per weapon (no new numbers): grip (`melee-grips.json`), strike parts and edge measured from the model (`strikePointOf`, `bladeEdge`), choke range
  from the handle marks. `action.reach` stays for the crowd AI (`game-player/src/player.ts:313`) and hosts without a body; a test pins it to the
  measured model reach (pending list, §6).

## 3. Files and functions to change

| Package | File | Change |
|---|---|---|
| game-contracts | `src/module.ts` | `HostEvent 'motion'.phases?`; `trialReach(targets, who?)`; `setStrikeSource?`; `StrikeSource` type |
| game-contracts | `src/hands.ts` | `HandTargets.strike?: { weight; commitStep }`; `HoldFrame.strike?: { near; far }` (no `lunge`) |
| game-characters-people | `src/index.ts` (+ new `clip-phases.ts`) | `clipPhases(clipId)` from `attack-clips.json` events |
| game-characters-three | `src/player/arm-reach.ts` | `wristCap()` single cap; `strike` flag turns the view bend off for both arms; `envelope()`; delete wip `commitTo`/`lunge` |
| game-characters-three | new `src/player/strike-commit.ts` | `applyCommit`, `BODY_COMMIT` (ranges from the rig) |
| game-characters-three | `src/player/avatar.ts`, `room-avatar.ts` | commit layer driven by `HandTargets.strike`; `trialReach` with commit; `strikeEnvelope(side)` |
| game-characters-three | `src/first-person/arms.ts`, `types.ts` | extract `solveArmInto`; `trial()`; `FirstPersonArmsState.body`; strike shoulders blend; drop wip `SHOULDER_LEASH` lunge |
| game-test-room | `src/body-frames.ts` | `HoldFrame.strike` from `avatar.strikeEnvelope` |
| game-test-room | `src/room.ts` | `motion.phases` (`:2320-2321`); `trialReach` routing (`:4358`); `firstPersonArms.update` gets `body`; `land()` uses the strike source (`:2357-2363`, `meleeUse :2232`) |
| game-weapons | `src/melee-attacks.ts`, `src/melee-families.ts`, `src/data/melee-families.json`, `src/strike-decision.ts`, `src/index.ts` | contract types and data; `decideStrike`; `sweepOf` reads attacks |
| game-weapons-three | new `src/fx/strike-stroke.ts`; `src/fx/strike-point.ts` (from wip) | `StrikeFrame`, `strokeInto(frame, θ, out)`, `fitsProbe` |
| game-weapons-three | `src/box-fx.ts` | decide at strike start, evaluate stroke in the window, windup/recover blends, `askTheArm` in 1p with `'drawn'`, strike source; delete `TOOL_REACH`, wip carry code |
| game-weapons-three | `src/fx/hand-hold.ts` | keep wip `workingOf` (left hand alone is the working one — a real bug fix) |
| game-weapons-three | `src/fx/tool-motion.ts` | keep wip no-alloc `sampleToolMotion(…, out)`; families' motions only shape the windup |

## 4. Test plan

**Stay as-is (must stay green, never loosened — §16):** `edge-forward.test.ts` (all four suites, R5 window = clip strike→impact),
`melee-grip.test.ts` (grip ≤ 2 cm through the blow, tool out of head, 1p hand in view, high/low/walking/short body), `melee-hands-first.test.ts`
(1p fists ≤ 2 cm, the other hand open — this is where wip failed most), `melee-hold.test.ts`, `melee-hold-upright.test.ts` (rest goldens unchanged:
the strike layer is off at rest), `left-handed-third.test.ts`, `hand-targets.test.ts`, `arm-joints-first/third.test.ts`, `exact-golden.test.ts`.

**New (each fails on `6e9e6a650`):**
| Test | Package | Asserts | Fails before because |
|---|---|---|---|
| `clip-phases.test.ts` | characters-people | `clipPhases` equals the events of every family clip | function does not exist |
| `strike-decision.test.ts` | weapons | `decideStrike` with a synthetic `fits` (sphere body): open air → farthest fit ±5 mm; surface inside → surface; inside comfort → choke > 0; never > surface; ≤ 16 probes | no function |
| `melee-attack-contract.test.ts` | weapons | every family weapon has attacks with all fields; every attack's clip exists in `ATTACK_CLIPS`; no `strike` timing in weapon data (§19 seed) | no `attacks` |
| `arm-reach-envelope.test.ts` | characters-three | along 24 rays (high/level/low, both sides), with the room's view: `trial` lands ≤ 1 mm iff `distance ≤ envelope.far`, and misses by > 1 cm at `far + 2 cm`; with `strike` and without | advertised `HoldFrame.reach` 0.593 vs delivered ≈ 0.47 (C3) |
| `strike-commit.test.ts` | characters-three | at impact pelvis forward ≥ `commitStep − 5 mm`, chest/hip yaw toward the working side > 0; `trial` with commit == `apply` with commit (≤ 1 mm per hand); back to rest after recover | no commit layer |
| `first-person-trial.test.ts` | characters-three | `trial(targets)` == hands after `update` (≤ 1 mm) for rest and strike targets; with `strike.weight = 1` the drawn shoulder is the body's (≤ 1 cm) | no `trial` |
| `strike-stroke.test.ts` | weapons-three (unit, no room) | `strokeInto` at θ = 0 puts the strike point on `P` (≤ 1 mm); velocity ⟂ r̂ and along ĉ; `edge·v̂ ≥ cos α` for every θ in the strike window; L/R mirror; no `new Vector3/Quaternion` during 1000 evaluations (spy on the constructors) | file does not exist |
| `aim-strike.test.ts` (rework of wip's) | weapons-three (room) | every family weapon × blow × camera × hand × hands, level; one per family high/low: R1 (≤ 5 cm), R2 (`|along − source.distance| ≤ 2 cm`; the body trial refuses `distance + 3 cm`), surface at reach meets, surface nearer ≤ 2 cm past, hands ≤ 2 cm on the haft at impact in 1p and 3p | no strike source; blows written about the body (r5: 0.4–0.76 m off) |
| `strike-no-clip.test.ts` | weapons-three (room) | through strike…follow-through the tool segment never enters the head sphere / torso capsule of the avatar (3p) and never passes the surface | not handled |
| `strike-hit.test.ts` | weapons-three (room) | a crate at `source.distance − 5 cm` is hit, at `+ 5 cm` is missed, in both cameras, the same for 1p and 3p | hit uses `action.reach`, not the drawn reach |

Browser/GPU (§9, not CI): `pnpm check:weapons` + 4280 prints per §5 — 1p/3p, R/L, 1/2 hands, high/level/low, one weapon per family, at impact
(air and against a wall), listed in the PR.

## 5. Ordered task list (sonnet-sized; each starts with its failing test)

1. **Phases from the clip.** `clipPhases` (characters-people) + `HostEvent.motion.phases` (contracts) + room fills it. Test: `clip-phases.test.ts`
   and a box-fx unit receiving `phases` equal to the clip's. Remove wip `strike` timings (they never land on this branch).
2. **One reach cap (3p).** `wristCap` in `arm-reach.ts`, used at all five call sites; behaviour identical (goldens untouched). Test:
   `arm-reach-envelope.test.ts` *without* strike (envelope == delivered) — fails today because no `envelope`; add `envelope()`.
3. **Strike flag in the 3p reach.** `HandTargets.strike` (contracts), bend off for both arms with `weight > 0`, `HoldFrame.strike` from
   `body-frames.ts`. Test: envelope suite *with* strike.
4. **Body commit layer.** `strike-commit.ts`, `BODY_COMMIT` from the rig, avatar applies it from `HandTargets.strike` + phases; trial applies it at
   `w = 1`. Test: `strike-commit.test.ts`. §18: the commit is the blow's body animation; validate per §5 later (task 12).
5. **1p trial.** Extract `solveArmInto`, add `FirstPersonArms.trial`. Test: `first-person-trial.test.ts` (rest targets part).
6. **1p strike shoulders.** `FirstPersonArmsState.body`, blend shoulders and drop `reachBend` with `strike.weight`; room passes `body`. Test:
   `first-person-trial.test.ts` strike part; `melee-hold-upright` 1p rest still green.
7. **Host routing.** `trialReach(targets, 'body' | 'drawn')`, room routes `'drawn'` to the 1p trial in 1p; `askTheArm` runs in 1p. Test: a box-fx
   room test asking `'drawn'` in 1p gets the 1p arms' answer (differs from the avatar's).
8. **Contract data.** `melee-attacks.ts`, `attacks` in `melee-families.json` (values from the measuring script, committed with it), `sweepOf`
   reads them. Test: `melee-attack-contract.test.ts`.
9. **Decision.** `decideStrike` in game-weapons. Test: `strike-decision.test.ts`.
10. **Stroke builder.** `strike-stroke.ts` (+ wip `strike-point.ts`). Test: `strike-stroke.test.ts` incl. no-alloc.
11. **box-fx integration (air).** At strike start: provisional → frozen decision via `fitsProbe` (body trial), stroke in the window, windup/recover
    blends, `setStrikeSource`; delete `TOOL_REACH`, keep `keepInReach`/`clearOfHead` outside the window only; keep wip `workingOf`. Tests:
    `aim-strike.test.ts` (air part), `edge-forward`, `melee-grip`, `melee-hands-first` all green.
12. **Near target & contact.** Choke/tilt/haft in `decideStrike` + `fitsProbe`; `afterContact` stop/rebound. Tests: `aim-strike` surface parts,
    `strike-no-clip.test.ts`.
13. **Hit = drawn reach.** Room `land()` reads the strike source. Test: `strike-hit.test.ts`.
14. **1p windup in view.** If `melee-grip` "the hand leaves the view" fails after 11: clamp `θw` at decision to the largest angle whose grip stays in
    the view frustum (geometric, decided once). Test: the existing 1p in-view assertion.
15. **§5 validation** on 4280 with prints (both cameras, R/L, 1/2 hands, high/level/low, one per family, air and wall) and the PR's §16 cause list.

Tasks 1–7 are body/host plumbing and can merge before 8–14 without visible change (rest goldens untouched); 11 is the one that changes the blow.

## 6. Open points for the owner (do not decide in code)
- **1p body step:** should the 1p camera move forward with the hips' step at impact (honest, but a camera lurch), or only the 1p shoulders
  (current design: reach and hit are camera-independent, the view does not move)?
- **Too-near fallback:** strike with the haft/pommel, or refuse the blow (the swing stops short at the surface)?
- **`action.reach` data:** derive it from the model (grip → strike point) and keep it only for the crowd AI, or remove it — it is a second reach.
- **Hit along the arc:** the host rays eye → P; something beside the arc (a wall to the right of a bat swing) is not hit on the way. A sweep test
  along the arc is the honest version (§19 clash physics) — separate task.

## 7. Trade-offs and the strongest alternative

| Option | Pros | Cons |
|---|---|---|
| **A. Procedural rigid arc in the strike frame (this design)** | R1/R2/R5 by construction; reach = trial; no eased correction anywhere; same world stroke in 1p and 3p | The authored keyframes stop driving the strike window (artistic shape only in windup/recover); more contract fields per family; 1p shoulders move during a blow |
| **B. Keep the authored motions, apply one rigid transform (rotation about the pivot + radial shift), held constant from strike start** | Smallest change; keeps artist motions; a constant rigid transform preserves the authored edge lead (rigid motion keeps edge·velocity) | Authored grip-to-pivot distance varies through the stroke, so the shifted windup/strike leaves the arm's reach and `keepInReach` pulls inside the window (breaks R5 again); high/low aims rotate the authored wind-up into the head/legs; reach is only checked at impact |
| **C. wip: eased carry** | — | Proven to break R5 (C1) |

**Antithesis (steelman for B):** the edge-lead tests were already green on `6e9e6a650` with the authored motions; the only failure of the wip was
easing. Hold the transform constant from strike start and R5 holds exactly, with far less code and no new data. — True for R5; but R2/R3 need the
grip inside the arm through the whole window, and the authored paths (written about the body, `tool-motion.ts:97-148`) vary the grip's distance
to the shoulder by 0.1–0.3 m between strike start and impact, so a radial shift that lands the head at full reach at impact puts the grip out of
reach a few frames earlier; the pull that fixes it is the eased correction again. B is the right fallback if A's arc looks too mechanical: then
use B with the trial run at strike start **and** impact and accept a shorter `d`.

**Tension that remains:** "body commits" (step) makes reach depend on a body animation; the hit must then match a step the player sees only in 3p.
This design keeps the hit camera-independent at the cost of a 1p view that does not step — the owner decides (§6).

## 8. What to reuse from `wip/golpe-na-mira`
Keep: `fx/strike-point.ts`, `workingOf` in `hand-hold.ts`, no-alloc `sampleToolMotion(…, out)`, `StrikePart`, the shape of `aim-strike.test.ts`
(rework assertions to R1/R2 with the strike source). Drop: `carryOntoAim`, `strikeOnCarried`, `swingIn`, `gripInReachInto`, `workingReachInto`,
`ARM_SHORT`, `AIM_FAR`, `HandTargets.lunge`, `HoldFrame.lunge`, `armReach.lunge`/`commitTo`, `SHOULDER_LEASH` lunge in `arms.ts`, the
`strike` timings in `melee-families.json`.
