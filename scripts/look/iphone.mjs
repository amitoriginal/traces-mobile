// node scripts/look/iphone.mjs <Traces.app> [part …]   Follows walk.txt in an iPhone simulator, and photographs each screen into
// look/iphone. It needs a Mac, so .github/workflows/iphone.yml runs it.
import { execFileSync, spawn } from 'node:child_process'
import { copyFileSync, cpSync, createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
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
// A new simulator is busy for minutes, and Apple's tests don't wait so long for an app. So it opens once before they begin.
simctl('launch', phone.udid, APP)
await new Promise(done => { setTimeout(done, 45_000) })
simctl('terminate', phone.udid, APP)

// The made-up files, where the Files app shows them under On My iPhone, for the part that loads a folder.
const shown = simctl('get_app_container', phone.udid, 'com.apple.DocumentsApp', 'groups').split('\n').find(line => line.includes('FileProvider.LocalStorage'))?.split('\t')[1]
if (shown) cpSync('web/test-data/Traces', join(shown, 'File Provider Storage', 'From a laptop'), { recursive: true })
else console.log('The Files app has no folder for the made-up files')

run('ruby', new URL('iphone/project.rb', import.meta.url).pathname, resolve('build'))
/** What the page Check worked out lies with the app and would go with it. */
const keepCheck = () => {
  const check = join(simctl('get_app_container', phone.udid, APP, 'data').trim(), 'Documents', 'check')
  if (existsSync(check)) cpSync(check, join(OUT, 'check'), { recursive: true })
}
// What the walk asks for, because only the Mac can do it to a simulator.
const doings = {
  fresh: () => { keepCheck(); simctl('uninstall', phone.udid, APP); simctl('install', phone.udid, app) },
  dark: () => simctl('ui', phone.udid, 'appearance', 'dark'),
  light: () => simctl('ui', phone.udid, 'appearance', 'light'),
}
const asked = join(OUT, 'ask.txt')
const helping = setInterval(() => {
  if (!existsSync(asked)) return
  try { doings[readFileSync(asked, 'utf8').trim()]?.() } catch (error) { console.log(error.message) }
  rmSync(asked, { force: true })
}, 300)
const walk = () => new Promise(done => {
  const xcodebuild = spawn('xcodebuild', ['test', '-project', 'build/Look.xcodeproj', '-scheme', 'Look', '-destination', `id=${phone.udid}`, '-derivedDataPath', 'build/look', '-parallel-testing-enabled', 'NO'], {
    env: { ...process.env, TEST_RUNNER_LOOK: OUT, TEST_RUNNER_PARTS: parts.join(' ') },
  })
  const said = createWriteStream(join(OUT, 'xcodebuild.log'))
  xcodebuild.stdout.pipe(said, { end: false })
  xcodebuild.stderr.pipe(said, { end: false })
  xcodebuild.on('close', code => said.end(() => done(code)))
})
/** The report ends with a sum. Without one, the walk broke off, as when the simulator didn't open the app in time. */
const isWhole = () => existsSync(join(OUT, 'walk.log')) && /Everything was there|not as expected/.test(readFileSync(join(OUT, 'walk.log'), 'utf8'))
let walked = await walk()
if (!isWhole()) {
  console.log('The walk broke off, so it begins again')
  copyFileSync(join(OUT, 'xcodebuild.log'), join(OUT, 'xcodebuild-1.log'))
  walked = await walk()
}
clearInterval(helping)
console.log(readFileSync(join(OUT, existsSync(join(OUT, 'walk.log')) ? 'walk.log' : 'xcodebuild.log'), 'utf8').slice(-12000))

keepCheck()
const wrong = !parts.length || parts.includes('check') ? compare(join(OUT, 'check')) : 0
// What the app said, and why it broke off, if it did.
writeFileSync(join(OUT, 'app.log'), simctl('spawn', phone.udid, 'log', 'show', '--last', '40m', '--style', 'compact', '--predicate', 'process == "Traces" AND NOT (subsystem BEGINSWITH "com.apple.") AND messageType >= 1'))
const reports = join(homedir(), 'Library/Logs/DiagnosticReports')
for (const name of existsSync(reports) ? readdirSync(reports).filter(n => n.startsWith('Traces')) : []) {
  console.log('It broke off:', name)
  copyFileSync(join(reports, name), join(OUT, name))
}
process.exitCode = walked || wrong ? 1 : 0
