/**
 * What an object of a module does beyond what every host does with any piece (open its doors, take it, push it, sit on it): a TV turned on and its channel
 * changed, a tap opened, a washing machine run, a bin given what the hand holds. The module owns the state and the rules (`TestableItem.controls`); the host
 * lists the controls in its menu, runs the one the player picks, lends its hand and its parts, and advances the object every frame.
 */
type Vec3Tuple = readonly [number, number, number]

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
}

/** One control of an object as the host lists it. */
export interface ItemControl {
  readonly id: string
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
