// node analyze.mjs <dir>: tabela por modulo A x B (mediana e dispersao das rodadas validas), le queue.jsonl e os JSON
import { readFileSync, existsSync, writeFileSync } from 'node:fs'
const dir = process.argv[2]
const q = readFileSync(`${dir}/queue.jsonl`, 'utf8').trim().split('\n').map((l) => JSON.parse(l)).filter((e) => e.valid === 1)
const median = (v) => { const s = [...v].sort((a, b) => a - b); const n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : NaN }
const r1 = (x) => (Number.isFinite(x) ? Math.round(x * 10) / 10 : 'n/a')
const out = {}
const md = []
for (const kind of ['pole-rpg', 'pole-mg']) {
  const rounds = { A: [], B: [] }
  for (const e of q.filter((e) => e.kind === kind && e.pair <= 5 && !(kind === 'pole-mg' && e.pair === 5))) {
    const f = `${dir}/${kind}-${e.side}-${e.pair}.json`
    if (!existsSync(f)) continue
    const j = JSON.parse(readFileSync(f, 'utf8'))
    const fr = j.frameSeries
    const total = (x) => x.updateMs + (x.extras?.renderCpu ?? 0) + (x.extras?.gpuWait ?? 0)
    const sum = (pick) => fr.reduce((s, x) => s + pick(x), 0)
    const row = {
      pair: e.pair, load0: e.load0, load1: e.load1, sha: j.pageSha256.slice(0, 12), gpu: j.machine.gpu.renderer, frames: fr.length,
      worstFrame: Math.max(...fr.map(total)),
      slowSum: fr.map(total).filter((t) => t > 100).reduce((s, t) => s + t, 0),
      slowN: fr.map(total).filter((t) => t > 100).length,
      total: sum(total),
      update: sum((x) => x.updateMs),
      physics: sum((x) => x.physicsMs),
      renderCpu: sum((x) => x.extras?.renderCpu ?? 0),
      gpuWait: sum((x) => x.extras?.gpuWait ?? 0),
    }
    for (const l of j.stageLabels) row[`st:${l}`] = sum((x) => x.stages?.[l] ?? 0)
    for (const l of j.frameLabels) row[`pt:${l}`] = sum((x) => x.parts?.[l] ?? 0)
    row.rest = row.update - row.physics - j.frameLabels.reduce((s, l) => s + row[`pt:${l}`], 0)
    rounds[e.side].push(row)
  }
  out[kind] = rounds
  const keys = Object.keys(rounds.A[0] ?? rounds.B[0] ?? {}).filter((k) => !['pair', 'load0', 'load1', 'sha', 'gpu', 'frames'].includes(k))
  const cell = (side, k) => { const v = rounds[side].map((r) => r[k]); return `${r1(median(v))} [${r1(Math.min(...v))}–${r1(Math.max(...v))}]` }
  md.push(`### ${kind}: ${rounds.A.length} rodadas A, ${rounds.B.length} rodadas B (mediana [min–max], ms; ${kind === 'pole-mg' ? 'soma dos 300 quadros; worstFrame = custo de CPU da pior rajada de 1 s' : 'soma dos 660 quadros, salvo onde dito'})`, '', '| módulo | A (antes) | B (depois) | B−A (medianas) |', '|---|---|---|---|')
  const rows = keys.map((k) => [k, median(rounds.A.map((r) => r[k])), median(rounds.B.map((r) => r[k]))])
  const head = ['worstFrame', 'total', 'slowSum', 'slowN']
  const body = rows.filter(([k, a, b]) => !head.includes(k) && Math.max(Math.abs(a), Math.abs(b)) >= 20).sort((x, y) => Math.max(y[1], y[2]) - Math.max(x[1], x[2]))
  for (const k of head) md.push(`| **${k}** | ${cell('A', k)} | ${cell('B', k)} | ${r1(median(rounds.B.map((r) => r[k])) - median(rounds.A.map((r) => r[k])))} |`)
  for (const [k, a, b] of body) md.push(`| ${k} | ${cell('A', k)} | ${cell('B', k)} | ${r1(b - a)} |`)
  md.push('', `Rodadas (carga 1 min no início → fim): A ${rounds.A.map((r) => `${r.pair}:${r.load0}→${r.load1}`).join(' ')}; B ${rounds.B.map((r) => `${r.pair}:${r.load0}→${r.load1}`).join(' ')}`, `pageSha256 A ${[...new Set(rounds.A.map((r) => r.sha))]}, B ${[...new Set(rounds.B.map((r) => r.sha))]}; GPU ${[...new Set([...rounds.A, ...rounds.B].map((r) => r.gpu))]}`, '')
}
{
  const f = `${dir}/pole-mg-B-5.json`
  const j = JSON.parse(readFileSync(f, 'utf8')); const t = (x) => x.updateMs + (x.extras?.renderCpu ?? 0) + (x.extras?.gpuWait ?? 0)
  md.push(`Rodada B extra (pole-mg, par 5, sem A válido, fora da tabela): soma ${r1(j.frameSeries.reduce((s, x) => s + t(x), 0))} ms, pior rajada ${r1(Math.max(...j.frameSeries.map(t)))} ms (carga 2,94 → 3,78).`, '')
}
writeFileSync(`${dir}/summary.json`, JSON.stringify(out, null, 1))
writeFileSync(`${dir}/summary.md`, md.join('\n'))
console.log(md.join('\n'))
