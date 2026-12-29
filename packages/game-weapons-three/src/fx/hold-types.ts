import type * as THREE_NS from 'three'
import type { FeedSource } from './feed-source'

/** A point a hand holds: `offset` in the local space of `part` and the hand's orientation in the model root's space. */
export interface HandAnchor {
  part: THREE_NS.Object3D
  offset: THREE_NS.Vector3
  quaternion: THREE_NS.Quaternion
  /** The turn of `part` against the model root when the anchor was made: a hand on a part that turns (a bolt handle) turns with it. */
  restTurn?: THREE_NS.Quaternion
}

/** Where the hands take a model. `leftMagazine` is where the supporting hand goes while the magazine is changed. */
export interface Hold {
  right: HandAnchor | null
  /** Where the hand on `right` closes while the tool is carried at rest, when that is farther up the haft (`WeaponGrips.rest`): the carry blends the hand there (`restedHold`). */
  rightRest?: HandAnchor | null
  left: HandAnchor | null
  /** What the hand on `left` closes on, where the model says it (a handle under a forend): how far along the fingers and out of the palm its axis is, and half its thickness, metres. */
  leftHaft?: { readonly along: number; readonly depth: number; readonly half: number }
  leftMagazine: HandAnchor | null
  scale: number
  grip: number
  gripLeft: number
  /** The hand that supports and changes the magazine (`leftMagazine` is where it goes): the left one for a right-handed player, the right one for a left-handed one (`handedHold`). Default 'L'. */
  supportHand?: 'R' | 'L'
  /**
   * The plane the tool is its own mirror image across, where the other hand's hold is mirrored (`mirrorAnchor`): a gun's middle plane (z = 0, the default), a tool laid flat its flat
   * middle (`holdOfProp`). Mirrored across z, a blade's edge (+z) went to its back: a left-handed body carried and swung it edge to the rear.
   */
  mirrorPlane?: MirrorPlane
  /** Where that plane is along its axis, in the space of the anchors' part (0 when absent): a tool laid flat rests on its side (y from 0 up), its middle half its thickness up. */
  mirrorAt?: number
  /** The shaft of a two-handed tool the support hand (`supportHand`) may slide along when its grip is out of reach (`HandTargets.slideL`), in the space of `part`. */
  slideLeft?: { readonly part: THREE_NS.Object3D; readonly from: THREE_NS.Vector3; readonly to: THREE_NS.Vector3; readonly hollow?: { readonly along: number; readonly depth: number }; readonly round?: boolean; readonly heldUp?: boolean } | null
  /** Where the weapon is held in place when that is not the right hand: the hand that holds a bow out (the riser), while the right hand draws the string. */
  place?: HandAnchor | null
  /** What the hands do to the parts the clips move (`handWorkOf`); empty until the viewmodel adds it. */
  works?: readonly HandWork[]
  /** Where a reload takes what it loads from, and the place on the gun the hand brings it to (`reload-feed.ts`); absent until the viewmodel adds it. */
  feed?: { readonly source: FeedSource; readonly receiver: HandAnchor | null } | null
}

/** The middle plane of a tool its other hand's hold is mirrored across (`Hold.mirrorPlane`). */
export type MirrorPlane = 'y' | 'z'

/** One thing a hand does to a part of a weapon while a clip of the weapon moves it (`data/hand-work.json`). */
export interface HandWork {
  hand: 'R' | 'L'
  anchor: HandAnchor
  /** The part whose motion in the clip is the work, or null for work that lasts the whole clip. */
  part: string | null
  clips: readonly string[]
  /** Pauses between two moves of the part shorter than this fraction of the clip do not let go. */
  merge: number
  /** The anchor follows the part it names. */
  id: string
  /** Fractions of the clip the hand takes to arrive and to leave, when this work asks for other than the data's `timing`. */
  lead?: number
  tail?: number
}
