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

### 2.4 (rev. 3) How the stroke is built — the hands' path in the chest's frame, the tool from the wrist

Replaces the rigid arc about a world pivot (rev. 1–2). Why the old construction cannot be held (§10.1): it moves the working grip on a circle of the impact radius about the shoulders' midpoint (`strike-stroke.ts:121-131`, `grip = pivot + Rot(θ − λ)·(gripAtImpact − pivot)`), a circle no body constraint bounds, and only the impact is ever asked of the body (`strike-blow.ts:166-197`, `stroke.at(0, …)`).

**Model.** In a swing with one or two hands, the hands travel together on a path near the body. The trunk (hips, then chest) delivers most of the arc; the arms extend into the impact; the wrists uncock to turn the tool. The striking part reaches far because of the tool's length, not because the hands do. So the hands' path is the controlled quantity, built inside what the arms reach; the tool's orientation follows from the uncock; the striking point on `P` at impact is what the decision solves.

**Frames.**
- `C(t)`: chest's world transform at time `t` of the blow (bone the shoulders hang from, `upper`, which `strike-commit.ts:76-78` turns and leans). Hosts lend it as `HoldFrame.chest` (world position + quaternion). The body's trial gives it at any moment with `HandStrike.at` (seconds: clip posed at that time, commit weights `commitWeightsInto(phases, at)`).
- Everything below is chest-local. World pose = `C(t) · local(t)`. Shoulders are fixed in this frame (except the solver's own protraction), so a path inside the arms' reach here stays inside it however the trunk turns.
- `P` is frozen at decision in the **figure's** frame (player root: walks and yaws with the player). Strike source published live as `C(t_impact)·G_imp + …` (drawn = hit while walking).

**Arm shells** (`ArmShell`, per arm holding the tool, from the body that owns the arm, never a constant here): `{ joint: Vec3 (chest-local), near, far }`; grip `g` reachable iff `near ≤ |g − joint| ≤ far`. `far` = `wristCap` + palm (§2.5). `near` = wrist distance at the elbow's flexion limit (`elbowMin`) + palm. In 1p the shell is the **intersection** of the body's and the 1p rig's (`FirstPersonArms.shell`).

**Tool on the hands.** `û` = tool length axis (grip → striking part). Working grip `g_w`; support `g_s = g_w − σ·û`, `σ ∈ [σ_min, σ_max]` = haft slide range measured from the model (`Hold.slideLeft` segment; `σ_min` = fist width `HAND_FIST`); authored spacing `σ_0`. One-hand tools: no `g_s`, no σ.

**Path parameters per sample `k`** (K samples, decided once per blow, monotone cubic per frame, no allocation per frame):
- `φ_k`: angle of the hands about arc axis `n̂_h` through arc centre `O` (shoulders' midpoint for two hands, working shoulder for one, chest-local). `n̂_h = r̂_imp × ĉ_imp` as in rev. 2 (`ĉ` = family sweep `sweepInto`, relaid after `armTurn`, kept from ac97905c1).
- `ρ_k`: hands' distance from `O` along `d̂(φ_k)`.
- `δ_k`: arc-plane offset along `n̂_h` (clearance).
- `β_k`: wrist cock: `û_k = Rot(n̂_h, β_k)·d̂(φ_k)`.
- `σ_k`: support place on the haft.

**Turn budget (no new numbers).** `Θ = stroke.windUpTurn`, split:
1. Trunk `Θ_T` = angle about `n̂_h` of `C(t_imp)·C(t_strike)⁻¹`, read from two body trials (`at = strike`, `at = impact`), not estimated.
2. Wrist `β_w = min(stroke.wristLag, wristRange)`; `wristRange` = radial–ulnar range the arm solver already clamps (from `arm-reach.ts`; name it in `ARM_REACH` if it's inline).
3. Hands `φ_w = max(0, Θ − β_w)` (rev. §12.4: `Θ` is measured in the view's frame, the arm's sweep and the wrist's lag; the trunk carries the chest's frame the table is in and adds to `Θ` in the world, so it takes none of `φ_w`). A wrist that holds no cock from 0 is scanned down from `β_w` for the band it holds, and the hands take what it gives back.
4. If `φ_w` doesn't fit, `Θ_eff < Θ`: windup shortens; edge still leads (§10.3); never out of reach.
Schedule over the strike window, `u` = share strike start → impact: `φ(u) = φ_w·(1 − u)²`, `β(u) = β_w·(1 − u)²` (uncock ends at impact). Follow-through mirrors with `followTurn` and `commit.followTurn`.

**Solving each sample.** For given `(φ_k, β_k, δ_k)`, `ρ_k` = value nearest wanted `ρ*` such that (a) `|g_w − joint_w| ∈ [near_w, far_w]`; (b) some `σ ∈ [σ_min, σ_max]` puts `g_s` in the support shell (nearest `σ_0` wins). `ρ*` = impact radius `ρ_imp = |g_w,imp − O|`. (a) is two quadratic bounds on ρ; (b) segment-vs-shell intersection, closed form per σ end, 1-D bisection on ρ (≤ 12 steps, 1 mm) for the rest. If no ρ satisfies both, step that sample's φ back toward impact (shortens `φ_w` → `Θ_eff`). This is why the support's sideways miss can't recur: where the hands come round toward the working side the support shell bounds ρ from above and σ slides the support down the haft.

**Windup and recovery from the same path.** First sample = rest grip as the hold poses it at blow start, in `C(t_use)`. Windup runs from it to stroke start in **parameter space** (φ, ρ, β, σ, δ), each sample solved as above. Recovery from follow-through end back to rest the same way. Delete the world-space `smooth(time/strike)` blend (`strike-blow.ts:264,315`); authored `TOOL_MOTIONS` keep only the rest/ready pose.

**Impact (the solved quantity).** Decision (2.3, kept) bisects distance `d` along the aim. Per probe: 1) `P(d)`: lay `û_imp` (tool along `P − O`, tilted by α of 2.7) and `g_w,imp = P − L(choke)·û_imp`. 2) Ask the body at `at = impact` (rev. 2 settle of pivot and `armTurn` kept, now with `at`). 3) Run the path solver on K samples. `fits` = impact lands (≤ 2 cm per hand) **and** solver finds a path with `Θ_eff ≥ stroke.minTurnShare·Θ` (`minTurnShare` per family in the contract, measured from clips; default 0 if no measured source). Reach = farthest `P` the body can both land and swing into. 4) Trials ≤ 8 probes × (impact settle + 1 trial at strike start); path solve is arithmetic.

**Impact, rev. 4 (2026-12-08, replaces step 1 of "Impact" above; why: §12).** The impact pose is built the way an arm holds a tool, never laid first and re-laid after:
1. The aim fixes `P`.
2. The body's trial at `at = impact` fixes the grip and the turn the arm gives the hand: the tool the fist holds there (`û`, across the forearm) and its edge (`ê`).
3. Of the tool axes the wrist reaches from there (cocked about `û × ê` within `ArmShell.cock`), the one most square to the family's sweep wins; `g_w = P − L·û`. Repeat 2–3 until the arm gives what it is asked.
4. `v_imp ∥ ê` of that held tool; the sweep plane is `(û, ê)`, its axis `n̂_h = ê × û`, and the solver runs in it, so the edge leads by construction.
5. No reachable axis puts the head on `P` inside the shells: `fits` fails and `decideStrike` treats it as near/far (choke, step, refuse). Nothing re-lays afterwards; during a family blow `box-fx.seat` does not turn the tool (the table is the authority; the arm follows).
6. Thrusts: same order, the point (`û`) instead of the edge.

**Head and trunk clearance as a stroke constraint.** Clearance shapes chest-local from the body at decision: head sphere (`clearOfHead` geometry), torso capsule, leg capsules at `at = strike` and `at = impact` (same shapes `melee-grip.test.ts` measures). For every sample, the tool segment (haft end below hands → tip), thickened by the model's half-width, must clear them. If not: bisect `δ` from 0 up to the shells' allowance; then reduce `β_k` at that sample; then shrink `Θ_eff`. `δ` decided once per blow (one value), slope zero at impact (impact velocity unchanged).

**Edge orientation (lead by construction).** Striking part velocity at impact `v_imp` computed analytically from the schedule's derivatives at `u = 1`: trunk `Ċ` (finite difference from a trial at `impact − ε`), `φ̇ n̂_h × (g − O)`, and `ρ̇ d̂` (zero there). Edge axis laid along `v_imp`'s component across `û`; roll about the tool axis is free (pronation; settle loop's `armTurn` takes what the wrist gives). Lead at impact `|v⊥|/|v|` ≥ 0.99 for arcs. Across the window (edge-forward's chord strike start → impact) unit test asserts ≥ 0.5 for every family; if a family fails, cap its `Θ_eff` at the largest value for which the chord passes (decided once).

**Thrusts (`path: 'thrust'`).** Working grip on a straight line in the chest frame: `g_w(u) = g_w,imp − s(u)·â`, `â` = aim in `C(t_imp)`, `s(u) = s_w·(1 − u)²`, `s_w = windUpTurn ×` shell range along `â`. Each sample solved into the shells (two-hand thrusts slide the support). `û = â` throughout. Trunk turn rate zero at impact (commit weights' derivative zero; asserted in `strike-commit.test.ts`).

**One-hand tools.** Same solver, one shell, no σ, arc centre = working shoulder; changes are the chest frame, parameter-space windup, clearance, 1p view cap.

**1p view cap (old task 14, now in the solve).** At decision, the view frustum in the chest frame (aim pitch frozen), shrunk by the 1p rig's bob amplitude (`first-person-arms.json`). Each windup/follow/recovery sample whose working hand (and the tool's grip end) leaves it: step φ toward impact, give the angle to `β` up to its range. Only in 1p; the hit `P` is the same in both cameras.

**Kept from rev. 1–2:** `strikePointOf`, `edgeDirectionOf`, tool basis (`setBasis`), settle loop of pivot and `armTurn` (`strike-blow.ts:166-233`, now with `at`), `decideStrike` and its bisection, "lag counted once" (now the wrist budget β).
**Retired:** world-pivot arc; `wristLag` as grip-arc lag (becomes wrist budget; same data, same measuring test); world-space windup/recover blend.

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

### 2.6 (rev. 3) Body commit, and the chest frame the stroke rides on

`strike-commit.ts` (task 4, green) stays. Changes:
1. **Trial takes the blow's time.** `HandStrike.at?: number` (s). Avatar's trial poses the **clip** at `at` and applies `commitWeightsInto(phases, duration, at, …)`, not strike-start pose + `w = 1`.
2. **Chest frame lent.** `HoldFrame.chest: { position: Vec3; quaternion: Quat }` (world) from `body-frames.ts`; `ReachTrial` gains `chest`. Per-frame use reads it live; decision reads it from trials at `at = use, strike, impact, impact − ε`.
3. Follow-through and recovery are the commit's own; the stroke rides `C(t)`.
4. **1p:** camera does not step (supersedes the earlier §6 default "1p camera follows the step a little" only if R11 prints show the step is needed — keep the existing EYE_FOLLOWS_COMMIT behaviour unless it breaks the 1p view cap; report). 1p shoulders are the body's through the blow (task 6), 1p hands follow the same chest-local path; reach and hit same as 3p; only the 1p view cap can shorten the 1p windup.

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

> Rev. 3 (2026-12-08): tasks 1–10 stay done; tasks 11–15 are superseded by §11.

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

## 10. Round 3 (2026-12-08): why the fixed arc cannot be held

### 10.1 Measured
`/home/miyazaki/.cache/gk-bugs-tmp/golpe/r3/NOTES.md`, baseline `wip/golpe-na-mira-t11-r2` @ 65c250a4c: 135/409 failing (edge-forward 4, melee-grip 56, melee-hands-first 15, aim-strike 59). 1p bat: support target 0.9 m from body's L shoulder at frames 15–16, 0.3–0.4 m off in frames 8–13 and 27–37. Attempt A (trunk frame + lag cap, probed): 0.39–0.41 m at θw/2 for every lag share. Attempt B (radial pull per sample): 1p strike window ≤ 2 cm, windup 0.05–0.24, follow 0.03–0.20; 3p bat worse (0.30–0.46).

### 10.2 Root cause
Grip path was a circle about a point at the impact radius (`strike-stroke.ts:129`). Two-hand reach is the intersection of two shells about shoulders ~0.34 m apart: a lens of radius ~`√(far² − b²)` straight ahead but only ~`far − b` toward either shoulder. A circle at the impact radius leaves the lens sideways as soon as it swings toward the working side; a radial pull or lag cap keeps the centre and changes one scalar, and the working arm's elbow-flexion bound closes first on that side. Only a per-sample path inside both shells with the support sliding satisfies both. The world-space windup/recover blend blends two reachable poses through unreachable ones (frames 0–13, 22–40). 1p can't slide its support: `first-person/arms.ts` has no `slideL` path; 3p slides at `arm-reach.ts:594-595` with `slideOnShaft` `:423-450`.

### 10.3 Why the edge still leads
Edge laid along the computed impact velocity; the chord test is a construction-time cap on `Θ_eff`, not a correction.

### 10.4 Open, measured first (R1)
5–7 cm aim-line misses in `aim-strike` (axe/katana/pickaxe, both cameras) unexplained. Hypothesis: impact posed on the body at strike start + commit `w = 1` (`strike-blow.ts:181-184`) while the live body at impact also carries the clip's motion. R1 measures chest at decision vs at impact first. 3p knife "in front of the eye 0.13–0.19 < 0.2" may share it; measure before acting (§16).

### 10.5 Trade-offs
A (rev. 3, chosen): reach of both arms at every sample by construction; support slide as 3p; trunk turn measured; clearance and 1p view as constraints; walking carried by the frame. Cost: K-sample table, two extra trials per blow; long tools/narrow 1p view may shorten windup (`Θ_eff < Θ`). B (fixed arc + per-sample IK slide): attempt B shows it fails. C (authored per-family chest-frame hand paths): leaves the lens when aim pitch/distance change; rev. 3 can take C's path as `ρ*(φ)` later if the owner finds the solved path mechanical. Remaining tension: two-hand tools aimed past reach decide a shorter `d` than rev. 2; the owner sees it in the prints.

## 11. Ordered tasks after round 3 (replace §5 tasks 11–15; tasks 1–10 stay done on `feat/golpe-na-mira`)

