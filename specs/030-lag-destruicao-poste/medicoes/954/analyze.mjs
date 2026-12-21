// node analyze.mjs <dir>: tabelas por modulo #954 (A->B) e lote 956+957+960 (B->C), mediana [min-max] das rodadas validas; contadores dos tubos
import { readFileSync, existsSync, writeFileSync } from 'node:fs'
const dir = process.argv[2]
const q = readFileSync(`${dir}/queue.jsonl`, 'utf8').trim().split('\n').map((l) => JSON.parse(l)).filter((e) => e.valid === 1)
const median = (v) => { const s = [...v].sort((a, b) => a - b); const n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : NaN }
const pct = (v, p) => { const s = [...v].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(s.length * p))] ?? NaN }
const r1 = (x) => (Number.isFinite(x) ? Math.round(x * 10) / 10 : 'n/a')
const load = (kind, side, pair) => {
  const j = JSON.parse(readFileSync(`${dir}/${kind}-${side}-${pair}.json`, 'utf8'))
  const fr = j.frameSeries
  const total = (x) => x.updateMs + (x.extras?.renderCpu ?? 0) + (x.extras?.gpuWait ?? 0)
  const de = fr.map((x) => x.parts?.destrEvents ?? 0)
  const row = { sha: j.pageSha256.slice(0, 12), gpu: j.machine.gpu.renderer, worst: Math.max(...fr.map(total)), total: fr.reduce((s, x) => s + total(x), 0), update: fr.reduce((s, x) => s + x.updateMs, 0), physics: fr.reduce((s, x) => s + x.physicsMs, 0), renderCpu: fr.reduce((s, x) => s + (x.extras?.renderCpu ?? 0), 0), destrP50: pct(de, 0.5), destrP95: pct(de, 0.95), destrMax: Math.max(...de), slowN: fr.map(total).filter((t) => t > 100).length }
  for (const l of j.frameLabels) row[`pt:${l}`] = fr.reduce((s, x) => s + (x.parts?.[l] ?? 0), 0)
  for (const l of j.stageLabels) row[`st:${l}`] = fr.reduce((s, x) => s + (x.stages?.[l] ?? 0), 0)
  const log = existsSync(`${dir}/${kind}-${side}-${pair}.log`) ? readFileSync(`${dir}/${kind}-${side}-${pair}.log`, 'utf8') : ''
  const m = /tube counters (\{.*\})/.exec(log)
  row.tubes = m ? JSON.parse(m[1]) : null
  return row
}
const md = []; const out = {}
for (const kind of ['pole-rpg', 'pole-mg']) {
  const R = { A: [], B: [], C: [] }
  const loads = { A: [], B: [], C: [] }
  for (const e of q.filter((e) => e.kind === kind && R[e.side])) { R[e.side].push(load(kind, e.side, e.pair)); loads[e.side].push(`${e.pair}:${e.load0}→${e.load1}`) }
  out[kind] = R
  const isMg = kind === 'pole-mg'
  const unit = isMg ? 'custo de CPU de rajadas de 1 s (fora do modo de prazo: relativo, não é quadro do jogo)' : 'quadros'
  const heads = isMg ? [['worst', 'pior rajada de 1 s'], ['total', 'soma das 6 rajadas + 294 quadros'], ['slowN', 'quadros > 100 ms']] : [['worst', 'pior quadro'], ['total', 'soma dos 660 quadros'], ['slowN', 'quadros > 100 ms']]
  const extra = [['destrP50', 'destrEvents p50 por quadro'], ['destrP95', 'destrEvents p95 por quadro'], ['destrMax', 'destrEvents pior quadro'], ['pt:destrEvents', 'destrEvents soma']]
  const cell = (S, k) => { const v = S.map((r) => r[k]); return `${r1(median(v))} [${r1(Math.min(...v))}–${r1(Math.max(...v))}]` }
  const keys = Object.keys(R.A[0] ?? {}).filter((k) => (k.startsWith('pt:') || k.startsWith('st:') || ['update', 'physics', 'renderCpu'].includes(k)) && k !== 'pt:destrEvents')
  const relevant = keys.filter((k) => ['A', 'B', 'C'].some((s) => median(R[s].map((r) => r[k])) >= 20)).sort((a, b) => median(R.B.map((r) => r[b])) - median(R.B.map((r) => r[a])))
  md.push(`#### ${kind} — n = A ${R.A.length}, B ${R.B.length}, C ${R.C.length} pares válidos (${unit}); ms, mediana [mín–máx]`, '', '| medida | A (antes do #954) | B (#954) | C (+956/957/960) | B−A | C−B |', '|---|---|---|---|---|---|')
  for (const [k, label] of [...heads, ...extra, ...relevant.map((k) => [k, k])]) md.push(`| ${k.startsWith('pt:') || k.startsWith('st:') ? label : `**${label}**`} | ${cell(R.A, k)} | ${cell(R.B, k)} | ${cell(R.C, k)} | ${r1(median(R.B.map((r) => r[k])) - median(R.A.map((r) => r[k])))} | ${r1(median(R.C.map((r) => r[k])) - median(R.B.map((r) => r[k])))} |`)
  const tb = R.B.map((r) => r.tubes).filter(Boolean)
  if (tb.length) md.push('', `Contadores dos tubos no lado B (por rodada: entregues ao worker / vencidos (60 quadros) / unidades de \`destruction.tubes\` no máx. por quadro / \`settleTubeJobs\`: desenhados com o resultado do worker / construídos no quadro principal): ${tb.map((t) => `${t.handed}/${t.overdue}/${t.unitsMax}/${t.settledDrawn}/${t.settledBuilt}`).join('; ')}`)
  md.push('', `Carga 1 min (início→fim): A ${loads.A.join(' ')}; B ${loads.B.join(' ')}; C ${loads.C.join(' ')}`, `pageSha256 A ${[...new Set(R.A.map((r) => r.sha))]}, B ${[...new Set(R.B.map((r) => r.sha))]}, C ${[...new Set(R.C.map((r) => r.sha))]}; GPU ${[...new Set([...R.A, ...R.B, ...R.C].map((r) => r.gpu))]}`, '')
  if (existsSync(`${dir}/${kind}-BN-1.json`)) { const n = load(kind, 'BN', 1); md.push(`Página **não isolada** (lado B, 1 rodada, sem SharedArrayBuffer): ${isMg ? 'soma' : 'soma dos quadros'} ${r1(n.total)} ms, pior ${r1(n.worst)} ms, destrEvents soma ${r1(n['pt:destrEvents'])} ms, contadores ${JSON.stringify(n.tubes)} (isolada, mediana de B: ${r1(median(R.B.map((r) => r.total)))} ms).`, '') }
}
writeFileSync(`${dir}/summary.md`, md.join('\n'))
writeFileSync(`${dir}/summary.json`, JSON.stringify(out))
console.log(md.join('\n'))
