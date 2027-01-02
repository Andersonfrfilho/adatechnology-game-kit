import type { CylinderContract, MountKind } from '@adatechnology/game-weapons'
import type * as THREE_NS from 'three'

import type { CylinderWay } from './cylinder-turn'
import type { PortSide } from './eject-port'
import type { Coat } from './finishes'

/** How the gallery builders describe a weapon: the short keys of `data/models.json` (the page's own option names), all optional. */
export interface ModelOptions {
  /** Total length and barrel length in mm, and the calibre text, as the weapons table gives them. */
  L?: number
  B?: number
  cal?: string
  /** Pistol style (`taurus`, `g2c`, `beretta`, `pt100`, `cz`, `fiveseven`), slide height, grip length. */
  st?: string
  h?: number
  gl?: number
  /** The exposed hammer of a pistol whose style is drawn without one. */
  hammer?: 'spur' | 'ring'
  /** A handgun drawn from its photo instead of by style: a pistol of `traces/index.ts`, `686`, `29` or `82` (`revolver.ts`). */
  design?: string
  /** Metal and furniture finish. */
  steel?: number
  /** Polished steel, as a chrome-finished pistol. */
  chrome?: number
  sel?: number
  stain?: number
  /** The factory finish of a handgun (`finishes.ts`), over the metal its options name. */
  coat?: Coat
  wood?: number
  olive?: number
  tan?: number
  /** Selector or safety mark, cyclic rate (rpm), rounds in a burst, how unreliable (`rel`). */
  burst?: number
  rel?: number
  /** Rifle layout. */
  stock?: string
  stockLen?: number
  /** A gun that comes with more than one stock (`stock: 'r870'`): the one it is born with. */
  cabo?: StockStyle['grip']
  finish?: StockStyle['finish']
  /** How much of the rear of the receiver is rounded down to the wrist of the stock, metres. */
  tail?: number
  /** The trigger guard in one piece, a round loop or an angular one, instead of two bars. */
  guard?: 'round' | 'angular'
  /** The front blade stands upright instead of leaning ahead. */
  uprightPost?: number
  hg?: string
  hgFrac?: number
  hR?: number
  wR?: number
  br?: number
  grip?: string
  gripAt?: number
  mag?: string
  magLen?: number
  magAt?: number
  magMat?: string
  curve?: number
  fore?: number
  tubeLen?: number
  scope?: number
  brake?: number
  ejectBack?: number
  /** Which way the ejection port throws the case when it is not the right side (`down`: under the receiver, `up`). */
  eject?: PortSide
  round?: number
  ar?: number
  ak?: number
  g3?: number
  /** The Heckler & Koch G36 family: its polymer receiver, skeletal stock (`stock: 'g36'`), handguard, and on top the carry handle with optics (`carry`) or the long rail. */
  g36?: number
  /** Which of the MP5 family `smg-mp5.ts` draws: the A3 (default), the suppressed SD3 or the short K. */
  mp5?: 'a3' | 'sd' | 'k'
  /** The SVD Dragunov's chunky slotted wooden handguard (with `stock: 'svd'`, its thumbhole stock). */
  svd?: number
  /** The Kalashnikov's stamped receiver (dust cover, rear sight block, selector lever) and, with `mag: 'curved'`, its smooth banana magazine. */
  kalashnikov?: number
  charge?: number
  rail?: number
  jacket?: number
  gas?: number
  noFH?: number
  carry?: number
  bipod?: number
  bolt?: number
  lever?: number
  tube?: number
  pump?: number
  /** A cross-bolt safety at the rear of the trigger guard. */
  crossSafety?: number
  /** A safety that slides on top of the rounded rear of the receiver (`tail`). */
  topSafety?: number
  /** The tab that frees the forend of a cocked pump gun, on the left before the trigger guard or right behind it. */
  release?: 'front' | 'rear'
  /** The loading port under a pump's receiver is open. */
  loadPort?: number
  /** A pump's forend: its length and how far ahead of the receiver its middle is, metres (absent: `PUMP`). */
  forend?: { readonly length: number; readonly ahead: number }
  heat?: number
  /** Chambers of the revolver cylinder (default 6): the capacity of the weapon. */
  chambers?: number
  /** The Colt Python: ventilated rib, full underlug, walnut grip (see `revolver-python.ts`). */
  python?: number
  bayo?: number
  rod?: number
  bands?: number
  /** The body a bullpup is drawn with when it is not the Steyr AUG (`famas`, `tavor`, `sa80`). */
  look?: string
  /** The Winchester 1887 lever-action shotgun (its own receiver, lever loop and stock). */
  m1887?: number
  /** Launcher type: `rpg`, `m72`, `at4`, `carl`, `flame`, `flameDIY`. */
  lt?: string
  /** A revolver's cylinder as its contract says: the way it turns, its latch and its ejector. */
  cylinder?: CylinderContract
  /** A pack the body wears (the tanks of a flamethrower) is built apart from the gun (`ModelParts.worn`) instead of as part of it. */
  separateWorn?: boolean
  /** The bow drawn: `compound`, `recurve` or `crossbow`. */
  bow?: string
}

