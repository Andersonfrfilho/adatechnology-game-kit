/**
 * What an object of a module does beyond what every host does with any piece (open its doors, take it, push it, sit on it): a TV turned on and its channel
 * changed, a tap opened, a washing machine run, a bin given what the hand holds. The module owns the state and the rules (`TestableItem.controls`); the host
 * lists the controls in its menu, runs the one the player picks, lends its hand and its parts, and advances the object every frame.
 */
type Vec3Tuple = readonly [number, number, number]

/** What an item works as for an object's uses (`ItemDef.tools` of game-items): a `plunger` pumps a clogged trap, `cookware` (a pot, a pan, a kettle) goes on a burner. */
export const ITEM_TOOLS = ['plunger', 'cookware'] as const
export type ItemTool = (typeof ITEM_TOOLS)[number]

/** What the player's hand holds, as an object of the world can take it. */
export interface ControlledHand {
  /** The catalogue id of the item. */
  readonly itemId: string
  readonly name: string
  readonly kg: number
  /** Width, height and depth, metres. */
  readonly size: Vec3Tuple
  /** The liquid it holds now, when it is a container with something in it (`water`, `milk`...); `closed`: shut (a capped bottle), it pours nothing until opened. */
  readonly liquid?: { readonly kind: string; readonly litres: number; readonly closed?: boolean }
  /** What the item works as (its catalogue `tools`): an object's use that needs a tool asks for it here, never by the item's id. */
  readonly tools?: readonly ItemTool[]
}

/** What an object's controls ask of the host. */
export interface ItemControlsHost {
  /** What the hand holds now; null when it is empty. */
  hand(): ControlledHand | null
  /** The hand lets go of what it holds inside the object, at `point` (object-local, metres): a thing of the world again, lying there. False when it could not. */
  placeHand(point: Vec3Tuple): boolean
  /** Pours up to `litres` of the hand's liquid into the object; returns the litres that left the hand. */
  pourHand(litres: number): number
  /** Works one of the object's moving parts the host moves itself (a tap handle, a rocker, a lid): `open` true to its open or on end. False when there is no such part. */
  setPart(part: string, open: boolean): boolean
  /** How open that part is now, 0 closed (or off) to 1 open (or on). */
  partOpening(part: string): number
  /** Takes out of the world every loose thing and every drawn content inside the object-local box from `from` to `to` (a bin emptied); returns how many. */
  emptyInside(from: Vec3Tuple, to: Vec3Tuple): number
  /** Tells the player something the object did on its own time (a wash finished). */
  say(text: string): void
  /**
   * The first item of one of the catalogue `ids` the player can use now: the one in the hand first, then the nearest within reach of the player (a cup on the
   * counter, the soap on the basin). Null when there is none. A host without items to lend leaves it out (the uses that need one are then unavailable).
   */
  itemAt?(ids: readonly string[]): ReachedItem | null
  /**
   * The vessel the player can drink from now: an item whose container is open, takes liquid and holds no things (a glass, a mug, a coffee cup; not a mug with a
   * toothbrush in it), the one in the hand first, then the nearest clean one within reach. Known by what the item is, never by its name.
   */
  vesselAt?(): ReachedItem | null
  /**
   * The body steps toward the object-local point `at` for `dt` seconds (up to the sink, to reach under its tap) and turns the eye to it; answers true once it stands
   * there or the object stops it. A host whose player does not walk leaves it out (the use then reaches from where the body is).
   */
  approach?(at: Vec3Tuple, dt: number): boolean
  /** Both hands are free: nothing held, no weapon or tool in them (what drinking from the cupped hands needs). */
  handsFree?(): boolean
  /** The items of one of the catalogue `ids` lying inside the object-local box from `from` to `to` (the dishes in a sink's basin). */
  itemsInside?(ids: readonly string[], from: Vec3Tuple, to: Vec3Tuple): readonly ReachedItem[]
  /** Takes one dose (`dose` in the item's own unit, its usual dose when left out) out of a consumable item (detergent, soap, toothpaste). */
  takeDose?(objectId: string, dose?: number): ItemDose
  /**
   * The player's body plays the hand use `clip` (a hand use of the host's catalogue: `wash_dishes`, `fill_cup`, `drink`), with the item `objectId` in the hand when given;
   * `at` (object-local) is where the use reaches to: the hands bring the glass, the dish or themselves under the stream there (the use's `reach` keys).
   */
  playUse?(clip: string, objectId?: string, at?: Vec3Tuple): boolean
  /** The hand takes the item `objectId` (a cup from the counter); false when it cannot. */
  holdItem?(objectId: string): boolean
  /** The item `objectId` goes down, still, at the object-local `point` (a washed plate on the drainboard, the cup back where it was). */
  placeItem?(objectId: string, point: Vec3Tuple): boolean
  /** How dirty the item `objectId` is now, 0 clean to 1 caked (what is left of food on a plate); the host keeps and draws it. */
  setDirt?(objectId: string, dirt: number): void
  /** Pours up to `litres` of `liquid` into the item `objectId` (a cup under the tap); returns the litres it took. */
  fillItem?(objectId: string, liquid: string, litres: number): number
  /** The player drinks up to `litres` out of the item `objectId`; returns the litres drunk. */
  drinkItem?(objectId: string, litres: number): number
  /**
   * The player drinks up to `litres` of `liquid` caught in the cupped hands from a running fixture's stream; the hands are wet and what they do not hold runs off
   * through the fingers. Returns the litres drunk.
   */
  drinkFromHands?(liquid: string, litres: number): number
  /** Scrubs `amount` (0..1 of a full layer) of foam onto `target` (an item's `objectId`, or a part of the body, `BodyWashTarget`: `hands`, `hair`, `mouth`, `body`); returns the foam on it now, 0..1. */
  lather?(target: string, amount: number): number
  /** Runs `flowLps` litres per second of water over `target` for `dt` seconds; returns the foam left on it, 0..1. */
  rinse?(target: string, flowLps: number, dt: number): number
  /**
   * The body that uses the object (the player's): its sex decides how it uses a toilet, and it takes the pose of a use that has one (`ItemControlResult.body`). The
   * object runs the use's time and tells the body; the host only moves and draws it. A host without a body leaves it out: the uses that need one are then refused,
   * with the reason, never answered as done. This and the four below are optional for a host whose objects have no such use; an object that needs them refuses
   * its uses without them.
   */
  body?(): ControlledBody | null
  /** Shows `litres` of liquid in the object's basin (`BasinSpec.id` of game-interactables): the host's liquid there rises or falls to it. */
  setBasin?(basin: string, litres: number): void
  /** Liquid that went over the object's rim at `point` (object-local, metres), gathered by the object over a short while: the host spills it there as its own liquid (a puddle). */
  spill?(point: Vec3Tuple, litres: number, liquid: string): void
  /** The loose things of the world lying inside the object-local box from `from` to `to` (an object dropped in a toilet bowl), with their size. */
  looseInside?(from: Vec3Tuple, to: Vec3Tuple): readonly LooseThing[]
  /**
   * The loose thing `id` goes down the object's drain toward `point` (object-local): `progress` runs from 0 where it lay to 1, once a step while it goes (the object
   * runs the time). At 1 it leaves the world; the host draws the way down.
   */
  swallow?(id: string, point: Vec3Tuple, progress: number): void
}

