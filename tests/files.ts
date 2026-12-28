// Real files on the computer with the names of expo-file-system, as far as the app needs them.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'

type Part = string | File | Directory
const pathOf = (parts: Part[]) => join(...parts.map(part => (typeof part === 'string' ? part : part.path)))

export class File {
  /** What the person of the test picks as single files. */
  static picked: string[] | undefined
  static async pickFileAsync() { return File.picked ? { canceled: false, result: File.picked.map(path => new File(path)) } : { canceled: true, result: null } }
  readonly path: string
  constructor(...parts: Part[]) { this.path = pathOf(parts) }
  get name() { return basename(this.path) }
  get exists() { return existsSync(this.path) }
  get size() { return statSync(this.path).size }
  get modificationTime() { return Math.round(statSync(this.path).mtimeMs) }
  async text() { return readFileSync(this.path, 'utf8') }
  write(text: string) { writeFileSync(this.path, text) }
  delete() { rmSync(this.path) }
}

export class Directory {
  /** What the person of the test picks in the phone's own picker. Without one, they close it. */
  static picked: string | undefined
  readonly path: string
  constructor(...parts: Part[]) { this.path = pathOf(parts) }
  list() { return readdirSync(this.path, { withFileTypes: true }).map(item => (item.isDirectory() ? new Directory(this, item.name) : new File(this, item.name))) }
  get name() { return basename(this.path) }
  createDirectory(name: string) {
    // It fails when there is one already, as on an iPhone.
    mkdirSync(join(this.path, name))
    return new Directory(this, name)
  }
  delete() { rmSync(this.path, { recursive: true }) }
  createFile(name: string) {
    const file = new File(this, name)
    file.write('')
    return file
  }
  static async pickDirectoryAsync() {
    if (!Directory.picked) throw new Error('The picker was closed')
    return new Directory(Directory.picked)
  }
}
