import type { Vec3 } from './destruction'

/**
 * Where a hand should be, in world space. `position` is the middle of the palm; the orientation follows one convention for every hand: the hand-local +x runs from the wrist to the
 * knuckles (the way the fingers point when open), +y is the back of the hand and +z completes the frame (for a right hand the little finger side; the thumb is at -z). A left hand is the
 * mirror image of a right one, so the same numbers describe the same grip: its thumb is at +z.
 */
/**
 * The palm of the hand every body of the kit wears, metres: what a tool's grip is measured against (a module that seats a palm on a surface keeps its middle `halfThickness` off it)
 * and what the body draws (game-characters-three's hand). `fromWrist`: from the wrist joint to the middle of the palm, the `position` of a `HandPose`.
 */
export const HAND_PALM = { halfThickness: 0.017, fromWrist: 0.042 } as const

/**
 * The hollow of a hand closed on a bar, metres, in the frame of a `HandPose` (+x along the fingers, -y out of the palm): the middle of the circle the curled fingers draw (measured on
 * the body's own fingers closed to the grip of a held thing, `ITEM_GRIP.closed` of game-player). A bar held in the fist (a bucket's bail, a pan's handle, a glass's stem) lies along z
 * through this point, and a round thing wrapped by the fingers sits that far along them: never in the palm itself, where the forearm and the wrist cut through it.
 * `thumbSide`: how far the closed fist reaches from its middle along the thumb's way (z toward the thumb), the edge the thumb and the index finger make: a thing whose end must stand clear
 * of the hand (the rim of a cup at the lips) has to stick out past it.
 */
export const HAND_FIST = { along: 0.026, depth: 0.033, thumbSide: 0.046 } as const

/**
 * A bowstring in a Mediterranean draw (`HandTargets.fingers.hook`), in the frame of a `HandPose` of the right hand: the index, middle and ring fingers hooked, the near joint a little
 * bent and the far one turned down (`near`, `far`: radians toward the palm, the far one from the near bone's line), the thumb and the little finger closed out of the way. The
 * string lies in the corner of the hook, under the first bones and behind the bent far ones (`along` the fingers from the palm's middle, `depth` out of the palm, metres), so it pulls
 * on the inside of the far bones; the nock is between the index and the middle finger (`nockZ`, toward the thumb), the index above the arrow and the two others under it. Measured on
 * the body's own fingers (game-characters-three's hand: knuckles 3.6 cm from the palm's middle, first bones 3.4 to 3.8 cm, 1.05 cm thick, the fingers 1.8 cm apart).
 */
export const HAND_HOOK = { near: 0.3, far: 1.25, along: 0.056, depth: 0.02, nockZ: -0.018 } as const

export interface HandPose {
  position: Vec3
  /** Unit quaternion `[x, y, z, w]`, hand-local to world. */
  quaternion: [number, number, number, number]
}

/**
 * Where an arm delivers the middle of the palm in a blow (specs/golpe-na-mira-design.md §2.4 rev. 3): a grip is reachable iff its distance from `joint` is within `[near, far]`,
 * metres of the world, whatever the hand's turn. `joint` is the shoulder joint in the chest's frame (`HoldFrame.chest`, position and turn only), so the shell rides the trunk.
 */
export interface ArmShell {
  readonly joint: Vec3
  readonly near: number
  readonly far: number
  /** The most the wrist turns the hand across the forearm in a blow's swing, radians (its bend toward the thumb and toward the little finger together). Absent, a body that does not say. */
  readonly cock?: number
  /** The arm's bones and the body's right, for a module that marches the arm itself (`HandStrikeTrack`). Absent, a body that does not say: no track is marched for it. */
  readonly bones?: ArmBones
}

/** An arm's lengths (metres: shoulder to elbow, elbow to wrist, wrist to the middle of the palm) and the body's right (unit, chest-local: from the left shoulder to the right). */
export interface ArmBones {
  readonly upper: number
  readonly fore: number
  readonly palm: number
  readonly right: Vec3
}

/** A ball of the body (`BodyClearance`): its middle and radius, metres of the world. */
export interface ClearanceSphere {
  readonly centre: Vec3
  readonly radius: number
}

