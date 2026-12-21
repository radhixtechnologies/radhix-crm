const mongoose = require('mongoose');
const Client = require('../models/Client');
const Invoice = require('../models/Invoice');
const Payment = require('../models/Payment');
const Deal = require('../models/Deal');

const computeClientFinancials = async (clientId) => {
  if (!clientId || !mongoose.isValidObjectId(clientId)) {
    return {
      totalInvoiced: 0,
      totalPaid: 0,
      totalPending: 0,
      totalOverdue: 0,
      invoiceCount: 0,
      paidInvoiceCount: 0,
      pendingInvoiceCount: 0,
      totalDealValue: 0,
      wonDealValue: 0,
      invoices: [],
      payments: [],
    };
  }

  const cid = new mongoose.Types.ObjectId(clientId);
  const now = new Date();

  const [invoices, payments, deals] = await Promise.all([
    Invoice.find({ client: cid, status: { $ne: 'cancelled' } })
      .sort({ issueDate: -1, createdAt: -1 })
      .lean(),
    Payment.find({ client: cid })
      .populate('invoice', 'invoiceNumber total balanceDue status')
      .sort({ paidAt: -1, createdAt: -1 })
      .lean(),
    Deal.find({ client: cid, isDeleted: { $ne: true } })
      .select('value status stage title')
      .lean(),
  ]);

  let totalInvoiced = 0;
  let totalPaidFromInvoices = 0;
  let totalPending = 0;
  let totalOverdue = 0;
  let paidInvoiceCount = 0;
  let pendingInvoiceCount = 0;

  for (const inv of invoices) {
    const total = Number(inv.total) || 0;
    const paid = Number(inv.amountPaid) || 0;
    const balance = inv.balanceDue !== undefined ? Math.max(0, Number(inv.balanceDue) || 0) : Math.max(0, total - paid);
    totalInvoiced += total;
    totalPaidFromInvoices += paid;
    totalPending += balance;
    if (balance === 0 && total > 0) paidInvoiceCount += 1;
    else if (balance > 0) {
      pendingInvoiceCount += 1;
      if (inv.dueDate && new Date(inv.dueDate) < now) {
        totalOverdue += balance;
      }
    }
  }

  const directPaymentsTotal = payments
    .filter((p) => !p.invoice)
    .reduce((sum, p) => sum + Math.max(0, (Number(p.amount) || 0) - (Number(p.refundedAmount) || 0)), 0);

  const totalPaid = totalPaidFromInvoices + directPaymentsTotal;
  const totalDealValue = deals.reduce((sum, d) => sum + (Number(d.value) || 0), 0);
  const wonDealValue = deals
    .filter((d) => d.status === 'won' || d.stage === 'closed-won')
    .reduce((sum, d) => sum + (Number(d.value) || 0), 0);

  return {
    totalInvoiced,
    totalPaid,
    totalPending,
    totalOverdue,
    invoiceCount: invoices.length,
    paidInvoiceCount,
    pendingInvoiceCount,
    totalDealValue,
    wonDealValue,
    invoices,
    payments,
  };
};

const syncClientRevenue = async (clientId) => {
  if (!clientId || !mongoose.isValidObjectId(clientId)) return 0;
  try {
    const financials = await computeClientFinancials(clientId);
    await Client.findByIdAndUpdate(clientId, {
      totalRevenue: financials.totalPaid,
      updatedAt: new Date(),
    });
    return financials.totalPaid;
  } catch (err) {
    console.warn('[syncClientRevenue] Warning:', err.message);
    return 0;
  }
};

const getClientFinancialMap = async (clientIds = []) => {
  const validIds = clientIds.filter((id) => mongoose.isValidObjectId(id)).map((id) => new mongoose.Types.ObjectId(id));
  const map = new Map();
  if (validIds.length === 0) return map;

  const [invAgg, payAgg] = await Promise.all([
    Invoice.aggregate([
      { $match: { client: { $in: validIds }, status: { $ne: 'cancelled' } } },
      {
        $group: {
          _id: '$client',
          totalInvoiced: { $sum: { $ifNull: ['$total', 0] } },
          totalPaid: { $sum: { $ifNull: ['$amountPaid', 0] } },
          totalPending: {
            $sum: {
              $max: [
                0,
                {
                  $ifNull: [
                    '$balanceDue',
                    { $subtract: [{ $ifNull: ['$total', 0] }, { $ifNull: ['$amountPaid', 0] }] },
                  ],
                },
              ],
            },
          },
          invoiceCount: { $sum: 1 },
        },
      },
    ]),
    Payment.aggregate([
      { $match: { client: { $in: validIds }, invoice: null } },
      {
        $group: {
          _id: '$client',
          directPaid: {
            $sum: {
              $max: [0, { $subtract: [{ $ifNull: ['$amount', 0] }, { $ifNull: ['$refundedAmount', 0] }] }],
            },
          },
        },
      },
    ]),
  ]);

  const directMap = new Map(payAgg.map((r) => [String(r._id), r.directPaid || 0]));
  for (const row of invAgg) {
    const key = String(row._id);
    map.set(key, {
      totalInvoiced: row.totalInvoiced || 0,
      totalPaid: (row.totalPaid || 0) + (directMap.get(key) || 0),
      totalPending: row.totalPending || 0,
      invoiceCount: row.invoiceCount || 0,
    });
  }
  for (const [key, directPaid] of directMap.entries()) {
    if (!map.has(key)) {
      map.set(key, { totalInvoiced: 0, totalPaid: directPaid, totalPending: 0, invoiceCount: 0 });
    }
  }
  return map;
};

module.exports = { computeClientFinancials, syncClientRevenue, getClientFinancialMap };
