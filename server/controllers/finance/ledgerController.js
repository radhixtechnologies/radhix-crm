const Invoice = require('../../models/Invoice');
const Payment = require('../../models/Payment');
const Expense = require('../../models/Expense');
const { applyTenantScope } = require('../../utils/tenantHelper');

exports.getLedger = async (req, res) => {
  try {
    const { startDate, endDate, type = 'all' } = req.query;
    const dateCond = {};
    if (startDate) dateCond.$gte = new Date(`${startDate}T00:00:00.000Z`);
    if (endDate) dateCond.$lte = new Date(`${endDate}T23:59:59.999Z`);
    const hasDate = Object.keys(dateCond).length > 0;

    const [invScope, payScope, expScope] = await Promise.all([
      applyTenantScope({ status: { $ne: 'cancelled' }, ...(hasDate ? { issueDate: dateCond } : {}) }, req.user, 'default'),
      applyTenantScope({ ...(hasDate ? { createdAt: dateCond } : {}) }, req.user, 'default'),
      applyTenantScope({ ...(hasDate ? { date: dateCond } : {}) }, req.user, 'default'),
    ]);

    const [invoices, payments, expenses] = await Promise.all([
      type === 'all' || type === 'invoice'
        ? Invoice.find(invScope).populate('client', 'name company').select('invoiceNumber issueDate total status client billedTo').limit(300).lean()
        : [],
      type === 'all' || type === 'payment'
        ? Payment.find(payScope).select('amount status method reference createdAt paymentDate notes').limit(300).lean()
        : [],
      type === 'all' || type === 'expense'
        ? Expense.find(expScope).select('title vendor category amount total date status').limit(300).lean()
        : [],
    ]);

    const entries = [];
    for (const inv of invoices) {
      entries.push({
        id: `inv-${inv._id}`,
        date: inv.issueDate || new Date(),
        type: 'invoice',
        reference: inv.invoiceNumber || 'INV',
        party: inv.client?.company || inv.client?.name || inv.billedTo?.name || 'Client',
        description: `Invoice (${inv.status || 'issued'})`,
        debit: 0,
        credit: Number(inv.total) || 0,
      });
    }
    for (const pay of payments) {
      entries.push({
        id: `pay-${pay._id}`,
        date: pay.paymentDate || pay.createdAt || new Date(),
        type: 'payment',
        reference: pay.reference || 'PAY',
        party: pay.method ? String(pay.method).toUpperCase() : 'Payment',
        description: pay.notes || `Collection (${pay.status || 'received'})`,
        debit: 0,
        credit: Number(pay.amount) || 0,
      });
    }
    for (const exp of expenses) {
      entries.push({
        id: `exp-${exp._id}`,
        date: exp.date || new Date(),
        type: 'expense',
        reference: exp.category || 'EXP',
        party: exp.vendor || 'Vendor',
        description: exp.title || 'Expense',
        debit: Number(exp.total ?? exp.amount) || 0,
        credit: 0,
      });
    }

    entries.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    let running = 0;
    const ledger = entries.map((e) => {
      running = Math.round((running + e.credit - e.debit) * 100) / 100;
      return { ...e, balance: running };
    });

    const summary = ledger.reduce(
      (acc, row) => {
        acc.totalCredit += row.credit;
        acc.totalDebit += row.debit;
        return acc;
      },
      { totalCredit: 0, totalDebit: 0, closingBalance: running, count: ledger.length }
    );

    res.json({ success: true, data: ledger.reverse(), summary });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