/** A rounded rod of the body (`BodyClearance`): the segment along its middle and its radius, metres of the world. */
export interface ClearanceCapsule {
  readonly from: Vec3
  readonly to: Vec3
  readonly radius: number
}

/**
 * What of the body a tool in its hands keeps out of through a blow: the head and the trunk, in the chest's frame (`HoldFrame.chest`, position and turn only), metres of the world
 * (specs/golpe-na-mira-design.md §2.4 rev. 3, R7): they ride the chest as the shoulders do.
 */
export interface BodyClearance {
  readonly spheres: readonly ClearanceSphere[]
  readonly capsules: readonly ClearanceCapsule[]
}

/** Where a body holds a tool (`ModuleHost.holdFrame`): the pocket of a shoulder turned to the aim, and how far that arm reaches. */
export interface HoldFrame extends HandPose {
  /** The length of that arm from the shoulder joint to the middle of the palm, stretched (metres of the world). Absent, a grown body's. */
  readonly reach?: number
  /** That shoulder's joint, world space: the pocket (`position`) is inside it, and `reach` is measured from here. Absent, the pocket stands in for it. */
  readonly joint?: Vec3
  /** That arm's lengths, for a tool worn on the forearm. Absent, a body that does not say. */
  readonly bones?: Omit<ArmBones, 'right'>
  /** How far a plate carrier and what is on it stand off the chest the arms go before, metres. Absent, there is none. */
  readonly bulk?: number
  /** The eye of that side, in the frame's space: a gun at the aim brings its sights to it. Absent, the sights go where a grown body's eye is. */
  readonly eye?: Vec3
  /**
   * How near and how far from `joint` this arm delivers the middle of the palm in a blow (`HandTargets.strike`), metres of the world: exactly where the body's reach stops the hand.
   * A tool decides where its blow lands inside it; `step`: the most the hips step in toward a blow, metres. Absent, a body that does not say.
   */
  readonly strike?: { readonly near: number; readonly far: number; readonly step?: number }
  /**
   * The chest the shoulders hang from, world space, as the body is now (specs/golpe-na-mira-design.md §2.6 rev. 3): a blow's hands travel on a path in this frame, so the trunk's
   * turn carries them and the arms' reach, fixed in it, bounds them. Absent, a body that does not say.
   */
  readonly chest?: HandPose
  /** Where this arm delivers the palm in a blow, about its shoulder in `chest`'s frame (`ArmShell`): in the first person, the body's and the view's arms' together. Absent, a body that does not say. */
  readonly shell?: ArmShell
  /**
   * Writes where the hand would be with that arm at `angles`, the rest of the body as it is now (the shoulder's flexion, abduction and turn, the elbow, the forearm, the wrist's flexion and
   * deviation, degrees): for a way the arm makes, which the tool goes along with. Absent, a body that does not say.
   */
  readonly handAt?: (angles: ArrayLike<number>, position: [number, number, number], quaternion: [number, number, number, number]) => void
  /** The head and the trunk a blow's tool keeps out of, in `chest`'s frame (`BodyClearance`). Absent, a body that does not say. */
  readonly clearance?: BodyClearance
}

/**
 * The hands are in a blow (a cut, a chop, a thrust), not holding a tool up to be seen: `weight` 0 to 1 through it. The arm is thrown out as far as it goes (no view bend on either
 * arm) and the body commits (`commitStep` metres of the hips stepping toward the blow at impact).
 */
export interface HandStrike {
  readonly weight: number
  readonly commitStep: number
  /** How much of each of the body's ranges the blow commits at its impact (shares, 0 to 1; `followTurn` the turn carried on past it): absent, the body commits nothing. */
  readonly commit?: StrikeCommitShares | null
  /**
   * For a trial only (`ModuleHost.trialReach`): the moment of the blow's clip to try, seconds from its start. The body is posed as the clip and the commit have it then, so a stroke
   * decided on trials at the strike, at the impact and just before it rides the body it will have. Absent, the impact (the commit at `weight`).
   */
  readonly at?: number
  /**
   * For a trial only: the blow's clip (an attack clip's id) when the body does not play it yet, as a blow decided before its clip starts asks it. The body is tried as `play` would
   * start that clip now (from its first frame, its weight coming in from the one the body's clip has now); a body already playing it is tried on its own run.
   */
  readonly clip?: string
  /** The hand that strikes with `clip`: `L` plays its mirror (a left-handed blow). Absent, the working hand (`HandTargets.working`). */
  readonly clipHand?: ToolHand
  /**
   * For a trial only: where each elbow's swivel search starts (radians round the line from the shoulder to the wrist, `ReachTrial.swivel`), as the sample before it along the blow's
   * path left it, so the samples of one blow are reached on one continuous elbow and not each from the arm's last drawn frame. Absent, a side starts where the arm last was.
   */
  readonly swivel?: Readonly<Partial<Record<ToolHand, number>>>
  /**
   * The working arm of the blow marched once through its table (`HandStrikeTrack`): whoever draws the arm plays these joints back, never solving the arm anew in a frame. Absent or
   * null (a trial, a blow with no table, a body with no `ArmShell.bones`), the arm reaches the targets as it reaches a held tool.
   */
  readonly track?: HandStrikeTrack | null
}

