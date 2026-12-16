import type { SequenceKey } from '../demo-sequences'
import { createPose, createPosedSkeleton, poseSkeleton, poseSlot } from '../skeleton'
import type { Skeleton } from '../skeleton'
import { centreOfMass } from './check'
import type { BodyInteraction, Names } from './contract'

/**
 * The interactions between bodies of this PR (owner, 2026-12-15: greeting, embrace and talk first): the distance salutation (a wave), the close salutation (a handshake), the
 * embrace and the conversation. Every number of timing or distance is either from a source named on the interaction or declared as an estimate where it is used.
 *
 * Sources:
 * - S1 Hall, E. T. (1966) The Hidden Dimension. Proxemic zones: intimate 0 to 0.45 m, personal 0.45 to 1.2 m (far phase 0.76 to 1.22 m), social 1.2 to 3.7 m.
 * - S2 Kendon, A. and Ferber, A. (1973) A description of some human greetings, in Comparative Ecology and Behaviour of Primates: the greeting runs in phases, a distance
 *   salutation (a wave, a head toss) at sight, the approach, and a close salutation (a handshake, an embrace) at arm's length or less.
 * - S3 Kendon, A. (1990) Conducting Interaction: the F-formation, people in a conversation stand on a ring around a shared space, facing its centre.
 * - S4 Nagy, E. (2011) Sharing the moment: the duration of embraces in humans. Journal of Ethology 29: 389-393: embraces last about 3 s on average.
 * - S5 Chaplin, W. F. et al. (2000) Handshaking, gender, personality, and first impressions. JPSP 79(1): 110-117: a handshake read by grip, vigour (the up and down
 *   pumps), duration, completeness of the grip and eye contact; the eye contact is why both look at each other through it.
 * - S6 Kendon, A. (1967) Some functions of gaze-direction in social interaction. Acta Psychologica 26: 22-63: the speaker looks away as a long turn begins and back toward
 *   its end; the listener looks at the speaker most of the time.
 * - S7 Stivers, T. et al. (2009) Universals and cultural variation in turn-taking in conversation. PNAS 106(26): 10587-10592: the gap between turns is about 0 to 200 ms.
 * - S8 McClave, E. Z. (2000) Linguistic functions of head movements in the context of speech. Journal of Pragmatics 32: 855-878: the listener's nods as back-channel.
 * - S9 McNeill, D. (1992) Hand and Mind: beat gestures are small, quick flicks of the hand in the centre of the gesture space, in front of the trunk.
 * - S11 Dueren, A. L., Vafeiadou, A., Edgar, C. and Banissy, M. J. (2021) The influence of duration, arm crossing style, gender, and emotional closeness on hugging
 *   behaviour. Acta Psychologica 221: 103441: the two arm styles of an embrace, criss-cross and neck-waist (one pair of arms over the shoulders, the other around the waist).
 * - S10 Pellegrino, F., Coupé, C. and Marsico, E. (2011) A cross-language perspective on speech information rate. Language 87(3): 539-558: about 5 to 8 syllables a
 *   second; the jaw here opens at 5 a second, the slow end.
 */

type Angles = Record<string, number>
const key = (t: number, angles: Angles, extra: Partial<SequenceKey> = {}): SequenceKey => ({ t, angles, ...extra })
const mix = (...parts: Angles[]): Angles => Object.assign({}, ...parts)
const FINGERS = ['index', 'middle', 'ring', 'little'] as const
/** The fingers and the thumb of one hand (`R` or `L`). */
const hand = (s: 'R' | 'L', mcp: number, pip: number, dip: number, thumb: readonly [number, number, number, number] = [0, 0, 0, 0]): Angles =>
  mix(
    ...FINGERS.map((f) => ({ [`${f}MCP${s}.flexion`]: mcp, [`${f}PIP${s}.flexion`]: pip, [`${f}DIP${s}.flexion`]: dip })),
    { [`thumbCMC${s}.flexion`]: thumb[0], [`thumbCMC${s}.abduction`]: thumb[1], [`thumbMCP${s}.flexion`]: thumb[2], [`thumbIP${s}.flexion`]: thumb[3] },
  )