/** An item the host lends an object's use (`ItemControlsHost.itemAt`). */
export interface ReachedItem {
  /** The host's id of the item in the world. */
  readonly objectId: string
  /** Its catalogue id. */
  readonly itemId: string
  /** Localized. */
  readonly name: string
  /** In the player's hand, within the player's reach, or inside a box of the object. */
  readonly where: 'hand' | 'reach' | 'inside'
  /** Where it lies now, object-local metres (the place a cup goes back to). */
  readonly at?: Vec3Tuple
  /** 0 clean to 1 caked. */
  readonly dirt?: number
  /** Share of a consumable still in it, 0 (spent) to 1 (full). */
  readonly remaining?: number
  /** The liquid it holds now and how much it takes full, litres. */
  readonly liquid?: { readonly kind?: string; readonly litres: number; readonly capacity: number }
}

/** What one dose taken out of a consumable did (`ItemControlsHost.takeDose`): how much came out, whether it was less than asked, and whether it is spent now. */
export interface ItemDose {
  readonly taken: number
  readonly short: boolean
  readonly empty: boolean
}

/**
 * What the body does to work a control (CLAUDE.md §18: every action has a body animation): the hand reaches the point and `press`es a button, `turn`s a knob or a tap's
 * handle, `flip`s a rocker or a lever, `strike`s a match at a burner, `pour`s what it holds over a bowl, `put_in` lets what it holds go inside a container, `tip`s a
 * container over to empty it, `stow`s the thing aimed at into the bag on the body, holds a paper up to the eyes to `read` it, or closes on a pull, a latch or a curtain's edge and
 * `pull`s it toward the body (a drawer, a cabinet's door, a gate, a curtain drawn), bends down and `pick_up`s a thing off the ground (an arrow lying there), or braces the
 * other hand on what holds a thing stuck in it and `pull_out`s it (an arrow in a target): the two last ones carry what they took to where it is kept (`HostGesture.carryTo`).
 */