Each task starts with its test, which must fail on `feat/golpe-na-mira` @ ac97905c1 (or on the previous task) before the change. Rebuild the integration from `feat`, not from `wip/golpe-na-mira-t11-r2`; cherry-pick only `strike-point.ts`, the contract/host plumbing in 65c250a4c (`HandStrike`, `trialReach(…, who)`, `BlowPhases`), `aim-strike.test.ts` unchanged, and `strike-blow.ts` as the start for R6's rewrite.
Models: opus for R4–R6; sonnet for R1–R3 and R7–R11.

- **R1. Trial at the blow's time + chest frame** (contracts, characters-three, test-room). `HandStrike.at?`; avatar trial poses the clip at `at` + `commitWeightsInto` at `at`; `HoldFrame.chest`, `ReachTrial.chest`. Test: `strike-commit.test.ts` adds "trial at `at = impact` == apply at impact, ≤ 1 mm per hand and chest" (fails today). Log the chest delta strike→impact for aim-strike level cases (§10.4).
- **R2. Arm shells** (characters-three). `ArmReach.shell(side)` (chest-local joint, near from `elbowMin`, far from `wristCap` + palm); `FirstPersonArms.shell(side)`; host exposes the per-camera intersection (`HoldFrame.shell`). Test: new `arm-shell.test.ts`: 3p and 1p, both sides, 64 random chest-local targets; trial lands ≤ 1 mm iff inside `[near, far]`, misses > 1 cm at `far + 2 cm` and `near − 2 cm`.
- **R3. 1p support slides on the haft** (characters-three). Extract `slideOnShaft`/`turnedOnShaft`/`isAcrossFist` (`arm-reach.ts:362-450`) into `player/shaft-grip.ts`; 3p uses it unchanged (goldens identical); `first-person/arms.ts` `solveArmInto` uses it when `targets.slideL` is set. Test: `first-person-trial.test.ts` adds "support grip 0.15 m beyond the 1p arm with `slideL` lands on the shaft ≤ 2 cm". Byte-identical: `melee-hold-upright`, `arm-joints-third`, `exact-golden`.
- **R4. Hand-path solver** 🧠 (game-weapons, new `src/strike-hand-path.ts`, pure, Vec3 tuples). Inputs: shells, haft slide range + spacing, impact working grip and `û_imp` (chest-local), arc axis and centre, budgets (`Θ`, `Θ_T`, β range, `minTurnShare`), clearance shapes, optional frustum, rest grip at use. Output: K-sample table `{u, φ, ρ, β, σ, δ}` + `Θ_eff` into caller scratch. Test: new `strike-hand-path.test.ts`, synthetic body (two sphere shells 0.34 m apart, head sphere, torso capsule), every family's stroke at level/high/low and full reach: every sample both grips in shells (exact); tool clears head and torso; impact sample = impact pose ≤ 1 mm; `Θ_eff ≤ Θ`; with a frustum every windup sample's hand inside it; no allocation over 1000 solves.
- **R5. Stroke from the table** 🧠 (`strike-stroke.ts`). `at(time, chest, out)` composes `chest · local(table(u))` with uncock; edge along analytic `v_imp`. Rewrite `strike-stroke.test.ts`: keep impact on `P` ≤ 1 mm, L/R mirror, no allocation; replace "grip about the pivot by θ − λ"; new: every sample's grips in the shells (synthetic body of R4), `edge·v̂ ≥ 0.99` at impact, chord lead ≥ 0.5 every family incl. blunt, thrust point lead ≥ 0.99. `attack-strokes-measured.test.ts` unchanged.
- **R6. Integration** 🧠 (`strike-blow.ts`, `box-fx.ts`). Decide with trials at `at = strike, impact, impact − ε` and the solver as `fits`; build the table once; `place` reads `HoldFrame.chest` live; windup/recovery from the table (delete the world blend); `P` and landing in the figure frame; `askTheArm` with `'drawn'` in both cameras. Gate (room tests, unchanged files): `melee-hands-first` all green; `melee-grip` "left palm leaves the shaft" green; `edge-forward` green; `aim-strike` two-hand level green.
- **R7. Clearance in the room.** Feed the solver the avatar's real head sphere, torso and leg capsules. Gate: `melee-grip` "tool into the head" and "through the trunk or a leg" (0.015–0.118 m today) green.
- **R8. Thrusts.** Chest-frame line, two-hand slide. Gate: `aim-strike` stab/jab (0.05–0.11 m off today) green; `strike-commit.test.ts` "commit turn rate 0 at impact".
- **R9. 1p view cap.** Frustum + bob margin into the solver in 1p. Gate: 1p in-view assertion of `melee-grip` (knives/machete/cleaver/skillet, standing and walking). If walking still fails, measure the 1p bob vs the chest before changing anything (§16).
- **R10. Near target, contact, hit = drawn, cleanup.** choke/tilt/haft in `fits`; `afterContact`; `land()` reads the live strike source. Delete `TOOL_REACH`, per-call `{...frame, strike}` in `body-frames.ts`, the `AIM_STRIKE_NEAR` env gate. Tests: `aim-strike` surface parts, `strike-no-clip.test.ts`, `strike-hit.test.ts`.
- **R11. §5 validation.** Prints on own port (not 4280): both cameras, R/L, 1/2 hands, high/level/low, standing/walking, one weapon per family, air and wall. Report per item the cause and where (§16), and `Θ_eff/Θ` per family.

**Must stay unchanged** (never loosened): `edge-forward`, `melee-grip`, `melee-hands-first`, `melee-hold*`, `left-handed-third`, `hand-targets`, `arm-joints-first/third`, `exact-golden`, `attack-strokes-measured`, `clip-phases`, `melee-attack-contract`, `strike-decision`, `arm-reach-envelope`, `first-person-trial` (rest part), `aim-strike` (thresholds stay). Only `strike-stroke.test.ts` is rewritten (R5).

Uncertain: R1 hypothesis unmeasured; the wrist radial–ulnar range may not be a named constant; `minTurnShare` needs a measured source or stays 0.

## 12. Round 4 (2026-12-08): why the impact tool along the radius cannot be held

Measured in the room (R6 integration, `zz-r6-*` probes, removed):
- The stroke laid `û_imp` along `P − O` (parallel to the forearm). A fist holds the tool across the forearm within the wrist's radial + ulnar range (0.87 rad), so the arm gave another turn. 1p, seat and settle off: tool turn the stroke asks vs the arm gives axe 55°, katana 64°, bat 156°, knife 113°, machete 10°. 3p: `box-fx.seat` turns the tool to the landed hand, 20–80° from the stroke.
- Gates at that state: `edge-forward` 10/129 fail (all 3p, lead −0.70…0.499); `melee-hands-first` 16 fail (1p two hands: support fist 0.13–0.80 m off the haft, no σ placement in 1p); `melee-grip` left palm 0.09–0.27 m off; `aim-strike` "aimed past its reach" 0.05–0.67 m off the aim.
- Re-laying the tool to the arm's answer after the sweep plane was fixed (5 passes) made `edge-forward` worse (20–22 fail, 1p too): the tool stops being square to the sweep, so the edge cannot lie along `v_imp`. Hence rev. 4: the plane follows the held tool.
- Θ_eff/Θ (3p): katana swing 1.98/1.98 (Θ_T 1.18), axe 1.98/1.98, machete chop 1.33/1.33, knife slash 1.63/1.63.
- Separate finding, not fixed here: the player root drifts during blows (≈ 0.1 m old path, ≈ 0.2 m new; z 5.0 → 5.176 before the blow), source in the player controller; it enters the world chord `edge-forward` measures.

- Rev. 4, first implementation (uncommitted, `holdAtImpact` in `strike-blow.ts`, seat off in the blow): the body's trial at the impact turns the asked tool by 1.1–1.55 rad on the first round and converges in 3–5 rounds, but to a hold whose edge stands across the family's sweep (1p R katana: held tool (−0.92, 0.38, 0.09), edge (0.39, 0.89, 0.22), sweep (0.14, 0.08, 0.99), chest-local). The wrist's cock turns the tool in the plane of tool and edge, so it cannot bring that edge onto the sweep. With the plane `(û, ê)` the solver's chord check then refuses every hands' turn (`hands = 0`, Θ_eff = Θ_T: katana 0.56 of 1.98, L knife 0.45 of 1.63) and the decision lands short (L knife d = 0.11 m). `edge-forward` 26 fail (cock by tool square to the sweep), 30 fail (cock by edge along the sweep), left hand in both cameras the most. Open: the edge's roll at the impact (forearm pronation) is the arm's answer to the asked roll; rev. 4 needs the body to say which rolls it reaches (a pronation range on `ArmShell`, like `cock`), so the decision can ask for the edge on the sweep within it.
- Root drift (06b2321f3): the cause was the room's scripted view, not the player controller. `eye-placement.ts` stood the body behind `room.look`'s view on every settled update from where its eyes were then, so a blow's trunk turn and lean walked the body after its head (knife slash: 0.12 m aside, 0.11 m back). It now stands behind the view once per scripted view; the new test (both cameras) holds the body within 1 mm (24 mm on the first frame before). The z 5.0 → 5.176 before the blow is that same standing-back, intended (the eyes are 0.176 m ahead of the feet).
- `edge-forward` at the rev. 3 baseline after the drift fix: still 12 of 129 fail, all third person but one (seat on: 12; seat off: 12, one of them 1p L katana at 0.494). The drift was not their cause. The head's chord over the strike now goes mostly forward and down (−z, −y) while the laid edge points sideways (±x).
- Hand roll, measured before acting on it (`trialReach` 3p and `FirstPersonArms.trial` 1p, 64 random reachable targets each side, fingers along the reach line, roll asked within ±72°): the roll about the reach line comes back as asked, median 0.0°, max 11.2° (3p R) and 13.1° (3p L), ≤ 0.3° in 1p; 6 of 64 over 1° in 3p, all with a swing miss too (max 4.0° and 8.3°). (Correction: the forearm's twist is limited, `ARM_REACH.wristTwist` = 1.6 rad each way in `arm-reach.ts`, not in `ARM_JOINT_LIMITS`.) So the 1.1–1.55 rad the arm turned the asked tool in rev. 4 is not a roll the arm ignores: it is the wrist's swing limit. The tool asked along the forearm line needs the hand bent past flexion or deviation, and the arm's forearm comes from the elbow's swivel, which does not turn to bring the forearm under the asked hand.
- Elbow swivel (decision (a), checked before building): both arms already choose the swivel that keeps the wrist in range. 3p `arm-reach.ts` `reachOnce`: a local search of the swivel within ±`elbowSwivel` (1.5 rad), started from last frame's (continuity), steps 0.4 → 0.05 rad, error = hand turn off the grip + 0.05 per radian of swivel. 1p `first-person/arms.ts` `swivelForWrist`: the whole range scanned at 0.4 rad, then refined, afresh each trial (its comment: a search from the pole's side alone stopped in a hollow 1.7 mm off). The 3p search has no whole-range scan, so it can stop in such a hollow; that is the only gap found, and a candidate for the 3p swing misses measured above (max 4.0° R, 8.3° L). Not changed yet. The rev. 4 turns (1.1–1.55 rad) are larger than any hollow: asked along the shoulder–grip line near full reach, the forearm lies close to that line for every swivel, and no swivel brings it under a hand that holds the tool along it.


### 12.1 R6 integration, decision order (b) (2026-12-08)

Commits on `feat/golpe-na-mira-r3`: 826aee39a (3p swivel scan), a3d8c8454 (hold at the impact, plane from the held tool), 05ade4a54 (support slid by σ), 587c5f717 (seat off in a family blow).

- **3p elbow swivel** (`arm-reach.ts` `reachOnce`). When the search from last frame's swivel leaves the hand > 0.5° off its grip (error minus the swivel's cost), the whole ±`elbowSwivel` range is scanned and refined; the scanned swivel is taken only where it holds the grip (≤ 0.5°): taking it whenever it was better made the elbow jump between hollows while a pistol hold sweeps (`arm-reach.test` "no jump", > 2 cm a frame). New test (64 reachable 3p targets per side, roll ±1.25 rad, grips ≥ 5 cm past `near`): old code R 6/64, L 8/64 off by up to 9.5° and 9.9°; new all ≤ 1 mm and 1°. Grips nearer `near` are left out: the folded elbow's forearm lies along the swivel's axis (a 0.002 rad scan left one at 2.6 cm past `near` 1.17° off). exact-golden, gun suites, melee-hold, arm-joints-first/third: the same 1034 + 282 tests pass before and after.
- **The hold at the impact.** Asked along the radius (rev. 3), every hold is turned 1.0–2.0 rad by the arm at far reach (R knife: best held edge lead over the sweep 0.45–0.57). The search that works: ask the edge along the family's sweep with the tool turned round it (12 turns, 4 halvings), then the wrist's cock within ±`cock`/2; score by the **held** edge's lead (not by the smallest turn: the smallest turn still left the edge across the sweep); a candidate counts only if the grip behind P on the **held** tool is in the working shell and, with two hands, some σ puts the support in its shell (without that check two-hand blows refused everywhere and the held tool pointed back at the body, point lead −0.53); the best is asked once more with its head on P and laid as the arm holds it. No hold in reach is `too-far` (else the bisection built a table on an unheld tool: 1p katana 2 h). A hold under `CHORD_LEAD` is refused and goes the existing near path.
- **The hold is asked of the drawn arm.** 1p trials hung the arms from the last update's shoulders whatever `strike.at` said, so the impact's hold did not match the 1p arm at the impact (knife: 0.48 rad off at the impact frame). The room now passes the body trial's shoulders at `at` (`bodyFrames.triedBody`).
- **`settle` removed** (it turned the tool about its length after the plane was chosen): with it edge-forward 24/129 fail, without it 12, with the support-shell check 2, final 3.
- **Support σ in both cameras**: no support-hand miss left in melee-hands-first; melee-grip "left palm leaves the shaft" 0.

**Gates** (each alone, final files):
| Gate | Result |
|---|---|
| edge-forward | 3/129 fail (rev3 baseline 12): R hatchet 1 h 3p 0.47 and 1p 0.50 (best held lead at its far bound 0.45: refused, the near path's choke is R10's), L meat cleaver 3p 0.42 (head 3.9 m/s) |
| melee-hands-first | 24/58 fail, every one the working fist in 1p: 2–7 cm off the haft and turned 0.2–0.94 rad off the table in windup and strike samples (katana f6–10, knife f6–18), past the end of the handle at the windup start/recovery (f3–5, f25–27) |
| melee-grip | 68/97 fail: right palm off the handle 42 (3p 2–12 cm; 1p walking/high/low/1.60 m 0.3–1.27 m), tool turns loose 21 (12–25°), hand leaves the view 3 (R9), hand closes beside the haft 2; left palm leaves the shaft 0 |
| aim-strike | 48/125 fail: two hands level 24 (3p katana 0.070, axe 0.062 m off the aim; decisions hold, Θ_eff = Θ), aimed past its reach 0.050–0.604 m |
| strike-commit | 4/4 |

