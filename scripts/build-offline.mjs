import { createHash } from 'node:crypto'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const output = new URL('../dist/', import.meta.url)
const worker = await readFile(new URL('./service-worker.js', import.meta.url), 'utf8')
const files = (await readdir(output, { recursive: true, withFileTypes: true }))
  .filter((entry) => entry.isFile() && entry.name !== 'sw.js' && !entry.name.endsWith('.txt'))
  .map((entry) => {
    const parent = entry.parentPath ?? entry.path
    return relative(fileURLToPath(output), join(parent, entry.name)).replaceAll('\\', '/')
  })
  .sort()

const hash = createHash('sha256').update(worker)
for (const file of files) {
  hash.update(file)
  hash.update(await readFile(new URL(file, output)))
}
const version = hash.digest('hex').slice(0, 16)
await writeFile(
  new URL('sw.js', output),
  worker.replace(
    '/* ASSETS_AND_VERSION */',
    'const VERSION = ' + JSON.stringify(version) + '\nconst ASSETS = ' + JSON.stringify(files),
  ),
)