const names = (en: string, pt: string): Names => ({ en, 'pt-BR': pt })

// ---- the wave (distance salutation, S2) --------------------------------------------------------------------------------------------------------------------------------

/** Distance of the wave, metres: inside Hall's social zone (S1), far enough that no hand could reach (declared). */
const WAVE_DISTANCE = 3
/** One sway of the waving hand, seconds, and its reach to each side, as a fraction of the arm (0.07 m on the average adult's 0.557 m arm); the hand rolls with it (declared estimates: a relaxed wave, about two sways a second). */
const WAVE_SWAY = { amplitude: 0.125, period: 0.5, roll: 12 } as const
/** The second body answers the wave this much later, seconds (declared). */
const WAVE_ANSWER = 0.45
const waveRaised = { 'shoulderR.abduction': 95, 'shoulderR.flexion': 20, 'shoulderR.internalRotation': -40, 'elbowR.flexion': 100 }
const waveKeys =
  (lag: number) =>
  (): SequenceKey[] => [
    key(0, {}, { label: 'sight' }),
    key(0.15 + lag, { 'head.flexion': -6 }, { label: 'head_toss' }),
    key(0.35 + lag, {}),
    key(0.8 + lag, mix(waveRaised, hand('R', 0, 0, 0, [0, 20, 0, 0])), { label: 'wave' }),
    key(2.2 + lag, mix(waveRaised, hand('R', 0, 0, 0, [0, 20, 0, 0]))),
    key(2.8 + lag, {}, { label: 'lower' }),
    key(3.8, {}),
  ]
const wave = (lag: number): { reach: number; hold: number; release: number; end: number } => ({ reach: 0.3 + lag, hold: 0.8 + lag, release: 2.2 + lag, end: 2.8 + lag })

export const WAVE: BodyInteraction = {
  id: 'wave',
  name: names('Wave (distance greeting)', 'Aceno (cumprimento à distância)'),
  kind: 'social',
  sources: ['S1 Hall 1966 (social distance)', 'S2 Kendon and Ferber 1973 (distance salutation)'],
  duration: 3.8,
  roles: [
    { id: 'greeter', name: names('greets', 'cumprimenta'), keys: waveKeys(0) },
    { id: 'answerer', name: names('answers', 'responde'), keys: waveKeys(WAVE_ANSWER) },
  ],
  distance: { kind: 'proxemic', metres: WAVE_DISTANCE },
  contacts: [
    { kind: 'aim', who: 0, toward: 1, hand: 'right', window: wave(0), side: 0.25, up: 0.57, forward: 0.22, sway: WAVE_SWAY },
    { kind: 'aim', who: 1, toward: 0, hand: 'right', window: wave(WAVE_ANSWER), side: 0.25, up: 0.57, forward: 0.22, sway: WAVE_SWAY },
  ],
  gaze: [
    { who: 0, at: 1, spans: [[0, 3.8]], ease: 0.2 },
    { who: 1, at: 0, spans: [[0, 3.8]], ease: 0.2 },
  ],
  phases: [
    { id: 'raise', from: 0.3, to: 0.8 + WAVE_ANSWER, name: names('raise the hand', 'levantar a mão') },
    { id: 'wave', from: 0.8 + WAVE_ANSWER, to: 2.2, name: names('wave', 'acenar') },
    { id: 'lower', from: 2.2, to: 2.8 + WAVE_ANSWER, name: names('lower the hand', 'baixar a mão') },
  ],
  balance: 'standing',
  captions: {
    sight: names('sight', 'avistar'),
    head_toss: names('head toss', 'levantar o queixo'),
    wave: names('wave', 'acenar'),
    lower: names('lower', 'baixar'),
  },
}

// ---- the handshake (close salutation, S2, S5) --------------------------------------------------------------------------------------------------------------------------

