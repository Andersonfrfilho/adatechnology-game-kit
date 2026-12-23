import type { PistolTrace } from '../pistol-traced'

/** The striker-fired pistol of the green frame, off "Walther P99 AS.jpg" (Wikimedia Commons, public domain), its right side. */
export const P99: PistolTrace = {
  name: 'p99', rear: 0.6, front: 179, middle: 17.5, bore: 13.8,
  slide: {
    runs: [
      { from: 0.6, to: 80, top: 6, foot: 29, half: 13.6, flat: 8, knee: 17, lean: 0.25 },
      { from: 80, to: 108, top: 6, foot: 29, half: 13.6, flat: 8, knee: 17, port: 18.6 },
      { from: 108, to: 179, top: 6, foot: 29, half: 13.6, flat: 8, knee: 17 },
    ],
    ribs: [
      { first: [[13.6, 18.6], [10.6, 28.4]], last: [[65, 18.6], [62, 28.4]], count: 15, thick: 0.8, half: 13.75, coat: 'dark' },
      { first: [[4.4, 18], [79, 18]], last: [[4.4, 18], [79, 18]], count: 1, thick: 0.5, half: 13.72, coat: 'dark' },
    ],
  },
  sights: { front: 167, rear: 13, look: 'dots' },
  barrel: { from: 108, front: 180, radius: 6.8, port: [80.3, 110, 6.6, 9.4] },
  frame: {
    pieces: [
      {
        points: [[0.7, 29.3], [178.6, 29.3], [178.4, 34], [176, 38.4], [173.6, 38.8], [172.6, 42], [166, 42.6], [163, 41], [133, 42.6], [128, 44.5], [120, 45], [112, 43.6], [92, 43.8], [80, 45.4], [75.6, 50], [73.4, 56], [72, 62], [40, 64], [23, 56], [20.6, 50], [15, 44.4], [9, 41], [3, 39.6], [0.7, 35]],
        half: 13.2, coat: 'frame', round: 1.4, blocks: [[0.8, 29.3, 172, 41.6], [19, 41.6, 75, 60]],
      },
      { points: [[93.6, 30.4], [103.4, 30.4], [103.4, 40], [93.6, 40]], half: 0.45, coat: 'steel', sides: 'both', on: 13.2 },
      { points: [[60, 30.6], [92, 30.6], [92, 34], [78, 36.8], [60, 35.4]], half: 1.1, coat: 'dark', sides: 'left', on: 13.2 },
    ],
    discs: [{ at: [87.6, 35.2], radius: 2.1, half: 13.45, coat: 'dark', sides: 'right' }, { at: [108.4, 38.6], radius: 1.2, half: 13.4, coat: 'dark', sides: 'both' }, { at: [26.4, 45], radius: 1.7, half: 13.5, coat: 'dark', sides: 'both' }],
    ribs: [{ first: [[137, 32], [175, 32]], last: [[137, 38.6], [175, 38.6]], count: 3, thick: 1.1, half: 13.35, coat: 'hole' }],
  },
  grip: {
    at: [36, 88], rake: -0.3, top: 46, foot: 125, magazine: 10,
    pieces: [
      { points: [[1.4, 37.4], [10, 41.4], [16.6, 45.6], [20.4, 50.4], [21.4, 55.6], [19.4, 62.6], [13, 74], [6, 86], [2.4, 96], [1.2, 106], [2, 116], [5.4, 128], [11, 129.4], [13, 124], [52.6, 128], [53, 126], [50.2, 119], [50.4, 112], [54, 104], [58, 94], [61, 86], [62.4, 76], [66, 72.4], [72, 71.4], [75.6, 71.6], [75, 65.4], [73.2, 58], [73, 48], [60, 40], [30, 36], [10, 34]], half: 14.9, coat: 'frame', smooth: true, round: 4.6, slabs: 8 },
      { points: [[64, 57.6], [72.6, 58.4], [75.4, 66], [73.6, 70.4], [62.4, 71], [61.4, 63]], half: 14.1, coat: 'dark' },
    ],
    discs: [{ at: [8, 113.6], radius: 1.8, half: 14.1, coat: 'dark', sides: 'both' }],
    ribs: [
      { first: [[51, 72], [61.6, 75]], last: [[43, 116], [50.2, 118]], count: 9, thick: 0.8, half: 14.4, coat: 'dark' },
      { first: [[25, 62], [14, 98]], last: [[25, 62], [14, 98]], count: 1, thick: 0.6, half: 15, coat: 'dark' },
      { first: [[46, 70], [32, 103]], last: [[50, 71], [38, 105]], count: 2, thick: 0.6, half: 15, coat: 'dark' },
      { first: [[14, 99], [42, 112]], last: [[13, 119], [42, 123]], count: 2, thick: 0.6, half: 15, coat: 'dark' },
    ],
    plate: { points: [[13, 123.4], [52.4, 127.6], [54.2, 133], [50, 134.6], [30, 133.6], [11, 130.8]], half: 13.6, coat: 'dark', slabs: 1 },
  },
  guard: { line: [[74.4, 65], [78, 70], [85, 72.4], [100, 72.6], [118.6, 72.4], [121.8, 69], [123.4, 60], [123.4, 52], [121, 44.6]], thick: 4.6, half: 5.4, coat: 'frame' },
  trigger: { at: [92, 53], line: [[86, 44.6], [90.6, 50], [92, 56], [95.6, 61], [101.8, 63.6]], thick: 4.6, coat: 'dark' },
}
