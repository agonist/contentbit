import assert from 'node:assert/strict'
import test from 'node:test'

import { latestTag, releaseTagProblems } from './require-release-tag.mjs'

const next = { mode: 'pre', tag: 'next' }
const packages = [
  { name: 'contentbit', version: '2.0.0-next.0' },
  { name: '@contentbit/core', version: '2.0.0-next.0' },
]
const latest = { contentbit: '1.0.0', '@contentbit/core': '1.0.0' }

test('v2 publishes next prereleases of packages that have a stable latest', () => {
  assert.deepEqual(releaseTagProblems({ branch: 'v2', preState: next, packages, latest }), [])
})

test('v2 refuses to publish outside pre mode or under another tag', () => {
  for (const preState of [undefined, { mode: 'exit', tag: 'next' }, { mode: 'pre', tag: 'rc' }]) {
    assert.deepEqual(releaseTagProblems({ branch: 'v2', preState, packages, latest }), [
      'v2 publishes to the next tag only, so .changeset/pre.json must be in pre mode with the next tag.',
    ])
  }
})

test('v2 refuses a stable version', () => {
  const stable = [{ name: 'contentbit', version: '2.0.0' }]
  assert.deepEqual(releaseTagProblems({ branch: 'v2', preState: next, packages: stable, latest }), [
    'contentbit@2.0.0 is not a next prerelease.',
  ])
})

test('v2 refuses a package that npm has no stable version of', () => {
  for (const tag of [undefined, '2.0.0-next.0']) {
    assert.deepEqual(
      releaseTagProblems({
        branch: 'v2',
        preState: next,
        packages,
        latest: { ...latest, '@contentbit/core': tag },
      }),
      ['@contentbit/core has no stable latest version on npm, so it would publish to latest.'],
    )
  }
})

test('main publishes whatever Changesets versioned', () => {
  const stable = [{ name: 'contentbit', version: '2.0.0' }]
  assert.deepEqual(
    releaseTagProblems({ branch: 'main', preState: undefined, packages: stable, latest: {} }),
    [],
  )
})

test('the latest tag is read from what npm 11 and npm 12 print', () => {
  assert.equal(latestTag('{"latest":"1.0.0","rc":"1.0.0-rc.2"}'), '1.0.0')
  assert.equal(latestTag('[{"latest":"1.0.0","rc":"1.0.0-rc.2"}]'), '1.0.0')
  assert.equal(latestTag('{}'), undefined)
})
