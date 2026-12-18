export function hindiTemplate(row) {
  const prompt = row.status === 'qualified' ? 'क्या हम प्रस्ताव और अगले कदमों पर बात कर सकते हैं?'
    : row.status === 'new' ? 'कृपया अपनी ज़रूरतें बताएं ताकि मैं सही विकल्प सुझा सकूँ।'
    : 'क्या आपके कोई सवाल हैं जिनमें मैं मदद कर सकता हूँ?';
  return 'नमस्ते' + (row.name ? ' ' + row.name : '') + ', ' + prompt + ' कृपया बात करने का सुविधाजनक समय बताएं।';
}

export function composeLink(channel, recipient, body) {
  const value = String(recipient || '').trim();
  if (!body.trim()) return null;
  const text = encodeURIComponent(body.trim());
  if (channel === 'Email' && /^[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(value)) {
    return 'mailto:' + value + '?subject=Follow-up&body=' + text;
  }
  const phone = value.replace(/[ ()-]/g, '');
  if (channel === 'WhatsApp' && /^\+[1-9]\d{7,14}$/.test(phone)) {
    return 'https://wa.me/' + phone.slice(1) + '?text=' + text;
  }
  return null;
}

export function customerEvents(notes, deals, term = '', type = 'All') {
  const needle = term.toLowerCase().trim();
  return [
    ...(notes || []).map(note => ({ type: 'Note', date: note.addedAt || note.createdAt, text: note.content || '' })),
    ...deals.filter(deal => !deal.isDeleted).map(deal => ({
      type: 'Deal', date: deal.updatedAt || deal.createdAt, id: deal._id,
      text: [deal.name || deal.title, deal.stage || deal.status].filter(Boolean).join(' / '),
    })),
  ].filter(event => (type === 'All' || event.type === type) && event.text.toLowerCase().includes(needle))
    .sort((a,b) => (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0));
}

export function targetProgress(weighted, target) {
  const goal = Number(target);
  if (!Number.isFinite(goal) || goal <= 0 || !Number.isFinite(weighted)) return null;
  return { percent: Math.round(weighted / goal * 100), gap: Math.max(0, goal - weighted) };
}
