import { readFileSync } from 'node:fs'
const profiles = JSON.parse(readFileSync(process.argv[2], 'utf8'))
const watch = process.argv[3].split(',')
for (const [k, p] of profiles.entries()) {
  const byId = new Map(p.nodes.map((n) => [n.id, n]))
  const parent = new Map()
  for (const n of p.nodes) for (const c of n.children ?? []) parent.set(c, n.id)
  const dt = new Map()
  for (let i = 0; i < p.samples.length; i++) dt.set(i, (p.timeDeltas[i + 1] ?? 0) / 1000)
  const self = new Map(), incl = new Map(), inUse = new Map()
  let useTotal = 0
  p.samples.forEach((id, i) => {
    const ms = dt.get(i)
    const n = byId.get(id)
    const name = `${n.callFrame.functionName || '(anon)'}`
    const stack = []
    for (let x = id; x; x = parent.get(x)) stack.push(byId.get(x).callFrame.functionName)
    const isUse = stack.includes('use') && stack.includes('useTool')
    if (!isUse) return
    useTotal += ms
    self.set(name, (self.get(name) ?? 0) + ms)
    for (const w of new Set(stack)) incl.set(w, (incl.get(w) ?? 0) + ms)
  })
  console.log(`shot ${k + 1}: use() sampled ${useTotal.toFixed(1)} ms`)
  console.log('  incl: ' + watch.map((w) => `${w}=${(incl.get(w) ?? 0).toFixed(1)}`).join(' '))
  if (process.argv[4] === 'top') {
    console.log('  self top: ' + [...self].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([n, v]) => `${n}=${v.toFixed(1)}`).join(' '))
    console.log('  incl top: ' + [...incl].sort((a, b) => b[1] - a[1]).slice(0, 40).map(([n, v]) => `${n}=${v.toFixed(1)}`).join(' '))
  }
}
