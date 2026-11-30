// The 4280: `node tools/serve-room/dist/cli.js [--port 4280] [--host 0.0.0.0] [--dir examples/test-room/dist] [--isolate[=require-corp|credentialless]] [--log-dir <dir>]`.
// Without --isolate (or ROOM_ISOLATE) it serves exactly what python3 -m http.server did; with it, the page is cross-origin isolated.
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'

import { ISOLATION, createRoomLogSink, createRoomServer, isIsolation } from './index'
import type { Isolation } from './index'

const valueOf = (name: string): string | undefined => {
  const args = process.argv.slice(2)
  const inline = args.find((arg) => arg.startsWith(`--${name}=`))
  if (inline) return inline.slice(name.length + 3)
  const at = args.indexOf(`--${name}`)
  const next = at >= 0 ? args[at + 1] : undefined
  return next && !next.startsWith('--') ? next : at >= 0 ? '' : undefined
}

const isolationOf = (raw: string | undefined): Isolation => {
  if (raw === undefined || raw === '0' || raw === ISOLATION.OFF) return ISOLATION.OFF
  if (raw === '' || raw === '1') return ISOLATION.REQUIRE_CORP
  if (isIsolation(raw)) return raw
  throw new Error(`--isolate takes require-corp or credentialless, got ${raw}`)
}

const port = Number(valueOf('port') ?? process.env.ROOM_PORT ?? 4280)
const host = valueOf('host') ?? process.env.ROOM_HOST ?? '0.0.0.0'
const root = resolve(valueOf('dir') ?? process.env.ROOM_DIR ?? 'examples/test-room/dist')
const isolation = isolationOf(valueOf('isolate') ?? process.env.ROOM_ISOLATE)
// the room's log (and the watchdog's lines when a tab freezes) land here, one file per page session
const logDir = resolve(valueOf('log-dir') ?? process.env.ROOM_LOG_DIR ?? join(homedir(), '.cache/adatechnology-game-kit/room-logs'))
const logSink = createRoomLogSink({ dir: logDir })
const WATCH_MS = 500
setInterval(() => logSink.watch(), WATCH_MS).unref()

createRoomServer({ root, isolation, logSink }).listen(port, host, () => {
  console.log(`serve-room: http://${host === '0.0.0.0' ? 'localhost' : host}:${port}/ from ${root}, isolation ${isolation}`)
  console.log(`serve-room: the room's log of each session goes to ${logDir}/<session>.ndjson`)
})
