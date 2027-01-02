// The sum of the node sizes of a V8 heap snapshot, read chunk by chunk: the room's snapshot is longer than the
// longest string V8 makes, so it is never joined and never given to JSON.parse.

/** @returns {{ feed: (chunk: string) => void; bytes: () => number }} */
export function heapSnapshotSize() {
  let head = ''
  /** @type {'head' | 'nodes' | 'done'} */
  let state = 'head'
  let stride = 1
  let size = 0
  let index = 0
  let value = 0
  let digits = false
  let total = 0
  const feed = (/** @type {string} */ chunk) => {
    let text = chunk
    let from = 0
    if (state === 'head') {
      head += chunk
      const nodes = /"nodes"\s*:\s*\[/.exec(head)
      if (!nodes) return
      const fields = /"node_fields"\s*:\s*(\[[^\]]*\])/.exec(head)
      if (!fields) throw new Error('heap snapshot: no node_fields before the nodes')
      const names = /** @type {string[]} */ (JSON.parse(fields[1] ?? '[]'))
      stride = names.length
      size = names.indexOf('self_size')
      if (size < 0) throw new Error('heap snapshot: nodes have no self_size')
      state = 'nodes'
      text = head
      from = nodes.index + nodes[0].length
      head = ''
    }
    if (state !== 'nodes') return
    for (let i = from; i < text.length; i++) {
      const code = text.charCodeAt(i)
      if (code >= 48 && code <= 57) {
        value = value * 10 + code - 48
        digits = true
      } else if (code === 44 || code === 93) {
        if (digits) {
          if (index % stride === size) total += value
          index++
          value = 0
          digits = false
        }
        if (code === 93) {
          state = 'done'
          return
        }
      }
    }
  }
  const bytes = () => {
    if (state !== 'done') throw new Error('heap snapshot: the nodes did not arrive whole')
    return total
  }
  return { feed, bytes }
}
