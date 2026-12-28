const crypto = require('crypto');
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
      if (!rec.client) {
        console.warn('[RecurringInvoiceJob] Skipped profile without linked client:', rec._id);
        continue;
      }
      const uniqueSuffix = `${String(Date.now()).slice(-4)}${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
      const invoiceNumber = `REC-${now.getFullYear()}-${uniqueSuffix}`;
      const subtotal = Number(rec.amount) || 0;
      const tax = Math.round(((subtotal * (Number(rec.taxRate) || 0)) / 100) * 100) / 100;
      const total = Math.round((subtotal + tax) * 100) / 100;
      await Invoice.create({
        company: rec.company || null,
        invoiceNumber,
        client: rec.client,
        billedTo: { name: rec.clientName },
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
    } catch (err) {
      console.error('[RecurringInvoiceJob] Failed for profile', rec._id, err.message);
    }
  }
  return { generated };
}

module.exports = runRecurringInvoiceJob;
