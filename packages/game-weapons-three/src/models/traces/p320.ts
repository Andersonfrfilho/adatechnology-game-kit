import type { PistolTrace } from '../pistol-traced'

/** The modular striker-fired pistol: off "SIG Sauer P320 compact pistol.jpg" (Wikimedia Commons, CC BY-SA 4.0), its left side turned over, with the nose of the full-size one 20 mm longer. */
export const P320: PistolTrace = {
  name: 'p320', rear: 16, front: 202, middle: 13.8, bore: 12.6,
  slide: {
    runs: [
      { from: 16, to: 88, top: 4.6, foot: 23, half: 12.8, flat: 7.5, knee: 11, lean: 0.3 },
      { from: 88, to: 118, top: 4.6, foot: 23, half: 12.8, flat: 7.5, knee: 11, port: 15 },
      { from: 118, to: 202, top: 4.6, foot: 23, half: 12.8, flat: 7.5, knee: 11 },
    ],
    ribs: [
      { first: [[34, 11.2], [26, 22.4]], last: [[64.6, 11.2], [56.6, 22.4]], count: 8, thick: 1, half: 12.95, coat: 'dark' },
      { first: [[159, 11.2], [152, 22.4]], last: [[192, 11.2], [185, 22.4]], count: 7, thick: 1, half: 12.95, coat: 'dark' },
    ],
  },
  sights: { front: 191, rear: 28.4, look: 'dots' },
  barrel: { from: 118, front: 203, radius: 6.8, port: [88.3, 120, 5.2, 9.2] },
  frame: {
    pieces: [
      {
        points: [[15.8, 23.3], [202, 23.3], [203, 34], [201, 38.4], [200.4, 46], [197.6, 49.6], [128, 49.8], [120, 51], [116, 48.6], [106, 47], [82, 46.4], [75, 48.4], [70.6, 53], [69, 60], [68, 64], [40, 66], [22, 60], [18.6, 53], [14, 47.6], [4, 43.6], [0.2, 39.2], [7, 36], [12, 30.4]],
        half: 13.4, coat: 'frame', round: 1.4, blocks: [[9, 23.3, 200.6, 45.8], [19, 45.8, 71, 62]],
      },
      { points: [[88.4, 24.4], [106, 24.8], [116.6, 25], [114, 31], [108.6, 37.4], [103, 32.4], [88.4, 31.8]], half: 1, coat: 'dark', sides: 'left', on: 13.4 },
      { points: [[42, 24], [54.4, 24], [53, 30], [41, 30]], half: 0.8, coat: 'dark', sides: 'both', on: 13.4 },
    ],
    ribs: [
      { first: [[160, 43.4], [160, 48.2]], last: [[191, 43.4], [191, 48.2]], count: 4, thick: 3.2, half: 13.55, coat: 'hole' },
      { first: [[130, 40.6], [199, 40.6]], last: [[130, 40.6], [199, 40.6]], count: 1, thick: 1.4, half: 13.5, coat: 'hole' },
    ],
  },
  grip: {
    at: [36, 88], rake: -0.25, top: 48, foot: 127, magazine: 10,
    pieces: [
      { points: [[1, 38], [5, 43.8], [14, 47.8], [17.8, 52], [18.7, 62], [15, 74], [8, 92], [3, 107], [0.6, 118], [0.4, 130], [3, 131.7], [9, 132], [11, 127.4], [51.6, 127.4], [53, 122], [57, 105], [61, 88], [63, 80], [68, 75.6], [73, 74], [76, 73.6], [71.4, 69], [68.6, 61], [69.6, 50], [60, 42], [30, 38], [12, 33]], half: 14.5, coat: 'frame', smooth: true, round: 4.2, slabs: 8 },
      { points: [[25.6, 66], [30, 65.4], [52, 71], [56, 77], [55, 86], [49, 112], [46, 124], [41, 124], [36, 119], [13, 118.6], [10.6, 115], [17, 92]], half: 15.7, coat: 'grip', round: 1 },
    ],
    discs: [],
    ribs: [{ first: [[61, 62.6], [58, 70.4]], last: [[65.4, 65], [63.4, 71]], count: 4, thick: 1, half: 15.05, coat: 'dark' }],
    plate: { points: [[9.4, 127.8], [52.6, 127.8], [52.6, 132], [49, 134.5], [9.4, 134]], half: 13.8, coat: 'frame', slabs: 1 },
  },
  guard: { line: [[71, 68], [76, 72.4], [84, 74.8], [92, 75.4], [106, 75], [118.4, 74.2], [120.2, 69], [120.4, 58], [122, 49]], thick: 3.6, half: 5.6, coat: 'frame' },
  trigger: { at: [85, 58], line: [[85, 45.8], [84, 53], [84.6, 60], [87, 66], [92, 70]], thick: 5, coat: 'dark' },
}