/**
 * Numbers the builders write down while they draw, in the space of `inner` (metres along the barrel, before `fitLength` stretches it): where the accessories go.
 * Written by the rifle and the M134 builders; the others get theirs measured from the model (`deriveFrames`).
 */
export interface ModelFrames {
  length: number
  barrelY: number
  barrelRadius: number
  receiverStart: number
  receiverEnd: number
  receiverHeight: number
  receiverWidth: number
  handguardEnd: number
  /** Where along the gun its support hand takes it, where that is not the middle of the handguard: as far ahead of the grip as an arm reaches, clear of the belt. */
  handguardHold?: number
  /** The underside of the handguard where the support hand holds it, when it is lower than the height of the receiver tells (the machine guns'). */
  handguardUnder?: number
  magazineX: number
  gripX: number
  /** The top rail is drawn (an optic sits on it without an adapter). */
  hasRail: boolean
  /** The measures of the stock on the gun, on a gun whose stock can be swapped (`ModelParts.stockSwap`). */
  stockHold?: StockHold
  /** Where the gun joins what is under the barrel (x, y), when the model has a place for it that the rule does not derive from the handguard. */
  underbarrel?: readonly [number, number]
}

/** A stock of a gun that comes with more than one: the shape of its grip (`sporter`: one piece with the stock) and its finish. */
export interface StockStyle {
  readonly grip: 'pistol' | 'sporter'
  readonly finish: 'walnut' | 'hardwood' | 'synthetic'
}

/** Where the body takes a stock, in the model's units (x, y on the gun's middle plane): the hand's pivot and the tilt of its y axis, the palm, the top of the wrist for the thumb, the comb and the butt plate. */
export interface StockHold {
  readonly grip: StockStyle['grip']
  readonly pivot: readonly [number, number]
  readonly tilt: number
  readonly palm: readonly [number, number]
  readonly thumbTop: readonly [number, number]
  readonly comb: readonly [number, number]
  readonly butt: { readonly x: number; readonly top: number; readonly bottom: number }
}

/** What a builder that can take another stock declares: the one it drew, its meshes and how to draw another. */
export interface SwappableStock {
  readonly factory: StockStyle
  readonly meshes: readonly THREE_NS.Object3D[]
  draw(parent: THREE_NS.Object3D, style: StockStyle): { grip: THREE_NS.Object3D; hold: StockHold; swivel: [number, number, number] }
  /** Gives the forend the finish; the returned call puts back what it had. */
  refinish(finish: StockStyle['finish']): () => void
}

/** The vertical handle and the shells of a forend that has them. Both ride on the pump, in metres. */
export interface ForendGrip {
  /** The top of the handle, on its axis: the axis goes down its local -y, its front is +x. */
  readonly pivot: THREE_NS.Object3D
  readonly length: number
  /** Where the bottom of the forend ends at the front, from the pivot: what hangs under the gun goes below it. */
  readonly tip: { readonly ahead: number; readonly up: number }
  /** Cross sections of the handle, `down` from the pivot along the axis: its back and front faces (x from the axis) and its half width (z). The meshes carry them as `userData.solids`. */
  readonly sections: readonly { readonly down: number; readonly back: number; readonly front: number; readonly halfWidth: number }[]
  /** Each shell in its sleeve, rear to front: its origin is the rim (brass up, axis down its local +x), hidden on its own with `visible`. */
  readonly shells: readonly THREE_NS.Object3D[]
}

/** The moving mechanism of a model, which picks its fire, reload and clear motion. */
export type ModelFamily = 'pistol' | 'revolver' | 'rifle' | 'semiint' | 'semi12' | 'p90' | 'belt' | 'pump' | 'lever' | 'bolt' | 'boltmag' | 'break' | 'rocket' | 'flame' | 'cylinder' | 'bow'

/** The named parts a model exposes to the animation: pivots and marks inside the model, never copies. */
export type SelectorPosition = 'safe' | 'semi' | 'burst' | 'auto'

