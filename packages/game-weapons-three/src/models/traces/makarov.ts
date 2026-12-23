import type { PistolTrace } from '../pistol-traced'

/** The Soviet service pistol with the one-piece grip, off "My makarov.jpg" (Wikimedia Commons, CC BY-SA 4.0), its right side. */
export const MAKAROV: PistolTrace = {
  name: 'makarov', rear: 2, front: 160, middle: 16.8, bore: 13.8, slotHalf: 4.2,
  slide: {
    runs: [
      { from: 2, to: 40, top: 4.2, foot: 29.5, half: 11.4, flat: 3.5, knee: 14, lean: 0.52, slot: 9.6 },
      { from: 40, to: 76, top: 4.2, foot: 29.5, half: 11.4, flat: 3.5, knee: 14 },
      { from: 76, to: 104, top: 4.2, foot: 29.5, half: 11.4, flat: 3.5, knee: 14, port: 15 },
      { from: 104, to: 134, top: 4.2, foot: 29.5, half: 11.4, flat: 3.5, knee: 14 },
      { from: 134, to: 157.6, top: 4.2, foot: 28.6, half: 11.4, flat: 3.5, knee: 14, flatFoot: 6, kneeFoot: 22 },
      { from: 157.6, to: 160, top: 5.4, foot: 26, half: 10.4, flat: 3.5, knee: 14, flatFoot: 6, kneeFoot: 21 },
    ],
    ribs: [{ first: [[43, 14.6], [41, 28.6]], last: [[68, 14.6], [66, 28.6]], count: 12, thick: 0.7, half: 11.55, coat: 'dark' }],
  },
  sights: { front: 153.6, rear: 24, look: 'plain' },
  barrel: { from: 104, front: 161, radius: 5.8, port: [76.3, 106, 4.8, 7.6] },
  frame: {
    pieces: [
      {
        points: [[2, 29.8], [133.8, 29.8], [134, 31.2], [118, 33.4], [113.6, 38], [104, 38.8], [82, 39.8], [75, 43], [71, 49], [69, 56], [67, 62], [40, 62], [20, 56], [17.8, 50], [14, 45.4], [9, 42.4], [3, 41], [1.2, 38]],
        half: 10.6, coat: 'frame', round: 1.2, blocks: [[1.8, 29.8, 116, 38.4], [17, 38.4, 71, 58]],
      },
      { points: [[57, 30.6], [69.6, 30.6], [69.6, 34.4], [65, 38], [59.4, 37]], half: 1.6, coat: 'dark', sides: 'left', on: 10.6 },
    ],
    discs: [{ at: [68.4, 63.6], radius: 1.6, half: 5.6, coat: 'dark', sides: 'both' }],
  },
  grip: {
    at: [32, 88], rake: -0.2, top: 46, foot: 131, magazine: 6.4,
    pieces: [
      { points: [[24, 44], [70, 44], [68.4, 58], [69.4, 65.6], [66, 66.6], [62.6, 69], [60, 73], [58, 84], [54, 108], [51.4, 127], [50.6, 131.4], [30, 132]], half: 8.4, coat: 'frame', round: 1.6, slabs: 6 },
      { points: [[17, 47], [17.8, 53], [15, 60.4], [10, 70], [5, 85], [1.4, 105], [0.2, 115], [0.2, 126], [2, 130.4], [8, 132], [43.6, 132.8], [47, 119], [51, 91], [54.4, 72], [60.6, 62], [61.8, 54], [60, 46], [54, 40.6], [44, 38.4], [34, 38.4], [24, 41]], half: 14.2, coat: 'grip', smooth: true, round: 4.6, slabs: 8 },
    ],
    discs: [{ at: [25, 96], radius: 7, half: 14.5, coat: 'grip', sides: 'both' }, { at: [25, 96], radius: 4.6, half: 14.7, coat: 'steel', sides: 'both', slot: 1 }],
    ribs: [
      { first: [[24, 60], [7, 114]], last: [[49, 67], [40, 128]], count: 13, thick: 0.45, half: 14.35, coat: 'dark' },
      { first: [[23, 60], [50, 66]], last: [[8, 114], [41, 128]], count: 20, thick: 0.45, half: 14.3, coat: 'dark' },
    ],
    plate: { points: [[6, 132.4], [8, 135.6], [12, 135.6], [15, 134.6], [17, 137.4], [28, 140], [59, 139.8], [60.4, 134.4], [52, 131.6], [48, 133.2]], half: 8.6, coat: 'dark', slabs: 1 },
  },
  guard: { line: [[69.6, 62], [73, 66.4], [79, 68.4], [90, 68.6], [102, 66], [109.6, 62], [113.6, 55.6], [114.2, 49], [112.6, 42], [111, 36.6]], thick: 3.6, half: 4.4, coat: 'frame' },
  trigger: { at: [86, 50], line: [[84, 38.6], [84.4, 45], [86, 51.6], [89.6, 57], [94.6, 60.6]], thick: 3.2, coat: 'dark' },
  hammer: { axis: [12, 33], points: [[13, 12.2], [10, 9.4], [6, 8.2], [2.4, 9.2], [0.4, 12.4], [0.8, 16], [3.4, 19.2], [5, 24], [6, 31], [9, 36], [15, 36], [17.4, 30], [17, 18], [15.6, 14]], half: 3.6, hole: { at: [5.4, 13.4], radius: 1.8 } },
  levers: [{
    name: 'safety', axis: [18.6, 17], on: 'slide',
    discs: [{ at: [18.6, 17], radius: 3.8, half: 13.4, coat: 'dark', sides: 'left' }],
    pieces: [{ points: [[16, 13.6], [33, 14.2], [37.4, 13.6], [36.6, 18.4], [31.4, 22], [28.4, 21], [28.8, 19.4], [16, 20]], half: 1.9, coat: 'dark', round: 0.9, sides: 'left', on: 11.4 }],
  }],
}
