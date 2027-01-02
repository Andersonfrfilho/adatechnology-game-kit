/**
 * The open-slide 9 mm pistol of 1976 (the 92 of the catalogue) as traced off its side photographs, muzzle to +x: every point is a pixel of the picture of its right side, in which the
 * 217 mm of the pistol measure 1281. `alongOf` and `heightOf` bring them to metres: x from the rear of the slide, y from the middle of its height.
 */
export type TracePoint = readonly [number, number]

const PIXEL = 0.217 / 1281
const SLIDE_REAR = 160
const SLIDE_MIDDLE = 394
export const alongOf = (px: number): number => (px - SLIDE_REAR) * PIXEL
export const heightOf = (py: number): number => (SLIDE_MIDDLE - py) * PIXEL
export const sizeOf = (pixels: number): number => pixels * PIXEL

export const TRACE_92 = {
  /** Along the slide: its rear at the foot and at the top (it slopes), the breech face (the open top starts), the ring round the muzzle, its front. */
  slide: { rear: 160, rearTop: 240, breech: 610, ring: 1180, front: 1293, top: 319, ringTop: 317, bottom: 470, flat: 396, rail: 380 },
  /** The slot in the slide's rear the hammer stands in, open below: deep and high at the end, lower on where the cocked hammer passes under the breech; and the firing pin in its floor. */
  slot: { deep: 300, top: 338, passage: 484, passageTop: 384, half: 29, pin: { at: 366, radius: 14 } },
  barrel: { front: 1343, chamberEnd: 762, chamberTop: 327, chamberFoot: 386, axis: 373, radius: 43, bore: 26 },
  /** The tube under the ring that holds the recoil spring's guide rod. */
  lug: { rear: 1192, front: 1290, axis: 502, radius: 31, rod: 16, rodRear: 620 },
  serrations: { from: 364, to: 588, count: 12, tilt: -0.2 },
  sights: { front: 1262, rear: 297 },
  lever: { axis: [268, 368], drum: 30, arm: [[258, 352], [274, 346], [296, 372], [346, 371], [358, 390], [346, 410], [272, 409], [254, 394]] },
  dot: { at: [280, 445], radius: 10 },
  indicator: { from: 402, to: 606, at: 350, height: 20 },
  hammer: { axis: [196, 446], ring: [165, 351], hole: 10, outline: [[222, 336], [186, 331], [166, 331], [151, 340], [147, 356], [157, 378], [164, 440], [190, 462], [212, 452], [214, 390]] },
  /** The frame under the slide, to the front of the trigger guard. */
  body: [[164, 472], [955, 472], [955, 549], [900, 557], [868, 569], [820, 578], [470, 580], [380, 600], [190, 600]],
  /** Where the guard's front flows into the frame, narrower than it. */
  web: [[930, 546], [896, 562], [864, 580], [838, 606], [812, 640], [796, 640], [800, 600], [790, 572], [790, 546]],
  cover: { from: 948, to: 1195, top: 472, shoulder: 520, bottom: 549 },
  /** The tang, the straps and the foot of the grip. */
  grip: [[172, 486], [146, 484], [130, 502], [104, 514], [70, 520], [62, 530], [66, 543], [92, 551], [126, 556], [158, 574], [180, 600], [190, 640], [186, 690], [164, 752], [128, 820], [94, 900], [74, 970], [66, 1040], [76, 1077], [392, 1077], [398, 1000], [410, 920], [430, 832], [450, 780], [474, 752], [484, 700], [476, 640], [487, 590], [478, 574], [376, 594], [193, 594]],
  gripAxis: { at: [282, 790], rake: -0.175, top: 500, foot: 1080 },
  panel: [[165, 487], [484, 487], [486, 516], [474, 562], [440, 612], [418, 668], [408, 730], [402, 800], [372, 930], [346, 1010], [318, 1072], [110, 1070], [88, 1044], [94, 960], [122, 860], [164, 780], [196, 700], [202, 640], [192, 580], [170, 540], [161, 508]],
  screws: { at: [[322, 637], [226, 986]], radius: 23 },
  medallion: { at: [276, 755], radius: 56 },
  plate: [[138, 1083], [391, 1078], [391, 1110], [372, 1123], [146, 1112], [138, 1104]],
  /** The middle of the guard's band from the front strap round to the frame. */
  guard: [[462, 726], [500, 735], [545, 748], [600, 756], [660, 757], [715, 746], [756, 730], [782, 716], [783, 690], [786, 660], [796, 630], [814, 604], [842, 578]],
  guardBand: 21,
  trigger: { at: [606, 650], line: [[588, 574], [590, 606], [596, 640], [612, 674], [634, 702], [660, 720]], band: 20 },
  catch: { at: [430, 718], radius: 31 },
  /** On the left side the slide stop and the takedown lever; on the right their pins. */
  slideStop: [[618, 485], [618, 508], [560, 521], [470, 523], [390, 514], [390, 496], [440, 495], [452, 485]],
  takedown: { at: [744, 502], radius: 32, pin: 24, arm: [[744, 484], [690, 484], [682, 500], [700, 512], [744, 520]] },
  bar: [[492, 516], [530, 490], [632, 488], [640, 512], [622, 538], [492, 542]],
} as const satisfies Readonly<Record<string, unknown>>

/** Half widths across the pistol, metres. */
export const HALF_WIDTH_92 = { flat: 0.0134, frame: 0.0127, grip: 0.0118, panel: 0.0172, coverTop: 0.0125, coverFoot: 0.0098, channel: 0.0062, guard: 0.0048, web: 0.0074, plate: 0.0128, magazine: 0.0105, hammer: 0.0042 } as const
