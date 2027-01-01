import { sharedGeometry } from './geometry-cache'
import type { ModelKit, Parent } from './kit'

/** The letters stamped on a receiver, five rows of three (or five) dots each. Only what the guns carry; a new letter is a new row here. */
const LETTERS: Readonly<Record<string, readonly string[]>> = {
  A: ['.#.', '#.#', '###', '#.#', '#.#'], E: ['###', '#..', '##.', '#..', '###'], F: ['###', '#..', '##.', '#..', '#..'], I: ['###', '.#.', '.#.', '.#.', '###'],
  M: ['#...#', '##.##', '#.#.#', '#...#', '#...#'], O: ['###', '#.#', '#.#', '#.#', '###'], S: ['###', '#..', '###', '..#', '###'], T: ['###', '.#.', '.#.', '.#.', '.#.'], U: ['#.#', '#.#', '#.#', '#.#', '###'],
  C: ['###', '#..', '#..', '#..', '###'], L: ['#..', '#..', '#..', '#..', '###'], 1: ['.#.', '##.', '.#.', '.#.', '###'], 4: ['#.#', '#.#', '###', '..#', '..#'], 5: ['###', '#..', '###', '..#', '###'], 6: ['###', '#..', '###', '#.#', '###'],
  '.': ['.', '.', '.', '.', '#'], ' ': ['..', '..', '..', '..', '..'],
}

export interface RaisedText {
  readonly text: string
  /** The middle of the word, and the flat it stands on. */
  readonly x: number
  readonly y: number
  readonly z: number
  /** The side of the gun it is read from: its right (+z) or its left. */
  readonly side: 1 | -1
  /** The height of a letter, metres. */
  readonly height: number
}

/** A word raised a fifth of a millimetre off the side of a gun, one mesh whatever its length. */
export const raisedText = (kit: ModelKit, parent: Parent, { text, x, y, z, side, height }: RaisedText): void => {
  const { THREE, M } = kit
  const dot = height / 5, depth = 0.0002
  // the word, the side it is read from and its height are all that shape it
  const geometry = sharedGeometry(kit, `raised:${side}:${height}:${text}`, () => {
    const rows = [0, 1, 2, 3, 4].map((row) => [...text].map((letter) => LETTERS[letter]![row]!).join('.'))
    const wide = rows[0]!.length
    const shapes = rows.flatMap((row, down) => [...row.matchAll(/#+/g)].map(({ index, 0: run }) => {
      const from = (index - wide / 2) * dot * side, to = (index + run.length - wide / 2) * dot * side
      const [left, right] = from < to ? [from, to] : [to, from], top = height / 2 - down * dot
      return new THREE.Shape([[left, top - dot], [right, top - dot], [right, top], [left, top]].map(([across, up]) => new THREE.Vector2(across, up)))
    }))
    return new THREE.ExtrudeGeometry(shapes, { depth, bevelEnabled: false }).translate(0, 0, side > 0 ? 0 : -depth)
  })
  kit.torus(parent, geometry as never, M.steelL, x, y, z)
}
