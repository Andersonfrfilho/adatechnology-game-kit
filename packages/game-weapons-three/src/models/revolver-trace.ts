/**
 * The double-action revolvers of the catalogue as traced off side photographs of real ones (Wikimedia Commons), muzzle to +x. The pictures of the 686 and the Python were not recorded when they
 * were traced and were not found again (spec 032, T6.1); the Model 29's are named on its traces. The 82 is drawn off the 686's (T6.3, put off by the owner). A `RevolverTrace` is in pixels of its picture; `traceFor`
 * brings it to metres: x from the rear of the grip, y from the height of the bore. The frame is a C open to the front, where the crane that carries the cylinder closes it.
 */
export type TracePoint = readonly [number, number]
type Points = readonly TracePoint[]

export interface RevolverTrace {
  /** Metres to a pixel, and the pixel row of the bore. */
  readonly pixel: number
  readonly bore: number
  readonly frame: Points
  readonly crane: Points
  /** The window the cylinder stands in, by its rear, top, front and foot. */
  readonly window: { readonly rear: number; readonly top: number; readonly front: number; readonly foot: number }
  readonly cylinder: { readonly rear: number; readonly front: number; readonly axis: number; readonly radius: number }
  /** The round shield behind the cylinder, wider than the frame. */
  readonly shield: { readonly rear: number; readonly front: number; readonly radius: number }
  readonly guard: { readonly line: Points; readonly band: number }
  readonly trigger: { readonly line: Points; readonly band: number }
  readonly hammer: { readonly axis: TracePoint; readonly outline: Points }
  /** The latch of the crane on the left side. */
  readonly latch: { readonly at: TracePoint; readonly long: number; readonly high: number }
  readonly rearSight: number
  /** The top strap's highest line, where the sights stand. */
  readonly strap: number
  readonly barrel: { readonly front: number }
}

/** The medium frame with the full lug (the 686 of 1981), its picture's right side: 244 mm are 1424 pixels. */
export const SWING_OUT_FRAME: RevolverTrace = {
  pixel: 0.17135e-3,
  bore: 154,
  frame: [
    [562, 80], [956, 80], [956, 236], [866, 236], [866, 110], [596.4, 110], [596.4, 350], [934, 352], [934, 426], [872, 425], [840, 436], [820, 456], [800, 444], [770, 428], [720, 417], [650, 415], [604, 426], [568, 447], [548, 474], [540, 512],
    [524, 556], [440, 540], [330, 480], [262, 396], [286, 310], [280, 263], [350, 253], [420, 233], [470, 201], [512, 158], [532, 120], [545, 98], [562, 98],
  ],
  crane: [[866.6, 236.8], [956, 236.8], [956, 262], [944, 290], [935, 330], [933, 350.6], [866.6, 350.6]],
  window: { rear: 592, top: 110, front: 866, foot: 350 },
  cylinder: { rear: 598, front: 864.6, axis: 230, radius: 119.5 },
  shield: { rear: 556, front: 597.6, radius: 84 },
  guard: { line: [[808, 446], [808, 500], [795, 545], [760, 585], [700, 608], [640, 613], [590, 600], [557, 570], [541, 530], [538, 484], [554, 452]], band: 14 },
  trigger: { line: [[646, 420], [648, 455], [650, 492], [660, 528], [680, 556], [712, 574]], band: 21 },
  hammer: { axis: [500, 214], outline: [[352, 148], [362, 140], [400, 152], [430, 172], [452, 166], [476, 130], [492, 102], [515, 108], [526, 125], [520, 214], [500, 236], [470, 236], [420, 246], [372, 250], [366, 243], [392, 224], [426, 206], [428, 195], [415, 176], [385, 158]] },
  latch: { at: [502, 246], long: 72, high: 44 },
  rearSight: 556,
  strap: 80,
  barrel: { front: 866 },
}

/**
 * The Colt of 1955 off a picture of its left side, turned over. Origin not recorded: `Colt Python.JPG` of Wikimedia Commons (M62, CC BY-SA 3.0) matches the guard and the trigger but its top strap,
 * window and grip foot are up to 40 px off this trace, so it is not taken as the source (spec 032, T6.1).
 */