**Θ_eff/Θ** (aim-strike level, every decision of a test, min / median / max): bat_swing 2 h 0.30 / 0.45 / 0.85; one_hand_swing chop 1 h 0.09 / 1.00 / 1.00, 2 h −0.74 / 1.00 / 1.00; short_blade slash 0.20 / 1.00 / 1.00, stab 1.00; side_handle flip_swing −1.00 / −0.57 / 1.00, jab 1.00; two_hand_swing 2 h 0.51 / 1.00 / 1.00. Negative: the trunk turns against the held tool's sweep and the hands give nothing (`hands = 0`).

**Still failing, cause measured:** the table holds the hand's turn to the arm only at the impact. Every other sample's tool turn (the hands' turn about the axis and the wrist's uncock) is checked against the shells (position) but not against the wrist's swing and twist, and with `seat` off in the blow nothing moves the tool to where the hand lands. This is the 1p fist off the haft, the 3p palm off the handle and "turns loose" (the same frames). It needs the solver to know which hand turns the arm gives along the path (a per-sample wrist bound, R4's input), not a correction afterwards. The 2-hand aim-line miss (6–7 cm with holding decisions) is §10.4's, still unexplained.

**Full suites** (final files, one at a time): game-weapons 0/686 failed; game-characters-three 14/2000 (the same 14 bite/grip/sweep/scripted-view failures as before task 1, none new; the 2 new arm-shell tests pass); game-test-room 0/1058; game-weapons-three 177/8237: melee-grip 68, aim-strike 48, melee-hands-first 24, two-hand-seat 16 (3p 2 h "seated" 22–50° > 12°), tool-grip-body 13 (3p 1 h blades and baton into the body 37–83 mm at windup f2 / recovery f22), side-handle-baton 4 (fist 2.2–28 cm off the side handle at the impact), edge-forward 3, finger-wrap-cost 1. All but the last are the cause above: no per-sample wrist bound in the table, and seat no longer moving the tool to the hand. **finger-wrap-cost is task 1's**: with the parent's `arm-reach.ts` it passes 3/3; with the swivel scan the remington_870 3p reload's counted work is 236137 against the recorded 236095 (+42, the scan running on reload frames where the local search misses > 0.5°). Not raised; open.

### 12.2 After the coordinator's round (2026-12-09)

- **characters-three's 14 failures were not pre-existing.** Bisected over 82b6e7396..HEAD: 06b2321f3 (the body stands behind a scripted view once). 13 came from it: a view that pitches or crouches the body moves its eyes over the updates after the first, and they stayed 2.7–3.8 cm off (bites, grips, mouth sweep 7.6–10.2 cm). Fixed in 1282ad99e: the body stands behind the view until its eyes are on it (1 mm), then stays (test-room strike.test still 35/35, 0/1058). The 14th, lying-grab-sweep's knocked-over broom, has the same origin but is not fixed: the kick lands from where the body now stands instead of from a body walking after its head, the broom flies to z = −5.13 m (0.8 m with the walk) and the grab, asked on the frame of the look, is out of reach. characters-three 1/2000.
- **finger-wrap-cost +42 is a pose change, owner's call.** Over the remington_870 3p reload the swivel scan runs on 1574 reaches and changes the swivel on 26, all of the right hand: each moved from a hand 1.4–3.6° off its grip to 0.00–0.08° (e.g. swivel −1.45 → 0.10, 3.58° → 0.00°). The other 1548 scans change nothing (the left hand 53–63° off, which no swivel holds) and cost CPU, not wrap units. The +42 wrap units come from the 26 hands that now close on their grip. More correct and costs more: the recorded 236095 is not raised; the owner decides.
- **Wrist bound in the solver (80f5a3c4e), not wired.** `HandPathInput.wrist` (`ArmBones` in game-contracts) makes every sample's hand one the arm holds (some elbow swivel keeps the wrist's ellipse and the forearm's twist in range); test fails on the old solver (6/8, the chop's strike start 2.13 past range). Fed the body's own bones through `ArmShell.bones`, edge-forward went from 3 to 14/129: the analytic arm refuses impacts the drawn arm holds. 3p katana impact, measured: at the best swivel the wrist needs 72–100° of extension (limit 70°), twist 1.3–1.5 rad; adding the shoulder's protraction (0.11 m) and the elbow anywhere on its circle leaves it at 0.86–1.25 of the ellipse. The rest pose passes in 3p (0.09–0.47) and fails in 1p (1.04–1.13: the first-person rig is another arm). Until the model matches the reach it stands for (where the drawn wrist and shoulder really are at the impact, `HoldFrame.chest` against the reach's `upper` frame, the palm's place on the grip per tool), wiring it only refuses blows. The wiring is kept as a patch, not committed.
- **For R10:** the two-hand 3p aim-line miss (6–7 cm with decisions that hold) and the R hatchet one-hand near-path choke (best held lead 0.45 at its far bound).

### 12.3 The arm asked is the body's own (§2.5)

- **The analytic wrist is gone** (38826aad8; `ArmBones` removed from game-contracts). `HandPathInput.hold` is a port: the tool's edge at the impact and the rest, and `holds(sample)`. Each sample carries its tool's frame (`edge`); the hand is rigid to it. The solver's structure is unchanged (cock given back, then the turn fails, the bisection shortens it).
- **Backed by the drawn arm** (c84e3d293): `trialReach(targets, 'drawn')` at the sample's clip time, in the chest of that moment (one body trial a sample). Held = the arm turns the hand as asked (≤ 0.01 rad). Position is left to the shells: asking it too refused most 1p holds (edge-forward 18/129; the 1p arms stop short of grips the body's shells admit, and `behindEye` returns the drawn pose, 0.8–1.3 m off).
- **The impact is settled on the arm**: asked again with the tool the arm gave until it gives it back (≤ 6 asks). Asked once, the arm turned it again by up to 0.2 rad (and 20 mm) and every sample next to the impact failed (edge-forward 7/129).
- **Budget.** Only strike and follow samples are asked (windup end, impact, follow-through); the windup and the recovery turn between ends the arm holds. Only the decided table asks; the decision's probes do not (asking in every probe: 500–7000 trials, 0.2–6 s a decision). Measured over edge-forward's 52 decisions: 57 / 86 / 332 trials (min / median / max), +25 / +72 / +269 ms a decision, about 0.65 ms a trial, once at the strike's start. Still a visible hitch at the top; the next cut is fewer strike samples or the trial's own cost.
- **Gates** (before → after): edge-forward 3 → 5/129; melee-hands-first 24 → 22/58; melee-grip 68 → 68/97; aim-strike 48 → 42/125; strike-commit 4/4. game-weapons 695/695.
  - New edge-forward failures: 3p L sickle (the arm refuses the follow-through: head 5.4 → 1.8 m/s at the impact, lead 0.69 → 0.08); 1p L hatchet lead 0.4987 (limit 0.5).
  - Θ_eff that dropped (edge-forward): machete R 1.33 → 0.99, axe R 1.98 → 1.28 and 1.23, kabar L 1.63 → 0.09, axe L 1.98 → 1.23. Strike-start sample unheld in those: the body at the strike's start does not turn the hand as asked even with no hands' turn (the trunk's turn alone).
  - Still not explained by the arm: the 1p fist off the haft (melee-hands-first 22), the 3p palm off the handle (melee-grip 68), the 2-hand surface aim-line miss (R10).
- **Not changed, with the owner:** lying-grab-sweep's broom (the kick's setup was built on the walking drift) and finger-wrap +42.

### 12.4 The hands swing the tool (2026-12-09)

