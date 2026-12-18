const populations = {
  sales: ['Owner', 'sales', { revenue: 'Revenue', dealsWon: 'Deals won' }],
  leads: ['Source', 'sales', { totalCount: 'Leads', convertedCount: 'Converted', conversionRate: 'Conversion %' }],
  marketing: ['Campaign', 'marketing', { budget: 'Budget', actualSpend: 'Spend', earned: 'Revenue', roi: 'ROI %' }],
  team: ['Department', 'hrm', { hours: 'Hours logged', records: 'Attendance records', assigned: 'Tasks created', completed: 'Of these, completed' }],
  invoices: ['Status', 'finance', { billed: 'Billed', received: 'Received', outstanding: 'Outstanding', invoices: 'Invoices' }],
};

async function sendReport(req, res, type, data, summary) {
  if (req.query.format !== 'xlsx') return res.json({ success: true, data, ...(summary && { summary }) });
  const [label, moduleName, allowed] = populations[type];
  const { startDate, endDate, currency, search, columns, metric } = req.query;
  const desired = String(columns || '').split(',');
  const keys = Object.keys(allowed).filter(key => !columns || desired.includes(key));
  if (!keys.length) return res.status(400).json({ success: false, message: 'Choose report columns' });
  const term = String(search || '').trim().toLowerCase();
  const rows = data.map(item => {
    const row = item.toObject ? item.toObject() : item;
    return { ...row, name: String(row.name || row._id || 'Unknown'), earned: row.metrics?.revenue ?? 0,
      roi: row.actualSpend ? row.roi : null };
  }).filter(row => (!currency || row.currency === currency) && row.name.toLowerCase().includes(term));
  if (Object.hasOwn(allowed, metric)) rows.sort((a,b) => b[metric] - a[metric]);
  const Excel = require('exceljs');
  const book = new Excel.Workbook();
  const sheet = book.addWorksheet('Report', { views: [{ state: 'frozen', ySplit: 2 }] });
  const money = ['sales', 'marketing'].includes(type);
  sheet.addRow([type.toUpperCase() + ' | ' + (startDate || 'First record') + ' to ' + (endDate || 'Latest') + ' IST']);
  const header = sheet.addRow([label, ...(money ? ['Currency'] : []), ...keys.map(k => allowed[k])]);
  sheet.mergeCells(1, 1, 1, header.cellCount);
  sheet.getRow(1).height = 26;
  sheet.getRow(1).font = { bold: true, size: 14, color: { argb: 'FF243456' } };
  header.height = 23;
  header.eachCell(cell => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4338CA' } };
    sheet.getColumn(cell.col).width = cell.col === 1 ? 36 : 23;
  });
  for (const row of rows) {
    sheet.addRow([row.name, ...(money ? [String(row.currency || '')] : []),
      ...keys.map(key => Number.isFinite(row[key]) ? row[key] : null)]);
  }
  sheet.autoFilter = { from: { row: 2, column: 1 }, to: { row: 2, column: header.cellCount } };
  const bytes = await book.xlsx.writeBuffer();
  await require('../utils/activityLogger')(req.user._id, 'export', moduleName,
    'Report', null, { type, rows: rows.length, format: 'xlsx' });
  res.set('Cache-Control', 'no-store');
  res.attachment(type + '.xlsx');
  res.send(bytes);
}
module.exports = sendReport;
