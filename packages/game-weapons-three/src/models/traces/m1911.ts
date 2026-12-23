import type { PistolTrace } from '../pistol-traced'

/** The .45 pistol of 1911, off "1911A1-JH01 NoBG.png" (Wikimedia Commons, CC BY-SA 4.0), its left side turned over. */
export const M1911: PistolTrace = {
  name: 'm1911',
  rear: 24.5,
  front: 212.5,
  middle: 18.4,
  bore: 18.4,
  slotHalf: 4.7,
  slide: {
    runs: [
      { from: 24.5, to: 37, top: 6, foot: 30.6, half: 11.6, flat: 5.5, knee: 13.5, lean: 0.3, slot: 10.2 },
      { from: 37, to: 89, top: 6, foot: 30.6, half: 11.6, flat: 5.5, knee: 13.5 },
      { from: 89, to: 119, top: 6, foot: 30.6, half: 11.6, flat: 5.5, knee: 13.5, port: 17.5 },
      { from: 119, to: 212.5, top: 6, foot: 30.6, half: 11.6, flat: 5.5, knee: 13.5 },
      { from: 171.5, to: 212.2, top: 24, foot: 41.8, half: 9, flat: 8, knee: 25, flatFoot: 3.5, kneeFoot: 35.5 },
    ],
    collars: [
      { from: 211, to: 214.6, y: 18.4, radius: 8.9, coat: 'bright' },
      { from: 211, to: 213.4, y: 35.2, radius: 5.4, coat: 'dark' },
    ],
    ribs: [{ first: [[45.5, 13], [41, 29.4]], last: [[78.5, 13], [74, 29.4]], count: 20, thick: 0.6, half: 11.7, coat: 'dark' }],
  },
  sights: { front: 203.5, rear: 42, look: 'plain' },
  barrel: { from: 119, front: 216, radius: 7.3, port: [89.2, 121, 6.5, 8.4], rod: { y: 35.2, radius: 3.6, front: 212.6 } },
  frame: {
    pieces: [
      {
        points: [[24.8, 30.9], [171.2, 30.9], [171.2, 43.3], [166.5, 44], [128.2, 44.7], [124, 46.5], [120, 49], [115, 48.5], [112, 47.3], [104, 46.3], [94, 46.5], [88, 48.5], [84, 52], [80.5, 58], [60, 58], [24, 52], [21.5, 37]],
        half: 9.7, coat: 'frame', blocks: [[24.8, 30.9, 171, 45.5], [24, 45.5, 84, 57]],
      },
      {
        points: [[40, 34], [23.8, 34], [21.5, 36], [20, 37.2], [15.3, 39.2], [9.3, 39.3], [5.8, 40.2], [2.3, 42.8], [1.3, 45.8], [3.8, 48.3], [13.2, 49.3], [18.5, 51.8], [22.5, 56.2], [23.7, 62], [22.8, 66.2], [16.8, 79.5], [7.5, 101.8], [2, 113.8], [0.2, 120.5], [0.2, 127.8], [2.3, 130.3], [10, 131.8], [39.8, 136.2], [49.5, 136.3], [53.5, 133.5], [69.7, 82], [72, 77.5], [74.5, 75.2], [77.5, 73.6], [81, 66], [80.8, 55]],
        half: 8.4, coat: 'frame', smooth: true, round: 2.4, slabs: 8,
      },
      { points: [[73.5, 31.3], [86, 32.5], [105, 32.8], [108.6, 36.6], [106, 40.8], [91, 40.6], [86, 38.8], [73.5, 39.5]], half: 1.5, coat: 'dark', sides: 'left', on: 9.7 },
      { points: [[43, 33], [73.5, 33], [73.5, 36.8], [43, 37]], half: 1.6, coat: 'dark', round: 1.3, sides: 'left', on: 9.7 },
    ],
    discs: [
      { at: [73.6, 64.5], radius: 3.7, half: 11.2, coat: 'dark', sides: 'left' },
      { at: [73.6, 64.5], radius: 3.2, half: 10, coat: 'dark', sides: 'right', slot: 0.7 },
      { at: [98, 37], radius: 2.3, half: 10.2, coat: 'dark', sides: 'right' },
    ],
  },
  grip: {
    at: [38, 90], rake: -0.3, top: 46, foot: 135, magazine: 6.9,
    pieces: [{ points: [[41, 37.4], [56, 36.4], [73.4, 42.5], [70, 58], [67.2, 70], [60.5, 92], [52.5, 115], [45, 135.4], [10.5, 130.6], [8.5, 124], [13.5, 112], [24.5, 85], [31.5, 66], [35.5, 52], [38.5, 43]], half: 15.6, coat: 'grip', smooth: true, round: 4, slabs: 7 }],
    discs: [{ at: [54, 47.8], radius: 3.5, half: 15.9, coat: 'steel', sides: 'both', slot: 0.5 }, { at: [27, 121], radius: 3.5, half: 15.9, coat: 'steel', sides: 'both', slot: -0.4 }],
    ribs: [
      { first: [[36.5, 58], [15, 114]], last: [[63.5, 66], [47, 118]], count: 13, thick: 0.45, half: 15.75, coat: 'dark' },
      { first: [[37, 60], [65, 63]], last: [[16, 112], [48, 117]], count: 19, thick: 0.45, half: 15.7, coat: 'dark' },
    ],
    plate: { points: [[9.5, 131.4], [49.5, 136.4], [49.5, 138.6], [9.5, 133.6]], half: 8.6, coat: 'dark', round: 0.6, slabs: 1 },
  },
  guard: { line: [[74, 73.5], [80, 71.5], [92, 71.3], [105.8, 71.2], [110, 70], [114.6, 66.3], [117.6, 61], [118.2, 56], [117.6, 51], [115.5, 46.5]], thick: 3, half: 4.4, coat: 'frame' },
  trigger: { at: [87.5, 58], line: [[91, 46], [87, 52], [85.6, 58], [87.2, 63.5], [92, 69]], thick: 4.6, coat: 'bright' },
  hammer: { axis: [29.5, 31.5], points: [[31, 10.8], [27.8, 11.2], [22.8, 13.2], [19.7, 13.2], [15.8, 11], [12, 11.7], [12.3, 13.4], [19, 16.3], [22.5, 19.5], [24.7, 23.3], [24.8, 31], [27, 35], [32, 35], [34, 29], [34.6, 16], [34, 11.5]], half: 3.9 },
  levers: [{
    name: 'safety', axis: [22, 47], on: 'frame',
    pieces: [
      { points: [[16, 45.5], [30, 44.4], [37.5, 38.8], [39.8, 43.5], [37, 50.5], [29, 53.3], [24, 49]], half: 0.8, coat: 'dark', sides: 'left', on: 9.7 },
      { points: [[19, 38.8], [33, 33], [38, 31.2], [41.8, 34], [41, 37.4], [36, 40.8], [22, 45], [16, 43.5]], half: 2.6, coat: 'dark', round: 1.4, sides: 'left', on: 9.7 },
    ],
  }],
}
