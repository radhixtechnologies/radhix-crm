const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const crypto = require('node:crypto');
const { MongoClient } = require('mongoose').mongo;
const { backup, restore } = require('../jobs/databaseBackup');

test('encrypted backup restores BSON and indexes and rejects tampering', { timeout: 30000 }, async t => {
  const uri = process.env.MONGODB_URI;
  if (!/\/crm_test_[a-f0-9]+$/i.test(uri || '')) return t.skip('Requires isolated test DB');
  const client = new MongoClient(uri);
  const db = client.db('crm_test_' + crypto.randomBytes(10).toString('hex'));
  const dir = await fs.mkdtemp(require('node:path').join(require('node:os').tmpdir(), 'crm-test-'));
  const env = { CRM_BACKUP_DIR: dir, CRM_BACKUP_KEY: crypto.randomBytes(32).toString('hex') };
  let copy;
  t.after(async () => {
    try {
      if (copy) await copy.dropDatabase();
      await db.dropDatabase();
    } finally {
      await client.close();
      await fs.rm(dir, { recursive: true, force: true });
    }
  });
  const collection = db.collection('sample');
  await collection.createIndex({ name: 1 }, { unique: true });
  await collection.insertOne({ name: 'private-test', created: new Date(), value: 22 });
  const file = await backup(db, env);
  const data = await fs.readFile(file);
  assert.equal(data.includes('private-test'), false);
  copy = await restore(client, file, env);
  assert.deepEqual(await copy.collection('sample').findOne(), await collection.findOne());
  assert.equal((await copy.collection('sample').indexes())[1].unique, true);
  data[13] ^= 1;
  await fs.writeFile(file, data);
  await assert.rejects(restore(client, file, env), /authenticat/i);
});