/** The handshake's phases, seconds (declared estimates: a reach of 0.7 s, a grip held 1.6 s with three pumps, a release of 0.6 s; S5 names the parts, not these times). */
const SHAKE = { reach: 0.45, hold: 1.15, release: 2.75, end: 3.35 } as const
const SHAKE_PUMP = { amplitude: 0.03, period: 0.53 } as const
/**
 * The fingers point this far below the horizontal in the grip, degrees (declared: the X of the two hands seen from the side), and the hands meet this far below the elbows, metres
 * (declared): the forearm slopes down to the hand by the tilt (`shakeForward`), so the wrist is not held at its ulnar deviation limit.
 */
const SHAKE_TILT = 25
const SHAKE_LIFT = -0.05
/** The arm forward: the forearm slopes down by the grip's tilt (90 - 40 - 25 = 25 degrees below the horizontal), so the wrist stays near neutral and the elbow does the tilt. */
const shakeForward = { 'shoulderR.flexion': 40, 'elbowR.flexion': 25 }
const shakeOpen = hand('R', 10, 5, 0, [0, 35, 0, 0])
/** The grip the fingers close toward; the staging closes each only until it touches the partner's hand (`fitFingers`). */
const shakeGrip = hand('R', 45, 40, 15, [15, 40, 20, 15])
/**
 * The taller of the two leans its trunk toward the shorter by this many degrees a metre its shoulders stand above the partner's, past `SHAKE_LEAN_FROM` (declared: an adult
 * bends over to a child's hand), at most `SHAKE_LEAN_MAX`; the lumbar spine takes 60% of it and the thoracic the rest.
 */
const SHAKE_LEAN_PER_METRE = 60
const SHAKE_LEAN_FROM = 0.15
const SHAKE_LEAN_MAX = 30
/** How far above the partner's shoulders the taller one's may stay in a handshake before its knees bend, metres, and the deepest share of the bend it takes (declared). */
const SHAKE_SHOULDER_ABOVE = 0.25
const SHAKE_BEND_MAX = 0.5
const shakeLeanOf = (self: Skeleton, partner: Skeleton): Angles => {
  const lean = Math.min(SHAKE_LEAN_MAX, SHAKE_LEAN_PER_METRE * Math.max(0, self.measures.shoulderHeight - partner.measures.shoulderHeight - SHAKE_LEAN_FROM))
  return lean > 0 ? { 'lumbar.flexion': 0.6 * lean, 'thoracic.flexion': 0.4 * lean } : {}
}
const shakeKeys = (nodAt: number) => (self: Skeleton, partner: Skeleton): SequenceKey[] => {
  // far above a small partner the trunk's lean is not enough: the knees bend too, the feet planted and the weight over them (as the embrace's bend), down to
  // `SHAKE_SHOULDER_ABOVE` over the partner's shoulders
  const bent = balancedBend(self, Math.min(SHAKE_BEND_MAX, bendTo(self, partner.measures.shoulderHeight + SHAKE_SHOULDER_ABOVE)))
  const lean = mix(bent.angles, shakeLeanOf(self, partner))
  const root = { root: bent.root }
  return [
    key(0, {}, { label: 'eye_contact' }),
    key(SHAKE.reach, {}, { label: 'reach' }),
    key(SHAKE.hold - 0.15, mix(shakeForward, shakeOpen, lean), root),
    key(SHAKE.hold, mix(shakeForward, shakeGrip, lean), { label: 'grip', ...root }),
    key(nodAt, mix(shakeForward, shakeGrip, lean, { 'neck.flexion': 10 }), root),
    key(nodAt + 0.4, mix(shakeForward, shakeGrip, lean), root),
    key(SHAKE.release, mix(shakeForward, shakeGrip, lean), { label: 'release', ...root }),
    key(SHAKE.release + 0.2, mix(shakeForward, shakeOpen, lean), root),
    key(SHAKE.end, {}),
    key(4.2, {}),
  ]
}

