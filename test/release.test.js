import test from 'node:test'
import assert from 'node:assert/strict'
import { promises as fs } from 'node:fs'

const root = new URL('../', import.meta.url)

test('package declares public publishing metadata and explicit DSH compatibility', async () => {
  const pkg = JSON.parse(await fs.readFile(new URL('package.json', root), 'utf8'))
  assert.equal(pkg.name, 'dsh-interview-studio')
  assert.equal(pkg.private, false)
  assert.equal(pkg.license, 'MIT')
  assert.equal(pkg.engines.dsh, '>=0.3.0-rc.4 <0.4.0-0')
  assert.equal(pkg.dsh.bundle.patch, './cordis.patch.yml')
  assert.equal(pkg.publishConfig.access, 'public')

  const patch = await fs.readFile(new URL(pkg.dsh.bundle.patch, root), 'utf8')
  assert.match(patch, /name: dsh-interview-studio/)
  assert.doesNotMatch(patch, /\/Users\//)

  const readme = await fs.readFile(new URL('README.md', root), 'utf8')
  assert.match(readme, /## 兼容性/)
  assert.match(readme, />=0\.3\.0-rc\.4 <0\.4\.0-0/)
  assert.match(readme, /0\.3\.0-rc\.5/)
  assert.match(readme, new RegExp(`dsh-interview-studio@${pkg.version.replaceAll('.', '\\.')}`))
})
