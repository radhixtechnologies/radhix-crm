const crypto = require('crypto');

// Tenant-scoped SSE connection registry and short-lived single-use stream tickets.
// Keeps JWTs out of EventSource query strings while supporting real-time updates
// across Hostinger / Nginx / local Node without extra socket dependencies.
const companyStreams = new Map(); // Map<companyKey, Set<{ res, userId, role }>>
const tickets = new Map(); // Map<ticket, { companyKey, userId, role, expiresAt }>

const TICKET_TTL_MS = 60 * 1000;
const MAX_TICKETS = 1000;

const cleanupExpiredTickets = () => {
  const now = Date.now();
  for (const [key, entry] of tickets.entries()) {
    if (entry.expiresAt <= now) {
      tickets.delete(key);
    }
  }
  if (tickets.size > MAX_TICKETS) {
    const excess = tickets.size - MAX_TICKETS;
    const keys = tickets.keys();
    for (let i = 0; i < excess; i += 1) {
      const k = keys.next().value;
      if (k) tickets.delete(k);
    }
  }
};

const normalizeCompanyKey = (companyId) => {
  if (!companyId) return 'global';
  if (typeof companyId === 'object' && companyId._id) return companyId._id.toString();
  return companyId.toString();
};

const issueStreamTicket = ({ companyId, userId, role }) => {
  cleanupExpiredTickets();
  const ticket = crypto.randomBytes(24).toString('hex');
  tickets.set(ticket, {
    companyKey: normalizeCompanyKey(companyId),
    userId: userId ? userId.toString() : '',
    role: typeof role === 'object' ? role?.slug || '' : String(role || ''),
    expiresAt: Date.now() + TICKET_TTL_MS,
  });
  return ticket;
};

const consumeStreamTicket = (ticket) => {
  if (!ticket || typeof ticket !== 'string') return null;
  const entry = tickets.get(ticket);
  if (!entry) return null;
  tickets.delete(ticket);
  if (entry.expiresAt <= Date.now()) return null;
  return entry;
};

const addClient = (companyKey, client) => {
  if (!companyStreams.has(companyKey)) {
    companyStreams.set(companyKey, new Set());
  }
  companyStreams.get(companyKey).add(client);
};

const removeClient = (companyKey, client) => {
  const set = companyStreams.get(companyKey);
  if (!set) return;
  set.delete(client);
  if (set.size === 0) {
    companyStreams.delete(companyKey);
  }
};

const formatSseEvent = (eventName, payload) => {
  const data = JSON.stringify({
    ...payload,
    timestamp: payload?.timestamp || new Date().toISOString(),
  });
  return `event: ${eventName}\ndata: ${data}\n\n`;
};

const emitTenantEvent = (companyId, eventName, payload = {}) => {
  try {
    const companyKey = normalizeCompanyKey(companyId);
    const frame = formatSseEvent(eventName, payload);
    const targets = new Set();

    const tenantClients = companyStreams.get(companyKey);
    if (tenantClients) {
      for (const client of tenantClients) targets.add(client);
    }

    // Super admins connected under 'global' can observe events across workspaces
    if (companyKey !== 'global') {
      const globalClients = companyStreams.get('global');
      if (globalClients) {
        for (const client of globalClients) {
          if (client.role === 'super_admin') targets.add(client);
        }
      }
    }

    for (const client of targets) {
      try {
        client.res.write(frame);
      } catch {
        removeClient(companyKey, client);
        removeClient('global', client);
      }
    }
  } catch {
    // Non-fatal: real-time broadcast must never break primary API writes
  }
};

const getActiveStreamCount = (companyId) => {
  if (companyId) {
    return companyStreams.get(normalizeCompanyKey(companyId))?.size || 0;
  }
  let total = 0;
  for (const set of companyStreams.values()) total += set.size;
  return total;
};

module.exports = {
  issueStreamTicket,
  consumeStreamTicket,
  addClient,
  removeClient,
  emitTenantEvent,
  getActiveStreamCount,
};
