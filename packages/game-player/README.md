# @adatechnology/game-player

The player's body for games, pure and seeded: vitals from an attribute sheet, stamina, wounds and bleeding, the bandage, being grabbed and breaking
free (six pushes or the knife), knock-downs, vaulting a low wall, footstep noise, panic, the shove and the melee blow against any crowd, and an
optional individual infection. No three.js, no audio, no game content: it emits events (`noise`, `sound`, `message`...) and the game plays and shows them.

It is a literal port of the team game's player (`jogo.js` G 68427-68640: `player`, `playerUpdate`, `frontZombies`, `shove`, `knife`, with `FICHA`,
`DERIV`, `INFEC` and `FERIDA`). Every number is in `src/data/defaults.json` with its source line, and the golden `game-player.json` (18 scripted runs of
the game code in `node:vm`, recorded by `tools/characters-catalog`) is replayed frame by frame by the tests.

- **The normal world comes first.** The infection is off by default: wounds bleed, a bite hurts, nothing turns. `infection: true` turns on the game
  rule (scratch 6%, laceration 22%, bite 100%; fever at 30 s, delirium at 70 s, death at 120 s, the body turns 8 s later).
- **The sheet** (`attributes`): strength, vigor, agility, perception, intellect, presence (5 each by default). The derived values (`maxHealth`,
  `maxStamina`, `runSpeed`, `walkSpeed`, `footstepNoise`, `composure`) are linear formulas given as data (`derived`).
- **The world** is a set of callbacks (`cellKind`, `solidAt`, `blocked`, `inWater`, `busy`, `canVault`, `afterMove`); the default is an open dry field.
- **The crowd** is the `PlayerCrowd` interface (read by index, written by `hold`, `stun`, `chase`, `damage`); `game-crowd` implements it, and any game
  with its own agents writes a small adapter.
- **Every draw is in the game's order** on the stream you pass (`random`), so a game that shares one stream keeps its sequence.

## Install

```sh
pnpm add @adatechnology/game-player
```

Browser without a bundler (the global is `GamePlayer`):

```html
<script src="https://unpkg.com/@adatechnology/game-player/dist/index.global.js"></script>
```

## Usage

```ts
import { createPlayer, playerTextOf } from '@adatechnology/game-player'

const player = createPlayer({ seed: 7, attributes: { agility: 7 }, world: { solidAt: grid.solidAt, cellKind: grid.cellKind, inWater, crowd } })
player.on('noise', ({ x, z, radius }) => crowd.emitNoise(x, z, radius))
player.on('sound', (request) => audio.play(request)) // { sound: 'step' | 'flesh', volume, position }
player.on('message', ({ id, seconds }) => hud.show(playerTextOf(id, locale), seconds))
player.on('died', ({ cause }) => endScreen(cause))

// every frame: held keys as booleans, the keys pressed this frame under `pressed`
player.update(dt, { forward: 1, right: 0, run: shift, aim, yaw: camera.yaw, bandage: keyB, pressed: { crouch, push, knife, vault, throw: t } })
player.state.health // also stamina, bleeding, wounds, grabbedBy, panic...
player.spreadFactor() // panic x fever x moving, for the weapon's spread

player.hurt(12) // a hit: draws the wound kind
player.grab(agentIndex) // 3 s to break free
player.knock(1.5)
```

## Hunger and thirst, and what items do to the body

Port of the team game's needs (G 57255-57344, `needs` in `data/defaults.json`): `hunger` and `thirst` on the body's state, 0 fed and quenched up to 100,
start at 20 and rise on the game clock (1 game hour is 50 s; hunger 2.5/h, 4/h running, thirst 4/h, times 1.1 − 0.02 × vigor). Past 90 either one costs
0.2 health a second, and a body that dies of it dies of `hunger_thirst`. `createPlayer({ needs: false })` keeps them still; an object patches the rules.

`player.use(effect)` applies an item's effect as the catalogue resolved it (`ModuleItemUse.effect`, from `goodsItemUse` of game-items-goods): food and
drink take their own `satiety` and `hydration` off hunger and thirst (salted food makes you thirsty), `heal` gives back `params.amount` health up to the
most, `stop_bleeding` stops the bleeding, `clean_wound` cleans the last wound, `calm` takes the panic away; it answers how much each moved. The pure parts
are `advanceNeeds`, `nourish` and `applyItemEffect`; `createBodyVitals()` is the same body for a host without `createPlayer` (the test room uses it).

```ts
const result = player.use({ id: 'consume_nutrition', satiety: 25, hydration: -5 }) // canned beans: { hunger: -25, thirst: +5, ... }
player.use(goodsItemUse(painkillers)!.effect!) // +15 health
```

