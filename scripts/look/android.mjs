// node scripts/look/android.mjs [part …]   Follows walk.txt on the Android phone or emulator that adb is connected to, and photographs
// each screen into look/android. ANDROID_HOME says where adb is, and ANDROID_SERIAL which phone, if there are several. An app that was
// built for development also needs METRO, the address of the development server, such as localhost:8081.
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { compare } from './compare.mjs'

const APP = 'io.github.amitoriginal.traces'
const ADB = process.env.ANDROID_HOME ? join(process.env.ANDROID_HOME, 'platform-tools', 'adb') : 'adb'
const OUT = 'look/android'
const { METRO } = process.env
const adb = (...args) => execFileSync(ADB, args, { encoding: 'utf8', maxBuffer: 64e6, stdio: ['ignore', 'pipe', 'ignore'] })
const shell = (...args) => adb('shell', ...args)
const wait = seconds => new Promise(done => { setTimeout(done, seconds * 1000) })
const [width, height] = shell('wm', 'size').match(/(\d+)x(\d+)\s*$/).slice(1).map(Number)

const plain = text => text.replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(code)).replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replaceAll('\u00a0', ' ').replaceAll('\u202f', ' ')
/** Everything on screen that says something, as the phone tells it to a screen reader. */
function onScreen() {
  for (let i = 0; i < 4; i++) {
    try {
      return [...adb('exec-out', 'uiautomator', 'dump', '/dev/tty').matchAll(/<node [^>]*>/g)].map(([node]) => {
        const value = name => plain(node.match(new RegExp(` ${name}="([^"]*)"`))?.[1] ?? '')
        const [left, top, right, bottom] = value('bounds').match(/-?\d+/g).map(Number)
        return { words: [value('text'), value('content-desc')].filter(Boolean), left, top, right, bottom }
      }).filter(n => n.words.length && n.right > n.left && n.bottom > n.top && n.top < height)
    } catch { /* It moved while it was read. */ }
  }
  return []
}
async function find(asked, patient = true) {
  const [, words, nth] = asked.match(/^(.*?)(?: \((\d)\))?$/)
  for (let i = 0; i < (patient ? 8 : 1); i++) {
    if (i) await wait(0.6)
    const all = onScreen()
    for (const fits of [w => w === words, w => w.startsWith(words), w => w.includes(words)]) {
      const found = all.filter(n => n.words.some(fits))[(nth ?? 1) - 1]
      if (found) return found
    }
  }
}

