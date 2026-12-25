import type { PistolTrace } from '../pistol-traced'

/** The alloy-framed 9 mm with the decocking lever, off "SIG Sauer P226 neu.jpg" (Wikimedia Commons, GFDL), its left side turned over. */
export const P226: PistolTrace = {
  name: 'p226', rear: 15, front: 195.4, middle: 8, bore: 5, slotHalf: 4.4,
  slide: {
    runs: [
      { from: 15, to: 40, top: -3, foot: 19, half: 13.2, flat: 7, knee: 5, lean: 0.2, slot: 6.2 },
      { from: 40, to: 88, top: -3, foot: 19, half: 13.2, flat: 7, knee: 5 },
      { from: 88, to: 116, top: -3, foot: 19, half: 13.2, flat: 7, knee: 5, port: 8.4 },
      { from: 116, to: 174.4, top: -3, foot: 19, half: 13.2, flat: 7, knee: 5 },
      { from: 174.4, to: 195.4, top: -3, foot: 12.2, half: 13.2, flat: 7, knee: 5 },
      { from: 170, to: 194.6, top: 10, foot: 34, half: 10.4, flat: 9, knee: 11, flatFoot: 5.4, kneeFoot: 26 },
    ],
    ribs: [{ first: [[31, 5], [26.6, 18.6]], last: [[76, 5], [71.6, 18.6]], count: 10, thick: 0.9, half: 13.35, coat: 'dark' }],
    discs: [{ at: [61, 2.4], radius: 1.2, half: 13, coat: 'dark', sides: 'both' }],
  },
  sights: { front: 185, rear: 27, look: 'dots' },
  barrel: { from: 116, front: 196.2, radius: 6.8, port: [88.3, 118, -2.4, 9.2], rod: { y: 21, radius: 3.4, front: 195 } },
  frame: {
    pieces: [
      {
        points: [[13, 19.3], [169.4, 19.3], [170.6, 34], [172.4, 37], [168, 39.4], [142, 40], [134, 42], [128, 45], [120, 41], [98, 40.6], [84, 41], [78.6, 45], [74, 53], [70, 58], [44, 64], [23, 56], [21.6, 47], [18, 42], [12, 39], [1.6, 37.4], [0.8, 34.6], [5, 31], [9, 25]],
        half: 12.2, coat: 'frame', round: 1.4,
      },
      { points: [[90.6, 20.6], [115.6, 20.6], [115.6, 28.6], [92, 29.4], [90.6, 28]], half: 1, coat: 'dark', sides: 'left', on: 12.2 },
      { points: [[31, 20.2], [45, 20.2], [43.4, 24.4], [32.4, 24.4]], half: 2.4, coat: 'dark', sides: 'left', on: 12.2 },
    ],
    discs: [{ at: [111, 25], radius: 2.7, half: 14.6, coat: 'steel', sides: 'left' }, { at: [111, 25], radius: 2.2, half: 12.5, coat: 'dark', sides: 'right' }, { at: [89, 33.4], radius: 2.2, half: 12.4, coat: 'steel', sides: 'both', slot: 1.57 }],
  },
  grip: {
    at: [36, 86], rake: -0.28, top: 44, foot: 131, magazine: 9,
    pieces: [
      { points: [[18, 41], [22, 47], [24, 56], [16, 74], [8, 92], [3, 110], [1.4, 122], [2, 129], [8, 132.4], [47, 132.6], [50, 130.4], [50.3, 122], [53, 110], [58, 92], [62, 78], [66, 71], [73, 66.8], [77, 66], [74.6, 60], [74.4, 50], [60, 40]], half: 10.4, coat: 'frame', smooth: true, round: 3 },
      // the back of the grip is round: the sides at their full width up to it would leave a square corner where the web of the hand goes
      { points: [[15, 39.6], [19.6, 42.4], [22, 49], [21, 58], [14.8, 72], [7, 90], [2, 108], [0.1, 120], [0.4, 128], [3, 131], [22, 131.4], [28, 105], [36, 80], [42, 60], [40, 40.6], [30, 38.4], [20, 38]], half: 11.8, coat: 'grip', smooth: true, round: 4.6 },
      { points: [[29, 41], [31, 49], [30, 58], [23.8, 72], [16, 90], [11, 108], [9.1, 120], [9.4, 128], [12, 130.6], [34, 131.6], [37.6, 118], [44.6, 95], [50, 77], [54.6, 62], [52, 57], [52, 44], [44, 40]], half: 15.4, coat: 'grip', smooth: true, round: 4.4 },
    ],
    discs: [{ at: [39.4, 52], radius: 3.7, half: 15.7, coat: 'steel', sides: 'both', slot: 0.6 }, { at: [20, 118.6], radius: 3.7, half: 15.7, coat: 'steel', sides: 'both', slot: 0.1 }, { at: [63, 54.4], radius: 4, half: 13.4, coat: 'dark', sides: 'left' }],
    ribs: [
      { first: [[34.6, 57], [14, 127]], last: [[48, 60], [31, 129]], count: 9, thick: 0.45, half: 15.55, coat: 'dark' },
      { first: [[34, 58], [49, 58]], last: [[13.6, 126], [32, 126]], count: 23, thick: 0.45, half: 15.5, coat: 'dark' },
    ],
    plate: { points: [[8, 132.6], [47, 132.8], [50.4, 129.4], [53.6, 128], [53, 131.4], [48, 134.4], [8, 134.6]], half: 9.6, coat: 'dark' },
  },
  guard: { line: [[74.6, 62], [77, 65.4], [83, 67.2], [92, 68.6], [108, 67.8], [120.6, 66.6], [121.4, 60], [122.6, 51], [125, 42]], thick: 3.6, half: 5, coat: 'frame' },
  trigger: { at: [92, 51], line: [[87, 40.6], [91, 46], [92, 52], [95.6, 58], [103.6, 62]], thick: 4.8, coat: 'dark' },
  hammer: { axis: [21.5, 28], points: [[18, 8.4], [11.4, 7.6], [8, 6.6], [5.6, 7], [4.8, 9.6], [6.6, 12.6], [11.4, 15.6], [14.4, 19], [16, 27], [19, 31], [24, 31], [26, 26], [25.4, 13], [22, 9]], half: 3.7 },
  levers: [{
    name: 'decocker', axis: [77, 31], on: 'frame',
    pieces: [
      { points: [[52, 22.6], [64.4, 22.2], [79, 28.4], [79.4, 33], [75, 33.6], [65, 29.6], [52, 29.8]], half: 1, coat: 'dark', sides: 'left', on: 12.2 },
      { points: [[51, 22.4], [64.6, 22], [65, 29.8], [51, 30.2]], half: 3.2, coat: 'dark', round: 1, sides: 'left', on: 12.2 },
    ],
  }],
}
