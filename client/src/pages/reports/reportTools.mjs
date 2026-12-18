export const isoDay = time => new Date(time).toISOString().slice(0, 10);
export function previousRange(from, to) {
  if (!from || !to || from > to) return null;
  const before = Date.parse(from) - 86400000;
  return { startDate: isoDay(before - (Date.parse(to) - Date.parse(from))), endDate: isoDay(before) };
}

export function csv(rows) {
  return '\uFEFF' + rows.map(row => row.map(value => {
    let text = String(value ?? '');
    if (typeof value === 'string' && /^\s*[=+\-@\t\r]/.test(text)) text = "'" + text;
    return '"' + text.replaceAll('"', '""') + '"';
  }).join(',')).join('\r\n');
}

export function total(rows, key) {
  const sum = field => rows.reduce((n, row) => n + (Number(row[field]) || 0), 0);
  if (key === 'conversionRate') return sum('totalCount') ? sum('convertedCount') * 100 / sum('totalCount') : null;
  if (key === 'roi') return sum('actualSpend') ? (sum('earned') - sum('actualSpend')) * 100 / sum('actualSpend') : null;
  return sum(key);
}