export type BodyGesture = 'press' | 'turn' | 'flip' | 'strike' | 'pour' | 'put_in' | 'tip' | 'stow' | 'read' | 'pull' | 'pick_up' | 'pull_out'

/** Why a body cannot take a use's pose (`ControlledBody.blocked`): the object has no such seat, the object is not there, the body is busy with another. */
export type ControlBodyBlock = 'no_seat' | 'object_gone' | 'busy'

/**
 * The body that uses an object (`ItemControlsHost.body`). The object decides and times what the body does for a use (`ControlBodyAction`): it asks `blocked` before
 * it answers the use is available, `begin` when it runs, `step` once a step with the time, and `end` when the seconds are over; the host moves and draws the body.
 */
export interface ControlledBody {
  readonly sex: 'male' | 'female'
  /** Why the body cannot take `action` now, or null when it can. */
  blocked(action: ControlBodyAction): ControlBodyBlock | null
  /** The body takes the action's pose: seated on its seat, or on its feet at its spot facing the object with the walk held. False when it could not. */
  begin(action: ControlBodyAction): boolean
  /** While it lasts: `time` seconds since it began and `progress` 0 to 1 of its length, for the host to draw the pose. False when the body has left it (got up, walked off). */
  step(time: number, progress: number): boolean
  /** Its seconds are over (or the object left the world): up from the seat at its exit, or the walk let go. */
  end(): void
}

/** Seconds of one push and pull of a plunger: the strokes the object counts (the clog it breaks) and the ones the body draws are the same. */
export const PLUNGE_STROKE_SECONDS = 0.8

/** A loose thing of the world inside an object (`ItemControlsHost.looseInside`). */
export interface LooseThing {
  readonly id: string
  /** Width, height and depth, metres. */
  readonly size: Vec3Tuple
  readonly kg: number
}

/**
 * What the body does while a control runs (`ItemControlResult.body`), for the host to animate: `relieve_stand` stands at `at` facing `faces` (a man peeing in a
 * toilet), `relieve_sit` sits on the object's seat `seat` (peeing or pooing seated), `plunge` stands at `at` working a plunger in the bowl at `faces`.
 */
export interface ControlBodyAction {
  readonly pose: 'relieve_stand' | 'relieve_sit' | 'plunge'
  readonly seconds: number
  /** Object-local point under the feet (standing poses). */
  readonly at?: Vec3Tuple
  /** Object-local point the body faces. */
  readonly faces?: Vec3Tuple
  /** The object's seat the body sits on (`relieve_sit`). */
  readonly seat?: string
}

/**
 * How a knob, a valve or a lever turns when a `turn` gesture works it: about `axis` (a unit vector) by `angle` radians, the right-hand rule; closing is the opening angle negated.
 * The hand round it turns the same way (an `ItemControl`'s axis is object-local, a `HostGesture`'s world space).
 */
export interface KnobTurn {
  readonly axis: Vec3Tuple
  readonly angle: number
}

/** One control of an object as the host lists it. */
export interface ItemControl {
  readonly id: string
  /** What the body does to work it; with `at`, the host's body plays it and runs the control when the hand gets there. Absent: the host runs it at once. */
  readonly gesture?: BodyGesture
  /** Where the hand goes, object-local metres (the button, the knob, the inside of the bin). */
  readonly at?: Vec3Tuple
  /** How the knob turns as this control works it, object-local axis (`KnobTurn`): the hand turns with it. */
  readonly turn?: KnobTurn
  /** Localized, the verb first (`Ligar a TV`, `Trocar de canal`). */
  readonly label: string
  /** False when it cannot be used now: the host still lists it, greyed, with `reason`. */
  readonly available: boolean
  /** Localized, why it cannot be used now. */
  readonly reason?: string
}

/** What running a control did, in words for the player. */
export interface ItemControlResult {
  readonly ok: boolean
  readonly text: string
  /** What the body does for it, which the host animates (CLAUDE.md §18). */
  readonly body?: ControlBodyAction
}

/** The controls of one object in the world (`TestableItem.controls`). */
export interface ItemControls {
  /** The controls the object offers now, in the order the menu shows them. */
  list(host: ItemControlsHost): readonly ItemControl[]
  run(id: string, host: ItemControlsHost): ItemControlResult
  /** Advances the object's own time (a program running, a fire burning, a flush) by `dt` seconds. */
  update(dt: number, host: ItemControlsHost): void
  /** Lets go of what the controls drew or kept; called when the object leaves the world. */
  dispose(): void
}