export const HANDSHAKE: BodyInteraction = {
  id: 'handshake',
  name: names('Handshake', 'Aperto de mão'),
  kind: 'social',
  sources: ['S1 Hall 1966 (personal distance)', 'S2 Kendon and Ferber 1973 (close salutation)', 'S5 Chaplin et al. 2000 (grip, vigour, duration, eye contact)'],
  duration: 4.2,
  roles: [
    { id: 'offers', name: names('offers the hand', 'estende a mão'), keys: shakeKeys(1.45) },
    { id: 'takes', name: names('takes it', 'aperta'), keys: shakeKeys(1.6) },
  ],
  distance: { kind: 'reach' },
  contacts: [{ kind: 'meet', who: [0, 1], hands: ['right', 'right'], window: SHAKE, lift: SHAKE_LIFT, tilt: SHAKE_TILT, pump: SHAKE_PUMP }],
  gaze: [
    { who: 0, at: 1, spans: [[0, 4.2]], ease: 0.2 },
    { who: 1, at: 0, spans: [[0, 4.2]], ease: 0.2 },
  ],
  phases: [
    { id: 'reach', from: SHAKE.reach, to: SHAKE.hold, name: names('reach', 'estender') },
    { id: 'grip', from: SHAKE.hold, to: SHAKE.release, name: names('grip and pump', 'apertar e balançar') },
    { id: 'release', from: SHAKE.release, to: SHAKE.end, name: names('release', 'soltar') },
  ],
  balance: 'standing',
  captions: {
    eye_contact: names('eye contact', 'olhar nos olhos'),
    reach: names('reach', 'estender a mão'),
    grip: names('grip and pump', 'apertar e balançar'),
    release: names('release', 'soltar'),
  },
}

// ---- the embrace (S1 intimate distance, S4 duration) -------------------------------------------------------------------------------------------------------------------

/** The embrace's phases, seconds: the hold is S4's mean, about 3 s (3.2 here); the reach and the release are declared estimates. */
const HUG = { reach: 0.25, hold: 0.95, release: 4.15, end: 4.85 } as const
const HUG_DURATION = 5.6
/** The gap between the two front profiles in the embrace, metres (declared: the heads turn and the faces come a little forward of the profile read without the gaze). */
const HUG_GAP = 0.03
/** How much higher than the partner's shoulders the taller body's shoulders may stay before it bends its knees and trunk to the partner, metres (declared). */
const HUG_SHOULDER_ABOVE = 0.12
/** The arms open wide to the sides before they close around the partner, and open so again to let go: never forward through the partner standing close. */
const hugOpen = { 'shoulderR.flexion': 30, 'shoulderL.flexion': 30, 'shoulderR.abduction': 80, 'shoulderL.abduction': 80, 'elbowR.flexion': 30, 'elbowL.flexion': 30 }
/** The arms out to the sides, not yet forward: the way into `hugOpen` from the hanging arms. */
const hugSide = { 'shoulderR.abduction': 60, 'shoulderL.abduction': 60, 'elbowR.flexion': 20, 'elbowL.flexion': 20 }
/**
 * Where the arms come to as they let go (owner, 2026-12-15: they never fling open): the hands slide off the partner's back toward its sides and shoulders, the elbows drop
 * and the arms come down by the body's sides, out of the space between the two bodies still standing close (declared, from how people let go of a hug; no measured kinematics).
 */
const HUG_DOWN_ABDUCTION = 12
/** `hugDown` for this body: the arms never come closer to the trunk than they rest (`armRestAbduction`: a wide body's arms hang further out, and 12 degrees would put them into its trunk). */
const hugDownOf = (self: Skeleton): Angles => {
  const abduction = Math.max(HUG_DOWN_ABDUCTION, self.measures.armRestAbduction)
  return { 'shoulderR.abduction': abduction, 'shoulderL.abduction': abduction, 'elbowR.flexion': 15, 'elbowL.flexion': 15 }
}
/** The bend that lowers a body's shoulders: hips, knees and ankles (feet flat: the ankle takes the knee's bend less the hip's), and the trunk over them; `share` 0 to 1. */
const bend = (share: number): Angles => ({
  'hipL.flexion': 50 * share,
  'hipR.flexion': 50 * share,
  'kneeL.flexion': 70 * share,
  'kneeR.flexion': 70 * share,
  'ankleL.dorsiflexion': 20 * share,
  'ankleR.dorsiflexion': 20 * share,
  'lumbar.flexion': 12 * share,
  'thoracic.flexion': 10 * share,
})
const anglesInto = (self: Skeleton, angles: Angles, pose: Float64Array): void => {
  pose.fill(0)
  for (const [name, value] of Object.entries(angles)) {
    const [joint, axis] = name.split('.') as [string, string]
    pose[poseSlot(self, joint, axis)] = value
  }
}
/**
 * The bend of `share` with the feet where they stood: the knees go forward and the hips back over the planted feet, so the pelvis (the root) moves back by what the bend would
 * have slid the ankles. Returns the root to put in the key.
 */