export const PYTHON_FRAME: RevolverTrace = {
  pixel: 0.1626e-3,
  bore: 178,
  frame: [
    [574, 112], [622, 110], [630, 95], [800, 94], [830, 98], [1035, 98], [1035, 262], [900, 262], [900, 127], [642.4, 127], [642.4, 385], [1012, 387], [1004, 436], [890, 437], [856, 450], [842, 472], [832, 482], [800, 446], [745, 431], [690, 437], [640, 431], [594, 449], [566, 482], [556, 520],
    [548, 548], [480, 540], [400, 440], [330, 330], [316, 293], [345, 277], [400, 270], [460, 250], [500, 220], [535, 175], [560, 140],
  ],
  crane: [[900.7, 262.8], [1035, 262.8], [1035, 330], [1022, 352], [1013, 386], [900.7, 386]],
  window: { rear: 638, top: 127, front: 900, foot: 385 },
  cylinder: { rear: 644, front: 898.6, axis: 256, radius: 128.6 },
  shield: { rear: 604, front: 643.6, radius: 82 },
  guard: { line: [[840, 470], [836, 520], [820, 570], [780, 614], [730, 632], [670, 630], [610, 604], [572, 560], [556, 512], [562, 474], [588, 452]], band: 15 },
  trigger: { line: [[660, 436], [668, 474], [676, 514], [696, 556], [742, 596]], band: 23 },
  hammer: { axis: [540, 246], outline: [[420, 137], [435, 127], [470, 130], [500, 150], [522, 160], [540, 153], [556, 136], [566, 150], [566, 246], [540, 268], [500, 264], [440, 272], [428, 264], [470, 234], [506, 214], [512, 195], [500, 175], [475, 160], [430, 150]] },
  latch: { at: [560, 246], long: 84, high: 50 },
  rearSight: 598,
  strap: 95,
  barrel: { front: 900 },
}

/**
 * The large frame, short lug (the Model 29): `File:Smith & Wesson Model 629-2.jpg` of Wikimedia Commons, by Hmaag, CC0 (1024x600; the stainless of the same frame), its left side turned over
 * and enlarged twice. The barrel's radius, rib and lug (`revolver.ts`) come off the picture of the grip (`LARGE_GRIP`).
 */
export const LARGE_FRAME: RevolverTrace = {
  pixel: 0.17e-3,
  bore: 268,
  frame: [
    [641, 192], [1016, 192], [1016, 203], [1100, 203], [1100, 356], [987, 356], [987, 226], [710, 226], [710, 488], [1061, 488], [1064, 545], [991, 553], [966, 559], [941, 573], [921, 589], [902, 570], [860, 551], [793, 543], [738, 553], [693, 570],
    [663, 592], [641, 604], [604, 598], [571, 587], [527, 564], [471, 509], [421, 464], [385, 420], [382, 398], [402, 391], [460, 380], [510, 359], [554, 334], [593, 295], [621, 253], [638, 217],
  ],
  crane: [[988, 357], [1100, 357], [1096, 423], [1082, 459], [1067, 476], [1061, 488], [988, 488]],
  window: { rear: 710, top: 226, front: 987, foot: 488 },
  cylinder: { rear: 713, front: 984, axis: 357, radius: 128 },
  shield: { rear: 669, front: 711, radius: 100 },
  guard: { line: [[907, 567], [916, 592], [921, 626], [913, 662], [893, 695], [857, 720], [804, 739], [749, 745], [707, 737], [674, 709], [657, 673], [652, 637], [653, 603], [663, 578]], band: 16 },
  trigger: { line: [[761, 553], [768, 587], [761, 620], [764, 652], [778, 680], [802, 699], [832, 710]], band: 22 },
  hammer: { axis: [585, 356], outline: [[446, 253], [466, 249], [496, 251], [527, 263], [546, 284], [567, 282], [581, 256], [598, 226], [631, 230], [632, 251], [619, 273], [604, 309], [613, 364], [593, 381], [560, 378], [552, 353], [560, 334], [537, 328], [543, 312], [537, 289], [521, 277], [493, 266], [452, 269]] },
  latch: { at: [571, 413], long: 104, high: 66 },
  rearSight: 641,
  strap: 192,
  barrel: { front: 1100 },
}

/** The grips: outlines in metres from the frame's tang (the corner over the web of the hand), y up. */
export interface GripTrace { readonly outline: Points; readonly half: number; readonly round: number; readonly screw?: TracePoint; readonly medallion?: TracePoint; readonly panel?: Points }
const gripOf = (pixel: number, tang: TracePoint, trace: { readonly outline: Points; readonly half: number; readonly round: number; readonly screw?: TracePoint; readonly medallion?: TracePoint; readonly panel?: Points }): GripTrace => {
  const at = ([x, y]: TracePoint): TracePoint => [(x - tang[0]) * pixel, (tang[1] - y) * pixel]
  const { screw, medallion, panel } = trace
  return { ...trace, outline: trace.outline.map(at), ...(screw ? { screw: at(screw) } : {}), ...(medallion ? { medallion: at(medallion) } : {}), ...(panel ? { panel: panel.map(at) } : {}) }
}
export const TANG: Readonly<Record<'swing' | 'python' | 'large', TracePoint>> = { swing: [280, 263], python: [316, 293], large: [382, 398] }