/** The layout of `HandStrikeTrack` its readers know: a reader of another version reaches the targets instead. */
export const HAND_STRIKE_TRACK_VERSION = 1
/** Numbers of one sample of `HandStrikeTrack.states` (the arm chain's state: the wrist, the elbow's swivel, the forearm's twist, the wrist's two swings). */
export const HAND_STRIKE_TRACK_STATE = 7

/** One arm of a `HandStrikeTrack`: the states of its chain at the track's samples, and what they are measured from. */
export interface HandStrikeArm {
  readonly hand: ToolHand
  readonly states: Float64Array
  /** The shoulder joint the arm was marched from (chest-local). */
  readonly shoulder: Vec3
  readonly bones: ArmBones
  /**
   * The direction (chest-local, unit) the arm's elbow swivel is measured from (`ArmChainSpec.reference`): the mean of the blow's shoulder-to-wrist lines, so no line of the blow
   * comes near its opposite, where the swivel's zero turns over.
   */
  readonly reference: Vec3
}

/**
 * A blow's working arm marched once, when its table is laid (golpe-antebraco, 2026-12-11): at `count` moments of the blow (`times`, seconds from its start, rising) the arm chain's
 * state (`states`, `HAND_STRIKE_TRACK_STATE` numbers a sample: the wrist in the chest's frame, the elbow's swivel, the forearm's twist unwrapped, the wrist's swing toward the back
 * of the hand and toward its little-finger side), each sample stepped from the one before within the arm's ranges and rate. A reader blends the joints at `time` between the two
 * samples about it and carries them by `chest` as it is then; the shoulder is `shoulder` and the arm `bones`, both of the march. Written in place by its module.
 */
export interface HandStrikeTrack extends HandStrikeArm {
  readonly version: typeof HAND_STRIKE_TRACK_VERSION
  /** A new march, a new id. */
  readonly id: number
  readonly count: number
  readonly times: Float64Array
  /**
   * The arm that supports the tool, marched on the same samples with its hand on the haft the working one swings: on one elbow all through the blow, out of the body as the working arm
   * is. Absent or null (a tool in one hand), that arm reaches its target.
   */
  readonly support?: HandStrikeArm | null
  /** Seconds into the blow now. */
  readonly time: number
  /** The chest the samples are carried by now (world). */
  readonly chest: HandPose
}

/** Shares of the body's own ranges a blow turns, bends and carries through (the hips' turn, the chest's turn, the trunk's lean, the turn past the impact): never metres. */
export interface StrikeCommitShares {
  readonly hipTurn: number
  readonly chestTurn: number
  readonly lean: number
  readonly followTurn: number
}

/**
 * What a tool in the hands asks of the hands that hold it (a weapon asks for a grip on its grip and handguard, a carried item for a hand under it). A side left out or null is not held:
 * the hand stays in its rest stance. Nothing here knows what the tool is.
 */
