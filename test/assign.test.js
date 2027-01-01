import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { language, start, texts } from './helpers.js'

let f, bo, moe, mia, topic, address
before(async () => {
  f = await start()
  ;[bo, moe, mia] = [await f.member('bo'), await f.member('moe', 'Moderators'), await f.member('mia', 'Moderators')]
  topic = (await bo.post('/s/general/new', { title: 'Broken lamp', body: 'Text' })).location
  address = `/x/assign/${topic.split('/')[2]}`
})
after(() => f.close())

test('moderators give each other topics and mark them as handled', async () => {
  assert.doesNotMatch((await bo.get(topic)).text, /class="assign/)
  for (const who of [bo, f.visitor()]) assert.equal((await who.post(address, { action: 'take' })).status, 404)
  assert.match((await moe.get(topic)).text, /Nobody has this topic[^]*I take it[^]*<option value="\d+">mia/)
  assert.equal((await moe.post(address, { action: 'assign', to: bo.id })).status, 404)
  assert.equal((await moe.post(address, { action: 'assign', to: mia.id })).location, topic)
  await moe.post(address, { action: 'assign', to: mia.id })
  assert.equal((await mia.get('/notifications')).text.match(/moe gave you the topic “Broken lamp”/g).length, 1)
  assert.match((await moe.get('/moderation')).text, /href="\/x\/assign\/">Assigned/)
  assert.match((await mia.get('/x/assign/')).text, /Broken lamp/)
  assert.doesNotMatch((await moe.get('/x/assign/')).text, /Broken lamp/)
  assert.match((await moe.get('/x/assign/?show=all')).text, /Broken lamp/)
  assert.equal((await bo.get('/x/assign/')).status, 404)
  assert.match((await moe.get('/s/general')).text, /Assigned to mia/)
  assert.doesNotMatch((await bo.get('/s/general')).text, /Assigned to/)

  await mia.post(address, { action: 'done' })
  assert.match((await moe.get(topic)).text, /Handled by/)
  assert.match((await moe.get('/x/assign/?show=done')).text, /Broken lamp/)
  await moe.post(address, { action: 'take' })
  await moe.post(address, { action: 'drop' })
  assert.match((await moe.get(topic)).text, /Nobody has this topic/)
  const log = (await moe.get('/moderation/log')).text
  for (const what of ['assigned to mia', 'handled', 'assigned to moe', 'no longer assigned']) assert.ok(log.includes(`Assigned topics: ${what}`), what)
  assert.equal((await moe.post(address, { action: 'other' })).status, 404)
  assert.deepEqual(f.errors, [])
})

test('everyone sees who looks at a topic only when the admin wants that', async () => {
  await moe.post(address, { action: 'take' })
  assert.doesNotMatch((await bo.get(topic)).text, /is looking at this/)
  await f.admin.post('/admin/extensions/assign/settings', { public: 'yes' })
  assert.match((await bo.get(topic)).text, /href="\/u\/moe"[^]*is looking at this/)
  assert.doesNotMatch((await bo.get(topic)).text, /class="assign"/)
  assert.deepEqual(f.errors, [])
})

test('every text is in Norwegian', () => {
  assert.deepEqual(texts().filter((text) => !(text in language('nb'))), [])
})