export const plantedRootOf = (self: Skeleton, angles: Angles): [number, number, number] => {
  const pose = createPose(self)
  const posed = createPosedSkeleton(self)
  const ankle = self.index.get('ankleL')!
  poseSkeleton(self, pose, posed)
  const x0 = posed.position[ankle * 3]!
  const z0 = posed.position[ankle * 3 + 2]!
  anglesInto(self, angles, pose)
  poseSkeleton(self, pose, posed)
  return [x0 - posed.position[ankle * 3]!, 0, z0 - posed.position[ankle * 3 + 2]!]
}
/** The least bend that takes the shoulders of `self` down to `height`, found on its own skeleton (1 when even the deepest bend is not enough). */
export const bendTo = (self: Skeleton, height: number): number => {
  const pose = createPose(self)
  const posed = createPosedSkeleton(self)
  const shoulder = self.index.get('shoulderR')!
  const shoulderAt = (share: number): number => {
    anglesInto(self, bend(share), pose)
    poseSkeleton(self, pose, posed)
    return posed.position[shoulder * 3 + 1]!
  }
  if (shoulderAt(0) <= height) return 0
  if (shoulderAt(1) > height) return 1
  let low = 0
  let high = 1
  for (let k = 0; k < 20; k++) {
    const mid = (low + high) / 2
    if (shoulderAt(mid) > height) low = mid
    else high = mid
  }
  return high
}
/** The bend of `share` with the trunk leaned on top of it by what puts the centre of mass over the middle of the feet (a squat leans forward to stay over its feet). */
export const balancedBend = (self: Skeleton, share: number): { angles: Angles; root: [number, number, number] } => {
  const pose = createPose(self)
  const posed = createPosedSkeleton(self)
  const com = new Float64Array(3)
  const ankle = self.index.get('ankleL')!
  const toes = self.index.get('toesL')!
  const offset = (lean: number): { angles: Angles; root: [number, number, number]; ahead: number } => {
    const angles = mix(bend(share), { 'lumbar.flexion': 12 * share + lean * 0.6, 'thoracic.flexion': 10 * share + lean * 0.4 })
    const root = plantedRootOf(self, angles)
    anglesInto(self, angles, pose)
    pose[0] = root[0]
    pose[2] = root[2]
    poseSkeleton(self, pose, posed)
    centreOfMass(self, posed, com)
    // the middle of the foot, heel to toe tip, along z
    const middle = (posed.position[ankle * 3 + 2]! + posed.end[toes * 3 + 2]!) / 2 - 0.25 * self.measures.footLength
    return { angles, root, ahead: com[2]! - middle }
  }
  if (share <= 0) return { angles: {}, root: [0, 0, 0] }
  let low = 0
  let high = 30
  if (offset(low).ahead >= 0) return offset(low)
  for (let k = 0; k < 16; k++) {
    const mid = (low + high) / 2
    if (offset(mid).ahead < 0) low = mid
    else high = mid
  }
  return offset(high)
}
const hugKeys = (self: Skeleton, partner: Skeleton): SequenceKey[] => {
  const hugDown = hugDownOf(self)
  const share = bendTo(self, partner.measures.shoulderHeight + HUG_SHOULDER_ABOVE)
  // the bend comes in and goes out through keys of its own, each with its feet planted and its weight over them
  const stages = [0.25, 0.5, 0.75, 1].map((k) => balancedBend(self, share * k))
  const full = stages[3]!
  // the head turns to its own left, so the two faces pass beside each other
  const head = { 'neck.twist': 28, 'head.twist': 10, 'neck.lateralFlexion': 6 }
  // the arms open to the sides first and only then come forward (a hand that swung forward from the hanging arm would sweep through the partner); they let go
  // down, close to the body (`hugDown`): the staging carries each hand off the back past the partner's side or shoulder first
  const into = (from: number, to: number, arms: Angles): SequenceKey[] => stages.map((stage, k) => key(Math.round((from + ((to - from) * (k + 1)) / 4) * 1e4) / 1e4, mix(k === 0 ? hugSide : arms, stage.angles), { root: stage.root }))
  const outOf = (from: number, to: number): SequenceKey[] => stages.slice(0, 3).reverse().map((stage, k) => key(Math.round((from + ((to - from) * (k + 1)) / 4) * 1e4) / 1e4, mix(hugDown, stage.angles), { root: stage.root }))
  return [
    key(0, {}, { label: 'open' }),
    key(HUG.reach, {}),
    ...into(HUG.reach, HUG.hold - 0.3, hugOpen),
    key(HUG.hold, mix(hugOpen, full.angles, head), { label: 'embrace', root: full.root }),
    key(HUG.release, mix(hugOpen, full.angles, head), { label: 'release', root: full.root }),
    key(HUG.end, mix(hugDown, full.angles), { root: full.root }),
    ...outOf(HUG.end, HUG.end + 0.4),
    key(HUG.end + 0.4, {}),
    key(HUG_DURATION, {}),
  ]
}

