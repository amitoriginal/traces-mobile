// Keeps this app up to date with the web app, which lies in the folder `app` next to this one.
//
//   npm run web             What the web app has by now that this app doesn't
//   npm run web -- take     Takes over the rules from its newest commit, and notes which one that is
//   npm run web -- take <commit>
//
// It only reads the web app, and only what is committed there. What someone is still working on in that folder stays out.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, posix } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = fileURLToPath(new URL('..', import.meta.url))
const WEB_APP = join(HERE, '..', 'app')
const COPY = join(HERE, 'web')
const COMMIT = join(COPY, 'commit.json')
const NOTE = join(HERE, 'docs', 'web-app.md')
const TABLE = '|---|---|---|---|\n'

/** What is taken over as it is: the rules, the file formats they read, and the made-up files. */
const RULES = ['src/data/', 'src/stats/', 'src/model.ts', 'src/ui/format.ts', 'src/map/names.ts', 'src/map/together.ts', 'src/map/world.ts', 'docs/files.md', 'test-data/Traces/']
const isRule = path => RULES.some(rule => (rule.endsWith('/') ? path.startsWith(rule) : path === rule))

const git = (...args) => execFileSync('git', ['-C', WEB_APP, ...args], { encoding: 'utf8', maxBuffer: 64_000_000 })
const lines = text => text.split('\n').filter(Boolean)
const written = date => new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

/** One value for all copied files, which is another one as soon as any of them changes. */
export function checksum() {
  const hash = createHash('sha256')
  const files = readdirSync(COPY, { recursive: true, withFileTypes: true }).filter(f => f.isFile()).map(f => join(f.parentPath, f.name)).filter(f => f !== COMMIT)
  const named = files.map(f => [f.slice(COPY.length + 1).replaceAll('\\', '/'), f])
  for (const [name, file] of named.sort(([a], [b]) => (a < b ? -1 : 1))) hash.update(`${name}\n`).update(readFileSync(file, 'utf8').replaceAll('\r\n', '\n'))
  return hash.digest('hex').slice(0, 16)
}

/** The tests that need nothing but the rules. One that names any other file of the web app stays there. */
function testsOf(all, read) {
  const known = new Set(all)
  const names = path => [...read(path).matchAll(/['"`]([^'"`\n]+)['"`]/g)].flatMap(([, text]) => [text, posix.join('tests', text)]).flatMap(name => [name, `${name}.ts`, `${name}.tsx`].filter(file => known.has(file)))
  let tests = all.filter(path => /^tests\/[^/]+\.ts$/.test(path))
  // Leaving one out can leave out another that needs it, so this goes on until nothing changes.
  for (let before = Infinity; tests.length < before;) {
    before = tests.length
    tests = tests.filter(path => names(path).every(name => isRule(name) || tests.includes(name)))
  }
  return tests
}

const changedSince = commit => ({
  commits: lines(git('log', '--reverse', '--format=%h|%cs|%s', `${commit}..main`)).map(line => line.split('|')),
  files: lines(git('diff', '--name-only', commit, 'main')),
})
/** What a person has to look at, because no script can take it over. */
const byHand = files => files.filter(path => (path.startsWith('src/') || path.startsWith('public/')) && !isRule(path))

function show() {
  const { commit, date, subject } = JSON.parse(readFileSync(COMMIT, 'utf8'))
  const { commits, files } = changedSince(commit)
  console.log(`This app is up to date with the web app's commit ${commit.slice(0, 7)} of ${written(date)}: ${subject}`)
  if (!commits.length) return console.log('The web app has nothing newer.')
  console.log(`\nThe web app has ${commits.length} newer:\n${commits.map(([hash, day, text]) => `  ${hash}  ${written(day)}  ${text}`).join('\n')}`)
  const groups = [
    ['Rules, taken over with `npm run web -- take`', files.filter(isRule)],
    ['Screens and looks, to be made here by hand', byHand(files)],
    ['Notes worth reading', files.filter(path => path.endsWith('.md') && !isRule(path))],
  ]
  for (const [title, found] of groups) if (found.length) console.log(`\n${title}:\n${found.map(path => `  ${path}`).join('\n')}`)
}

function take(wanted = 'main') {
  const before = existsSync(COMMIT) ? JSON.parse(readFileSync(COMMIT, 'utf8')) : undefined
  if (before && checksum() !== before.checksum) throw new Error('Something in the folder web was changed here. Make that change in the web app instead, and undo it here.')
  const [commit, date, subject] = git('log', '-1', '--format=%H|%cs|%s', wanted).trim().split(/\|(.{10})\|/)
  const all = lines(git('ls-tree', '-r', '--name-only', commit))
  const read = path => git('show', `${commit}:${path}`)
  const taken = [...all.filter(isRule), ...testsOf(all, read)]
  const texts = taken.map(path => [path, read(path)])

  rmSync(COPY, { recursive: true, force: true })
  for (const [path, text] of texts) {
    mkdirSync(dirname(join(COPY, path)), { recursive: true })
    writeFileSync(join(COPY, path), text)
  }
  writeFileSync(COMMIT, `${JSON.stringify({ commit, date, subject, checksum: checksum() }, null, 2)}\n`)

  if (before?.commit !== commit) {
    const open = before ? byHand(lines(git('diff', '--name-only', before.commit, commit))) : []
    const done = `Rules taken over${open.length ? `. **Still to do by hand:** ${open.map(path => `\`${path}\``).join(', ')}` : ''}`
    writeFileSync(NOTE, readFileSync(NOTE, 'utf8').replace(TABLE, `${TABLE}| \`${commit.slice(0, 7)}\` | ${written(date)} | ${subject.replaceAll('|', '/')} | ${done} |\n`))
  }
  console.log(`Took over ${taken.length} files from ${commit.slice(0, 7)} of ${written(date)}: ${subject}`)
  console.log('Next: npm test. Where a result changed on purpose, npm test -- -u notes the new one. Then complete the first line of the table in docs/web-app.md.')
}

if (import.meta.main) {
  if (process.argv[2] === 'take') take(process.argv[3])
  else show()
}