export interface ModelParts {
  family: ModelFamily
  /** Where the right hand takes a gun that names it (a rotary gun's rear spade grip, a horizontal handle along z): the top of the handle. */
  /**
   * The two spade grips at the rear of a gun worked from a mount (the Browning M2's), in the space of the model's own group: each hand closes round its handle from the outside, the
   * thumbs on the trigger between them. Points, not nodes: the gallery's model is kept node for node.
   */
  spadeGrips?: { readonly right: readonly [number, number, number]; readonly left: readonly [number, number, number] }
  holdRight?: THREE_NS.Object3D
  /** Where the supporting hand takes a gun that names it (the carry handle on top): the top of the handle, the palm on it. */
  holdLeft?: THREE_NS.Object3D
  /** A bow's or a slingshot's grip (the riser and its rubber, the handle): what the bow hand closes round, so it is no solid the hand keeps out of. */
  bowGrip?: readonly THREE_NS.Object3D[]
  /** The draw hand hooks the string (a bow's Mediterranean draw, `HAND_HOOK` of game-contracts) instead of taking `holdRight`; a slingshot's pouch is pinched there instead. */
  drawHook?: boolean
  /** How the body carries it: `hip`, too heavy for the shoulder (a hand-held rotary gun), low at the right hip, level ahead; `mounted`, a gun on its own tripod: the gunner stands behind it with both hands on the grips, waist high ahead of the body. */
  carry?: 'hip' | 'mounted'
  /** Recoil strength of the model (the page's `kick`). */
  kick?: number
  /** How far the slide or bolt travels back, in metres. */
  stroke?: number
  slide?: THREE_NS.Object3D
  /** A pistol's barrel, fixed to the frame inside the slide. */
  barrel?: THREE_NS.Object3D
  /** The rear of a pistol's chamber on the bore's line, where the base of its round stands with the slide home. */
  chamber?: THREE_NS.Object3D
  /** The top of the chamber seen in the closed ejection port: gone while the slide is back. */
  hood?: THREE_NS.Object3D
  bolt?: THREE_NS.Object3D
  boltHandle?: THREE_NS.Object3D
  boltHandleRest?: number
  /** A cocking handle that stays still in the shot: pulled `travel` metres back (-x), then turned `turn` radians about +x up into its rear notch. */
  boltHandlePull?: { readonly travel: number; readonly turn: number }
  /** What holds the bolt back on an empty magazine, a pivot of its own on the left (`bolt-catch`): turned about x with its paddle pressed in (+z), the bolt goes home. */
  boltCatch?: THREE_NS.Object3D
  /** The cover of the ejection port, a pivot on its rod, shut at rest (`port-cover`): the bolt throws it open and it stays so. `portCoverOpen` is its turn about x then. */
  portCover?: THREE_NS.Object3D
  portCoverOpen?: number
  mag?: THREE_NS.Object3D | null
  /** What frees a box magazine, its own pivot (`mag-release`). */
  magRelease?: THREE_NS.Object3D
  /** A second release, a button on the right of the well: pushed 2 mm in (-z). A paddle `magRelease` beside it turns +0.35 rad about z (pushed ahead). */
  magReleaseButton?: THREE_NS.Object3D
  /** How far a magazine drops, and `1` for one that goes up. */
  magDrop?: number
  magDir?: number
  trigger?: THREE_NS.Object3D
  hammer?: THREE_NS.Object3D
  /** How far back the hammer lies when cocked, radians, on a gun where it is not as far as on most. */
  hammerBack?: number
  lever?: THREE_NS.Object3D
  pump?: THREE_NS.Object3D
  belt?: THREE_NS.Object3D
  cover?: THREE_NS.Object3D
  crane?: THREE_NS.Object3D
  /** How far the crane turns to bring the cylinder out beside the frame, radians (to the left). */
  craneOpen?: number
  cylinder?: THREE_NS.Object3D
  /** What pushes the cases out of a revolver's cylinder: the rod, the star and the cases, sliding back along the cylinder by `ejectorStroke`, metres. */
  ejector?: THREE_NS.Object3D
  ejectorStroke?: number
  /** The way a revolver's cylinder turns; its chambers are numbered against it. */
  cylinderWay?: CylinderWay
  /** The brass of each chamber's round on the ejector, hidden while it is inside the cylinder. */
  cases?: THREE_NS.Object3D[]
  /** By chamber, the head of a fired case, with the firing pin's mark. */
  struck?: THREE_NS.Object3D[]
  /** Chambers the last reload left with no case, counted as the fired ones are. */
  emptyChambers?: number
  /** The latch that frees the crane. */
  latch?: THREE_NS.Object3D
  /** The way the latch goes to free it: ahead (1) or back (-1). */
  latchWay?: 1 | -1
  /** The vertical grip under the barrel where the support hand takes a long gun that has one (the MGL). */
  foreGrip?: THREE_NS.Object3D
  chambers?: THREE_NS.Object3D[]
  /** A revolver's cartridge heads, one per chamber in the order the chambers fire: shown while the chamber holds a round. */
  rounds?: THREE_NS.Object3D[]
  barrels?: THREE_NS.Object3D
  breech?: THREE_NS.Object3D[]
  /** The pivot of the pistol grip (its y runs along the grip, tilted as the grip is): the right hand holds here. Models without a drawn grip leave it out and the hand is placed from `frames`. */
  grip?: THREE_NS.Object3D
  /** The existing selector or safety mesh; the gallery draws it but does not move it. */
  safety?: THREE_NS.Object3D
  /** The red marks that say it fires: seen with the safety off, under the lever with it on. */
  fireMark?: THREE_NS.Object3D
  /** The lever or button that lowers the hammer (or the striker) without a shot, and the one that chooses single shots or bursts. */
  decocker?: THREE_NS.Object3D
  selector?: THREE_NS.Object3D
  /** A selector that stops at each of its positions: radians about +z from one to the next in the order of `selectorPositions`; it is drawn at semi. */
  selectorStep?: number
  /** The positions of that selector in their real order, from the contract of the gun (`selector.positions`); without them safe, semi, automatic. */
  selectorPositions?: readonly SelectorPosition[]
  /** The front and rear sight blocks that stand on the weapon's top: each rests on the surface of the part it is a child of (the slide's, the barrel's, the frame's). */
  sights?: THREE_NS.Object3D[]
  /** The rear sight's hole when it is an aperture (a peep, a pop-up ring): the eye looks through its middle onto the front sight (`sightLineOf`). */
  aperture?: THREE_NS.Object3D
  /** What stands round the line of the sights and the eye looks through besides the `aperture`: a rear drum, the ring round a front post. The line rests on the post's top, never on their crowns. */
  sightRings?: THREE_NS.Object3D[]
  /** The radius of the hole of the barrel, metres: what a muzzle piece leaves open. */
  bore?: number
  muzzle?: THREE_NS.Object3D
  eject?: THREE_NS.Object3D
  /** The side the ejection port faces (default `right`). */
  ejectSide?: PortSide
  loadPort?: THREE_NS.Object3D
  /** A shotgun's cartridge elevator, seen in the loading port: it turns about z at its rear. */
  lifter?: THREE_NS.Object3D
  topLoad?: THREE_NS.Object3D
  /** Parts that glow with barrel heat; each owns a clone of its material. */
  glow: THREE_NS.Mesh[]
  /** Launchers. */
  launcherType?: string
  disposable?: boolean
  rear?: THREE_NS.Object3D
  round?: THREE_NS.Object3D
  roundRest?: number
  makeRound?: () => THREE_NS.Object3D
  gauge?: THREE_NS.Object3D
  /** The barrel and what goes along it (the tube under it, the front sight, the heat shield), for a barrel swap to draw again at another length. */
  barrelRun?: SwappableBarrel
  /** The stocks and finishes this gun takes (a `stock` accessory draws one of them). */
  stockSwap?: SwappableStock
  /** A long gun's safety, where it lies to fire and safe in its parent; `top`: a button worked from above, how high its face is over its place (absent: it goes through the guard), metres. */
  safetyButton?: { readonly part: THREE_NS.Object3D; readonly fire: readonly [number, number, number]; readonly safe: readonly [number, number, number]; readonly top?: number }
  /** What frees the forend of a cocked pump gun: its height at rest, how far up it is pushed and how far its end is under its place, metres. */
  actionRelease?: { readonly part: THREE_NS.Object3D; readonly rest: number; readonly up: number; readonly under: number }
  /** A pump's factory forend, for an accessory that takes its place: its meshes, and where its rear end, the receiver's face and the barrel and tube axes are, in the model's units. */
  forend?: { readonly meshes: readonly THREE_NS.Object3D[]; readonly rear: number; readonly receiverEnd: number; readonly barrelY: number; readonly tube: { readonly y: number; readonly radius: number }; readonly swivelAhead: number; readonly clampAhead: number }
  /** Only while a forend with a handle and shells is on: what the supporting hand and the reload need of it. */
  forendGrip?: ForendGrip
  /** Places of its own for some accessories, where the general frames are not the real place (a pump gun's forend light and its tube clamp). */
  places?: Partial<Record<MountKind, ModelPlace>>
  /** Where the accessories go (see `ModelFrames`). */
  frames?: ModelFrames
  /** The meshes of the stock the builder drew, in the order it drew them: `rigStock` moves them into one pivot. */
  stockMeshes?: THREE_NS.Object3D[]
  /** The stock pivot `rigStock` made, and how it moves. */
  stock?: THREE_NS.Object3D
  stockMove?: StockMove
  /** The meshes of each part that ships on the weapon, by accessory id (`red_dot`, `bipod`, `muzzle_brake`): taking the accessory off hides them. */
  fittings?: Record<string, THREE_NS.Object3D[]>
  /** A bow: the string pivot (the nock rides on it, and the right hand holds it), the arrow on it and `draw(amount)`, which pulls the string back by `amount` (0 at rest, 1 fully drawn). */
  string?: THREE_NS.Object3D
  arrow?: THREE_NS.Object3D
  draw?: (amount: number) => void
  /** What pulls the string back: `aim` (the archer draws as the bow is aimed) or `loaded` (a crossbow is cocked while it holds a bolt). */
  drawn?: 'aim' | 'loaded'
  /** The pivot a launcher under the barrel sits in (made by `rigUnderbarrel`), and its muzzle mark once one is fitted. */
  ugl?: THREE_NS.Object3D
  uglMuzzle?: THREE_NS.Object3D
  /** What the body wears and the hand does not hold (the fuel tanks of a flamethrower); see `WornPack`. */
  worn?: WornPack
}

