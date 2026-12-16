// @ts-check
// Whether a pull request changes documentation only, so CI can skip the build and the test matrix (.github/workflows/ci.yml, job `changes`).
// Pure: the paths in, one answer out. Fail safe: an empty list, or anything that is not clearly documentation, answers false and CI runs everything.
//
// Documentation is text and pictures under specs/ and docs/ (never their scripts, json or html: package tests read the team goldens from specs/), and a
// markdown file anywhere that no test or tool reads. Not documentation: .github/, .changeset/ (a changeset releases packages), packages/ (READMEs and
// CREDITOS.md are read by tests, kit-audit and the catalog tools), tools/, examples/, apps/, site/, test-support/, .claude/ and every config or manifest.
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const DOC_FILE = /\.(md|mdx|png|jpe?g|gif|svg|webp)$/i
const MARKDOWN = /\.(md|mdx)$/i
const DOC_FOLDERS = /^(specs|docs)\//
const CODE_FOLDERS = /^(\.github|\.changeset|\.claude|\.githooks|packages|tools|examples|apps|site|test-support)\//

/** @param {string} path a repository-relative path, as git prints it @returns {boolean} */
export const isDocPath = (path) => {
  const clean = path.trim()
  if (!clean || clean.startsWith('/') || clean.split('/').includes('..')) return false
  if (DOC_FOLDERS.test(clean)) return DOC_FILE.test(clean)
  return MARKDOWN.test(clean) && !CODE_FOLDERS.test(clean)
}

/** @param {readonly string[]} paths every path the pull request touches, renames with both names @returns {boolean} */
export const docsOnly = (paths) => {
  const named = paths.filter((path) => path.trim() !== '')
  return named.length > 0 && named.every(isDocPath)
}

// node tools/ci/docs-only.mjs <file with one path per line>  ->  prints `docsOnly=true|false` (GITHUB_OUTPUT format); any failure prints false
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let answer = false
  try {
    answer = docsOnly(readFileSync(process.argv[2] ?? '', 'utf8').split('\n'))
  } catch {
    answer = false
  }
  console.log(`docsOnly=${answer}`)
}
