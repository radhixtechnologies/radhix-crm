const RecurringInvoice = require('../models/RecurringInvoice');
const Invoice = require('../models/Invoice');
const { advanceDate } = require('../controllers/finance/recurringInvoiceController');

async function runRecurringInvoiceJob() {
  const now = new Date();
  const dueProfiles = await RecurringInvoice.find({
    status: 'active',
    nextRunDate: { $lte: now },
  }).limit(100);

  let generated = 0;
  for (const rec of dueProfiles) {
    try {
      const count = await Invoice.countDocuments(rec.company ? { company: rec.company } : {});
      const invoiceNumber = `REC-${now.getFullYear()}-${String(count + 1).padStart(5, '0')}`;
      const subtotal = Number(rec.amount) || 0;
      const tax = Math.round(((subtotal * (Number(rec.taxRate) || 0)) / 100) * 100) / 100;
      const total = Math.round((subtotal + tax) * 100) / 100;
      await Invoice.create({
        company: rec.company || null,
        invoiceNumber,
        client: rec.client || undefined,
        billedTo: { name: rec.clientName, email: rec.clientEmail || '' },
        issueDate: now,
        dueDate: new Date(now.getTime() + 7 * 86400000),
        status: 'pending',
        items: [{ name: rec.title, description: `Auto-generated (${rec.frequency})`, quantity: 1, rate: subtotal, taxRate: rec.taxRate, amount: subtotal }],
        subtotal,
        tax,
        taxRate: rec.taxRate,
        total,
        balanceDue: total,
        createdBy: rec.createdBy,
      });
      rec.lastGeneratedAt = now;
      rec.generatedCount = (rec.generatedCount || 0) + 1;
      rec.nextRunDate = advanceDate(rec.nextRunDate, rec.frequency);
      await rec.save();
      generated += 1;
    } catch {
      // Continue processing remaining due retainers
    }
  }
  return { generated };
}

module.exports = runRecurringInvoiceJob;