/**
 * A pack the body wears on its back, joined to the hand-held part by a hose. Built apart from the weapon (`buildWeaponModelById(id, { worn: 'separate' })`): the gun in the hands is the wand
 * alone and the viewmodel hangs the pack on the body's `back` slot, drawing the hose between the two ends. Without the option the gun is one piece, as the gallery draws it.
 */
export interface WornPack {
  /** The pack's own group (+x points away from the body when worn, +y up). */
  root: THREE_NS.Group
  /** Where the pack rests on the back, in `root`. */
  mount: THREE_NS.Object3D
  /** The end of the hose on the pack, in `root`. */
  port: THREE_NS.Object3D
  /** The end of the hose on the wand, in the model of the gun. */
  wandEnd: THREE_NS.Object3D
  /** The material of the hose. */
  hoseMaterial: THREE_NS.Material
}

/** How the stock moves when it collapses: a slide of `travel` metres along the weapon (in `inner` units), or a half turn about `axis` (`foldAxis` of the rule). */
export interface StockMove {
  kind: 'fold' | 'retract'
  axis: 'x' | 'y' | 'z'
  travel: number
}

export interface BuiltModel {
  /** The builder's root (the gallery's `inner`), before it is fitted to the real length. */
  group: THREE_NS.Group
  parts: ModelParts
}