const problems = []
const missing = words => {
  problems.push(words)
  console.log(`   NOT THERE: ${words}\n   but: ${[...new Set(onScreen().flatMap(n => n.words))].join(' | ').slice(0, 900)}`)
}
const start = () => { shell('am', 'start', '-n', `${APP}/.MainActivity`) }
const steps = {
  fresh: async () => {
    shell('pm', 'clear', APP)
    if (METRO) shell(`run-as ${APP} sh -c 'mkdir -p shared_prefs && echo "<map><string name=\\"debug_http_host\\">${METRO}</string></map>" > shared_prefs/${APP}_preferences.xml'`)
    start()
    await wait(METRO ? 14 : 5)
  },
  start: async () => { shell('am', 'force-stop', APP); start(); await wait(METRO ? 12 : 4) },
  open: async page => { shell('am', 'start', '-a', 'android.intent.action.VIEW', '-d', `traces://${page}`, APP); await wait(1.2) },
  tap: async words => {
    const found = await find(words)
    if (!found) return missing(words)
    shell('input', 'tap', String((found.left + found.right) >> 1), String((found.top + found.bottom) >> 1))
    await wait(0.7)
  },
  try: async words => {
    const found = await find(words, false)
    if (!found) return
    shell('input', 'tap', String((found.left + found.right) >> 1), String((found.top + found.bottom) >> 1))
    await wait(1)
  },
  see: async words => { if (!await find(words)) missing(words) },
  gone: async words => { if (await find(words, false)) { problems.push(`still there: ${words}`); console.log(`   STILL THERE: ${words}`) } },
  photo: name => writeFileSync(`${OUT}/${name}.png`, execFileSync(ADB, ['exec-out', 'screencap', '-p'], { maxBuffer: 64e6 })),
  wait: seconds => wait(Number(seconds)),
  swipe: async way => {
    const [from, to] = way === 'up' ? [0.74, 0.3] : [0.3, 0.74]
    shell('input', 'swipe', String(width >> 1), String(Math.round(height * from)), String(width >> 1), String(Math.round(height * to)), '300')
    await wait(0.9)
  },
  type: async text => { shell('input', 'text', text.replaceAll(' ', '%s')); await wait(0.5) },
  // The made-up files, where the phone's own file app shows them.
  files: () => {
    shell('rm', '-rf', '/sdcard/Documents/From*')
    adb('push', 'web/test-data/Traces', '/sdcard/Documents/From-a-laptop')
  },
  back: async () => { shell('input', 'keyevent', '4'); await wait(0.9) },
  offline: async () => { shell('cmd', 'connectivity', 'airplane-mode', 'enable'); await wait(1.5) },
  online: async () => { shell('cmd', 'connectivity', 'airplane-mode', 'disable'); await wait(3) },
  dark: () => { shell('cmd', 'uimode', 'night', 'yes') },
  light: () => { shell('cmd', 'uimode', 'night', 'no') },
  text: async size => { shell('settings', 'put', 'system', 'font_scale', size === 'large' ? '2.0' : '1.0'); await wait(1.5) },
  // The questions of the phone itself, one after the other, as long as there are any. "Allow all" is a switch, so it is only tapped once.
  allow: async () => {
    const answers = ['Get started', 'While using the app', 'Allow all', 'Allow all the time', 'Allow']
    for (let i = 0; i < 8; i++) {
      await wait(1.5)
      const all = onScreen()
      const yes = answers.map(words => all.find(n => n.words.includes(words))).find(Boolean)
      if (!yes) return
      if (yes.words.includes('Allow all')) answers.splice(answers.indexOf('Allow all'), 1)
      shell('input', 'tap', String((yes.left + yes.right) >> 1), String((yes.top + yes.bottom) >> 1))
    }
  },
}

mkdirSync(OUT, { recursive: true })
const wanted = process.argv.slice(2)
let part = ''
adb('logcat', '-c')
for (const line of readFileSync(new URL('walk.txt', import.meta.url), 'utf8').split(/\r?\n/)) {
  if (line.startsWith('== ')) { part = line.slice(3).trim(); if (!wanted.length || wanted.includes(part)) console.log(`== ${part}`); continue }
  const [, phone, step, value] = line.match(/^(?:(ios|android): )?(\w+) ?(.*)$/) ?? []
  if (!step || phone === 'ios' || (wanted.length && !wanted.includes(part))) continue
  if (!steps[step]) throw new Error(`No step like this: ${line}`)
  await steps[step](value)
}
// Only an app built for development, or an emulator with `adb root`, lets anyone read what the page Check wrote.
if (!wanted.length || wanted.includes('check')) {
  mkdirSync(`${OUT}/check`, { recursive: true })
  for (const name of ['person.txt', 'files.txt', 'times.json']) {
    for (const command of [`run-as ${APP} cat files/check/${name}`, `cat /data/data/${APP}/files/check/${name}`]) {
      const text = execFileSync(ADB, ['exec-out', `${command} 2>/dev/null`], { encoding: 'utf8', maxBuffer: 64e6 })
      if (text) writeFileSync(`${OUT}/check/${name}`, text)
    }
  }
  if (compare(`${OUT}/check`)) problems.push('the rules on this engine')
}
const errors = [...new Set(adb('logcat', '-d', '-s', 'ReactNativeJS:W', 'AndroidRuntime:E').split(/\r?\n/).filter(l => / [WEF] /.test(l)).map(l => l.slice(l.indexOf(': ') + 2, 400)))]
if (errors.length) console.log(`\nThe app complained:\n${errors.join('\n')}`)
console.log(problems.length ? `\n${problems.length} not as expected` : '\nEverything was there')
process.exitCode = problems.length ? 1 : 0
