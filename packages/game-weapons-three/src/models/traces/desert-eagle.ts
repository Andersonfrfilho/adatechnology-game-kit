import type { PistolTrace } from '../pistol-traced'

/** The gas-operated .50 with the fixed barrel, off "Desert-Eagle-p1030134.jpg" (Wikimedia Commons, CC BY-SA 2.0 fr), its left side turned over. */
export const DESERT_EAGLE: PistolTrace = {
  name: 'desert-eagle', rear: 27.6, front: 268.6, middle: 18, bore: 18.6, slotHalf: 5.6, kick: 1.8,
  slide: {
    runs: [
      { from: 27.6, to: 62, top: 3, foot: 33, half: 15.4, flat: 10, knee: 8.4, lean: 0.62, slot: 13.6 },
      { from: 62, to: 86, top: 3, foot: 33, half: 15.4, flat: 10, knee: 8.4 },
      { from: 86, to: 115, top: 3, foot: 33, half: 15.4, flat: 10, knee: 8.4, port: 22 },
    ],
    pieces: [{ points: [[113.6, 9], [115.4, 9], [117.4, 17], [122, 21.6], [241, 21.6], [243, 24], [243, 31], [240.6, 33], [113.6, 33]], half: 2.6, coat: 'slide', sides: 'both', on: 12.8 }],
    // on the right the port begins after the fifth
    ribs: [
      { first: [[59, 9.4], [45, 32]], last: [[110, 9.4], [101, 32]], count: 10, thick: 1, half: 15.52, coat: 'dark', sides: 'left' },
      { first: [[59, 9.4], [45, 32]], last: [[81.7, 9.4], [69.9, 32]], count: 5, thick: 1, half: 15.52, coat: 'dark', sides: 'right' },
    ],
  },
  sights: { front: 255, rear: 55, look: 'plain', fixedFront: true },
  barrel: {
    from: 115.6, front: 269.4, radius: 8.6, port: [86.4, 116.4, 4, 10], chamber: 'slide',
    runs: [
      { from: 115.8, to: 245, top: 10, foot: 33.1, half: 12.6, flat: 5.8, knee: 21 },
      { from: 245, to: 268.6, top: 10, foot: 33.1, half: 15.2, flat: 5.8, knee: 23 },
    ],
    pieces: [{ points: [[116.2, 6], [264.6, 6], [267, 11.4], [116.2, 11.4]], half: 5.4, coat: 'slide' }],
  },
  frame: {
    pieces: [
      {
        points: [[6, 38], [20, 36.4], [28, 33.4], [267.6, 33.4], [265.6, 41], [263, 46.4], [260, 48.8], [165, 50], [154, 52.6], [147, 57], [143.6, 62], [138.6, 62], [137, 56], [131, 48], [124, 44], [106, 42.6], [98, 46], [93, 53], [91, 62], [80, 66], [44, 64], [37, 60.6], [34, 56.4], [28, 53.4], [20, 52], [5.4, 52], [0.6, 43]],
        half: 14.4, coat: 'frame', round: 1.6,
      },
      { points: [[126, 34.4], [142, 36.4], [142, 39.4], [126, 39.4]], half: 0.8, coat: 'steel', sides: 'left', on: 14.4 },
      { points: [[94, 69.6], [104, 70.4], [142, 69.8], [144.2, 73], [143.6, 79.6], [142, 80.8], [106, 80.6], [97, 82.4], [92, 80]], half: 5.6, coat: 'frame' },
    ],
    discs: [{ at: [140.4, 44.4], radius: 2.4, half: 14.8, coat: 'dark', sides: 'both' }, { at: [106.4, 41.4], radius: 1.6, half: 14.6, coat: 'steel', sides: 'both' }],
  },
  grip: {
    at: [52, 95], rake: -0.32, top: 56, foot: 137, magazine: 9.4,
    pieces: [
      { points: [[50, 48], [90, 50], [91.6, 58], [97, 67], [106, 71], [104, 80.4], [98, 82], [94, 86], [91, 97], [87, 115], [84.4, 128], [87.4, 138], [80, 136.6], [8.4, 136.4], [7, 128.4], [30, 124]], half: 12.6, coat: 'frame', round: 2.6 },
      { points: [[52, 36.6], [61, 36], [64.4, 43], [91.4, 45], [90, 58], [86, 68.6], [78, 100], [71.4, 126.4], [8.4, 127], [6.6, 124], [9, 115], [18, 100], [25.4, 87], [33, 70], [37.6, 62], [43, 53]], half: 16.6, coat: 'grip', smooth: true, round: 5 },
    ],
    discs: [{ at: [55, 80], radius: 7.6, half: 16.8, coat: 'grip', sides: 'both' }, { at: [95.4, 64.4], radius: 3.4, half: 13.6, coat: 'steel', sides: 'left' }],
    ribs: [{ first: [[53, 46], [86, 48]], last: [[17, 116], [67, 119]], count: 26, thick: 0.5, half: 16.72, coat: 'dark' }],
    plate: { points: [[8.4, 136.8], [87, 138.6], [89, 143], [88.4, 149], [78, 152], [29, 152.6], [26, 147], [16, 145], [9, 141]], half: 13, coat: 'dark' },
  },
  guard: { line: [[138, 73], [141, 69], [141.4, 60], [141, 48]], thick: 4.6, half: 5.4, coat: 'frame' },
  trigger: { at: [109, 58], line: [[113.6, 44], [109.4, 52], [108, 59], [109.4, 65], [112.6, 69]], thick: 5.6, coat: 'bright' },
  hammer: { axis: [35.5, 38], points: [[34, 17.4], [28, 16], [24, 15.4], [22, 17.6], [22.4, 22], [25.6, 28], [27, 34], [29, 41], [34, 44], [39, 43], [41, 36], [40, 24], [37.6, 19]], half: 4.6, back: 0.6, hole: { at: [27, 20], radius: 1.8 } },
  levers: [{
    name: 'safety', axis: [52.6, 12], on: 'slide',
    discs: [{ at: [52.6, 12], radius: 4.6, half: 17.6, coat: 'steel', sides: 'both', slot: 0.6 }],
    pieces: [{ points: [[45.6, 13], [47, 8], [51, 6.4], [66, 8], [71, 4.8], [74.4, 6.4], [73.6, 11], [69, 16], [65, 20.4], [62.4, 19.4], [63.4, 16], [55, 18], [48.4, 17.4]], half: 1.6, coat: 'steel', sides: 'both', on: 15.4 }],
  }],
}