## Vitals in a fist fight

`createFightVitals({ attributes?, rules? })` is a body's health, stamina and stun in a fist fight, for any body that fights (the player's and a person of the game alike; the mannequin
area's bout and the player against a person use it). It reuses the player's body: the most health and stamina come from the sheet (`deriveVitals`: 100 and 90 at every attribute 5), a
punch costs the player's light melee swing (`meleeCostLight`, 5), a kick the heavy one (`meleeCostHeavy`, 12), and the stamina comes back at the player's `regenStill` out of the fight
and a quarter of its `regenMoving` in it. `take({ zone, force, blocked })` lands a blow on the face (`head`), the stomach, the ribs or a thigh: health by the zone times `force` (0 to 1, a share
of the strongest blow; the order of the punches' force is measured, Walilko et al. 2005: hook 4405 N, cross 3427 N, uppercut 2445 N), a block takes 85 % of it off, a blow to the head adds
stun (1.6 times as much within 2.5 s of the last one: blows in a row), and the stun at 1 or the health at 0 lays the body out (`knockedOut`, `cause`). Under 30 % of its stamina the body
tires: `speed()` slows its blows (down to 65 %), `guard()` lowers its block chance (down to 40 %), and `spend(effort)` refuses what it cannot pay. `wake()` brings it back after a
knockout. Every number is in `FIGHT_VITALS_DEFAULTS` (chosen where no source gives it, said so in `src/fight-vitals.ts`); `fightBlowOf` is the pure blow.

```ts
const vitals = createFightVitals()
if (vitals.spend('punch')) throwJab()
const result = vitals.take({ zone: 'head', force: 0.78, blocked: false }) // { damage: 10.9, stamina: 1.6, stun: 0.23, knockout: null }
vitals.step(dt, true) // every frame of the fight
```

`createStrikeChain(rules?)` is the input of a fighter's blows, the one rule for every body that chains them (the test room's clicks, the mannequin's fighting layer): a press while a
blow plays is kept and thrown when that blow opens its `window` (the share of its way back, counted from the end, in which the next may start; 1 by default: from its contact, so the
next punch leaves as the first lands); one press is kept (`keep`), the rest are let go; `step(now, length, reset)` gives the combo step of the blow thrown now, going on while the
blow before is less than `reset` seconds back on its guard. `opensAtOf(impact, end, rules?)` is the same window for a caller that counts its own clock.

```ts
const chain = createStrikeChain()
if (chain.press(now) === 'now') throwNext(now) // 'kept': thrown later; 'dropped': let go
if (chain.due(now)) throwNext(now) // every frame
// throwNext: const step = chain.step(now, combo.steps.length, combo.reset); ...; chain.thrown(now, secondsToImpact, endSeconds - impactSeconds)
```

## HUD and death screen (`./hud`)

`@adatechnology/game-player/hud` is the body's screen, in DOM and with no three.js, laid over the game's view: the health, stamina, hunger and thirst bars with the
bleeding, the infection stage and the wounds under them (bottom left), the weapon in the hand and its rounds (bottom right, only when the hand holds
one), a name at the top left, the body's `message` events at the top centre and the crosshair in the first person. Nothing in it takes the mouse.
The death screen opens once the body has been dead `delaySeconds` (1.5 s: the death camera settles first), frees the pointer lock and shows the
cause, the time survived and two buttons: restart the scene (also Enter or R) and back to the start. Each hook fires once until the body lives
again. The words are `pt-BR` (default) and `en`. A host with its own screen (the test room) mounts the body's box alone: `createVitalsPanel(locale)`,
its `element` inside an element of class `gp-hud`. Hunger and thirst grow amber past half and red once they cost health.

```ts
import { createDeathScreen, createPlayerHud, playerHudViewOf } from '@adatechnology/game-player/hud'

const hud = createPlayerHud({ container, locale: 'pt-BR', title: 'Level 1' })
const death = createDeathScreen({ container, onRestart: rebuildFromSeed, onBackToStart: () => player.load(startSave) })
player.on('message', ({ id, seconds }) => hud.message(playerTextOf(id), seconds))

// every frame
hud.update(playerHudViewOf(player))
hud.setView(camera.isFirstPerson() ? 'first' : 'third')
hud.setWeapon(gun ? { name: gun.name, ammo: `${gun.mag} / ${gun.reserve}` } : null)
death.update({ alive: player.state.alive, deathTime: player.state.deathTime, cause: player.state.cause, survivedSeconds })
```

## Test area

`createPlayerTestModule()` (`player_area`, only the generic contracts) makes the room's camera the player body and puts the vitals on the bench;
`examples/player-test-area` loads it into the shared test room (`PlayerArea.loadInto(room)`, `sala-jogador.html`), and `examples/interactables-test-area`
carries it too.

## Drawing between fixed steps

A body moved in fixed steps and drawn at the last step stutters on any display that is not the step's rate (0, 1 or 2 steps a frame). `createStepPose(start)` keeps the last two step poses: `record(position)` after each step, `blend(context.alpha)` when drawing the body and placing the camera; `reset(position)` after a respawn or a placed body (a step longer than `teleportDistance`, default 3 m, is a teleport and is not swept).

## Pushing furniture

`createFurniturePush(rules?)` is the logic of pushing a heavy thing on foot: `begin({ massKg, material })`, then `update(dt, { walk, isFree })` every frame answers the step and says the `phase` (`grip` while the hold timer fills, `push`, `strain`), the `progress` of the timer and the `block` (`too_heavy`, `obstacle`). The host answers `isFree` by sweeping the volume of the piece and draws the rest. `gripSecondsFor`, `pushSpeedFor` and `canPush` give the numbers; the force of the legs, the friction by material, the times and the speeds are all in `FurniturePushRules` (`FURNITURE_PUSH_DEFAULTS`).
The walk with the piece speeds up and brakes like a person's (`accel`: the force left over the friction, over the mass, at most `accel.max`; braking at `accel.brake`), and each step reports its `velocity`, its `acceleration` and, when it hits something and stops at once, the velocity it had (`stoppedFrom`). `slipsOnTop(acceleration, frictionFor(material))` says whether a thing resting on the piece slides on it: a cup on a table rides while the push speeds up and slides on when the table stops dead.

## Opening doors by hand

`createDoorUse(rules?)` is the logic of working a door, lid or drawer by hand: `begin({ opening, massKg, locked })` answers where the leaf goes (1 open, 0 closed; a second `begin` in the middle of a swing turns it round) or null for a locked leaf, which only rattles. `step(dt, isFree, hand?)` then goes through `reach` (the hand to the handle), `swing` (the leaf follows the hand, a little at a time so it stops at the first thing in its way, `block: 'obstacle'`) and `release`. The player does not follow the leaf: when `hand.reaches()` says the handle left the arm (`DOOR_ARM_REACH` from the shoulder), a leaf that goes away gets a shove (`push`, `hand.pull` false) and one that comes toward the body is let go (`release`), and the leaf finishes on its own to its goal. A heavier leaf swings slower (`swingSecondsFor`); every number is in `DoorUseRules` (`DOOR_USE_DEFAULTS`).

## Getting into a vehicle and driving it

`createVehicleBoarding(ports)` is the body getting into a vehicle and out of it: the hand to the door's handle, the door open, the body seated, the door
pulled shut, and only then `driving`; `leave()` runs it backwards (the door opened from the seat, the body up at the sill, the door shut from outside). A
locked door is only shaken (`refused`), a hand that cannot get to the handle grips nothing, an exit with nowhere to stand brings the door back shut, and a
vehicle without a door is sat on and got off. `takeSeat()` puts the body at the seat without the door. The host owns the door, the seat and the hand
(`VehicleBoardingPorts`).

`createDrivingHands()` is the driver's hands: both on the rim, going round with the wheel; the hand that goes down the rim lets go first and takes it again
ahead of its place, the other after it, never both off the wheel; `shift(hand)` sends the hand on the lever's side to the knob, moves the lever
(`leverThrow`) and brings it back; `work(hand, control, held?, place?)` sends a hand to a control (a stalk, the horn, the radio): `update` answers the
control the hand got to in that step, which is when it is worked, switches asked for meanwhile wait their turn (the hand stays at the same place to click
again) and a held control keeps the hand on it. Angles on the rim and shares of the way to the lever or the control: the host turns them into places in
its world.

## The hands and the weapon

`planHands({ hands, weapons: { R, L }, slots })` is the owner's rule (2026-11-24): an interaction of one hand (a small thing picked up, a door, a switch) takes the free hand, not the
weapon hand, and the weapon stays in its hand; one of both hands (a big thing carried, a push, a climb) first puts the weapon away in a slot the body wears that takes it (a holster at
the hip for a pistol, a sling on the back for a rifle) and, with none, drops it to the ground. A two-handed weapon (a rifle, a shotgun) leaves no hand free, so any interaction puts it
away or drops it. `drawBackOf(plan)` says what comes back to the hands when the interaction ends: what was put away, never what fell. `interactionHandsFor({ massKg, size })` says
whether a thing goes in one hand (up to 4 kg and 0.7 m, `HANDS_DEFAULTS`). The hands and slot of each weapon come from `weaponHandsOf` of `@adatechnology/game-weapons`.

A second one-handed weapon (a pistol in each hand, owner 2026-11-27) is not thrown away when the holster is taken: it is tucked in the belt (`BELT_SLOT`, `SLOT_FALLBACKS`:
hip, then belt) and comes back after. Only a body with no place for it at all drops it.

Whether the hands lift a thing at all is `liftCheckFor({ massKg, size }, { maxKg })` (`LIFT_DEFAULTS`): the strength is the most lifted held against the body, and a bulky thing is
held away from it, so the back takes its weight times the lever (the horizontal multiplier of the NIOSH lifting equation, `closeReach / H`, H the spine to the middle of the
thing held its thinnest side out). `too_heavy` is over the strength; `too_bulky` is too wide for the arms (`maxSpan`) or too heavy that far out. A 45 kg sofa is `too_bulky`
(pushed or dragged, not picked up); a 16 kg gas bottle goes up.

A bow held drawn tires the arm (`createDrawHold({ seed, strength })`, `DRAW_HOLD_DEFAULTS`, owner 2026-12-08): each `step(dt, heldN)` wears the arm's endurance down by the
force held (the bow's `bowDraw` through `bowHoldingN` of game-weapons) over the most the archer holds (`archerHoldN(strength)`). The aim is steady for the first
`steadyHoldSeconds` (about 3 s with a 40 lb recurve, three times that with a let-off compound bow), then the bore wanders (`swayPitch`, `swayYaw`; `turnPitch`, `turnYaw`
for a view that turns by it) with seeded smooth noise, up to `maxSwayRad` when the arm gives out; past that the string creeps forward (`draw`, down to `minDraw`) and the
arrow carries less (`bowShotOf(seconds, rule, draw)`). Let down, the arm rests in `recoverySeconds`. Nothing is allocated per step.

A long gun on its sling (owner, 2026-11-25) is not dropped: its slot is `sling` (`move: 'sling'`), it hangs on the body and stays there after the interaction until the player
brings it back; with no sling worn it goes to the next slot that takes it (`SLOT_FALLBACKS`: the back). Every move is seen: `planTakeSequence(plan)` lays the steps (each weapon
`stow`, `sling` or `drop`, the off hand first, then `reach`, `close`, `lift`; `HANDS_TIMING` in seconds), `planDrawSequence(moves)` the way back (`draw`), and
`createTakeTimeline(sequence).advance(dt)` says which steps began and ended in the host's frame and how far into the current one (eased). `gripOfItem(size, hand)` is how a hand closes on
a thing: its longest side through the fist along the thumb, its thinnest across the palm, its middle a palm's thickness plus half that side under the middle of the palm, the
fingers closed by its thickness; `itemPoseInHand(hand, grip)` and `handPoseOnItem(item, grip)` turn one into the other (the hand reaches the thing where it lies, and carries it in the
palm). The pose algebra they use is exported too (`composePose`, `poseHolding`, `blendPoses`, `quaternionOfBasis`).

## Walking by the physics controller (spec 008, T4.1)

`createPhysicsController(world, { position, collider })` (over `PhysicsWorld.createCharacter` of `@adatechnology/game-physics`) goes in `PlayerWorld.controller`
(`move`, `read`, `teleport`): the player's `x`, `y`, `z` are then the controller's feet, steps up to 18 cm, climbs 30 degrees, pushes a 30 kg crate and is pushed, and `blocked`
is not asked. Call `player.update(h, input)` in the loop's `beforeStep` (the `actors` phase) with the fixed step, not the frame's `dt`. Without a controller the grid walk is unchanged.

## Walker in the physics loop (spec 008, TS.9f)

`createWalker(services, { position, collider, shadow?, ... })` (`services` is `PhysicsServices`, or anything with `loop` and `world`) makes the player's body a character of the world and walks it in the
loop's `actors` phase: `setIntent(vx, vz)` when the key changes (kept until changed), `jump()` (3.99 m/s under 9.81: 0.81 m, only with the feet on something), `setStance('standing' | 'crouched' | 'prone')`
(1.80 / 1.20 / 0.60 m for a 1.80 m person; false and the stance stays when the new capsule would penetrate), `push(impulse)`. The feet of the last two fixed steps are kept: `drawn(alpha, out)` is the point
between them at the scheduler's `alpha` (not `loop.frame.alpha`, which `stepFixed` zeroes). `park()` takes the body out of the world (seat, aircraft, vehicle); `unpark(candidates)` puts it back at the first
candidate (the door, the far side, the roof) where the capsule overlaps nothing solid, false and still parked when none fits. `dispose()` leaves the loop and the world. No allocation per frame.