const hugHands = (who: number, on: number) =>
  (['right', 'left'] as const).map((side) => ({ kind: 'place' as const, who, on, hand: side, window: HUG, level: 'overUnder' as const, across: 0.45 }))

export const EMBRACE: BodyInteraction = {
  id: 'embrace',
  name: names('Embrace', 'Abraço'),
  kind: 'social',
  sources: ['S1 Hall 1966 (intimate distance)', 'S2 Kendon and Ferber 1973 (close salutation)', 'S4 Nagy 2011 (about 3 s)', 'S11 Dueren et al. 2021 (criss-cross and neck-waist)'],
  duration: HUG_DURATION,
  roles: [
    { id: 'first', name: names('embraces', 'abraça'), keys: hugKeys },
    { id: 'second', name: names('embraces back', 'abraça de volta'), keys: hugKeys },
  ],
  distance: { kind: 'touching', gap: HUG_GAP },
  contacts: [...hugHands(0, 1), ...hugHands(1, 0)],
  gaze: [
    { who: 0, at: 1, spans: [[0, HUG.reach + 0.1], [HUG.end, HUG_DURATION]], ease: 0.2 },
    { who: 1, at: 0, spans: [[0, HUG.reach + 0.1], [HUG.end, HUG_DURATION]], ease: 0.2 },
  ],
  phases: [
    { id: 'reach', from: HUG.reach, to: HUG.hold, name: names('open the arms', 'abrir os braços') },
    { id: 'hold', from: HUG.hold, to: HUG.release, name: names('embrace', 'abraçar') },
    { id: 'release', from: HUG.release, to: HUG.end, name: names('release', 'soltar') },
  ],
  balance: 'standing',
  captions: { open: names('open the arms', 'abrir os braços'), embrace: names('embrace', 'abraçar'), release: names('release', 'soltar') },
}

// ---- the conversation (S1 personal far, S3, S6 to S10) -----------------------------------------------------------------------------------------------------------------

