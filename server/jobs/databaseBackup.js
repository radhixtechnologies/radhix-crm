const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { pipeline } = require('node:stream/promises');
const { createGzip, createGunzip } = require('node:zlib');
const { createInterface } = require('node:readline');
const { BSON } = require('mongoose').mongo;

function settings(env) {
  const dir = env.CRM_BACKUP_DIR;
  if (!dir || !path.isAbsolute(dir) || !/^[a-f0-9]{64}$/i.test(env.CRM_BACKUP_KEY || '') ||
      env.CRM_BACKUP_KEY.toLowerCase() === env.MFA_ENCRYPTION_KEY?.toLowerCase()) {
    throw new Error('Invalid backup directory or encryption key');
  }
  const relative = path.relative(path.resolve(__dirname, '../..'), fs.realpathSync(dir));
  if (!(relative.startsWith('..' + path.sep) || path.isAbsolute(relative))) {
    throw new Error('Use a backup directory outside the project');
  }
  return { dir, key: Buffer.from(env.CRM_BACKUP_KEY, 'hex') };
}

async function* records(db) {
  for await (const info of db.listCollections()) {
    if (info.name.startsWith('system.')) continue;
    if (info.type !== 'collection' || info.options?.timeseries || info.options?.encryptedFields) {
      throw new Error('Unsupported collection type');
    }
    const collection = db.collection(info.name);
    const indexes = await collection.indexes();
    yield BSON.EJSON.stringify({ name: info.name, options: info.options || {}, indexes }, { relaxed: false }) + '\n';
    for await (const doc of collection.find({}, { raw: true, batchSize: 100 })) {
      if (!Buffer.isBuffer(doc)) throw new Error('Expected raw BSON');
      yield doc.toString('base64') + '\n';
    }
  }
}

async function backup(db, env = process.env) {
  const { dir, key } = settings(env);
  const file = path.join(dir, 'crm-' + Date.now() + '-' + crypto.randomUUID() + '.enc');
  const tmp = file + '.partial';
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const handle = await fs.promises.open(tmp, 'wx', 0o600);
  try {
    await handle.writeFile(iv);
    await pipeline(records(db), createGzip(), cipher, handle.createWriteStream());
    await fs.promises.appendFile(tmp, cipher.getAuthTag());
    await fs.promises.rename(tmp, file);
    return file;
  } catch (error) {
    await handle.close();
    await fs.promises.unlink(tmp).catch(() => {});
    throw error;
  }
}

// Only restore into a new scratch database. Authenticate before processing any records.
async function restore(client, file, env = process.env) {
  const { key } = settings(env);
  const handle = await fs.promises.open(file, 'r');
  const db = client.db('crm_restore_' + crypto.randomBytes(12).toString('hex'));
  try {
    const { size } = await handle.stat();
    if (size < 48) throw new Error('Incomplete archive');
    const iv = Buffer.alloc(12), tag = Buffer.alloc(16);
    await handle.read(iv, 0, 12, 0);
    await handle.read(tag, 0, 16, size - 16);
    function decode() {
      const cipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
      cipher.setAuthTag(tag);
      return [handle.createReadStream({ start: 12, end: size - 17, autoClose: false }), cipher];
    }
    await pipeline(...decode(), async source => { for await (const chunk of source) void chunk; });
    await pipeline(...decode(), createGunzip(), async source => {
      let collection;
      for await (const line of createInterface({ input: source, crlfDelay: Infinity })) {
        if (line.startsWith('{')) {
          const { name, options, indexes } = BSON.EJSON.parse(line);
          collection = await db.createCollection(name, options);
          for (const { key, v, ns, ...spec } of indexes) {
            if (spec.name !== '_id_') await collection.createIndex(key, spec);
          }
        } else {
          await collection.insertOne(BSON.deserialize(Buffer.from(line, 'base64'), { promoteValues: false }));
        }
      }
    });
    return db;
  } finally {
    await handle.close();
  }
}

function schedule(db) {
  if (process.env.CRM_BACKUP_ENABLED !== 'true') return;
  settings(process.env);
  let running = false;
  require('node-cron').schedule('0 2 * * *', async () => {
    if (running) return;
    running = true;
    try {
      await backup(db);
      console.info('Encrypted database backup completed');
    } catch {
      console.error('Database backup failed. Check storage and backup configuration.');
    } finally {
      running = false;
    }
  }, { timezone: 'UTC' });
}

module.exports = { backup, restore, schedule };

if (require.main === module) {
  const { MongoClient } = require('mongoose').mongo;
  (async () => {
    const [action, file] = process.argv.slice(2);
    if (action !== 'backup' && !(action === 'restore-test' && file)) throw new Error('Invalid command');
    const client = new MongoClient(process.env.MONGODB_URI);
    try {
      await client.connect();
      console.log(action === 'backup' ? await backup(client.db()) : (await restore(client, file)).databaseName);
    } finally {
      await client.close();
    }
  })().catch(error => {
    console.error('Backup command failed', error.code || error.name);
    process.exitCode = 1;
  });
}