export interface HandTargets {
  R?: HandPose | null
  L?: HandPose | null
  /**
   * The hand on the tool's grip, the one that works it; the other one supports it (its elbow under the tool, the chest turned toward it when it is far). Absent, the right: a left-handed
   * hold (`ModuleHost.dominantHand` 'L') says 'L'.
   */
  working?: ToolHand
  /**
   * How far the body turns side-on to the aim, 0 square to it to 1 side-on (an archer at full draw): the supporting hand's shoulder (the bow arm's) toward the target and the feet across
   * the line, the head turned back to the target, the supporting arm let out straight. The body takes it from the next frame, so the shoulders a tool is placed from
   * (`ModuleHost.holdFrame`) are the turned ones. Absent, 0.
   */
  sideOn?: number
  /**
   * The shaft of a two-handed tool (a shovel, an axe, a sledgehammer) the support hand (the left one, the right one when `working` is 'L') may slide along, world space: a support grip
   * out of the arm's reach is taken at the nearest point of this segment the hand reaches, the hand still closed on the shaft, as one shortens the grip on a handle. Absent, the support
   * hand goes to its target or stops short of it. `hollow` is where the shaft runs in the closed fist (`HandPose` frame: `along` the fingers from the palm's middle, `depth` out of the
   * palm), the point a hand turned about the shaft turns about; absent, `HAND_FIST`'s (the bar it was measured on; a thicker haft sits deeper in the palm). `round`: the shaft turns
   * freely in the closed fist (a bat, a pipe), so the support hand takes on it all the roll its forearm cannot give; absent, a flat or oval grip (a katana's tsuka, an axe's haft)
   * that the fist cannot spin in, where the forearm's range still binds. `away`: the support hand is on its way from its grip on the shaft (`from`, the pose it holds there) to the pose
   * it is given (a magazine, a part it works), `weight` of the way (0..1); the target given is that mix from the grip as asked, and the way starts instead from the point of the shaft
   * the arm reaches, where the hand is (a hand moves from where it is, not from where its grip was authored). `heldUp`: a tool held up before the eye on its shaft (a gun's forend or
   * pump): the arms keep the view's bend (`ReachView.reachBend`), which two hands reaching out along a haft (a shovel, an axe) do not.
   */
  slideL?: {
    readonly from: Vec3
    readonly to: Vec3
    readonly hollow?: { readonly along: number; readonly depth: number }
    readonly round?: boolean
    readonly away?: { readonly weight: number; readonly from: HandPose } | null
    readonly heldUp?: boolean
  } | null
  /**
   * The hands rest as the body carries the tool (a two-handed tool at rest), and this is the support grip of that carry, world space. The chest turns its support shoulder toward it
   * when it is far, not toward the support target, and the elbows go round from their default side, not from where the path left them: the rest is a function of the grip and the
   * body. Turned toward the support grip of a tool seated in the working hand, the chest moved the working shoulder, the hand landed off its rest, and an axe crept 30 degrees.
   * Absent, the hands are not at rest.
   */
  restSupport?: HandPose | null
  /** The hands are in a blow (`HandStrike`); absent or weight 0, a tool held. */
  strike?: HandStrike | null
  /** How closed the fingers are, 0 open to 1 closed on a grip. Default 1. */
  grip?: number
  /** The same for the left hand, when it differs from `grip` (a hand laid on a forend is looser than the one on the trigger). */
  gripL?: number
  /** The size of the hands against life size (a tool drawn smaller than real takes smaller hands). Default 1. */
  scale?: number
  /**
   * Fingers of the right hand that curl by themselves, 0 extended to 1 fully curled (the index finger of a trigger hand); the others follow `grip`. `hook`: the hand hooks a string
   * (a bow's draw hand, `HAND_HOOK`): its fingers take that shape and close on nothing else.
   */
  fingers?: { index?: number; hook?: boolean }
  /**
   * The same for the left hand (its index on the trigger of a tool of its own, with a tool in each hand; `hook`: a left-handed archer's draw hand, the mirror of the right one's hook);
   * absent, the left hand's fingers all follow `gripL`.
   */
  fingersL?: { index?: number; hook?: boolean }
  /**
   * Where the elbows go: `view` puts them on screen beside the hand, out to the side, as a tool held out in front (default); `body` lets them hang down and back by the body, as an item
   * carried close (a can, a bottle), where an elbow out to the side would lift it above the shoulder.
   */
  elbows?: 'view' | 'body'
  /**
   * The hand a gesture puts on a point of the world (a button, a thing taken off the floor, the string an arrow is nocked on): it reaches for it with its arm out as far as the arm goes,
   * as the body's reach was planned (`REACH.arm`), not stopping at the elbow's bend a view keeps for a tool held before the eye (`ReachView.reachBend`). Absent, neither hand.
   */
  reachOut?: ToolHand
  /**
   * The hand closed round a round shaft that runs across its fist, through its hollow (`HAND_FIST`) along the hand's z (an arrow a gesture takes): a turn about that shaft its wrist cannot
   * give, the hand takes by turning on the shaft, the shaft staying in the fist, as a round shaft does in a support hand (`slideL.round`). Absent, neither hand.
   */
  roundFist?: ToolHand
  /** A handful of water held in the cupped hands, 0 none to 1 full (water drunk from the hands): whoever draws the hands draws it on the palms. Absent, none. */
  water?: number
}

