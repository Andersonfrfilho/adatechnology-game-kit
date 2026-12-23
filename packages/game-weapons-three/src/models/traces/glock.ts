import type { PistolTrace, TracePoint } from '../pistol-traced'

type Size = { readonly name: string; /** How much shorter its nose is than the full-size one's. */ readonly shorter: number; readonly strap: readonly TracePoint[]; readonly foot: number; readonly plate: readonly TracePoint[]; readonly stipple: readonly [TracePoint, TracePoint] }

/** The Austrian striker-fired pistol, the same from the back of its slide to its guard in every size; only the nose and the grip are cut shorter. */
const glock = ({ name, shorter, strap, foot, plate, stipple: [back, front] }: Size): PistolTrace => ({
  name, rear: 13.5, front: 200.6 - shorter, middle: 14.6, bore: 14,
  slide: {
    runs: [
      { from: 13.5, to: 88, top: 4.4, foot: 24.8, half: 12.7, flat: 10.6, knee: 7.4 },
      { from: 88, to: 115, top: 4.4, foot: 24.8, half: 12.7, flat: 10.6, knee: 7.4, port: 15 },
      { from: 115, to: 200.6 - shorter, top: 4.4, foot: 24.8, half: 12.7, flat: 10.6, knee: 7.4 },
    ],
    ribs: [{ first: [[24, 7.6], [24, 24.2]], last: [[54, 7.6], [54, 24.2]], count: 7, thick: 1.7, half: 12.85, coat: 'dark' }],
    pieces: [{ points: [[72, 8], [87.4, 8], [87.4, 13], [72, 13]], half: 0.35, coat: 'dark', sides: 'right', on: 12.7 }],
  },
  sights: { front: 191 - shorter, rear: 26, look: 'dots' },
  barrel: { from: 115, front: 202.4 - shorter, radius: 6.8, port: [88.3, 117, 4.9, 10] },
  frame: {
    pieces: [
      {
        points: [[13.6, 25.1], [201 - shorter, 25.1], [201.4 - shorter, 32], [199 - shorter, 37], [195 - shorter, 40.6], [178 - shorter, 41.6], [136, 42.4], [131, 45], [129.4, 49], [124.4, 49], [122, 45.4], [117, 43], [108, 43.6], [99, 45], [92, 46.6], [86.4, 49.6], [83.6, 55], [82.6, 62], [74, 66], [50, 66], [31, 58], [28.6, 47], [25, 40], [18, 35], [13.6, 33.6], [12.2, 30]],
        half: 11.9, coat: 'frame', round: 1.6, blocks: [[13, 25.1, 198 - shorter, 41], [28, 41, 84, 62]],
      },
      { points: [[61, 25.8], [71.4, 25.8], [71.4, 31.8], [61, 31.8]], half: 1.6, coat: 'dark', sides: 'left', on: 11.9 },
      { points: [[112.4, 29], [114.8, 29.6], [112.8, 37], [110.4, 36.4]], half: 0.8, coat: 'dark', sides: 'both', on: 11.9 },
      { points: [[121, 66.6], [129.4, 63.4], [131.2, 70], [122, 71.6]], half: 4.4, coat: 'frame', round: 0.6 },
    ],
    discs: [{ at: [93, 29], radius: 1.6, half: 12.15, coat: 'steel', sides: 'both' }, { at: [95, 36.6], radius: 2.1, half: 12.2, coat: 'steel', sides: 'both' }],
    ribs: [{ first: [[147, 33], [199.4 - shorter, 33]], last: [[147, 38], [199.4 - shorter, 38]], count: 2, thick: 1.1, half: 12.05, coat: 'hole' }],
  },
  grip: {
    at: [38, 88], rake: -0.38, top: 46, foot, magazine: 10,
    pieces: [
      { points: [[12.6, 31.6], [18, 34.5], [24, 38.5], ...strap, [82.4, 62], [82.6, 54], [86, 47], [72, 39], [40, 32.6]], half: 14.6, coat: 'frame', smooth: true, round: 4, slabs: 8 },
      { points: [[62, 54.4], [72.6, 58.4], [70, 65.8], [60, 61.6]], half: 0.9, coat: 'dark', sides: 'left', on: 14.6 },
    ],
    discs: [{ at: [31, 53], radius: 1.4, half: 12.2, coat: 'steel', sides: 'both' }],
    ribs: [
      { first: [[33, 67], [59, 69]], last: [back, front], count: 20, thick: 0.7, half: 14.75, coat: 'dark' },
      { first: [[33, 67], back], last: [[59, 69], front], count: 11, thick: 0.7, half: 14.72, coat: 'dark' },
    ],
    plate: { points: plate, half: 13.6, coat: 'dark', slabs: 1 },
  },
  guard: { line: [[79, 65], [84, 68.4], [92, 69.6], [110, 69.4], [122, 68.8], [126.6, 65], [127, 58], [126.8, 51], [127.6, 44]], thick: 4.6, half: 5.2, coat: 'frame' },
  trigger: { at: [89.6, 56], line: [[90.6, 45], [90, 50], [88.8, 56], [90, 61.6], [93.4, 65.6]], thick: 5, coat: 'dark', blade: true },
})

/** Off "Glock 17 (transparent background).jpg" (Wikimedia Commons, public domain), its left side turned over. */
export const GLOCK_17 = glock({
  name: 'g17', shorter: 0, foot: 131,
  strap: [[28, 44], [29.4, 50], [28, 57], [23, 70], [16, 84], [8, 99], [3, 110], [1, 119], [0.6, 124], [6, 131], [51, 131.6], [57, 125], [57, 119], [59, 111], [64.6, 104.4], [65, 97], [71, 88.4], [71, 80], [74, 73], [78, 69.6], [82, 69]],
  plate: [[10.4, 131.2], [49.6, 131.8], [51, 135.6], [47, 139.4], [8.4, 139.2], [8.8, 135]],
  stipple: [[11, 121], [43, 123]],
})
/** Off "Glock 19 (transparent background).jpg" (Wikimedia Commons, public domain), its right side. */
export const GLOCK_19 = glock({
  name: 'g19', shorter: 18, foot: 116,
  strap: [[26, 43], [27, 48.6], [25.4, 55], [21, 64], [16, 73], [9, 86], [4, 96], [1.4, 103], [0.6, 108.6], [8, 114], [30, 116.4], [55.6, 119], [57.6, 116.6], [58.4, 108.6], [63.8, 102.6], [64.6, 93], [70.6, 85], [70.4, 78], [73, 71], [76.6, 67.8], [82, 67.4]],
  plate: [[10, 115], [55.6, 119.6], [55, 123], [10, 118.6]],
  stipple: [[13, 107], [44, 109]],
})
