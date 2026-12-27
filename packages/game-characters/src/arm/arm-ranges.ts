/**
 * The ranges of a human arm as data (no three.js): the joints' normal active ranges and the body's own reach numbers. The drawn body (game-characters-three) and every pure
 * solver of the arm (`armStep`, `strikeArmSpecOf`) read the same numbers from here.
 */
const DEGREE = Math.PI / 180

/**
 * The range of motion of a human arm, radians: the normal active ranges of the American Academy of Orthopaedic Surgeons (Greene and Heckman, "The Clinical
 * Measurement of Joint Motion", 1994). Every rig that bends an arm (first-person arms, the avatar's reach) keeps its joints inside these, and the tests measure the
 * drawn arms against them.
 */
export const ARM_JOINT_LIMITS = {
  /** The hand bends toward the palm. */
  wristFlexion: 80 * DEGREE,
  /** The hand bends toward its back. */
  wristExtension: 70 * DEGREE,
  /** The hand bends toward the thumb. */
  wristRadial: 20 * DEGREE,
  /** The hand bends toward the little finger. */
  wristUlnar: 30 * DEGREE,
  /** The upper arm goes back behind the body's frontal plane. */
  shoulderExtension: 60 * DEGREE,
  /** The elbow folds up to this angle between the upper arm and the forearm (0 is straight; it never bends the other way). */
  elbowFlexion: 150 * DEGREE,
} as const

/**
 * Limits of the human arm the reach respects, radians and metres. A hand farther than the arm stretches turns the chest (the support shoulder forward, as a shooter blades the body to a long
 * gun) and then protracts the shoulder blade, before the elbow is allowed to lock.
 */
export const ARM_REACH = {
  /** The elbow never straightens past this bend (a locked elbow reads as a stick). */
  elbowMin: 0.12,
  /** Full flexion of the elbow. */
  elbowMax: 2.5,
  /** The forearm turns (pronation and supination) up to this angle about its own axis. */
  wristTwist: 1.6,
  /** How far the elbow may go round the line from the shoulder to the wrist (the upper arm turning in the shoulder), radians. */
  elbowSwivel: 1.5,
  /** The first and the last step of the search for that swivel (radians), halved each round. */
  swivelStep: 0.4,
  swivelStepMin: 0.05,
  /** What a radian of the elbow's swivel costs against a radian of the hand off its grip: the default side wins a tie. */
  swivelCost: 0.05,
  /** A hand still this far off its grip (radians) after the search from last frame's swivel has the whole range scanned: that search can stop in a hollow. */
  swivelScanFrom: (0.5 * Math.PI) / 180,
  /** The most the chest turns to bring the support shoulder toward a far hand. */
  chestTurn: 0.6,
  /**
   * The most a shoulder blade slides toward a far hand (protraction and elevation together), metres. The scapula glides on the chest wall about 15 cm from full retraction to
   * full protraction and rises 10–12 cm (Kapandji, "The Physiology of the Joints", vol. 1, the scapulothoracic joint); in a reach it moves with the arm, about one degree of
   * the scapula for two of the glenohumeral joint past the first 30° (Inman, Saunders and Abbott, "Observations on the function of the shoulder joint", J Bone Joint Surg 26,
   * 1944). 11 cm is the slide from the shoulder blade at rest toward a hand out front, short of the whole glide. The drawn arm (`arm-reach`) and the arm chain (`armStep`,
   * `ArmChainSpec.protraction`) slide it by the same rule: what the wrist lies past the arm, up to this.
   */
  protraction: 0.11,
  /** A hand is within reach below this fraction of the arm's length. */
  slack: 0.96,
  /** The share of the shoulder blade's slide counted on when the left hand looks for a point of a shaft in reach (the rest is margin). */
  slideProtraction: 0.8,
  /** Points of a shaft tried for the left hand. */
  slideSteps: 48,
  /** Where the elbow points: down and out from the body, a little back (body space, x outward). */
  elbowPole: [0.55, -1, -0.25] as const,
  /** The support arm's elbow: under the gun, hardly out of the body (the first-person arms' `elbowPoleLeft`), so the forearm meets the handguard nearer the aim's line. */
  elbowPoleSupport: [0.1, -1, -0.2] as const,
  /** From the wrist joint to the middle of the palm, metres of the body. */
  palm: 0.042,
  /** In a view the elbow keeps at least this interior bend where a hand is out of reach, the working arm's then the support arm's (the first-person arms' numbers). */
  viewBend: [1.35, 0.95] as const,
  /** In a view a hand stays this far before a surface, metres. */
  contactMargin: 0.005,
  /** In a view a hand is never nearer than this to the eye, metres. */
  contactNearest: 0.12,
  /** How far in front of the eye a surface is looked for, metres. */
  contactProbe: 1.4,
  /** How far a hand reaches forward of its middle at least (the thickness of the palm), and per metre of fingers pointing ahead. */
  contactPalm: 0.03,
  /** From the middle of the palm to the fingertips. */
  contactFingers: 0.085,
} as const
