import type { PistolTrace } from '../pistol-traced'

/** The polymer pistol with the lever at the rear of its frame, off "HK USP.svg" (Wikimedia Commons, CC BY-SA 4.0), its right side. */
export const USP: PistolTrace = {
  name: 'usp', rear: 3.5, front: 193.8, middle: 19.5, bore: 15.6, slotHalf: 4.4,
  slide: {
    runs: [
      { from: 3.5, to: 33, top: 5, foot: 34, half: 14.2, flat: 8, knee: 13, lean: 0.29, slot: 9.6 },
      { from: 33, to: 90, top: 5, foot: 34, half: 14.2, flat: 8, knee: 13 },
      { from: 90, to: 117, top: 5, foot: 34, half: 14.2, flat: 8, knee: 13, port: 21.5 },
      { from: 117, to: 181, top: 5, foot: 34, half: 14.2, flat: 8, knee: 13 },
      { from: 181, to: 193.8, top: 5, foot: 29.6, half: 14.2, flat: 8, knee: 13 },
    ],
    ribs: [{ first: [[14.4, 15.6], [10.2, 31.4]], last: [[54, 15.6], [50.4, 31.4]], count: 15, thick: 0.9, half: 14.35, coat: 'dark' }],
    pieces: [{ points: [[83, 16], [89.6, 16], [89.6, 21], [83, 21]], half: 0.35, coat: 'steel', sides: 'right', on: 14.2 }],
  },
  sights: { front: 183, rear: 25.5, look: 'dots' },
  barrel: { from: 117, front: 194.6, radius: 7, port: [90.3, 119, 5.6, 9.6], rod: { y: 31.6, radius: 3, front: 193 } },
  frame: {
    pieces: [
      {
        points: [[3.6, 34.3], [180.4, 34.3], [181.4, 33.6], [191.4, 30.2], [191.9, 42], [190, 44.3], [141, 44.3], [137.4, 46.2], [130, 47.6], [125, 46.2], [84, 46.2], [79.5, 48], [76.5, 52], [75, 58], [73, 62], [40, 62], [21, 57], [16, 52.4], [10, 49.7], [1.6, 47.2], [0.4, 45]],
        half: 13.7, coat: 'frame', round: 1.4, blocks: [[2, 34.3, 190.5, 45.6], [19, 45.6, 76, 60]],
      },
      { points: [[17, 34.6], [57, 34.8], [103, 35.4], [106, 38.6], [102, 42], [82, 41], [60, 39.6], [57, 37]], half: 1.1, coat: 'dark', sides: 'left', on: 13.7 },
    ],
    discs: [{ at: [102.6, 38.9], radius: 2.4, half: 14, coat: 'dark', sides: 'right' }, { at: [92.5, 43.6], radius: 1.1, half: 13.9, coat: 'dark', sides: 'both' }],
    ribs: [{ first: [[124, 38.6], [184, 38.6]], last: [[124, 42.4], [184, 42.4]], count: 3, thick: 0.8, half: 13.85, coat: 'hole' }],
  },
  grip: {
    at: [38, 90], rake: -0.29, top: 48, foot: 127, magazine: 10,
    pieces: [
      { points: [[1, 45.6], [10, 49.8], [15.4, 52], [19, 56.4], [20.3, 62], [19.3, 66.5], [14, 77], [8, 92], [3.5, 107], [1.3, 120], [0.9, 129], [3, 132], [9.6, 133], [11, 127.2], [46, 127.4], [54, 126], [56.3, 123.5], [56, 116], [60, 102], [66, 80.5], [69, 74.6], [73, 73], [77, 72.6], [76.6, 68], [75.4, 62], [75.4, 54], [70, 46], [40, 44], [20, 43]], half: 14.7, coat: 'frame', smooth: true, round: 4.2, slabs: 8 },
      { points: [[32, 60], [40, 53.4], [50, 50.4], [65.5, 50], [67.3, 52.5], [63, 66], [54, 92], [47.4, 114], [46, 122], [14, 122.4], [9.4, 119], [9.2, 114], [14.5, 96], [22, 78]], half: 16, coat: 'frame', round: 1.2 },
      { points: [[70.5, 67.6], [77.6, 69.6], [76.6, 73.2], [70.4, 74.8]], half: 14.2, coat: 'dark' },
    ],
    discs: [{ at: [6.8, 124], radius: 1.8, half: 14.6, coat: 'dark', sides: 'both' }],
    ribs: [
      { first: [[30, 65], [62, 65]], last: [[13, 117], [45, 117]], count: 19, thick: 0.5, half: 16.2, coat: 'dark' },
      { first: [[31, 62], [12, 117]], last: [[62, 62], [44, 117]], count: 12, thick: 0.5, half: 16.15, coat: 'dark' },
    ],
    plate: { points: [[11, 127.6], [45, 127.8], [55, 125.8], [57.3, 130], [55, 132.5], [45, 133.8], [10.6, 133.2]], half: 14, coat: 'dark', slabs: 1 },
  },
  guard: { line: [[75.4, 66], [79.5, 71], [87, 74], [96, 75], [104, 74.4], [112, 75], [122, 74.6], [127, 71.6], [130, 65], [132.6, 55], [135.5, 45.4]], thick: 3.4, half: 6, coat: 'frame' },
  trigger: { at: [95.5, 57], line: [[96, 45.4], [93.4, 52], [93.4, 59], [97, 65], [103.4, 68.2]], thick: 4.4, coat: 'dark' },
  hammer: { axis: [15.5, 33], points: [[10.4, 9.8], [9, 7.8], [6.5, 7.6], [4.4, 9.6], [4.2, 12.6], [8, 18], [9.5, 24], [10.5, 31], [13, 36], [18, 36], [19.6, 30], [18.6, 19], [15.4, 12]], half: 3.7 },
  levers: [{ name: 'safety', axis: [18.6, 37.6], on: 'frame', discs: [{ at: [18.6, 37.6], radius: 5, half: 15.4, coat: 'dark', sides: 'left' }], pieces: [{ points: [[17, 34], [26, 33.6], [40, 32.8], [43.5, 34.4], [43, 37.6], [38, 39], [26, 41], [17, 41.4]], half: 1.9, coat: 'dark', round: 1, sides: 'left', on: 13.7 }] }],
}
