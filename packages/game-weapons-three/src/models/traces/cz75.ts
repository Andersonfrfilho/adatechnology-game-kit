import type { PistolTrace } from '../pistol-traced'

/** The Czech 9 mm whose slide runs inside the frame, off "CZ 75.jpg" (Wikimedia Commons, CC0), its left side turned over. */
export const CZ75: PistolTrace = {
  name: 'cz75', rear: 16.4, front: 205.6, middle: 16, bore: 16.6, slotHalf: 4.4,
  slide: {
    runs: [
      { from: 16.4, to: 58, top: 7.6, foot: 20.4, half: 11.6, flat: 4.5, knee: 13, lean: 0.5, slot: 11.6 },
      { from: 58, to: 90, top: 7.6, foot: 20.4, half: 11.6, flat: 4.5, knee: 13 },
      { from: 90, to: 119, top: 7.6, foot: 20.4, half: 11.6, flat: 4.5, knee: 13, port: 17.4 },
      { from: 119, to: 136, top: 7.6, foot: 20.4, half: 11.6, flat: 4.5, knee: 13 },
      { from: 136, to: 205.6, top: 7.6, foot: 25.8, half: 12.3, flat: 4.5, knee: 13.4 },
      { from: 165.8, to: 203, top: 20, foot: 41, half: 10.6, flat: 9, knee: 21, flatFoot: 5, kneeFoot: 34 },
    ],
    ribs: [{ first: [[29, 12.6], [29, 19.8]], last: [[56.4, 12.6], [56.4, 19.8]], count: 13, thick: 0.8, half: 11.75, coat: 'dark' }],
  },
  sights: { front: 196, rear: 34, look: 'dots' },
  barrel: { from: 119, front: 206.6, radius: 6.8, port: [90.3, 121, 8, 8.4], rod: { y: 33, radius: 3.6, front: 203.6 } },
  frame: {
    pieces: [
      {
        points: [[16.2, 20.7], [135.6, 20.7], [136, 26.1], [166.4, 26.1], [166, 40.6], [163.6, 44.6], [137, 45], [130, 46.8], [122, 49], [112, 46.4], [98, 46.6], [88, 47.6], [81, 52], [77, 59], [75, 66], [40, 66], [24, 60], [21.6, 52], [18, 44.6], [13, 42.4], [4, 44.4], [-1.2, 43.6], [-1.2, 41], [6, 40], [12, 35.6], [15.4, 29]],
        half: 12.5, coat: 'frame', round: 1.4, blocks: [[15.6, 20.7, 136, 44.4], [136, 26.1, 166, 44.6], [21.6, 44.4, 78, 64]],
      },
      { points: [[66.6, 26], [70, 23.4], [77.6, 23.8], [79, 25], [92, 25], [93.6, 28], [92.6, 32.6], [70, 32.4], [66.8, 29.4]], half: 1.6, coat: 'dark', round: 0.8, sides: 'left', on: 12.5 },
    ],
    discs: [{ at: [64, 67.5], radius: 3.9, half: 12.4, coat: 'dark', sides: 'left' }, { at: [92.4, 39.6], radius: 1.2, half: 12.65, coat: 'steel', sides: 'both' }, { at: [86, 28.4], radius: 2.4, half: 12.8, coat: 'dark', sides: 'right' }],
  },
  grip: {
    at: [36, 94], rake: -0.29, top: 48, foot: 138, magazine: 9,
    pieces: [
      { points: [[20, 45], [22.4, 54], [22, 62], [17.4, 72.6], [10, 86], [3, 108], [-0.8, 124], [-1.4, 132], [2, 137], [6.6, 139], [49.8, 138.4], [50, 128], [52, 118], [58, 97], [62, 82], [66, 76.4], [71, 74.4], [77.6, 74.6], [75.4, 69], [74.6, 60], [78, 50], [60, 44]], half: 11, coat: 'frame', smooth: true, round: 3, slabs: 8 },
      { points: [[29, 46], [61, 46], [57, 60], [51, 78], [43.6, 102], [36, 126], [33, 138], [8, 138], [4.4, 133], [7.6, 118], [14.8, 97], [22, 78], [28, 65], [29.6, 55]], half: 15.4, coat: 'grip', smooth: true, round: 4, slabs: 8 },
    ],
    discs: [{ at: [14.6, 92], radius: 3.2, half: 14.4, coat: 'steel', sides: 'both', slot: 0.6 }],
    ribs: [
      { first: [[29, 65], [10, 131]], last: [[48.6, 66], [27, 133]], count: 9, thick: 0.5, half: 15.55, coat: 'dark' },
      { first: [[29.6, 65], [49, 66]], last: [[10, 131], [27.4, 133]], count: 21, thick: 0.5, half: 15.5, coat: 'dark' },
    ],
    plate: { points: [[6.6, 139.2], [50.2, 138.6], [51, 133.4], [54.6, 135.4], [54, 138.4], [48, 141], [40, 142], [6.6, 141.4]], half: 9.6, coat: 'dark', slabs: 1 },
  },
  guard: { line: [[75.4, 69], [80, 74], [87, 76.4], [95, 77], [104, 76], [113, 71.8], [119, 65.6], [121.2, 59], [121.4, 54], [122.8, 49]], thick: 2.6, half: 4.6, coat: 'frame' },
  trigger: { at: [95.4, 57], line: [[94, 46.6], [95.6, 52], [95, 58], [97.4, 65], [104.6, 71]], thick: 3.4, coat: 'dark' },
  hammer: { axis: [23.5, 32], points: [[22, 13.4], [17, 13.6], [9.6, 12], [4.6, 12.6], [3.6, 14.4], [5.6, 16.4], [11, 16.2], [15, 18], [16.6, 22], [18, 31], [21, 35], [26, 35], [28, 30], [27.4, 18], [25.4, 14.2]], half: 3.7 },
  levers: [{
    name: 'safety', axis: [52, 29.4], on: 'frame',
    discs: [{ at: [52, 29.4], radius: 2.4, half: 14.2, coat: 'steel', sides: 'left' }],
    pieces: [
      { points: [[29, 30.6], [31.4, 26], [37.4, 24], [48, 24.6], [54.6, 27], [55.6, 31], [51, 34], [44, 36.8], [33.6, 36.6]], half: 1, coat: 'dark', sides: 'left', on: 12.5 },
      { points: [[28.6, 30], [38, 27], [41, 29.6], [39, 32.4], [31, 34]], half: 2.8, coat: 'dark', round: 1.2, sides: 'left', on: 12.5 },
    ],
  }],
}