- **Section split of the misses** (probes, melee-grip and melee-hands-first, per frame): 3p turn miss median by section windup 0.10, strike 0.75, impact 0.70, follow 0.77, recover 0.08 rad. The asked sections were the worst. The per-frame swivel is ruled out: a reach started fresh gives the same medians.
- **The stroke played a turn the table never held:** `turn.impact` laid along the impact velocity against the table's held edge, off by a median of 0.46–0.60 rad in the strike and follow. Playing the table's frames dropped the 3p held-section misses to 0.003–0.08 rad, but edge-forward went 5 → 13. The reason was upstream: `handsTurn` was 0 in 38 of 52 blows, so the head went only with the trunk.
- **Why the hands did not turn:** the budget `φ_w = Θ − Θ_T − β_w` counted the trunk twice. `Θ` and `wristLag` are measured from the authored tool motion in the view's frame (`attack-strokes-measured.test.ts`: `wristLag = Θ − gripArc`), so the trunk is not in `Θ`. The trunk trials gave 0.56–1.03 rad, and the wrist took `min(lag, range)` ≈ 0.87, which left 0 for the hands. Fixed: `φ_w = Θ − β_w`, `turnEffective = min(Θ, β + φ)`. A cock band the wrist holds only past a least value (0 fails, 0.2–0.5 passes) is scanned down in `PASS_SCAN` steps, and the hands then take `Θ − β` with that cock. Test: `strike-hand-path.test.ts` "the arms swing the tool" (9 swings short on the old code). Edge-forward 5 → 1 from the solver alone. The 10 tables left with no turn are ones where neither a cock nor a hands' turn passes.
- **The follow-through had the same double count, now fixed:** `follow − trunkFollow` became `follow`. The trunk past the impact takes none of it (test "the follow-through is the arms' too": 15 swings shortened on the old code). Gates: edge-forward 1, melee-hands-first 23, melee-grip 68, aim-strike 40 → 38.
- **1p fist off the haft:** every 1p frame over 100 mm (180/180 melee-hands-first, 315/315 melee-grip) is a target behind the eye (`BEHIND_EYE` 0.1 m: the arm parks at rest) or the blend back from it. None is the solver's grip, σ or the camera conversion.
- **Follow-up (§15 cost):** a pure-maths arm solver in place of the body trial (0.36 ms a 3p trial, 88% of it `armReach.trial`) would make the decision affordable without amortising it.
- **1p behind the eye, fixed:** while a hand holds a tool in a blow (`strikeShoulders.weight > 0`), the 1p arm keeps solving to its target behind the eye, with no switch to rest and no blend back, and `trial` answers the same solve. Free hands and hands outside a blow (a pouch, a quiver) still park. Test: `first-person-trial.test.ts` "a hand on a tool in a blow holds it behind the eye too". melee-hands-first worst fist off the haft 0.41 m → 0.12 m, most failures now 26–65 mm in the windup (frames 3–11) and the recovery (frames 34–40): the unasked sections. Count 24 → 23/58.
- **Amortised decision, measured before building it (2026-12-09, edge-forward blows, load about 9):**
  - The decision as it stands (probes on the shells, the arm asked only for the final table): median 194 ms, p90 512 ms, max 736 ms; median 309 arm trials, max 743.
  - The arm asked in every probe (needed so `fits` can reject a table that holds no turn and `decideStrike` can choose another distance): median 644 ms, p90 2.1 s, max 3.2 s; median 1259 trials, max 3548.
  - The windups are 0.12–0.20 s, 7–12 frames. At the host's whole default budget (4 ms a frame), a windup gives 28–48 ms.
  - So the blow would wait in its windup about 0.6 s at the median and up to 13 s, before also asking the windup's and recovery's 18 samples.
  - Not built. The arm solver itself has to get cheaper first: a pure-maths arm in place of the body trial, 0.36 ms a trial, 88% of it `armReach.trial`.
  - `fits` also never reads `path.fits` or the turn: a table with no turn returns 'fits' when it reaches and leads, the arm asked or not (9 of 52 blows have no hands' turn, 3 do not fit).


### 12.5 The arm reach in vector maths (2026-12-09)

- **Done, one arm.** `armReach`'s swivel search, wrist limits, twist and final pose run on scratch vectors (`placeArmPure`, `searchSwivel`); the drawing writes the bones once, at the swivel found (`placeArm`); a trial reads the body's frames once (`readFrames`) and writes nothing of the scene (the chest's turn is a recompose, the shoulder blade a moved point). Trials and drawing share the same search and the same evaluator. The 1p arms already solved in pure maths (`solveArmInto`); their trial and drawing share it since 995fbca7a.
- **Byte-identical:** characters-three exact-golden, arm, reach, trial, first-person and strike-commit 498/498; weapons-three exact-golden, arm-joints-first/-third, melee-hold(-upright) and the three handgun suites. Trial and scene answers agree to float precision on 600 shell targets (quaternions up to sign).
- **Cost, edge-forward blows (vitest, load about 3-5):** a 3p trial 410 → 96 µs median (p90 143); `armReach.trial` 360 → 61 µs. Built package in plain Node, shell targets with both hands asked: 320 → 45 µs.
- **The 20 µs target is not met, and not reachable with these answers.** A trial in the edge-forward blows makes 46 arm evaluations (2.46 reaches of about 19 swivels each, a full scan in some); at about 1.3 µs an evaluation that is 60 µs before the body's own share (sampling the clip, setting the pose, committing the trunk and two whole-body matrix updates: 35 µs). 20 µs needs fewer evaluations, which moves the drawn poses (the swivel found changes), or a 4x cheaper evaluation with the same arithmetic.
- **Allocation:** the first pure search boxed doubles at calls V8 did not inline (~3 KB a reach, built package); fixed by smaller steps and scratch fields: built package, trial 1105 → 438 bytes and drawing reach 1275 → 396 bytes. Under vitest the same code reads ~4.6 KB (the scene-graph search 1.1 KB): vite's module runner changes what V8 inlines, so no vitest byte budget is set for it yet.
- **Decision cost at 96 µs a trial:** final-only about 30 ms (309 trials), every probe asked about 120 ms (1259 trials), against 28-48 ms of host budget in a 7-12 frame windup.
- **Kept trials (ada37effe):** a trial on an unchanged body (same moment, commit, clip time, live commit, frames from the body's parent to each hand, and no call that moves the body since) reaches on the frames the last trial read. Equal number for number to a fresh trial (trial-reach-kept). Edge-forward blows, as the blow host calls the trial: 71 µs median; a decision (the arm asked only for the final table) median 27 ms, p90 63, max 100, 335 trials median (load about 2-3).
- **Amortising the decision across the windup: not built, a design question.**
  - The host's `DeferredQueue` is for presentation that may run late. The blow's decision is presentation (box-fx: the landing feeds nothing in the simulation), so the queue is allowed.
  - What isn't presentation is the wait. The blow's timeline belongs to the game: the tool motion's `elapsed` advances in box-fx `update`, the body clip comes from the game's attack event, and the hit is timed by it. So "the blow waits in its windup" means holding the attack timeline (simulation), or drawing the tool held at its windup while the body and the hit run on, out of step.
  - The decision is also one synchronous search: `decideStrike` calls `fits`; the final `solveHandPath` calls `holds` from its bisections. To spread it over frames it needs one of two things:
    - a resumable search, generators or a state machine, in game-weapons. That package has its own no-alloc test.
    - a replay on a body frozen at the blow's start, with every input the decision reads captured then: the targets, the chest, the shells, the aim and the live pose under the clip.
  - At 4 ms a frame, the measured decision would wait 7 frames (0.11 s) at the median, 16 (0.27 s) at p90 and 25 (0.42 s) at the max.
- **Prepared decision while the aim is held (2026-12-09): blocked on where the host's queues run.**
  - Done (e88f3fa0e): a blow can be tried before its clip plays (`HandStrike.clip`, trials only). The avatar tries it on the run `play` would start now; equal number for number to the same body tried right after `strike` (trial-planned-clip, both hands, five moments).
  - The blocker: the decision is made in the modules' `lateSimulate` frame, on the body `update` posed. The host drains `DeferredQueue`s in `present` and `idle`, after the room's `reachAvatar`, which turns the chest and draws the arms. A job in the drain reads a different body.
  - Measured on a held axe after 90 still frames (a probe module with `onFrame` and an idle queue). Frame to frame the module phase is exactly still (0 difference).
    - Module phase against the idle drain, 3p: chest quaternion off by 0.087 in w (about 10°); `holdFrame` pocket off by 0.05. The body trial (`'drawn'`, `at` 0.2, the clip named) answered in the module phase but returned null in the drain.
    - 1p: chest off by 0.295 in w (about 34°), pocket by 0.05 to 0.09, and the drawn trial's hand by up to 0.11.
  - Why: the avatar trial blends the clip over the pose it reads now (`readPose`), which in the drain is the reached pose. `holdFrame` reads the chest bone live. The 1p arms trial reads their drawn state.
  - So a prepared table computed in the drain can't equal the decision made at the attack, and every attack would fall back.
  - Ways out, each outside the weapons package:
    - the room gives the modules a drain point before `reachAvatar`;
    - or the avatar, `holdFrame` and the 1p arms answer for the body as `update` left it (kept per update), whenever they're asked;
    - or the job runs in the module phase and the host's budget is told what it spent there.
- **Way 2 chosen and built (ba680665b): the body answers as its `update` left it.** The avatar keeps that pose at the first `reach` after an update. `trialReach` and `whileUpdated` put it back for the call, then put the reached pose back, number for number. The room's `holdFrame` reads through `whileUpdated`. The 1p arms needed no change. Test trial-after-reach: a hold frame and a drawn or body trial in the idle drain equal the module phase's, 3p and 1p. The byte-identical suites are unchanged.
- **Prepared decision (28940cde1).**
  - While a family tool is held and no blow is drawn, the next blow is decided in a deferred job (`weapons.blow-decision`, idle, priority 150).
  - Each unit replays the decision on the same inputs, reading back the trials it already asked, and stops past its deadline after one new trial.
  - The key holds the eye, the aim, both hold frames, the hand group, the hold's targets and the grip. It also holds the body's chest tried on the clip at its start and at its strike: without those, the first blow was prepared on a body still coming into its hold, and drew differently.
  - `begin` takes the prepared decision on a matching key. Otherwise it decides at once and counts the fallback (`blows_decided_late`).
  - The decision is now made at `begin` on both paths, before the body plays the clip (`HandStrike.clip`, and `clipHand` for a left-handed one-hand hold).
  - Test blow-prepared, 3p and 1p (axe in two hands, machete, knife):
    - three blows on a held aim are all prepared and start in under 2 ms;
    - they draw number for number as a module without queues, whose blows are all late;
    - an aim moved in the attack's frame falls back.
  - Cost: `pending` 0.24 ms a frame while a tool is held (outside the budget's count); units 8 ms against the 8 ms budget, max 10.3 ms.
  - Gates moved 130 → 132 (of 409 in edge-forward, aim-strike, melee-grip and melee-hands-first). The new failures are 3p left katana edge lead 0.478, 3p knife aimed high 0.187, and 1p left kabar fist 36 mm; 1p right crowbar now passes. They come from deciding at the attack's start rather than its first drawn frame.
- **`fits` reads `path.fits` (0319c4c08).** A stroke that asks a turn fits only with a turn over 1 mrad. The probes ask no arm. The decided table is solved with the arm, and when it doesn't fit, the arm is asked at its neighbours along the aim (∓0.04 m and ∓0.08 m, nearer first; a blow on a surface keeps its point).
  - Tables drawn with no turn: 289/1197 → 238/1126.
  - Tables that don't fit: 118 → 82.
  - Gates 132 → 135.
  - Most tables left with no turn are held and reached: the arm gives no turn at any neighbour. That needs the solver's turn search, not more distances.
- **Attempt 1 again (held table, the stroke plays the arm's turns): not committed.** On 0319c4c08 the gates went 135 → 137. Edge-forward hatchet broke in 1p two hands both sides and 3p left one hand (edge lead −0.70 and −0.59), and 1p right skillet and crowbar fists left the haft. Fixed: 3p katana and pickaxe aimed level, 3p left axe, 1p right baton. Patch kept at ~/.cache/gk-bugs-tmp/zz-heldtable-att1-on-0319c4c08.patch.

### 12.6 The five failures the prepared decision showed (2026-12-09)

None of them came from the first drawn frame's dt: the decision reads the rest with the hand group unseated before the clip, the same at any dt. Each one was a threshold that an earlier decision crossed by luck. The cause and fix for each:

- **3p right katana, edge lead 0.47.** The wrist's cock fell back sample by sample (full, half, none, held). A sample held only at half its cock sat between two that kept all of it, and the tool flicked 16 degrees across the strike's start. Which sample that was turned on a millimetre of the decision. Fix (4cf0b4d53): once the cock is given up it never grows again in that strike (`strikeWant`'s ceiling).
- **1p right machete, fist 35 mm off the haft.** The drawn strike and follow-through stopped at the first sample that failed and left the rest as the last solve had them. A table that didn't fit drew another distance's follow-through after its neighbours had been probed. Fix (4cf0b4d53): the drawn schedule writes every sample, and a sample no reach admits is written where it was asked and marked not held. Test `strike-hand-path-solve-order`: a refused table is the same solved alone and after another; the cock never grows back.
- **3p knife aimed high, 0.187.** Stepping lowers the chest under the point, so no distance was reached stepped, and the search returned the bracket's near end (unreached, behind the eye). Fix (fdac841eb): with no distance reached stepped, the blow swings standing at the arm's reach. Noted, not fixed: the air blow's drawn point sits 0.6 mm past its decided distance, because the planned clip at `begin` and the live clip differ.
- **Two-hand katana and pickaxe, 3 mm short of the surface (aim-strike pair).** A whole step brought the body too near to swing, so the surface was given up. Fix (fdac841eb): the step is halved, up to three times, while the whole step is too near, and the least step that reaches is searched under it. Test `strike-decision-step`.
- **1p left kabar, fist 36 mm.** The arm let go a hair inside its reach (0.3356 m). The neighbour 4 cm in was the first that fit, so the blow struck at 0.2956 m. Fix (798a40cb6): three halvings between the neighbour that fits and the one before it keep the farthest that fits, at 5 mm, the decision's own resolution.
- **3p left katana, edge lead 0.478.** Already fixed by `fits` reading `path.fits` (0319c4c08).
- **Gates:** 135 → 134 (cock ceiling) → 131 (knife fallback, every sample written, neighbour halvings) → 129 (step halvings). Per suite: edge-forward 1, aim-strike 38, melee-grip 68, melee-hands-first 22. No failure is new against the 130 before the prepared decision. 1p right crowbar now passes.
- **The key check, charged to the budget (2cc2b3c28).** `pending` read the whole key every frame: both hold frames and two body trials, 0.24 ms median, p90 0.30, outside the budget. Now `prepare` (called by every update) marks the key unread, `pending` only reports that a read or a decision is due, and the read runs in `run`. `pending` costs 0.0004 ms median, 0.0005 ms at p90. Test `blow-prepared-pending`: no body trial is asked inside `pending`.
- **Attempt 1 (held table): parked.** The hatchet regression shows that the edge-leads-the-head rule and the held edge still disagree when the hands turn little. The patch is kept outside the tree.

### 12.7 Windup and recovery asked of the arm (Cause B): stopped, measured (2026-12-09)

Section split measured on melee-grip and melee-hands-first, per frame. The probe is a copy of each test that logs every frame's value with the blow section, and it has been removed. Failing tests are counted by the section of their worst frame. At HEAD 3603ed2d8:

- 1p turn: windup 17, recover 9, strike 4, follow 1.
- 3p turn: windup 13, recover 13, follow 4, strike 4.
- 1p fist off the haft (hands-first): recover 12, windup 10.

Three tries, none committed:

1. **The arm asked of every windup and recovery sample; a table it doesn't hold doesn't fit.** Gate tests 90 → 91 (one new failure, 1p left kabar), none fixed. The misses don't move. At the attack, 3 to 5 windup samples and up to 8 recovery samples aren't held, and no neighbour fits, so the decided table is drawn anyway.
2. **The sample the arm doesn't hold is laid as the arm holds it there (`HandPathHold.lay`, settled three times).** The test results don't change at all. The cause is two sources for one turn: `strike-stroke`'s `betweenInto` draws the windup and recovery turn as its own slerp between the ends. It reads only the samples' grips and slides, never their tool or edge, so whatever the table asks there is never drawn.
3. **The stroke draws the table's turn at each windup and recovery sample, eased between samples (the ends kept as the stroke's).** Frames over the limit, 3p turn: windup 133 → 59, recover 145 → 49. 1p fist off the haft: windup 66 → 67, recover 48 → 40. Gate tests 90 → 88: 1p right kabar, knife and tactical knife pass. But 1p right crowbar now fails, 55 mm at the windup's last frames.
   - The crowbar's laid turn jumps 34 degrees between windup samples 5 and 6.
   - The probe asked the body's trial at each drawn frame. In 3p the trial equals the drawn hand to the digit, in turn and in position. In 1p the hatchet's trial gave 16 mm where the drawn fist was 33 mm off.
   - The frames that miss sit between two samples the arm holds, where the turn it holds for the eased target changes fast: the arm's swivel folds. That is the swivel search, decision (b), the owner's.
   - Patch kept outside the tree: `~/.cache/gk-bugs-tmp/zz-causeB-table-turn.patch` (probes included).

What is left after try 3 is mostly the strike and the follow-through in 3p: hand turn median 17 degrees in the strike and 24 in the follow-through. That is the edge-leads rule against the held edge, the parked Attempt 1.

**Clip at `begin`.** The chests the decision tries at `begin` on the planned run (`plannedRun`, clip not yet playing) equal the live chests to the digit on every frame of the blow except the first (1.2 to 1.6 degrees, the frame the clip comes in), and the body's trial on the live clip shows the same first-frame difference. So the clip planned is the clip that plays. The 0.6 mm at the air blow's impact doesn't come from the clip. Its source isn't found.

### 12.8 The impact on the clock's step (2026-12-09)

The 0.6 mm (0.70 to 0.99 mm along the aim on the stabs) was time, not place. The clips mark their impact between two steps of the 60 Hz clock (knife_stab 0.18 s, shovel_swing 0.28 s, jab 0.11 s and others), and the body fires the impact on the first step that reaches it, 3.3 ms later. The blow was decided for the clip's own time and drawn at that step.

- One source: the blow (`impactOnStep` in `game-weapons-three/src/fx/strike-blow.ts`, applied in `prepare` and `begin`) reads the impact on the step that fires it (`ceil(t × 60) / 60`, by division so 0.2 and 0.3 stay exact). Strike and recover stay as the clip marks them. The clips, `clipPhases` and `strikePhases` are untouched: a first version snapped in `strikePhases`, which also changed the phases the room sends with the tool motion (blow-phases.test.ts, axe and police baton, went red); moved into the blow in fe7a29ac4.
- Test: `game-weapons-three/tests/blow-impact-step.test.ts`.
- Gates (aim-strike, melee-grip, melee-hands-first): 128 → 117, no new failure. aim-strike 38 → 27: the two-hand axe, katana and pickaxe air blows in 1p and the axe in 3p.

### 12.9 The strike sheets, cause by cause (2026-12-09)

**1p: hands and tool out of the view.** The 1p blow is the body's blow seen from its eye: `strikeBlow.place` puts the hand group where the stroke has it in the world, and nothing in the stroke or the decision knows the view. Measured per frame (camera space): the two-hand axe's fist goes behind the eye in the windup (depth −0.07 to −0.14 m, frames 8 to 12) and below the view in the recovery; the right machete's tip rises out of the top (frames 4 to 9); the left machete's fist sat 0.01 to 0.03 m from the eye (that one is the cause below).

- Test written, kept outside the tree (`~/.cache/gk-bugs-tmp/zz-strike-in-view.test.ts`): through the blow the fists and the tool's head (its end away from the fist) are in the view, and the fists off the lens by the near plane and the tool's radius. 40 of 58 fail on HEAD.
- Try 1 (patch `zz-keep-in-view-att1.patch`): in 1p, after the stroke places the hand group, turn it about the eye by the least turn that brings the fists and the head into the view, then about the fist for a head still out, then out along the view off the lens. In-view failures 40 → 31, but 27 new failures elsewhere: 16 aim-strike in 1p (the turn moves the impact off the aim where the fist is out at the impact) and 11 melee-hands-first (the 1p arms do not reach the turned targets: fist off the haft, frames 4 to 23). Reverted.
- What a fix needs: the view as a term of the decision and the stroke (the table's fists in the view at the impact, and the windup and recovery samples asked of the arm in the view). Asking the windup and recovery samples is Cause B (§12.7), which runs into the swivel fold: the swivel search, the owner's decision. Stopped there.

**Left hand, one-hand blows.** A one-hand hold in the left hand (`oneHandHold`, `oneHandAtBase`) kept `supportHand` absent, so its targets said `working: 'R'`. The body's trial then played the mirrored clip (`clipHand` 'L') with the right-hander's commit (`strike-commit.ts` turns by `targets.working`): the chest at the left machete's impact turned +39° where the mirror is −84°. The decision then found the impact only 0.36 m out, the tool pointing up and back (chest-local (−0.53, 0.77, 0.35); the right's (−0.43, 0.35, −0.83)): the fist at the eye in 1p, and the blade over the head with the fist on the skull in 3p.

- Fix (patch `zz-left-working.patch`): the left one-hand hold says `supportHand: 'R'`. Test `zz-one-hand-working.test.ts`: 18 of 19 fail on HEAD. With it, the left decision is the exact mirror of the right (distance 0.838 against 0.834; chest yaw −160.0, −96.7 and −64.8 mirrored to the tenth), and the 3p left sheet is the right one mirrored frame by frame.
- Gates: aim-strike 27 → 18, melee-grip 68 → 68 (same set), melee-hands-first 22 → 26. The 4 new: 1p left knife, tactical knife and police baton now fail as their right-handed mirrors already do; 1p left hammer fails at frames 2 to 4 (0.075 m), because the left carry holds the hammer's face backward (its +z is the negative of the mirror of the right's), so the now correct blow rolls the tool about 110° in 3 frames from the rest and the fist lags. That's the left hold's mirror plane, a separate cause (§12.10). Committed by the coordinator's ruling (ad699e89c, test `one-hand-working.test.ts`): the three knife-and-baton failures are an existing defect the wrong chest turn hid, not a regression.

**3p impact above the head.** With the left hand mirrored, the remaining look is the same on both sides: at the impact the chest is turned 84° and pitched 24° (clip plus commit), the arm high and the blade level at head-top height. aim-strike passes the right machete in 3p: the aim comes from the 3p camera, above and behind the head. So it lands on the aim; it reads as above the head from the side.

### 12.10 The left carry is the right one's mirror (2026-12-09)

In 1p, `placeInView` (`view-hold.ts`) built the left hand as the right one with only the lean and the grip's x mirrored: camera · lean · tilt · roll. The tool's model is mirrored across its own plane (`holdOfProp`: `mirrorPlane` 'y' for props, at the handle's y), and the turn that carries that plane onto the hand's x is not the identity: on the hammer, skillet, baseball bat, nail bat, iron pipe, crowbar, sledgehammer and pickaxe the left carry held the edge 180° from the mirror of the right one, 8 to 10 cm off. A blow from that rest rolled the tool about 110° in 3 frames (the 1p left hammer in melee-hands-first, frames 2 to 4).

- Fix: for a left hold whose model mirrors across 'y', the hand's turn ends with the reflection product Sx · S_n (S_n the model's mirror across its y plane, n that plane's normal in the hand's frame), the quaternion (x̂ × n, −x̂ · n); the roll's sign and the rest grip are read through it. A fixed π about the hand's z was tried first and broke the police baton (side handle: its model y lies along the hand's x).
- Test: `game-weapons-three/tests/left-carry-mirror.test.ts`. Every family's carry in 1p and 3p, after 90 frames: a point on the hold's mirror plane, the tool's length and its edge, left against the right mirrored across x (0.01 m, 3°). 8 of 38 fail on the old code (the 8 tools above, 1p), 38 pass with the fix.
- Gates: aim-strike 18, melee-grip 68, melee-hands-first 26 → 23 (1p left crowbar, hammer, iron pipe), no new failure. The rest of the weapons-three suite: the same 33 failures as at f5082ca55 (finger-wrap-cost remington 3p, integration's metric list, side-handle-baton, tool-grip-body knives and short body, two-hand-seat), two fewer (two-hand-seat axe, both hands).


### 12.11 Third person: the tool through the head in the windup and recovery (2026-12-09): measured, stopped

Test written, kept outside the tree (`~/.cache/gk-bugs-tmp/zz-strike-clear-of-body.test.ts`): third person, right- and left-handed, every melee family's tool through one blow (50 frames from the press), none of its vertices deeper than 5 mm into the middle of the head's box or of the trunk's and legs' meshes (melee-grip's own measures, `depthIntoHead`, `depthIntoBody`). melee-grip measures the same but only on its blows, where none fail on head or body. On HEAD: 17 of 38 fail, all on the head. The two-hand and long tools in the windup (frame 6: axe 7.8 cm, pickaxe 11.9, katana 10.4, left axe 11.1), the bats, iron pipe, crowbar and sledgehammer in the recovery (frames 32 to 34, 2 to 10 cm), the right meat cleaver at frame 3.

Causes found:

1. **The table is never told the body (R7 was not wired).** `strike-blow.ts` hands `solveHandPath` `clearance: { spheres: [], capsules: [] }`, always: the solver's head and trunk constraint (§2.4 rev. 3: carry a windup sample out from the shoulder until the tool clears, the crossing offset and the cock given back on the strike) never runs. `HoldFrame` has no field for the body's shapes, and the body does not report them.
2. **A windup's tool turns on the great circle between its ends, fixed.** `solveBetween` carries only the grip out along the line from the shoulder; the tool keeps the great circle from the rest to the strike's start, which for an overhead lift passes over the head beside the hands. No grip place clears it: the axe's windup samples 4 and 5 stay unclear at every one of the 20 steps out. The stroke draws the same great circle (`betweenInto`).
3. **The tool is thinner and shorter in the solver than drawn.** `measureTool` gives `halfWidth` as the thinnest side of the model's box (the axe blade's thickness, 1 to 4 cm) and the length to the striking point: an axe's or hammer's head across the haft and a katana's tip past its striking point are not in the segment the solver keeps out of the body.

Tries:

- **Try A (patch `zz-clearance-r7.patch`)**: `BodyClearance` in game-contracts (`HoldFrame.clearance`, chest frame, metres); the body measures it once from its vertices (head: a ball about its meshes' middle, as wide as their widest side, 0.178 m; trunk: two rods as deep as its meshes, 0.156 m, at its sides, from 0.12 to 0.57 m up the chest); the room lends it; the blow feeds it to the table and keys the prepared decision on it. Gates unchanged (aim-strike 18, melee-grip 68, hands-first 23, the same sets; with the head measured from each mesh's turned box, 0.205 m, two more hands-first failures, 1p crowbar both hands). The new test 17 → 16: the recoveries of the right bats, iron pipe, crowbar, sledgehammer and the left axe and iron pipe clear; the windups move from frame 6 to frames 3 and 4 and stay in the head (axe 3.7 cm, crowbar 7.9, nail bat 9.7); one new: right police baton, 6.7 cm at frame 3 (a windup sample no step clears is kept at the farthest step tried, not the nearest to clear). Not committed: a new failure.
- **Try B (patch `zz-windup-tip-att1.patch`, on top of A)**: a windup or recovery sample that no step out clears has its tool tipped away from what it goes into, 10° a step to 90°, the grip carried out again at each; the stroke draws the samples' tools instead of the great circle. The new test 15 of 38, but new failures (sledgehammer and left nail bat through the trunk at frame 5, left axe into the head at frame 26, both police batons through the trunk at frame 1), and the pickaxe's windup sample 5 still unclear at 90°. Reverted.

What a fix needs, as measured: the solver must know the tool as drawn (cause 3: its head's width across the haft and its far end), and the windup's tool path must be a choice of the table, not the fixed great circle (cause 2), drawn by the stroke from the samples. Both are changes to the windup that §12.7 left to the owner (Cause B: the windup's samples asked of the arm runs into the swivel), so this stops here with the two patches and the test.

**Try A landed** (coordinator's ruling, 2026-12-09): R7 was in the design and never wired, the root of cause 1. The per-frame test is in the tree (`game-weapons-three/tests/strike-clear-of-body.test.ts`) with `KNOWN`, a ledger that only shrinks: the 16 cases still into the head (the overhead windups at frames 3 and 4, the left bats' recovery at frame 34) and the right police baton through the trunk at frame 1 (5.3 cm), each at its measured depth rounded up to the millimetre. A case off the ledger fails past 5 mm, a case on it fails past its depth, and a case on it that clears fails until it is taken off. Without the clearance (before this commit) 17 cases go past 5 mm: 2 off the ledger (left axe, left iron pipe) and 11 deeper than their ledger depth.

### 12.12 The solver's tool as drawn and the windup's path (2026-12-09): measured, stopped

On top of R7 (a06b447f0). Measured with `strike-clear-of-body.test.ts` (depth into the head per case, worst frame) and the gates.

**Cause 3, the tool as drawn (patch `zz-tool-as-drawn-c3.patch`).** `HandPathInput.tool.parts` (game-weapons, `HandPathToolPart`): the tool's solids, each mesh a stretch along the length from the working grip and how far its vertices reach off it, measured once per model and hold in `strike-blow.ts` (at most `HAND_PATH_SHAPES`, the two nearest merged); `clearOf` keeps every part out of the body instead of one segment the thinnest side thick.

- Clears 7 ledger cases: right axe, pickaxe, katana (to 1.3 mm), meat cleaver, police baton (head and trunk), left pickaxe, katana; left iron pipe to 3.4 mm, left bat 3.1 → 2.2 cm.
- New: left axe 1.3 cm into the head at frame 3 (off the ledger); right bat 3.22 cm (ledger 3.2), right iron pipe 2.05 cm (ledger 2.0).
- Gates: hands-first 1p axe passes in both hands, 1p crowbar fails in both (fist 2.7 mm and 0.5 mm past 2 cm off the haft, frames 9 and 27). aim-strike and melee-grip unchanged.
- Why: the fatter tool leaves more windup samples unclear, and an unclear sample is kept at the farthest step out (cause 2). Not committed: new failures.

**Cause 2, the windup's path, two tries, both with cause 3 under them.**

- Try 1 (`zz-windup-tip-att1.patch`, §12.11 try B): each unclear sample's tool tipped away from what it goes into, 10° a step to 90°; the stroke draws the samples' tools.
- Try 2 (`zz-windup-bump-att2-with-c3.patch`): one tip per section chosen by the table, a bump θ · sin(π · share) (none at the rest or the strike's start) toward the side away from the deepest sample's shape, the least θ (to 90°) that leaves the fewest samples unclear and the shallowest; an unclear sample kept where it goes least deep, not the farthest; the stroke draws the samples' tools. Clears the bats, iron pipes and right katana, but new: right axe 2.9 cm (frame 4), left police baton 2.9 cm (frame 19), right sledgehammer and both crowbars through the trunk (4.9, 1.8, 2.2 cm at frame 5). In the axe's, crowbar's and sledgehammer's final tables one windup sample (the 5th or 6th of 8) stays unclear at every tip to 90° and every step out: the hands themselves pass beside the head on the chord from the rest to the strike's start.
- The least-deep keep alone (`zz-least-deep-with-c3.patch`, no tip) is worse than the farthest: right crowbar 8.6 cm, right iron pipe 4.6, left nail bat 9.8.

Cause 2 failed twice: stopped. What the measures point at: the windup's grip path, not only its tool. The chord from the rest's grip to the strike's start passes the hands beside the head on an overhead lift, and no tool turn about grips there clears it; the grips need a path of their own (around the head, as the arm lifts), which is the windup asked of the arm (§12.7, Cause B).

### 12.13 Arm on the whole arc, owner's decision (b) (2026-12-10): built, measured, parked

On top of 31c1d937c. Patch kept outside the tree: `~/.cache/gk-bugs-tmp/zz-arc-arm-chain-wip.patch` (8 files, no probes).

What was built:
- **Every sample asked of the arm.** §12.7 try 3 without its probes: the windup's and recovery's samples are asked (`HandPathHold.lay`); one the arm doesn't hold is laid as the arm holds it, up to 3 times. The stroke draws the table's turn at every windup and recovery sample, eased between samples (`strike-stroke` `tableTurns`, `betweenInto`). The ends stay the stroke's.
- **One continuous elbow along the path.** `HandStrike.swivel` (trial only) gives where each elbow's swivel search starts. `ReachTrial.swivel` gives back where it went. The 3p `armReach.trial` seeds `frames.swivel` from it and reports it. `strike-blow` keeps each sample's swivel per trial step and starts a sample from its neighbour before (else after) along the path. The swivels are reset per table, and the prepared decision's journal keeps them (9 numbers a trial), so a replay seeds the same way. 1p isn't chained: `first-person/arms.ts` scans the whole swivel range afresh each frame (no memory), so a seed in the trial would make the table disagree with the drawing.
- **A laid sample kept out of the body.** A laid windup or recovery tool that isn't clear has its grip carried on out with the laid tool, then laid again.
- `strike-hand-path-hold.test.ts`: `path.held` now covers the windup and recovery, which this test arm (no `lay`) doesn't hold. The assertion moved to every strike and follow-through sample's `held`. Evidence: the owner's decision (b) asks those samples; the test's own comment said "of the strike's and the follow-through's samples only".

Gates (before at 31c1d937c → after):

| Suite | Before | After |
|---|---|---|
| melee-grip | 68 | 67 |
| melee-hands-first | 23 | 20 |
| aim-strike | 18 | 18 |
| two-hand-seat | 16 | 12 |
| side-handle-baton | 2 | 2 |
| edge-forward | 129/129 pass | 129/129 pass |
| strike-stroke | pass | 25/25 pass |
| game-weapons strike-hand-path* | — | 38/38 pass |
| tool-grip-body | 4 | **5** (regression) |

The tool-grip-body regression:
- New failure: short body police baton, 23.7 mm into the trunk at frame 2.
- Deeper: grown kabar 28 → 55 mm, knife 23 → 44 mm, tactical knife 12 → 38 mm, all at frame 2.
- Frame 2 lies between the rest (k = 0, kept as the stroke's) and windup sample 1, which is now the arm's laid turn. The drawn tool goes into the trunk or a leg there. The table's clearance (R7 capsules, the trunk from 0.12 to 0.57 m up the chest) doesn't see it: carrying the laid sample out didn't change a number.
- Not committed because of this. What it needs: the clearance has to cover the legs and the hip, where a one-hand blade rests, and the eased turn between samples has to be checked as well as the samples.

Decision cost, the same 32 late blows (3p and 1p, axe, machete, knife, katana, bat, crowbar, hatchet, baton, two blows each, no deferred queue), ms per decision:

| | min | median | p90 | max |
|---|---|---|---|---|
| HEAD | 7.4 | 81.8 | 392 | 463 |
| Patch | 10.2 | 95.6 | 495 | 625 |

That's about +17% at the median and +35% at the max, mostly the windup's and recovery's trials. Machine under load from another agent's tests, so the absolute numbers are noisy.

Not done: decision 2, edge leads in 3p. The held impact search already lets the edge lead with the wrist within ±`cock` and lets the plane follow the held tool (§12.1). What's missing is the strike and follow-through drawing the table's held turns: Attempt 1 regressed the hatchet (§12.5). Not retried in this round.

### 12.14 The arm on the whole arc, kept out of the body (2026-12-10)

The §12.13 patch is in, with the windup's and recovery's carry-out changed at the root:

- Cause (knife, blow 2): windup sample 3 sat inside the trunk. Its chord point lay about 1 cm from the shoulder joint, so the old carry-out "along shoulder → chord point" had no defined direction. The loop also stopped at the first `fitRadius` failure, so sample 4 jumped and the drawn hand crossed the belly at frame 2.
- Fix, `strike-hand-path.ts`: `awayFromBody` takes the outward normal of the shape the tool goes deepest into, from the nearest point on the shape to the tool's nearest point. `segmentSegmentSquared` now also leaves the gap vector. `carryOut` steps the grip out along that normal, back in the working shell with the support on the haft. When a step is not admitted, it tries a longer one (at most `BETWEEN_OUT_STEPS` tries) instead of giving up. It runs after the chord placement and again after the arm lays the tool.
- tool-grip-body: 5 failed → 1 failed (or 0 on some runs). Kabar 54.9 → 0 mm, knife 44.0 → 0, tactical 38.3 → 0, short police baton 23.7 → 0 (at HEAD: 28, 23, 12). The one left is the grown police baton, about 77 mm at blow 2 frame 22. It was already failing at HEAD (75 mm). It is in the strike or follow-through, not the windup. It passed in one run and failed in the next, so it depends on timing.
- Gates after: melee-grip 67, melee-hands-first 20, two-hand-seat 12, aim-strike 18 failed. All other gates pass: edge-forward 129/129, strike-stroke 25/25, one-hand-working, left-carry-mirror, strike-past-reach, blow-*, bow-*, strike-hand-path* (38), game-weapons melee-grip, arm-shell. The four failing counts are the same as the patch alone.
- Tried and dropped: checking between samples (3 places on the grip line with the tool turned between, and carrying the free sample out where the pair cuts the body). It made two-hand-seat 12 → 15, and 13 even with the sample laid again after the push. The axe went from passing to failing, and the pickaxe went from 14° to 39°. It was not needed for the gate. Removed.
- Not done: hips and legs in `BodyClearance` (avatar `clearanceOf` still gives the head and two trunk rods). The knives cleared without them. The grown police baton's 77 mm at frame 22 may be where they matter.

### 12.15 Edge leads: the strike and follow-through drawn on the held turn (2026-12-10)

Owner's decision "edge leads", third person. In the strike and follow-through the hand turned 17–24° off the table, because the stroke laid the edge along the impact's velocity (`impactTurn`) while the table holds the edge the decision chose (`holdAtImpact`, scored against the family's sweep). The gap between them is one constant turn per blow, across every strike and follow-through sample.

- `strike-stroke`: `toTable` now covers the strike and follow-through too, ends included, so the drawn turn is the table's at every sample (`towardTable`, slerped between samples). It is drawn only where `StrokeBuild.strikeHeld` is set (the arm was asked, third person: `StrikeBlowOptions.firstPerson`, passed by `box-fx`) and where the table's edge at the impact leads the strike's chord by `CHORD_LEAD` (`tableLeads`: the head at the impact against the head at the strike's start, carried into the impact chest by `trunkMotion`). Otherwise the strike keeps the edge along the velocity, which already leads.
- Why the gates: Attempt 1 (table turn everywhere) broke edge-forward for the hatchet. The 1p left two-handed hatchet held its edge opposite the trunk-only velocity (lead −0.59), and the 1p right one dropped to 0.48. The chord check fixes the left one. The right one is first person, where the eye's chest carries the stroke unlike the body's trials, so the prediction (0.64) misses the drawn chord. First person keeps the stroke's own turn.
- Gates (one file at a time, before → after): melee-grip 67 → 66 failed, two-hand-seat 12 → 11, melee-hands-first 20 → 20, aim-strike 18 → 18. edge-forward stays at 129/129, strike-stroke at 25/25, and all other gates still pass. tool-grip-body is still at 1 failed (grown police baton, see the next item).
- In the third-person probe, frames over 12° per blow: bat 20 → 1, crowbar 20 → 0, iron pipe 19 → 0, knife 21 → 0, tactical 19 → 0, police baton 13 → 0, katana 7 → 0, sledgehammer 19 → 0, nail bat 19 → 0, kabar 12 → 2. Still open: hammer 41.7°, hatchet 37°, machete 34.4°, sickle 19.3°, cast-iron skillet and meat cleaver. There the table's edge does not lead the chord, so the stroke keeps the velocity's edge. The fix is the decision's plane (more diagonal), not a twist past the wrist.

#### 12.15.1 The grown police baton's run-to-run result: a seed left by a stopped unit

tool-grip-body's grown police baton (77 mm at blow 2, frame 22) passed in some runs and failed in others. The cause is in the prepared decision (`runPrepared`). When a unit runs out of its frame's time, it throws `OUT_OF_TIME` from inside `ask`. When that happens during a sample's trial (`askSample`), the line that clears the trial's elbow seed (`trial.swivel = undefined`, right after the call) never runs. The next decision's unseeded trials (the body's chest in `chestAt`, the impact in `heldAt`) then start from that leftover seed. Which seed is left depends on where the wall clock cut the unit. Blow 2 comes right after blow 1, while its prepared decision is still mid-way, so it is decided at the attack and reads the leftover seed: −0.6 rad in one run, another value in the next.

- Measured with units cut after a fixed number of trials instead of by the clock: before the fix, cuts after 20, 33, 50, 80 and 200 trials gave the baton 76.9, 0, 76.9, 0 and 76.9 mm. After it, every cut gives 76.9 mm. Trials asked again at a later frame answer the same, and arm-reach's frame reuse answers the same as a fresh read, so neither was the cause.
- Fix: the `OUT_OF_TIME` path clears the seed along with `targets.strike`. Guard: `blow-prepared.test.ts` draws two police-baton blows back to back with the queue's units cut after 20, 63 and 130 trials, in both cameras. They must match the blows decided at the attack (1e-15 m apart, float rounding). Before the fix, the third person was 1.74 apart at 63.
- What stays: the grown police baton now fails on every run, at 76.9 mm at blow 2, frame 22, in the strike or follow-through. That is a real defect. It is not about timing any more and is still open (see §12.14: the hips and legs are not in `BodyClearance` yet).
- Gates with the fix (one file at a time): the same as after §12.15 (tool-grip-body 1, melee-grip 66, hands-first 20, two-hand-seat 11, aim-strike 18 failed, the rest green), except for blow-prepared's "three blows ... start at once". That test failed one run in three under load 7–10: a blow not prepared in its 60 frames against the room's 8 ms budget. HEAD's strike-blow fails it 2 runs in 4 under the same load, so the cause is load, not the fix.

### 12.16 Grown police baton, deterministic prepared blows, and the diagonal plane (2026-12-10)

- **Grown police baton (fixed, a7ec7d638).** The 76.9 mm at blow 2 was the tool in the **trunk**, not the hips or legs, at recovery sample 5. The grip sat on the working arm's near sphere and its way out (`awayFromBody`) ran into the elbow's fold. `allowedRadii` then gave a zero-length step, and `carryOut` counted it as done 20 times. A step that leaves the grip where it stood now counts as a failed reach and is tried longer. `BodyClearance` is unchanged. Tried and dropped: `want.least = RADIUS_STEP` (a new third-person baseball bat failure in melee-grip) and a tangent step round the near sphere (the baton stayed 19.5 mm in). Gates: tool-grip-body 1 → 0. melee-grip, hands-first, two-hand-seat and aim-strike keep the same failing names. The rest are green.
- **"Three blows … start at once" is deterministic (0710e5fca).** Its prepared room now cuts each deferred unit after 1000 trials (`splitEvery`), not by the budget's clock. A unit spends up to ~1300 trials, so a decision finishes in a few frames. The budget runtime still skips a frame after debt, so the queue runs at least every other frame. The budget is unchanged.
- **Diagonal plane (owner: "edge leads; where the wrist can't, the plane goes more diagonal"): tried, not committed.** Measured: for the hammer (third person), the family plane's decided table already *leads* by `tableLeads`. What fails is that it does not **fit**: the arm does not hold every strike sample (`HandPath.fits` false), so the drawn hand turns 41.7° from the table. The decision was changed to turn the family's sweep about the aim by ±15°/±30°/±45° when the third-person table does not fit or does not lead. It keeps the first plane that fits and leads; otherwise it re-decides the family plane, which reproduces HEAD exactly.
  - Acceptance by `tableLeads` only: cast_iron_skillet and nail_bat pass, melee-grip 66 → 64, two-hand-seat 11 → 6, aim-strike 18 → 17. But edge-forward 129 → 127 (third person, left-handed meat_cleaver 0.38 and hatchet 0.25): the whole chord leads, but the drawn strike does not.
  - Acceptance also requiring every step of the strike to lead (carried by its share of the trunk's motion): edge-forward 129/129, but no gain (melee-grip and two-hand-seat back to the same sets). Requiring every later chord to the impact instead: left-handed meat_cleaver still 0.38.
  - Hammer 41.7, hatchet 37, machete 34.4, sickle 19.3 and meat_cleaver 54.1 do not fit on any plane up to ±45°. Their table's strike samples are past the arm's hold, so a plane alone does not fix them. Open. Patches: `~/.cache/gk-bugs-tmp/lista-r2-step2-diagonal*.patch`.

### 12.17 Why the arm does not hold the hammer, hatchet, machete, sickle and meat_cleaver (2026-12-10)

Measured, third person, blow 1, default look, right hand, with each sample and each drawn frame asked of the working arm (`arm-reach` `reachOnce`). The numbers come from a throwaway probe: instrumentation in `arm-reach.ts`, `strike-blow.ts` and `strike-stroke.ts`, all removed.

- **§12.16's premise does not hold.** In the final decision, the strike's samples are held (`HandPath.fits` true for the hammer) and `tableLeads` is true for all five tools. The drawn strike turns onto the table by 2.3°–6.4°. The 41.7°/37°/34.4°/19.3°/54.1° in `melee-grip` are one- or two-frame spikes in the **recovery** (frames 20–22) and, for the hatchet, in the windup (frame 3). They are not in the strike.
- **What binds.** At the spike, the drawn hand needs the forearm twisted past its range, and the wrist bent past its range too:

| tool (R) | frame | hand off | forearm twist asked (limit ±92°) | swivel (limit ±86°) | wrist after twist limit | one limit opened that holds it |
|---|---|---|---|---|---|---|
| hammer | 20 | 37.5° | −130° | −144° needed | extension 88°, ulnar 19° | twist ±172° (0.0°), swivel ±172° (0°), flexion/extension ±120° (0°); ulnar 35° does not (28°) |
| machete | 20 | 34.4° | 126° | at the limit, −86° | — | twist ±172°, swivel −147°, flexion/extension ±120° |
| sickle | 20 | 29.9° | −99° | 157° needed | extension 99° | swivel ±172°, flexion/extension ±120°; twist does not (27°) |
| meat_cleaver | 22 | 44.8° | −141° | — | extension 81°, ulnar 33° | none at full; swivel ±172° → 3.0°, flexion/extension ±120° → 4.0° |
| hatchet | 3 (windup) / 20 | 31.6° / 23.4° | 128° / 18° | at the limit, 86° | ulnar 36°–53° | frame 3: none; frame 20: swivel −172°, flexion/extension ±120° |

  - The left hand stays under 12° on every frame (machete 8.7° worst).
  - Each fix asks past the human arm: pronation/supination ~80–90° (already 92°), humeral rotation ~170° in all, extension ~60–70°, ulnar ~35°. **No data limit within human ranges holds these frames.** The grip data is not the cause: the hand sits where the model's handle is.
- **The source: the recovery is laid sample by sample, on opposite ends of the forearm.**
  - Each windup or recovery sample turns the tool the shortest way between its ends (`solveBetween` → `edgeBetween`). The arm cannot follow that way: the samples ask twists of 163°, 136°, −160° and −121° (hammer, recovery shares 0.125–0.5).
  - `layHeld` then lays each sample as the arm holds it. Each lay is right on its own: asked again, the arm holds it within 0–1.2°. But one sample is laid at the forearm's +92° end and the next at its −92° end, with the swivel going from −86° to +32°.
  - So neighbouring held samples are 93°–118° of tool turn apart (hammer 118°, hatchet 105°, machete 112°, knife 52°, cleaver 56°). The drawn hand slerps between two holds that no continuous arm motion joins, and the arm misses at the frames in between.
- **Tried, not committed** (`~/.cache/gk-bugs-tmp/lista-r2-hold-recover-way-experiment.patch`):
  1. Unwinding the recovery's roll about the tool by 2π. Rejected: about the tool it is a wrist bend, not a forearm twist. Hammer 37.5° → 62°.
  2. Turning the recovery the far way round its ends. Unconditionally: machete 34.4° → 4.8° and sickle 29.9° → 7.9°, but hammer → 39°, meat_cleaver → 53.5° and knife 31° → 54°. Chosen by the fewest laid samples: the wrong way for four tools.
  3. Chosen by the smallest jump between laid samples: always the short way, so nothing changes.
  - The game-weapons layer cannot choose: it sees only the tool, not the arm's twist branch.
- **Open; the fix belongs in the arm-aware lay.** A sample must be laid on the twist and swivel branch of the sample before it, so the forearm's turn stays continuous: clamp toward the previous twist rather than the nearest end, and seed the swivel with it. Or the drawn windup and recovery must interpolate the arm's state between holds, not the hand's turn. This is a design change to `layHeld` / `arm-reach`, not a limit. Gates unchanged; no code change kept: melee-grip 66, melee-hands-first 20, two-hand-seat 11, aim-strike 18, tool-grip-body 0, edge-forward 129/129.

### 12.18 Arm continuity through the blow: the seed is not enough (2026-12-10)

Measured on `feat/lista-bugs-r2` at e0e28127f with Node 22, test bodies built with `phasesOfClip`. Baseline counts: melee-grip 66, melee-hands-first 20, two-hand-seat 11,
aim-strike 18, strike-clear-of-body 13, edge-forward 129/129, tool-grip-body 0. Nothing in this section is committed. The patch is
`~/.cache/gk-bugs-tmp/lista-r2-arm-continuous-wip3.patch`.

- **The guard.** `arm-turn-rate.test.ts` checks every melee weapon (28) × both hands × 1p and 3p. For each pair of drawn frames it reads the forearm's twist and the elbow's swivel. Bound: 2 × 1000°/s × 1/60 s =
  33.3° per frame. 1000°/s sits at the low end of forearm rotation in fast sport strokes. Throwing reaches higher (humeral rotation, Fleisig et al. 1995, *Am J Sports Med* 23(2)).
  **At HEAD it fails 72/112.** Most maxima are 140–179° per frame. 1p fails 36/56, 3p 36/56.
- **Variants tried. None of them keeps the five counts:**

| variant | melee-grip | hands-first | two-hand-seat | aim-strike | clear-of-body | guard failed |
|---|---|---|---|---|---|---|
| HEAD | 66 | 20 | 11 | 18 | 13 | 72 |
| wip2: hard clamp seed ± armStep on twist and swivel, windup/recover only | 65 | 20 | 14 | 18 | 18 | 70 |
| vA: seed picks the twist **end** only (never clamps a twist in range), trials only, windup/recover | 68 | 20 | 12 | 18 | 17 | 72 |
| v1: vA + drawn arm keeps last frame's forearm as its seed | 68 | 21 | 12 | 18 | 17 | 72 |
| vB: v1 + every sample of the path seeded from the one before | 68 | 21 | 12 | 18 | 17 | 72 |

  - On e0e28127f the hard clamp does not starve aim-strike (18). The 18→124 in progress.md came from the bodies without blow phases.
  - The seed costs holds even as a tie-break between the two twist ends. Some samples are held only on the end nearer the asked turn, and stay held when the neighbour flips.
- **What the guard sees, traced frame by frame (3p, right-handed axe, blow 1):**
  - The support forearm flips from +91.7° to −89.9° (frames 8→9). The drawn-arm seed (v1) removes this flip.
  - Several jumps remain:
    - The elbow swivels 140–144° in one frame (support f5→f6, working f27→f28). That frame's elbow bend also drops 102°→32°→7° (`elbowMin`). This is the swivel search's full-range scan taking another hollow.
    - The working forearm turns about 47° a frame in the clip's own windup (f3→f5). The hand target itself turns that fast. This is not the solver.
    - Recovery frames 27–31: twist 55° → −14° → 89° → 89° → −59°. These are the frames blended into the rest hold.
  - 1p does not change in any variant (36/56, the same maxima). Its forearm is read off the joints (hinge = upper × forearm). The swivel is searched afresh each frame (`first-person/arms.ts` `swivelForWrist`), with no twist range.
- **Conclusion.** The forearm seed handles only one of four sources of jumps, and in the decision's trials it costs holds. To pass, a guard at a physiological rate would also need:
  1. a swivel search that does not take a far hollow in one frame (3p live and 1p);
  2. a windup target turned no faster than the arm (the clip's or the stroke's ease);
  3. a recovery-to-rest blend on one twist branch.
  
  The counts show that the hold tests (melee-grip, two-hand-seat, clear-of-body) currently pass partly *because* the arm takes the end or hollow nearest the asked turn each sample. A continuous arm
  must trade some of those holds unless the asked path is made continuous first (§12.17: the lay is per sample). Owner decision: either the asked path is laid arm-aware first (2, 3), or the
  count rule allows the trade.

## 13. The path projected on the arm (owner's decision 2026-12-17, "Projetar o caminho")

Owner's ruling: the blow keeps landing where it is aimed, and the tool's path is rebuilt with the arm in it (§12.18, items 1–3). #797 is not reverted and its drawing is not switched off.

### 13.1 Cause, measured on the base (PR #922, 09db3911d)

`box-fx.ts` draws a family blow by `strike-blow.ts`'s table (`strikeBlow.place` sets the tool) and, while `strikeBlow.active`, switches off `seat`, `clearOfHead`, `keepInReach` and `askTheArm`. The arms then reach for grips on a tool whose path was laid sample by sample (§12.17: neighbouring held samples 93–118° of tool turn apart, on opposite ends of the forearm's twist) and slerped between samples (`strike-stroke` `betweenInto`). No continuous arm joins those holds, so the drawn palm leaves the handle by 2–5 cm and the tool turns 20–107° in the fist. Seven suites of game-weapons-three, one vitest at a time:

| variant | aim-strike | melee-grip | hands-first | side-handle | clear-of-body | tool-grip | two-hand-seat | total |
|---|---|---|---|---|---|---|---|---|
| base | 18 | 66 | 23 | 2 | 13 | 1 | 11 | 134 |
| `seat` on in the blow (3p) | 61 | 52 | 16 | 2 | 12 | 1 | 11 | 155 |
| no table (`strikeBlow.begin` not called, pre-#797 drawing) | 124 | 0 | 0 | 0 | 16 | 0 | 0 | 140 |
| table only from strike to impact | 18 | 57 | 18 | 4 | 15 | 1 | 11 | 124 |

The two middle rows are the whole conflict. With the arm's corrections the tool is in the hand and misses the aim by 7–11 cm (past reach) and 44–51 cm (two-hand hammer and hatchet on a surface): the drawn arm at the impact is not the arm the table was decided on. Without them the tool is on the aim and out of the hand. Both have one cause: **two sources for one pose**. The table owns the tool, the arm owns the hand, and nothing makes them the same object.

### 13.2 Principle

The arm is the only thing that moves. A blow is a sequence of arm states, and the tool is never placed on its own:

- **State.** The working arm's chain state `S` (`HAND_STRIKE_TRACK_STATE`: the wrist in the chest's frame, the elbow's swivel, the forearm's twist unwrapped, the wrist's two swings), with `ArmChainSpec` from `strikeArmSpecOf` (game-characters), inside `ARM_JOINT_LIMITS` and `ARM_REACH`, at most `STRIKE_JOINT_RATE` per joint.
- **Tool.** `tool(t) = chest(t) · FK(S(t)) · G`. `FK` is `armForward`. `G` is the contract's grip (§19, `HoldSpec`), the tool's pose in the palm, fixed for the whole blow. The palm cannot leave the handle and the tool cannot turn in the fist, because nothing writes the tool except through `G`.
- **Aim.** The aim gives the impact point `P` and the impact time (`impactOnStep`). Only the impact sample is solved against `P`. Every other sample is solved against the clip's authored motion, and the arm wins wherever the two disagree (the residual is reported, never hidden: `armStep`'s `residual`).

### 13.3 How the path is resolved (once per blow, in `strike-blow` `decide`)

1. **Impact state, by IK on the chain.** `holdAtImpact`'s search keeps its two variables (the tool's roll about the family's sweep, the wrist's cock within ±`cock`/2) and its score (the edge's lead over the sweep, `CHORD_LEAD`). What changes is the hold test. Today it asks the body's trial (`trialReach`). From now on it solves the chain for `H = T · G⁻¹` (`T` the tool with its striking point on `P`) with `armStep(dt = Infinity)` and accepts the candidate whose `|FK(S) · G · strikePoint − P|` is ≤ `ON_AIM / 2` (25 mm) and whose hand turn residual is ≤ 1°. The decision's reach and the drawn reach become one model (#797's 8–11 cm "past reach" at the impact was the shells' reach against the chain's).
2. **Out of reach: the body first, then the nearest point.** When no candidate holds at `P`, the shoulder is carried by the trunk the body trial gives at `at` (step and commit: the existing `strike-decision-step` halvings), and step 1 is asked again. When the full step still leaves `P` out, `P` slides back along the aim line by bisection (5 mm) to the farthest point the chain holds. That point is on the aim line, so `aim-strike`'s "aimed past its reach" (on the line, before the eye, at the arm's reach) holds by construction.
3. **Key states.** Rest (the carry's hold, `restOnBody` grip pose), windup end and strike start (the clip's authored tool motion at those phases, carried by the trial chest), impact (step 1), follow-through (the impact state carried by the family's follow turn), and recovery back to rest. Each key except the impact is a target, not a constraint.
4. **March, both ways.** `armTrack` marches from rest toward each key at the clip's sample times with `armStep` (rate-bounded, so no flip of twist or swivel: §12.18's guard is held by construction). The impact is pinned. The windup is marched backward from the impact to the rest and forward from the rest, and the two are blended by share, so the arm arrives at the impact state on time. The recovery is marched forward from the impact. A windup key the arm cannot reach in time is given up (its residual reported), never the impact.
5. **Clearance.** `BodyClearance` (§12.11 R7) is a constraint on each marched state: a state whose FK'd tool parts go into a sphere or capsule is carried out along the shape's outward normal (`awayFromBody`) as a moved wrist target and stepped again. The tool is never moved after the arm.
6. **Support hand.** In two hands the support grip is read off the FK'd tool (σ along the haft, `supportShift`). Where it falls out of the support arm's shell, the working state at that sample is pulled toward the support shoulder (today's `keepInReach`, done on the wrist target in the chest's frame), and the sample is stepped again. This is the only coupling between the two arms.
7. **First person.** The same march, on the 1p rig's shoulders and bones (the view's arms). The 1p arms play the track instead of `swivelForWrist`'s fresh scan, or the 1p fist leaves the haft (§12.4, §12.18).

### 13.4 How it is drawn

- `strikeBlow.place(time)` blends the two states about `time` with `armBlend` (the joints, never the hand's turn), carries them by the live chest, and writes the hand group as `FK · G`.
- The body's arm (3p `arm-reach`, 1p `first-person/arms`) plays `HandStrike.track` at `track.time` instead of reaching. The contract for this is already there (`HandStrikeTrack`, `HAND_STRIKE_TRACK_VERSION`).
- `seat`, `keepInReach`, `askTheArm` and `clearOfHead` stay switched on in the blow. On a track that the drawn arm plays, they find nothing to correct (seat turn 0, both hands in reach, tool clear). They become guards, not corrections. If any of them moves the tool in a blow, that is a bug in the march and is reported (`blows_corrected` counter), not hidden.

### 13.5 What each guard checks and why they pass together

| guard | what it checks | why the projected path passes it |
|---|---|---|
| melee-grip | palm ≤ 2 cm off the handle; tool ≤ 12° loose in the fist; hand in view | the tool is `FK · G`, and the drawn arm is the same `FK` |
| melee-hands-first | 1p fist and support fist on the haft | 1p arms play the same track (13.3.7); support from 13.3.6 |
| side-handle-baton | fist on the side handle at the impact | `G` is the side handle's grip |
| two-hand-seat | the room seats the working hand by < 12° | seat has nothing to turn (13.4) |
| tool-grip-body, strike-clear-of-body | no tool vertex in the trunk, legs or head | clearance is a constraint of the march (13.3.5) |
| aim-strike | the striking point on the aim line (≤ 5 cm), at the surface or at the arm's reach | the impact state is solved for `P` on the chain the arm draws (13.3.1–2), and the impact time is a sample (`impactOnStep`) |
| edge-forward | the edge leads the head's chord | `holdAtImpact`'s score is kept, and the strike is marched, not slerped |

They passed separately and failed together because of the two sources in 13.1. With the arm as the only source, every guard reads the same pose.

### 13.6 Order of work (each step starts with its failing test)

1. **One arm model.** The 3p drawn arm plays `HandStrike.track` (`strike-arm-playback` ceiling 72 → 0). The guard is `strike-arm-playback`. #797's three tries at this (eb5a90583, bc29a9cb7, 29f90ed84) were reverted because aim-strike fell. That fall is expected while step 2 is missing (the table is still decided on the body trial), so steps 1 and 2 land together.
2. **The impact solved on the chain** (13.3.1–2). New test: for every family × hand × camera × aim (high, level, low, surface, past reach), `|FK(S_imp) · G · strikePoint − P| ≤ 25 mm`, or `P` on the aim line at the chain's reach.
3. **March with the pinned impact** (13.3.3–4), then clearance (13.3.5) and support (13.3.6).
4. **1p plays the track** (13.3.7).
5. **Switch the corrections back on in the blow** (13.4) with the `blows_corrected` counter at 0 as the guard.

### 13.7 Status (2026-12-17)

Design only. No code changed in this round, so the base counts of 13.1 stand. What blocks steps 1 and 2 from landing one at a time is measured in 13.1 and in #797: the arm drawn on the track misses the aim until the impact is decided on the same chain.

### 13.8 First implementation round (2026-12-17, WIP): the chain is shorter than the shells

Built in one WIP commit, in §13.6's order: the new guard `strike-on-arm.test.ts` (striking point of drawn hand · G within 25 mm of the aim; fails 47/60 on the base), the 3p/1p arms
playing the track (d014ff72b reapplied), `holdAtImpact` held on the chain (`heldOnChain`: `armStep` dt = Infinity, wrist gap ≤ 10 mm), the march pinned at the impact
(`armPinAt`, with `arm-pin.test.ts`), the tool drawn from the track (`drawnByArm`) and `seat`, `keepInReach`, `askTheArm`, `clearOfHead` switched back on in the blow.

| variant | strike-on-arm | aim-strike | melee-grip | hands-first | side-handle | clear-of-body | tool-grip | two-hand-seat | 7 suites |
|---|---|---|---|---|---|---|---|---|---|
| base (96c930510) | 47 | 18 | 66 | 23 | 2 | 13 | 1 | 11 | 134 |
| WIP | 57 | 120 | 55 | 16 | 1 | 23 | 7 | 13 | 235 |

Measured (3p, right hand, machete chop aimed level, a throwaway probe):
- One hand: the tool stays rigid in the drawn hand through the blow (0 mm, 0°), and at the impact sample the pinned arm's wrist is 10 mm from the asked one. The rigid part works.
- **The cause of aim-strike 18 → 120: the decision's reach is the shells', the chain's is shorter.** The impact's wrist on the eye's line asks 0.67–0.79 m from the shell's joint;
  the chain reaches `upper + fore` = 0.554 m (plus the palm). Every hold on the eye's line leaves a 117–236 mm wrist gap, so the first pass finds none and the second (along the
  line from the pivot, R3) lands off the eye's line: 485 mm off it, 242 mm at a surface. The shells reach farther by the shoulder blade (`ARM_REACH.protraction` 0.11 m) and the
  trunk's turn toward the far hand (`turnChest`), which the chain's fixed shoulder does not have.
- Two hands (baseball bat): the working hand's grip on the tool drifts 170 mm (0° turn) as the track's share ramps in (frames 1–8), constant after. Not traced yet.

Next (design, not a limit): one reach model. Either the chain carries the shoulder blade (the shoulder slid toward the wrist by up to `protraction`, in the march and in the
playback, as the reverted 5ad3d2499 did), or the shells' `far` becomes the chain's. Then trace the two-hand drift.

### 13.9 One arm for the decision, the march and the drawing (2026-12-24)

The next step of 13.8, taken: the chain carries the shoulder blade (`ArmChainSpec.protraction`), in the decision, the march and both cameras' playback. What else was wrong, by the
failures it caused (17 blow suites, 388 failures on the base cf03408ba, 72 after):

- **The elbow's zero.** The chain counted the swivel from a reference of its own, 4–16° off the drawn arm's: the rest pose was not the drawn one and the ranges were others. It is
  the body's pole square to the line, as the drawn reach counts it. `HandStrikeTrack.reference` no longer sets it.
- **Entry and exit.** The three bones slerped each on its own took the hand 3–6° and up to 6 cm off the tool. Only the elbow blends, round the shoulder-to-wrist line, as far as
  the wrist's range lets it (`roundInWrist`); the hand is the track's on every frame.
- **The crossing between marches.** The march from the rest and the one back from the impact each hold the table, on two branches of the arm. Blended over the whole windup the tool
  went 160° off the table, through the head. `crossOver` crosses in the few samples the joints' rate needs, where one march lets go of the table and the other takes it.
- **What the crossing still takes through the body** is carried out of it (`clearTrack`, `armPushAt`), one way per run of samples; the support hand's reach counts in the way taken.
- **The prepared decision.** The body's clearance was measured through the world's matrices the first time it was asked, so its last bits changed with the moment, and a prepared blow
  was not the same bytes as one decided at the click. It is measured down the nodes' own matrices.

What it left (the support palm off the haft, the hand out of the 1p view, the baton by the eye, the pickaxe in the head) is 13.10.

### 13.10 The windup and the recovery on one branch of the arm (2026-12-24)

13.9 kept the tool out of the head by carrying the wrist off the table (`clearTrack`), and the other palm was left up to 43 cm off the haft. Both hold together now. Causes, in the order found:

- **The haft's line.** The support hand was modelled on the line from the grip to the striking part. An axe's haft is 34° off it, and the two palms face each other across the wood. The
  support is at `grip + aside − σ·haft` (`HandPathSlide`), and `holdOfProp` slides it along the haft, on its own side of it.
- **The branch.** The table turns the tool between the rest and the strike, and the arm that follows changes branch on the way. The windup and the recovery follow it no more: they are
  the arm's joints swept from the one end to the other (`sweepOver`), by the cheapest way round that keeps the tool out of the body, the haft in the other hand and the hand in view.
  `crossOver` and `clearTrack` are gone. The strike and the follow-through are the march back from the impact, untouched.
- **The tool's shape.** The tool was one rod from the grip to the striking part, so an axe's head entered the player's own unseen. It is the haft on its own middle and, where the far end is a
  head, two rods across it.
- **The elbow's fold.** The haft was asked only not to be past the support arm, never too near its shoulder (an axe aimed low: 13 cm from it, the palm 4.4 cm off).
- **The first person's arm** was asked 11 cm less than it reaches (its shoulder is the body's, slid by the shoulder blade), and its support hand, turned back by the wrist, swung off the
  haft: it spins on a round shaft now and is reached again, as the body's.
- **The view.** The trunk turns under an eye that follows it by 35 %: nothing kept the hand in view. The body's trial says where the eye is then (`ReachTrial.eye`), and the march
  carries the palm into the view, back to the other hand's reach, except at the impact.
  The view is read at 33 moments: between 17 of them the corner of a trunk turning 110° was cut, and the search fell in another way with every hundredth of the margin.
- **The prepared decision's inputs.** The camera's lens and the tried eye are read by it now, so they are in its key. And the recovery's way, found with the blow already drawn, held the whole move to the
  arm's rate again, the windup being drawn too: each side of the impact is held on its own.

The search is a generator: each piece runs in the prepared decision's budget. A blow begun before it is done looks for the windup at once and for the recovery while it is drawn.

Left: in the first person the tool passes close to the eye for a frame or two (the baton aimed high at
frame 8, the bat's barrel at frame 33): the hand is in view and the tool out of the head, nothing asks yet how much of the view the tool may cover.

### 13.11 The aim is the eye's at the impact (2026-12-25)

Owner's decision, 2026-12-25: the blow stays and follows the aim, per region of the body. Its parking (d19d3e451 and 586c91a6e, merged with #1022) is undone.

- **A pinned eye hid where the blow went.** A view a script asks for (`room.look`, and the view every test area opens on, until the player walks) stayed where it was through a blow, while the
  trunk turned up to 110° under it: no pose of the arm kept a bat in the other hand and the hand in the view (least miss of a random search: 25 mm aimed high, 49 mm on the 1.60 m body). In the first
  person it now goes with the body's eyes through the blow (`RoomAvatar.striking`) and comes back after it.
- **The blow was aimed from the eye of the click.** The room strikes from the eye at the impact, which the blow has moved: walking freely, the tool was drawn 22 to 27 cm beside what it hit. `readAim` takes
  the line from the body's eye tried at the impact: looking the same way in the first person, turned onto the crosshair's point in the third (its camera hangs from the player).
- **The tried eye was 4 cm high looking down.** The clip's head was set over the head already bent to look down, and took the bend with it (`trialOnPose`).
- **The windup folds the elbow no more.** The sweep asks for no more than 125° of it, and for the tool's own end, not its striking part, out of the head. The elbow went to 135-150° on most one-hand tools.

Left, measured on the suites:

- `strike-pose-through-blow`: 32 of 36 pairs over a measure, the most is 20 (32 before the arm's track too). About 26 fail by the blade alone, 24 to 38° off the plane of its arc: at the hammer's chop at
  the face no hold of the real arm leads with the edge by more than 0.19 (0.5 asked), the forearm at the end of its twist. It is the stroke's design (spec 026), not a search.
- The katana's hand is 6 mm out of the view in one frame of the first person; the police baton's jab goes at the aim by a cosine of 0.492 and 0.496 (0.5 asked); the left nail bat turns a joint 0.1 to 0.3°
  past the arm's rate between two samples in some runs and not in others. All three came with the line of the impact's eye.

### 13.12 The stroke redesigned: the trunk faces its target, the arm sweeps through it (2026-12-25)

Owner's decision, 2026-12-25: the stroke is redesigned before the merge. Two causes, the first one under the second.

- **The trunk turned past its target.** The body's commit (`strike-commit.ts`, §2.6) is what the clip leaves out, and it was laid over the clip's turn whole. It rose from the blow's start, so it gave the
  clip's windup back; it added all of the hips' and the chest's range whatever the blow; carried on past the impact it doubled, the hips at 90° where their range is 45°. The bat's chest, off its target:

  | | strike starts | impact | follow-through ends |
  |---|---|---|---|
  | the clip alone | -43° | 17° | 54° |
  | drawn before | 3° | 79° | 179° |
  | drawn now | -43° | 17° | 54° |

  With the target beside and behind the shoulder there was no arm to find: both hands went round behind the back, and what the arm's ranges left had the blade across its arc. Now the turn rises
  through the strike alone, neither joint passes its range, and each attack says how much of the turn it takes (`BodyCommit.turnShare`): 1 for a stab, whose shoulder it brings ahead; 0.3 for one arm's arc and
  the baton's jab; 0 for two hands on a haft, whose pivot is between the shoulders and gets no nearer by turning.
- **The stroke was a path of the hand in the chest's frame**, while the trunk carries the head on another. The strike and the follow-through are now one sweep of the arm's own joints through the aimed
  point (`strokeOver`), inside their ranges by construction, searched for the hold and the way whose blade lies in the plane its head really goes in, the edge first, the trunk's motion in it. The
  tool and the forearm keep out of the trunk, the haft in the other hand, the hand in the view: these cost the most.
- **A level swing bent the trunk down.** The lean was all the commit's at whatever height the blow was aimed. It is now by how far under the shoulder the aim is (`commitTo`).
- **The last centimetres of the reach leave the arm one hold**, the elbow locked. In the open air a blow lands 7.5 to 15 cm short of them (`STROKE_ROOM`); on a surface, where it is.

Measured: `strike-pose-through-blow` 10 pairs over a measure (32 before; its ceiling is 10 now, 20 before). The bat at the impact has its wrists 21 cm over the shoulders (54 before), the trunk 8° off upright.
New guards, both red on the code before: `level-swing.test.ts` (hands' height, lean, the chest's turn, no hand behind the back, both hands) and two cases of `strike-commit.test.ts`. The three first-person
cases of §13.11 are met.

Cost of a blow decided at the click (its aim just moved, nothing prepared), the whole decision in one frame. A blow whose aim is held is prepared in the frames before it, as it was. The redesign took the
click over what it was (§13.12.1); the search now does the same with less, and `blow-click-cost.test.ts` holds it there. Six starts refined to the end cost twice that for one pair less.

Left: the police baton's jab in the third person is made with the hand over the head (§13.12.1); the stabbing knives' tips pass 12 to 13 cm from the head on the way back (15 asked); the iron pipe's is 15 cm from it at its rest; the police baton lies 20 to 26° off its arc (15 asked): it folds back along
the forearm, and few holds of the arm put its end on the point.

#### 13.12.1 The click's cost (2026-12-26): the same blow, the work that could not change it left out

Counted, not timed (the machine was never under a load of 4): the cosines, sines and arctangents worked out in the click's frame, in thousands, the most of four aims, before the redesign, with it, and now.

| | hammer | bat | katana | knife |
|---|---|---|---|---|
| third person | 359 / 1029 / 353 | 740 / 1271 / 462 | 918 / 1043 / 423 | 390 / 1787 / 544 |
| first person | 978 / 1441 / 518 | 1616 / 2527 / 1065 | 1343 / 1501 / 533 | 722 / 1779 / 564 |

Where it went, and what each does now. Everything left out is either known already or cannot win, so the blow chosen is the same: 432 clicks (18 tools, both hands, both views, six aims), the tool's and the
body's matrices the same bits over the 60 frames after each.

- `strokeCost` worked out all nine moments of a stroke for a step in one joint of one side of the impact, and added up the body's clearance before what costs less to ask. The kept stroke's moments stand
  (`strokes`), the cheap terms are asked first from the impact out, and a stroke is let go as soon as it costs what the best one does. A round of steps that has asked each joint since the last one taken is over.
- `ontoPoint` went through its 16 tries for holds that have no wrist for the point. How far the head can be from the shoulder is the elbow's bend's alone (`pointPast`): those are left at the first try.
- `armStep` laid the shoulder-to-wrist line again for each of the elbows it tried (up to 115), and laid the hand whole for elbows already too dear (`arm-chain.ts`; `arm-step-cases.test.ts`).
- Each hold the decision asked placed every node of the drawn tool four or five times, 2 to 17 thousand times a click; now some 50.
- Each moment of the trunk tried reached both arms for a pose of the chest alone: it is asked with no hand (`bodyAsk`). An impact asked twice at one distance is asked once (`impacts`).

The prepared blow was worked out again for good after a first one: a scripted first-person view came back from the blow by a share each frame and never got there (10⁻¹¹ m off after a second), and the
decision reads the view to the bit. It was made again every second frame, and the attack found it ready only when the frame before had run it. The view now arrives (`BACK_WITHIN`, `eye-placement.ts`;
`scripted-view-back.test.ts`).

Not on a worker (§14): the decision asks the body's poses, and its result is drawn in the click's own frame; a worker's comes a fixed number of frames later, another blow than the prepared one draws.

The police baton's jab is not this search's: aimed level from the eye, it lands at the eye's height, 60 cm over a shoulder the body's lean has taken 12 cm down, and every hold the short end has on that point has
the wrist 43 to 55 cm over the shoulder. What would lower the hand is where the blow lands or how far the jab leans, both the decision's.

### 13.13 Both arms whole (2026-12-26)

The anatomy review measured both bones of both arms, frame by frame and past the blow's end, where the guards measured the tool and the working hand. Three causes:

- **The stroke's search did not know the arm it moved.** Its cost had the tool, the forearm in the trunk and the hand; not the upper arm, the head for either bone, nor how far behind the body the shoulder goes. Aimed high,
  the net of holds at the impact started from the decision's wrist, over the head, and every hold of it had the arm through the face. The net starts before the chest now (`STROKE_BEFORE`), and `bonesInside`
  and `behindCost` (60°, `ARM_JOINT_LIMITS.shoulderExtension`) are in the cost.
- **The support arm was nobody's.** It was solved each frame to the haft, its elbow wherever that frame's search left it: through the trunk, and from one side of the head to the other between two frames. It is
  marched after the working arm on the same samples, from the impact outward, at the same rate and out of the same body (`supportMarched`, `HandStrikeTrack.support`). The fist is put on the haft exactly at each
  frame drawn, and the wrist gives no more than its range.
- **The view's rest is not a hold the body's arm has.** In the first person the shoulders, the elbows and the tool went from one to the other in the frame the blow began or ended. They take 0.16 s (`easeInView`,
  `easeStrike`), over before the strike.

| | before | now |
|---|---|---|
| third person, a bone in the head | 16.8 cm (working), 16.5 cm (support) | 1.8 cm (sickle, left hand, aimed high), 0 (support) |
| the support arm in the trunk | 17.2 cm | 8.8 cm, the katana's own rest |
| the upper arm behind the body | 69.5° | 52° |
| the support upper arm, in one frame | 171° | 30° |
| the support hand, in one frame | 172° | 83° (the crowbar, left hand, aimed high), 36° the next |
| the working hand, in one frame | 37° | **73°, worse**: the police baton's flip-out swing (level, low); 54° the stabbing knives |
| first person, the hand as the blow ends, in one frame | 66.5° | 39° (one-handed knives), 28° (two hands) |

In the first person a bone in the head costs a quarter of what it does in the third (`BONE_UNSEEN`): neither head nor trunk is drawn, and at full cost a shorter body's hand was pushed out of the view.

Guards: `blow-drawn-arms.test.ts` and both arms in `strike-clear-of-body.test.ts`: 61 cases red on the code before.

Left: the crowbar's support hand and the baton's working hand above (the baton turns faster since a blunt head has to come at its target from behind, `STROKE_BEHIND`); the police baton's jab still has the hand over the head (§13.12.1); the free hand of a one-handed stab moves its elbow 32 cm in a frame in the first person (frame 8, not
the blow's track); the support arm's 8 to 9 cm in the trunk's box is the rest's. The search is sensitive: a hundredth on `STROKE_GAIN` moves which hold wins, so a new tool or aim is measured, not assumed.