/** Rubber with the places of three fingers. */
export const RUBBER_GRIP = gripOf(0.17135e-3, TANG.swing, {
  outline: [[292, 276], [345, 268], [398, 266], [388, 320], [393, 372], [420, 414], [460, 429], [505, 433], [522, 452], [530, 520], [538, 574], [510, 582], [470, 573], [430, 566], [397, 588], [384, 625], [389, 665], [406, 692], [372, 710], [359, 736], [372, 770], [394, 806], [354, 828], [345, 860], [320, 890], [250, 912], [180, 924], [100, 918], [50, 900], [34, 880], [60, 800], [95, 690], [112, 640], [150, 552], [200, 470], [254, 404], [284, 335]],
  half: 0.0165, round: 0.006,
})
/** The target stocks of walnut of the Model 29: `File:S&W Model 29-2.png` of Wikimedia Commons, by Mike Cumpston, public domain (620x350), its left side turned over and enlarged twice. */
export const LARGE_GRIP = gripOf(0.297e-3, [188, 234], {
  outline: [[189, 235], [215, 238], [239, 252], [266, 272], [291, 292], [311, 320], [321, 345], [326, 369], [322, 380], [300, 375], [279, 380], [264, 398], [252, 420], [248, 448], [245, 480], [244, 515], [246, 550], [252, 572], [252, 591], [200, 598], [125, 602], [48, 600], [50, 575], [65, 525], [80, 470], [96, 430], [115, 400], [135, 360], [155, 320], [170, 300], [178, 270], [181, 245]],
  half: 0.0172, round: 0.0055, screw: [150, 445], panel: [[161, 350], [174, 351], [195, 368], [235, 382], [239, 402], [221, 445], [212, 510], [210, 555], [199, 561], [88, 564], [75, 555], [75, 541], [100, 465], [116, 425], [136, 389]],
})
/** The target stocks of walnut: a flared foot, chequered panels. */
export const TARGET_GRIP = gripOf(0.19e-3, [262, 100], {
  outline: [[270, 118], [300, 118], [350, 135], [400, 170], [440, 215], [465, 265], [480, 322], [480, 350], [430, 352], [400, 370], [374, 420], [361, 480], [358, 560], [368, 605], [358, 628], [200, 638], [70, 646], [82, 600], [101, 530], [121, 440], [151, 370], [201, 290], [241, 220], [260, 160]],
  half: 0.0172, round: 0.0055, screw: [218, 412], panel: [[238, 280], [268, 282], [290, 305], [345, 322], [318, 430], [306, 575], [118, 584], [108, 566], [140, 450], [176, 360]],
})
/** The Python's walnut: wide over the hand, the maker's round boss, a plain foot. */
export const PYTHON_GRIP = gripOf(0.1626e-3, TANG.python, {
  outline: [[322, 291], [345, 282], [400, 291], [455, 320], [500, 365], [530, 420], [545, 480], [550, 538], [500, 533], [460, 545], [425, 580], [402, 640], [391, 720], [386, 850], [384, 915], [320, 928], [150, 930], [24, 922], [30, 880], [62, 760], [111, 640], [166, 530], [216, 450], [261, 380], [293, 330]],
  half: 0.0168, round: 0.005, screw: [231, 612], medallion: [340, 437], panel: [[222, 470], [250, 520], [325, 552], [312, 700], [298, 890], [42, 888], [70, 770], [118, 650], [168, 550]],
})

/** What a frame of another size does to a trace: grown by `by` round the cylinder, the grip's end as it was (the makers keep the hand's size). */
export const grown = ({ window, bore }: RevolverTrace, by: number) => ([x, y]: TracePoint): TracePoint => {
  const shift = (window.foot - bore) * (by - 1)
  const share = Math.min(1, Math.max(0, (x - (window.rear - 190)) / 150))
  const up = y <= window.foot ? (y - bore) * (by - 1) : shift
  return [x > window.rear ? window.rear + (x - window.rear) * by : x, y + up * share]
}