/** The distance of a conversation between two, metres: the middle of Hall's personal far phase (S1). */
const TALK_DISTANCE = 1
const TALK_DURATION = 8
/** The two turns, seconds: the second starts 0.2 s after the first ends (S7). */
const TURNS = [
  [0.3, 3.6],
  [3.8, 7.4],
] as const
/** The speaker looks away for this long at the start of the turn (S6; declared length). */
const LOOK_AWAY = 0.8
/** A syllable a 0.2 s: the jaw opens and closes (S10's slow end); the opening, degrees (declared: about a third of the 33 degrees of joints.json, itself an estimate). */
const SYLLABLE = 0.2
const JAW_OPEN = 10
const restArms = {}
/** The hands in the gesture space in front of the trunk (S9): forearms forward, palms turned up and in. */
const gestureSpace = (beat: number): Angles => ({
  'shoulderR.flexion': 25,
  'shoulderR.abduction': 12,
  'elbowR.flexion': 80 + 15 * beat,
  'forearmR.pronation': -35,
  'wristR.flexion': -10 * beat,
  'shoulderL.flexion': 15,
  'shoulderL.abduction': 8,
  'elbowL.flexion': 60,
  'forearmL.pronation': -20,
})
const talkKeys = (turn: 0 | 1) => (): SequenceKey[] => {
  const [from, to] = TURNS[turn]
  const [otherFrom, otherTo] = TURNS[1 - turn]!
  const keys: SequenceKey[] = [key(0, restArms, { label: turn === 0 ? 'speaks' : 'listens' })]
  // speaking: into the gesture space, a beat every 0.6 s, the jaw at the syllable rate
  keys.push(key(from, restArms, turn === 1 ? { label: 'speaks' } : {}))
  let beat = 0
  // a key every half syllable: the jaw opens and closes once per syllable
  for (let t = from + 0.35, k = 0; t < to - 0.3; t += SYLLABLE / 2, k++) {
    if (k % 6 === 0) beat = 1 - beat
    keys.push(key(Math.round(t * 1e4) / 1e4, mix(gestureSpace(beat), { 'jaw.opening': k % 2 === 0 ? JAW_OPEN : 1 })))
  }
  keys.push(key(to, restArms, turn === 0 ? { label: 'listens' } : {}))
  // listening: two nods (S8), a little after the middle and toward the end of the other's turn
  for (const at of [otherFrom + (otherTo - otherFrom) * 0.45, otherFrom + (otherTo - otherFrom) * 0.85]) {
    keys.push(key(Math.round(at * 1e4) / 1e4, restArms), key(Math.round((at + 0.2) * 1e4) / 1e4, { 'neck.flexion': 12 }), key(Math.round((at + 0.45) * 1e4) / 1e4, restArms))
  }
  keys.push(key(TALK_DURATION, restArms))
  return keys.sort((a, b) => a.t - b.t)
}

export const CONVERSATION: BodyInteraction = {
  id: 'conversation',
  name: names('Conversation', 'Conversa'),
  kind: 'social',
  sources: ['S1 Hall 1966 (personal far)', 'S3 Kendon 1990 (F-formation)', 'S6 Kendon 1967 (gaze)', 'S7 Stivers et al. 2009 (turn gap)', 'S8 McClave 2000 (nods)', 'S9 McNeill 1992 (beats)', 'S10 Pellegrino et al. 2011 (syllable rate)'],
  duration: TALK_DURATION,
  roles: [
    { id: 'first', name: names('speaks first', 'fala primeiro'), keys: talkKeys(0) },
    { id: 'second', name: names('answers', 'responde'), keys: talkKeys(1) },
  ],
  distance: { kind: 'proxemic', metres: TALK_DISTANCE },
  contacts: [],
  gaze: [
    // the first speaker: away at the start of its turn, then on the listener, and on the other while it listens
    { who: 0, at: 1, spans: [[TURNS[0][0] + LOOK_AWAY, TALK_DURATION - 0.3]], ease: 0.25 },
    { who: 1, at: 0, spans: [[0, TURNS[1][0]], [TURNS[1][0] + LOOK_AWAY, TALK_DURATION]], ease: 0.25 },
  ],
  phases: [
    { id: 'turn_1', from: TURNS[0][0], to: TURNS[0][1], name: names('first turn', 'primeira fala') },
    { id: 'turn_2', from: TURNS[1][0], to: TURNS[1][1], name: names('second turn', 'segunda fala') },
  ],
  balance: 'standing',
  captions: { speaks: names('speaks', 'fala'), listens: names('listens', 'escuta') },
}

/** Every interaction between bodies, in selector order. */
export const BODY_INTERACTIONS: readonly BodyInteraction[] = [WAVE, HANDSHAKE, EMBRACE, CONVERSATION]
