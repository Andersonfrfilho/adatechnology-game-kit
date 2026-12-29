// Builds dist/sala-zumbis.html: the light zombie bench (src/zombies.js), one file, no network. Run `pnpm build` at the root first.
import { createRequire } from 'node:module'
import { writeFileSync, mkdirSync, readdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '../..')
const store = join(root, 'node_modules/.pnpm')
const esbuildDir = readdirSync(store).filter((name) => name.startsWith('esbuild@')).sort().reverse()[0]
const esbuild = createRequire(import.meta.url)(join(store, esbuildDir, 'node_modules/esbuild'))

const packages = ['game-characters', 'game-characters-three', 'game-characters-undead', 'game-contracts', 'game-crowd', 'game-floorplan', 'game-floorplan-structure', 'game-floorplan-three', 'game-destruction', 'game-interactables', 'game-interactables-household', 'game-interactables-three']
const result = await esbuild.build({
  entryPoints: [join(here, 'src/zombies.js')],
  bundle: true,
  write: false,
  format: 'iife',
  platform: 'browser',
  target: 'es2020',
  minify: true,
  legalComments: 'none',
  nodePaths: [join(root, 'packages/game-characters-three/node_modules')],
  alias: Object.fromEntries(packages.map((name) => [`@adatechnology/${name}`, join(root, 'packages', name, 'dist/index.js')])),
})

const style = 'body{margin:0;overflow:hidden;background:#0b0d12;font:14px system-ui;color:#eef}#panel{position:fixed;left:8px;right:8px;top:8px;display:flex;flex-wrap:wrap;gap:6px;align-items:center}button{background:#35485a;color:#eef;border:1px solid #5a7288;border-radius:6px;padding:8px 10px;cursor:pointer}button.on{background:#c98a2b;color:#111}#loading{position:fixed;inset:0;z-index:1;display:flex;flex-direction:column;gap:16px;align-items:center;justify-content:center;background:#0b0d12}#loading[hidden]{display:none}#loading div{width:48px;height:48px;border-radius:50%;border:4px solid #35485a;border-top-color:#c98a2b;animation:turn 1s linear infinite}@keyframes turn{to{transform:rotate(360deg)}}'
const script = result.outputFiles[0].text.replaceAll('</script', '<\\/script')
mkdirSync(join(here, 'dist'), { recursive: true })
writeFileSync(join(here, 'dist/sala-zumbis.html'), `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Sala de zumbis</title><style>${style}</style><body><div id="loading" role="status"><div></div><p>Montando o saguão…</p></div><script>requestAnimationFrame(() => setTimeout(() => {${script}}))</script></body></html>`)
console.log(`dist/sala-zumbis.html ${(script.length / 1024).toFixed(0)} KB`)
