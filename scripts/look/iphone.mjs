// Opens the built app in an iPhone simulator and photographs its screens. Runs on a Mac.
import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'

const APP = 'io.github.amitoriginal.traces'
const app = process.argv[2]
const simctl = (...args) => execFileSync('xcrun', ['simctl', ...args], { encoding: 'utf8' })
const wait = seconds => new Promise(done => { setTimeout(done, seconds * 1000) })
mkdirSync('look', { recursive: true })

const { devices } = JSON.parse(simctl('list', 'devices', 'available', '--json'))
const phone = Object.entries(devices).filter(([system]) => system.includes('iOS')).sort(([a], [b]) => (a < b ? 1 : -1)).flatMap(([, list]) => list).find(d => d.name === 'iPhone 17')
console.log('Simulator:', phone.name, phone.udid)
simctl('boot', phone.udid)
simctl('bootstatus', phone.udid, '-b')
simctl('install', phone.udid, app)
const shot = async (name, seconds) => { await wait(seconds); simctl('io', phone.udid, 'screenshot', `look/${name}.png`) }
simctl('launch', phone.udid, APP)
await shot('day', 25)
for (const tab of ['diary', 'map', 'trends', 'data']) {
  simctl('openurl', phone.udid, `traces://${tab}`)
  await shot(tab, 5)
}
simctl('ui', phone.udid, 'appearance', 'dark')
simctl('openurl', phone.udid, 'traces://')
await shot('day-dark', 8)
