// A loopback-only smoke benchmark. Never uses a configured application database.
const express = require('express');
const mongoose = require('mongoose');
const { randomUUID, randomBytes } = require('node:crypto');
const { once } = require('node:events');
const { performance } = require('node:perf_hooks');
const name = 'crm_test_' + randomUUID().replaceAll('-', '');
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/' + name;
process.env.JWT_SECRET = randomBytes(32).toString('hex');
const User = require('../models/User');
const Lead = require('../models/Lead');
const Session = require('../models/Session');
const { protect } = require('../middlewares/auth');
const { getSalesPlan } = require('../controllers/sales/plannerController');
const { createReadiness } = require('../utils/readiness');

async function main() {
  let server;
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 4000 });
  try {
    if (mongoose.connection.name !== name) throw new Error('Test database mismatch');
    const id = new mongoose.Types.ObjectId();
    await User.collection.insertOne({ _id: id, role: 'super_admin', isActive: true, name: 'Demo' });
    const token = require('../utils/generateToken')(id);
    await Session.create({ user: id, token, expiresAt: new Date(Date.now() + 300000) });
    await Lead.collection.insertMany(Array.from({ length: 400 }, (_, i) => ({
      name: 'Sample ' + i, source: 'website', qualificationScore: i % 101,
      status: ['converted','lost','new','qualified'][i % 4], createdBy: id,
    })));
    const app = express();
    app.get('/ready', createReadiness(mongoose.connection));
    app.get('/plan', protect, getSalesPlan);
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    for (const endpoint of ['ready', 'plan']) {
      const times = [];
      let failed = 0;
      await Promise.all(Array.from({ length: 5 }, async () => {
        for (let i = 0; i < 10; i++) {
          const start = performance.now();
          try {
            const res = await fetch('http://127.0.0.1:' + server.address().port + '/' + endpoint, {
              headers: { Authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(12000),
            });
            const result = await res.json();
            if (!res.ok || (endpoint === 'ready' ? result.status !== 'ready' : result.data?.insights?.workload?.active !== 200)) failed++;
          } catch { failed++; }
          times.push(Math.round(performance.now() - start));
        }
      }));
      times.sort((a,b) => a-b);
      console.log(JSON.stringify({ endpoint, requests: times.length, concurrency: 5, failed, p95ms: times[47] }));
      if (failed) process.exitCode = 1;
    }
  } finally {
    if (server) await new Promise(resolve => server.close(resolve));
    if (mongoose.connection.name === name && /^crm_test_[a-f0-9]{32}$/.test(name)) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
}
main().catch(error => { console.error(error.name, error.message); process.exitCode = 1; });