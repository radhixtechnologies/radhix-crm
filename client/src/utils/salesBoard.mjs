export function totals(records) {
  const sums = new Map();
  for (const record of records) {
    const currency = record.currency || 'INR';
    const value = Number(record.value);
    if (Number.isFinite(value)) sums.set(currency, (sums.get(currency) || 0) + value);
  }
  return [...sums];
}

export function nextCall(lead, now = new Date()) {
  if (['converted', 'lost'].includes(lead.status)) return null;
  const day = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
  });
  const today = day.format(now);
  const due = lead.followUpDate && day.format(new Date(lead.followUpDate));
  if (due && due >= today) return { label: due === today ? 'Due today' : due, rank: due === today ? 1 : 3 };
  const scheduledDate = due || lead.status === 'new' ? today : day.format(new Date(now.getTime() + 86400000));
  return {
    label: due ? 'Overdue' : 'No follow-up',
    rank: due ? 0 : 2,
    suggestion: {
      scheduledDate,
      title: (lead.status === 'qualified' ? 'Discuss next steps with ' : 'Call ') + lead.name,
    },
  };
}

export function accountSummary(client) {
  const deals = (client.linkedDeals?.length ? client.linkedDeals : client.deals || [])
    .filter(deal => deal && !deal.isDeleted && typeof deal === 'object');
  const open = deals.filter(d => !['won', 'lost'].includes(d.status) && !['closed-won', 'closed-lost'].includes(d.stage));
  const won = deals.filter(d => d.stage === 'closed-won' || d.status === 'won');
  const latest = (client.notes || []).reduce((last, note) => Math.max(last, Date.parse(note.addedAt || note.createdAt) || 0), 0);
  return { deals, open, won, latest };
}
