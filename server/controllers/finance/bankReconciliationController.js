const mongoose = require('mongoose');
const BankTransaction = require('../../models/BankTransaction');
const Invoice = require('../../models/Invoice');
const Expense = require('../../models/Expense');
const { applyTenantScope, getTenantCompanyId } = require('../../utils/tenantHelper');

const parseCsvLine = (line) => {
  const cols = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"' && line[i + 1] === '"') {
      cur += '"';
      i += 1;
    } else if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      cols.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cols.push(cur.trim());
  return cols;
};

const parseStatementCsv = (csvText = '') => {
  const lines = String(csvText).split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2) return [];
  const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
  const idx = (names) => {
    const exact = headers.findIndex((h) => names.includes(h));
    if (exact >= 0) return exact;
    return headers.findIndex((h) => names.some((n) => new RegExp(`\\b${n}\\b`, 'i').test(h)));
  };

  const dateCol = idx(['date', 'txn date', 'transaction date', 'value date']);
  const descCol = idx(['description', 'desc', 'narration', 'particulars', 'particular', 'remarks', 'remark']);
  const refCol = idx(['reference', 'ref', 'utr', 'chq', 'cheque', 'ref no']);
  const creditCol = idx(['credit', 'credits', 'deposit', 'deposits', 'cr']);
  const debitCol = idx(['debit', 'debits', 'withdrawal', 'withdrawals', 'dr']);
  const amtCol = idx(['amount', 'amt']);

  const toNum = (v) => {
    const n = Number(String(v || '').replace(/[₹,\s]/g, ''));
    return Number.isFinite(n) ? n : 0;
  };

  const rows = [];
  for (let r = 1; r < lines.length; r += 1) {
    const c = parseCsvLine(lines[r]);
    let amount = 0;
    let direction = 'credit';
    if (creditCol >= 0 || debitCol >= 0) {
      const cr = creditCol >= 0 ? toNum(c[creditCol]) : 0;
      const dr = debitCol >= 0 ? toNum(c[debitCol]) : 0;
      if (cr > 0) { amount = cr; direction = 'credit'; }
      else if (dr > 0) { amount = dr; direction = 'debit'; }
    } else if (amtCol >= 0) {
      const raw = toNum(c[amtCol]);
      amount = Math.abs(raw);
      direction = raw < 0 ? 'debit' : 'credit';
    }
    if (amount <= 0) continue;
    const rawDate = dateCol >= 0 ? new Date(c[dateCol]) : new Date();
    rows.push({
      txnDate: Number.isNaN(rawDate.getTime()) ? new Date() : rawDate,
      description: (descCol >= 0 && c[descCol]) || 'Bank Statement Entry',
      reference: (refCol >= 0 && c[refCol]) || '',
      amount,
      direction,
    });
  }
  return rows;
};

exports.parseStatementCsv = parseStatementCsv;