/**
 * The thing a hand holds, as it is drawn now: its three.js `Object3D` (`unknown` here because the contracts do not depend on three.js), or null when that hand holds nothing of the module's.
 * The host that draws the hands closes each finger and the thumb on its triangles (`createFingerWrap`), as it does for an item in the hand, instead of by a fixed angle that goes through a
 * thin grip or stops short of a thick one.
 */
export type HeldTool = (hand: ToolHand) => unknown

/** Read every frame by whoever draws the arms; answers null while nothing is held. */
export type HandTargetSource = () => HandTargets | null

/**
 * Told every frame, after the arms reached for the targets, where the hands really are (world space, `HandPose`): an arm stops where a person's stops (the wrist turns only so far, the
 * elbow folds only so far), so a hand may end short of its target or turned from it. A tool held rigid in that hand (a knife, a bat, a spanner) is moved with it, its grip staying in the
 * palm, and the next read of the source answers the targets of the tool where it now is (the other hand comes to it). A side left out was not drawn. Answers whether the tool moved: only
 * then are the targets read again and the arms reach again (a gun keeps its aim and never moves; a blade in a hand that came to its grip does not either).
 */
export type HandSeat = (reached: { readonly R?: HandPose | null; readonly L?: HandPose | null }) => boolean

/** The muzzle of the tool in the hands as it is drawn now (world space): where a shot's flash and tracer leave, and which way the barrel points. */
export interface MuzzlePose {
  readonly position: Vec3
  /** Unit vector along the barrel, out of the muzzle. */
  readonly direction: Vec3
  /** The module draws the muzzle flash itself: the host draws none of its own. */
  readonly drawsFlash: boolean
  /**
   * Where a round the hand holds is put in by hand, as drawn now: the nock on a bow's string. In the space the hands are drawn in (the first-person layer's own, not moved to the world's
   * lens as `position` is): the hand and what it holds are drawn there with the same lens. Absent for a tool not loaded that way.
   */
  readonly loadAt?: Vec3
}

/** A hand of the body: `R` the right, `L` the left. A tool in one hand alone is in the right; the left holds one of its own only with a tool in each hand (`HostTool.offHand`). */
export type ToolHand = 'R' | 'L'

/**
 * Read by the host at each shot; null while the tool in the hands has no muzzle (a knife, a bare hand). `hand` is the hand that fired (absent: the right one); a source that draws
 * one tool only answers the same for both.
 */
export type MuzzleSource = (hand?: ToolHand) => MuzzlePose | null

/**
 * The layer of what the first-person view draws over the world (three.js `Object3D.layers`): the tool in the hands and the arms that hold it. A host with a first-person view draws
 * the world without this layer, then this layer alone over it with the depth cleared and its own field of view (`ModuleHost.setViewmodelFov`), as shooters draw the weapon in the hands:
 * it never goes into a wall, and the gun and the arms are framed by the lens chosen for them. Seen from outside (third person) nothing is on it.
 */
export const FIRST_PERSON_LAYER = 9

/**
 * The `userData` flag of the part of a drawn thing that is its carry handle (a bucket's bail, a jerrycan's or a toolbox's handle): a hand takes the thing there and carries it
 * hanging (`gripOnHandle` of game-player). The model that draws the thing sets it; the host finds it in the drawing.
 */
export const CARRY_HANDLE_TAG = 'carryHandle'

/**
 * The `userData` flag of the part of a drawn thing a hand holds it by without it hanging (a frying pan's handle, a wine glass's stem): the fist closes on that bar and the rest of the
 * thing is held out from it. The model that draws the thing sets it; the host finds it in the drawing.
 */
export const HOLD_PART_TAG = 'holdPart'
