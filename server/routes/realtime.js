const express = require('express');
const router = express.Router();
const { protect, getRoleSlug } = require('../middlewares/auth');
const { getTenantCompanyId } = require('../utils/tenantHelper');
const {
  issueStreamTicket,
  consumeStreamTicket,
  addClient,
  removeClient,
  getActiveStreamCount,
} = require('../utils/realtimeHub');

// Exchange Bearer JWT for a 60-second single-use SSE ticket
router.post('/ticket', protect, async (req, res) => {
  try {
    const role = getRoleSlug(req.user);
    const companyId = await getTenantCompanyId(req.user);
    const ticket = issueStreamTicket({
      companyId: role === 'super_admin' && !companyId ? 'global' : companyId,
      userId: req.user._id,
      role,
    });
    res.json({
      success: true,
      ticket,
      expiresInSeconds: 60,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// Server-Sent Events stream (authenticated via single-use ticket)
router.get('/stream', (req, res) => {
  const entry = consumeStreamTicket(req.query.ticket);
  if (!entry) {
    return res.status(401).json({ success: false, message: 'Invalid or expired stream ticket' });
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof res.flushHeaders === 'function') {
    res.flushHeaders();
  }

  const client = {
    res,
    userId: entry.userId,
    role: entry.role,
  };

  addClient(entry.companyKey, client);

  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true, connectedAt: new Date().toISOString() })}\n\n`);

  const heartbeat = setInterval(() => {
    try {
      res.write(`: heartbeat ${Date.now()}\n\n`);
    } catch {
      clearInterval(heartbeat);
      removeClient(entry.companyKey, client);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    removeClient(entry.companyKey, client);
  });
});

router.get('/stats', protect, async (req, res) => {
  const role = getRoleSlug(req.user);
  const companyId = await getTenantCompanyId(req.user);
  res.json({
    success: true,
    activeConnections: getActiveStreamCount(role === 'super_admin' && !companyId ? null : companyId),
  });
});

module.exports = router;