exports.getOverview = async (req, res) => {
  try {
    const txScope = await applyTenantScope({}, req.user, 'default');
    const [transactions, invoices, expenses] = await Promise.all([
      BankTransaction.find(txScope)
        .populate('matchedInvoice', 'invoiceNumber total balanceDue status')
        .populate('matchedExpense', 'title total status')
        .sort({ txnDate: -1, createdAt: -1 })
        .limit(200)
        .lean(),
      Invoice.find(txScope).select('invoiceNumber billedTo total balanceDue status dueDate').sort({ createdAt: -1 }).limit(100).lean(),
      Expense.find(txScope).select('title vendor total status date').sort({ createdAt: -1 }).limit(100).lean(),
    ]);

    const summary = transactions.reduce(
      (acc, t) => {
        if (t.status === 'matched') acc.matched += 1;
        else if (t.status === 'unmatched') acc.unmatched += 1;
        if (t.direction === 'credit') acc.credits += Number(t.amount || 0);
        else acc.debits += Number(t.amount || 0);
        return acc;
      },
      { total: transactions.length, matched: 0, unmatched: 0, credits: 0, debits: 0 }
    );

    res.json({ success: true, data: { summary, transactions, invoices, expenses } });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.importStatement = async (req, res) => {
  try {
    const parsedRows = Array.isArray(req.body?.rows) ? req.body.rows : parseStatementCsv(req.body?.csvText || '');
    if (!parsedRows.length) {
      return res.status(400).json({ success: false, message: 'No valid credit/debit rows found in statement CSV.' });
    }
    const companyId = await getTenantCompanyId(req.user);
    const scope = await applyTenantScope({}, req.user, 'default');
    const [invoices, expenses] = await Promise.all([
      Invoice.find({ ...scope, status: { $in: ['pending', 'partially-paid', 'overdue', 'sent'] } }).select('invoiceNumber total balanceDue').lean(),
      Expense.find(scope).select('title total').lean(),
    ]);

    const batchId = `BNK-${Date.now().toString().slice(-6)}`;
    let autoMatched = 0;
    const docs = [];

    for (const row of parsedRows.slice(0, 300)) {
      const amount = Math.abs(Number(row.amount) || 0);
      if (!amount) continue;
      const direction = row.direction === 'debit' ? 'debit' : 'credit';
      const descUpper = `${row.description || ''} ${row.reference || ''}`.toUpperCase();

      let match = { status: 'unmatched', matchedEntityType: '', matchedInvoice: null, matchedExpense: null, matchNote: '' };
      if (direction === 'credit') {
        const invByNum = invoices.find((i) => i.invoiceNumber && descUpper.includes(i.invoiceNumber.toUpperCase()));
        const invByAmt = invoices.find((i) => Math.abs((Number(i.balanceDue) || Number(i.total) || 0) - amount) < 1);
        const found = invByNum || invByAmt;
        if (found) {
          match = {
            status: 'matched',
            matchedEntityType: 'invoice',
            matchedInvoice: found._id,
            matchedExpense: null,
            matchNote: invByNum ? `Auto-matched by invoice # ${found.invoiceNumber}` : `Auto-matched by exact amount (${found.invoiceNumber})`,
          };
          autoMatched += 1;
        }
      } else {
        const expByAmt = expenses.find((e) => Math.abs((Number(e.total) || 0) - amount) < 1);
        if (expByAmt) {
          match = {
            status: 'matched',
            matchedEntityType: 'expense',
            matchedInvoice: null,
            matchedExpense: expByAmt._id,
            matchNote: `Auto-matched to expense "${expByAmt.title}"`,
          };
          autoMatched += 1;
        }
      }

      docs.push({
        company: companyId || null,
        batchId,
        txnDate: row.txnDate ? new Date(row.txnDate) : new Date(),
        description: String(row.description || 'Bank Entry').trim().slice(0, 500),
        reference: String(row.reference || '').trim(),
        amount,
        direction,
        ...match,
        createdBy: req.user._id,
      });
    }

    const inserted = await BankTransaction.insertMany(docs);
    res.status(201).json({
      success: true,
      message: `Imported ${inserted.length} transactions (${autoMatched} auto-matched!).`,
      data: { count: inserted.length, autoMatched, batchId },
    });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.updateMatch = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid transaction id.' });
    }
    const { action, invoiceId = null, expenseId = null, matchNote = '' } = req.body || {};
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const tx = await BankTransaction.findOne(scoped);
    if (!tx) return res.status(404).json({ success: false, message: 'Transaction not found.' });

    if (action === 'ignore') {
      tx.status = 'ignored';
      tx.matchedEntityType = '';
      tx.matchedInvoice = null;
      tx.matchedExpense = null;
    } else if (action === 'unmatch') {
      tx.status = 'unmatched';
      tx.matchedEntityType = '';
      tx.matchedInvoice = null;
      tx.matchedExpense = null;
    } else if (invoiceId) {
      if (!mongoose.isValidObjectId(invoiceId)) return res.status(400).json({ success: false, message: 'Invalid invoice id.' });
      const invExists = await Invoice.exists(await applyTenantScope({ _id: invoiceId }, req.user, 'default'));
      if (!invExists) return res.status(404).json({ success: false, message: 'Invoice not found in this workspace.' });
      tx.status = 'matched';
      tx.matchedEntityType = 'invoice';
      tx.matchedInvoice = invoiceId;
      tx.matchedExpense = null;
      tx.matchNote = matchNote || 'Manually matched to invoice';
    } else if (expenseId) {
      if (!mongoose.isValidObjectId(expenseId)) return res.status(400).json({ success: false, message: 'Invalid expense id.' });
      const expExists = await Expense.exists(await applyTenantScope({ _id: expenseId }, req.user, 'default'));
      if (!expExists) return res.status(404).json({ success: false, message: 'Expense not found in this workspace.' });
      tx.status = 'matched';
      tx.matchedEntityType = 'expense';
      tx.matchedExpense = expenseId;
      tx.matchedInvoice = null;
      tx.matchNote = matchNote || 'Manually matched to expense';
    } else {
      return res.status(400).json({ success: false, message: 'Specify invoice, expense, ignore, or unmatch.' });
    }
    await tx.save();
    res.json({ success: true, message: 'Reconciliation updated.', data: tx });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.deleteTransaction = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid id.' });
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const deleted = await BankTransaction.findOneAndDelete(scoped);
    if (!deleted) return res.status(404).json({ success: false, message: 'Transaction not found.' });
    res.json({ success: true, message: 'Transaction removed.' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
