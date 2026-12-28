const TRACKING_PIXEL_GIF = Buffer.from(
  'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
  'base64'
);

/**
 * Validates click-tracking redirect URLs to prevent open/XSS protocols.
 */
function isSafeTrackingRedirectUrl(rawUrl = '') {
  try {
    const parsed = new URL(String(rawUrl || '').trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function buildEmailTrackingPixel() {
  return TRACKING_PIXEL_GIF;
}

/**
 * Appends open-tracking pixel and rewrites href links to click-tracking URLs.
 */
function injectEmailTracking({ html = '', emailId = '', baseUrl = '', recipientKey = '' } = {}) {
  const safeBase = String(baseUrl || '').replace(/\/+$/, '');
  if (!safeBase || !emailId) return String(html || '');
  const rParam = recipientKey ? `?r=${encodeURIComponent(recipientKey)}` : '';
  const openUrl = `${safeBase}/api/marketing/track/open/${encodeURIComponent(String(emailId))}${rParam}`;

  const rewritten = String(html || '').replace(
    /href=(["'])(https?:\/\/[^"']+)\1/gi,
    (_m, quote, target) => {
      if (!isSafeTrackingRedirectUrl(target)) return `href=${quote}${target}${quote}`;
      const sep = rParam ? `${rParam}&` : '?';
      return `href=${quote}${safeBase}/api/marketing/track/click/${encodeURIComponent(String(emailId))}${sep}u=${encodeURIComponent(target)}${quote}`;
    }
  );

  return `${rewritten}\n<img src="${openUrl}" width="1" height="1" alt="" style="display:none;opacity:0;" />`;
}

/**
 * Checks quote/deal line-item discounts against PriceBookItem maxDiscountPercent rules.
 */
function evaluateQuoteDiscountGuard({ items = [], priceBookItems = [] } = {}) {
  const mapByName = new Map();
  const mapBySku = new Map();
  for (const pb of priceBookItems || []) {
    if (pb.name) mapByName.set(String(pb.name).trim().toLowerCase(), pb);
    if (pb.sku) mapBySku.set(String(pb.sku).trim().toLowerCase(), pb);
  }

  const violations = [];
  for (const item of items || []) {
    const appliedDiscount = Math.max(0, Number(item.discountPercent ?? item.discount ?? 0) || 0);
    if (appliedDiscount <= 0) continue;
    const skuKey = String(item.sku || '').trim().toLowerCase();
    const nameKey = String(item.name || item.description || '').trim().toLowerCase();
    const matchedPb = (skuKey && mapBySku.get(skuKey)) || (nameKey && mapByName.get(nameKey));
    const maxAllowed = matchedPb ? Number(matchedPb.maxDiscountPercent ?? 10) : 15;
    if (appliedDiscount > maxAllowed) {
      violations.push({
        itemName: item.name || item.description || item.sku || 'Line Item',
        appliedPercent: appliedDiscount,
        maxAllowedPercent: maxAllowed,
        excessPercent: Math.round((appliedDiscount - maxAllowed) * 100) / 100,
      });
    }
  }

  return {
    requiresApproval: violations.length > 0,
    violations,
  };
}

/**
 * Detects stuck deals (14+ days without movement) and churn-risk clients
 * (overdue invoices combined with open support tickets).
 */
function detectDealRisks({ deals = [], invoices = [], tickets = [], now = new Date(), stuckDays = 14 } = {}) {
  const nowMs = now instanceof Date ? now.getTime() : new Date(now).getTime();
  const thresholdMs = Math.max(1, Number(stuckDays) || 14) * 24 * 60 * 60 * 1000;

  const stuckDeals = [];
  for (const deal of deals || []) {
    if (['won', 'lost'].includes(deal.status) || ['closed-won', 'closed-lost'].includes(deal.stage)) {
      continue;
    }
    const lastMove = new Date(deal.updatedAt || deal.createdAt || nowMs).getTime();
    const ageDays = Math.floor((nowMs - lastMove) / (24 * 60 * 60 * 1000));
    if (nowMs - lastMove >= thresholdMs) {
      stuckDeals.push({
        id: deal._id || deal.id,
        title: deal.title || 'Untitled Deal',
        stage: deal.stage || 'new-deal',
        value: Number(deal.value || 0),
        daysStuck: ageDays,
        riskLevel: ageDays >= 30 ? 'high' : 'medium',
        reason: `No stage update for ${ageDays} days`,
      });
    }
  }

  const overdueByClient = new Map();
  for (const inv of invoices || []) {
    const status = String(inv.status || '').toLowerCase();
    const due = Number(inv.balanceDue ?? 0);
    const dueDate = inv.dueDate ? new Date(inv.dueDate).getTime() : null;
    const isOverdue = status === 'overdue' || (due > 0 && dueDate && dueDate < nowMs && !['paid', 'cancelled'].includes(status));
    if (!isOverdue || !inv.client) continue;
    const key = String(inv.client._id || inv.client);
    const prev = overdueByClient.get(key) || { name: inv.client.name || inv.client.company || 'Client', overdueAmount: 0, overdueCount: 0 };
    prev.overdueAmount += due > 0 ? due : Number(inv.total || 0);
    prev.overdueCount += 1;
    overdueByClient.set(key, prev);
  }

  const openTicketsByClient = new Map();
  for (const t of tickets || []) {
    if (['resolved', 'closed'].includes(String(t.status || '').toLowerCase())) continue;
    const key = String(t.client?._id || t.client || '');
    if (!key) continue;
    openTicketsByClient.set(key, (openTicketsByClient.get(key) || 0) + 1);
  }

  const churnRisks = [];
  for (const [clientId, info] of overdueByClient.entries()) {
    const openTickets = openTicketsByClient.get(clientId) || 0;
    if (openTickets > 0 || info.overdueCount >= 2) {
      churnRisks.push({
        clientId,
        clientName: info.name,
        overdueAmount: Math.round(info.overdueAmount * 100) / 100,
        overdueCount: info.overdueCount,
        openTickets,
        riskLevel: openTickets > 0 && info.overdueCount >= 1 ? 'high' : 'medium',
        reason: `${info.overdueCount} overdue invoice(s) + ${openTickets} open ticket(s)`,
      });
    }
  }

  stuckDeals.sort((a, b) => b.daysStuck - a.daysStuck);
  churnRisks.sort((a, b) => b.overdueAmount - a.overdueAmount);

  return {
    stuckDeals,
    churnRisks,
    summary: {
      stuckCount: stuckDeals.length,
      stuckValue: Math.round(stuckDeals.reduce((s, d) => s + d.value, 0) * 100) / 100,
      churnRiskCount: churnRisks.length,
      highRiskCount: stuckDeals.filter((d) => d.riskLevel === 'high').length + churnRisks.filter((c) => c.riskLevel === 'high').length,
    },
  };
}

function computeResellerSummary({ subTenants = [], seatPool = 50, marginPercent = 20 } = {}) {
  const safePool = Math.max(0, Number(seatPool) || 0);
  const safeMargin = Math.min(80, Math.max(0, Number(marginPercent) || 0));
  const usedSeats = (subTenants || []).reduce((sum, t) => sum + Math.max(0, Number(t.seatsAllocated || 0)), 0);
  const grossMrr = (subTenants || [])
    .filter((t) => t.status !== 'suspended')
    .reduce((sum, t) => sum + Math.max(0, Number(t.monthlyBilling || 0)), 0);
  const commissionMonthly = Math.round(((grossMrr * safeMargin) / 100) * 100) / 100;
  return {
    totalSubTenants: (subTenants || []).length,
    activeSubTenants: (subTenants || []).filter((t) => t.status !== 'suspended').length,
    seatPool: safePool,
    usedSeats,
    availableSeats: Math.max(0, safePool - usedSeats),
    grossMrr: Math.round(grossMrr * 100) / 100,
    marginPercent: safeMargin,
    commissionMonthly,
  };
}

function renderEmailBlocksToHtml(blocks = []) {
  const esc = (s) =>
    String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const body = (Array.isArray(blocks) ? blocks : [])
    .map((b) => {
      if (b.type === 'heading') {
        return `<h2 style="margin:0 0 12px;color:#0f172a;font-size:22px;">${esc(b.text)}</h2>`;
      }
      if (b.type === 'button' && isSafeTrackingRedirectUrl(b.url)) {
        return `<p style="margin:16px 0;"><a href="${esc(b.url)}" style="display:inline-block;padding:10px 20px;background:#4f46e5;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:700;">${esc(b.label || 'Open Link')}</a></p>`;
      }
      if (b.type === 'divider') {
        return '<hr style="border:none;border-top:1px solid #e2e8f0;margin:18px 0;" />';
      }
      return `<p style="margin:0 0 12px;color:#334155;font-size:15px;line-height:1.6;">${esc(b.text)}</p>`;
    })
    .join('\n');

  return `<div style="max-width:600px;margin:0 auto;font-family:Inter,Arial,sans-serif;padding:24px;border:1px solid #e2e8f0;border-radius:12px;">${body}</div>`;
}

module.exports = {
  isSafeTrackingRedirectUrl,
  buildEmailTrackingPixel,
  injectEmailTracking,
  evaluateQuoteDiscountGuard,
  detectDealRisks,
  computeResellerSummary,
  renderEmailBlocksToHtml,
};
