// node scripts/look/iphone.mjs <Traces.app> [part …]   Follows walk.txt in an iPhone simulator, and photographs each screen into
// look/iphone. It needs a Mac, so .github/workflows/iphone.yml runs it.
import { execFileSync, spawnSync } from 'node:child_process'
import { copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { compare } from './compare.mjs'

const APP = 'io.github.amitoriginal.traces'
const OUT = resolve('look/iphone')
const [app, ...parts] = process.argv.slice(2)
const run = (command, ...args) => execFileSync(command, args, { encoding: 'utf8', maxBuffer: 256e6 })
const simctl = (...args) => run('xcrun', 'simctl', ...args)
mkdirSync(OUT, { recursive: true })
copyFileSync(new URL('walk.txt', import.meta.url), join(OUT, 'walk.txt'))

const { devices } = JSON.parse(simctl('list', 'devices', 'available', '--json'))
const phone = Object.entries(devices).filter(([system]) => system.includes('iOS')).sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true })).at(-1)[1].find(d => d.name === 'iPhone 17')
console.log('Simulator:', phone.name, phone.udid)
simctl('boot', phone.udid)
simctl('bootstatus', phone.udid, '-b')
simctl('install', phone.udid, app)

// The made-up files, where the Files app shows them under On My iPhone, for the part that loads a folder.
const shown = simctl('get_app_container', phone.udid, 'com.apple.DocumentsApp', 'groups').split('\n').find(line => line.includes('FileProvider.LocalStorage'))?.split('\t')[1]
if (shown) cpSync('web/test-data/Traces', join(shown, 'File Provider Storage', 'From a laptop'), { recursive: true })
else console.log('The Files app has no folder for the made-up files')

run('ruby', new URL('iphone/project.rb', import.meta.url).pathname, resolve('build'))
const walked = spawnSync('xcodebuild', ['test', '-project', 'build/Look.xcodeproj', '-scheme', 'Look', '-destination', `id=${phone.udid}`, '-derivedDataPath', 'build/look', '-parallel-testing-enabled', 'NO'], {
  encoding: 'utf8', maxBuffer: 256e6, env: { ...process.env, TEST_RUNNER_LOOK: OUT, TEST_RUNNER_PARTS: parts.join(' ') },
})
writeFileSync(join(OUT, 'xcodebuild.log'), walked.stdout + walked.stderr)
if (existsSync(join(OUT, 'walk.log'))) console.log(run('cat', join(OUT, 'walk.log')))
else console.log(walked.stdout.slice(-6000), walked.stderr.slice(-3000))

// What the page Check worked out, what the app said, and why it broke off, if it did.
const own = join(simctl('get_app_container', phone.udid, APP, 'data').trim(), 'Documents')
let wrong = 0
if (!parts.length || parts.includes('check')) {
  if (existsSync(join(own, 'check'))) cpSync(join(own, 'check'), join(OUT, 'check'), { recursive: true })
  wrong = compare(join(OUT, 'check'))
}
writeFileSync(join(OUT, 'app.log'), simctl('spawn', phone.udid, 'log', 'show', '--last', '40m', '--style', 'compact', '--predicate', 'process == "Traces" AND NOT (subsystem BEGINSWITH "com.apple.") AND messageType >= 1'))
const reports = join(homedir(), 'Library/Logs/DiagnosticReports')
for (const name of existsSync(reports) ? readdirSync(reports).filter(n => n.startsWith('Traces')) : []) {
  console.log('It broke off:', name)
  copyFileSync(join(reports, name), join(OUT, name))
}
process.exitCode = walked.status || wrong ? 1 : 0
