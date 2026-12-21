// node analyze.mjs <dir>: tabela A (main) x B (perf/leitor-tubo) do pole-mg, mediana [min-max] das rodadas validas (queue.log)
import { readFileSync } from 'node:fs'
const dir = process.argv[2]
const runs = readFileSync(`${dir}/queue.log`, 'utf8').split('\n').map((l) => /(\d\d:\d\d:\d\d) ([AB]) run (\d+) try \d+ load ([\d.]+) -> ([\d.]+) valid 1/.exec(l)).filter(Boolean)
const median = (v) => { const s = [...v].sort((a, b) => a - b); const n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2 }
const r1 = (x) => Math.round(x * 10) / 10
const R = { A: [], B: [] }, loads = { A: [], B: [] }
for (const [, , side, n, l0, l1] of runs) {
  const j = JSON.parse(readFileSync(`${dir}/pole-mg-${side}-${n}.json`, 'utf8'))
  const fr = j.frameSeries
  const total = (x) => x.updateMs + (x.extras?.renderCpu ?? 0) + (x.extras?.gpuWait ?? 0)
  const de = fr.map((x) => x.parts?.destrEvents ?? 0)
  const row = { sha: j.pageSha256.slice(0, 12), gpu: j.machine?.gpu?.renderer, worst: Math.max(...fr.map(total)), total: fr.reduce((s, x) => s + total(x), 0), destrMax: Math.max(...de), update: fr.reduce((s, x) => s + x.updateMs, 0), physics: fr.reduce((s, x) => s + x.physicsMs, 0), renderCpu: fr.reduce((s, x) => s + (x.extras?.renderCpu ?? 0), 0) }
  for (const l of j.frameLabels) row[`pt:${l}`] = fr.reduce((s, x) => s + (x.parts?.[l] ?? 0), 0)
  R[side].push(row)
  loads[side].push(`${n}:${l0}→${l1}`)
}
const cell = (S, k) => { const v = S.map((r) => r[k]); return `${r1(median(v))} [${r1(Math.min(...v))}–${r1(Math.max(...v))}]` }
const keys = ['pt:destrEvents', 'total', 'worst', 'destrMax', 'update', ...Object.keys(R.A[0]).filter((k) => k.startsWith('pt:') && k !== 'pt:destrEvents' && median(R.A.map((r) => r[k])) + median(R.B.map((r) => r[k])) >= 40)]
const label = { 'pt:destrEvents': '**destrEvents (soma)**', total: '**soma das rajadas e quadros**', worst: '**pior rajada de 1 s**', destrMax: 'destrEvents na pior rajada', update: 'update' }
const md = [`pole-mg — n = A ${R.A.length}, B ${R.B.length} (ms, mediana [mín–máx])`, '', '| medida | A (main) | B (leitor do tubo) | B−A |', '|---|---|---|---|']
for (const k of keys) md.push(`| ${label[k] ?? k} | ${cell(R.A, k)} | ${cell(R.B, k)} | ${r1(median(R.B.map((r) => r[k])) - median(R.A.map((r) => r[k])))} |`)
md.push('', `Carga 1 min (início→fim): A ${loads.A.join(' ')}; B ${loads.B.join(' ')}`, `pageSha256 A ${[...new Set(R.A.map((r) => r.sha))]}, B ${[...new Set(R.B.map((r) => r.sha))]}; GPU ${[...new Set([...R.A, ...R.B].map((r) => r.gpu))]}`)
console.log(md.join('\n'))