/** A weapon model: `root` (the page's `wr`) holds `inner` (what the builder made, fitted to the real length); `parts` are pivots and marks inside `inner`. */
export interface WeaponModel {
  readonly id: string
  readonly root: THREE_NS.Group
  readonly inner: THREE_NS.Group
  readonly parts: ModelParts
}

/** What a builder drew that depends on how long the barrel is. */
export interface SwappableBarrel {
  /** The barrel's length as built, in the units of `inner` (the data's metres). */
  readonly length: number
  /** The pieces a swap hides. */
  readonly meshes: readonly THREE_NS.Object3D[]
  /** The same pieces into `parent`, with a barrel `length` long and its muzzle open; answers the front sight blocks it drew (`ModelParts.sights`). */
  draw(parent: THREE_NS.Group, length: number): readonly THREE_NS.Object3D[]
}

/** A place a builder declares for a mount, in the units of `inner`. */
export interface ModelPlace {
  readonly position: readonly [number, number, number]
  /** It hangs from the pump and goes back and forth with it. */
  readonly on?: 'pump'
  /** The other end of what stretches between two points (the sling's rear swivel). */
  readonly secondary?: readonly [number, number, number]
  /** A clamp round a tube of this radius, whose axis is at z = 0: `position` is then the rear end of the accessory, and a band is drawn round the tube. */
  readonly clamp?: { readonly radius: number }
}
