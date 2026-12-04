import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FiArrowDownLeft,
  FiArrowUpRight,
  FiBriefcase,
  FiCheckCircle,
  FiCopy,
  FiDollarSign,
  FiEdit2,
  FiEye,
  FiHome,
  FiPlus,
  FiRefreshCw,
  FiSearch,
  FiTrash2,
  FiTrendingUp,
} from 'react-icons/fi';
import { dashboardService } from '../../services/dashboardService';
import api, { SERVER_ORIGIN } from '../../services/api';
import {
  EXPENSE_CATEGORY_ITEMS,
  EXPENSE_SCOPE_LABELS,
  QUICK_OFFICE_PRESETS,
  getExpenseCategoryLabel,
  inferExpenseType,
} from '../../constants/expenseCategories';
import Modal from '../common/Modal';
import Loader from '../common/Loader';
import { formatCurrency, formatDate } from '../../utils/format';
import '../../styles/dashboard/superadmin-cashflow.css';

const PAYMENT_METHODS = ['UPI', 'Bank Transfer', 'Credit Card', 'Cash', 'Cheque', 'Petty Cash'];

const todayISO = () => new Date().toISOString().split('T')[0];

const INITIAL_PAYMENT_FORM = {
  dealId: '',
  invoiceId: '',
  amount: '',
  method: 'UPI',
  paidAt: todayISO(),
  reference: '',
  notes: '',
};

const INITIAL_EXPENSE_FORM = {
  title: '',
  category: 'office-rent',
  expenseType: 'office',
  vendor: '',
  amount: '',
  taxRate: '0',
  date: todayISO(),
  paymentMethod: 'Bank Transfer',
  reference: '',
  isRecurring: false,
  recurringFrequency: 'monthly',
  status: 'approved',
  relatedDeal: '',
  description: '',
  receipt: null,
};

const getReceiptPreviewUrl = (receipt) => {
  if (!receipt?.url) return null;
  if (/^https?:\/\//i.test(receipt.url)) return receipt.url;
  return `${SERVER_ORIGIN}${receipt.url.startsWith('/') ? '' : '/'}${receipt.url}`;
};

const SuperAdminCashflowManager = ({ onChanged }) => {
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [uploadingReceipt, setUploadingReceipt] = useState(false);
  const [data, setData] = useState(null);
  const [activeSubTab, setActiveSubTab] = useState('deals'); // 'deals' | 'expenses' | 'payments'
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  // Filters
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [expenseStatusFilter, setExpenseStatusFilter] = useState('');
  const [expenseCategoryFilter, setExpenseCategoryFilter] = useState('');
  const [expenseTypeFilter, setExpenseTypeFilter] = useState('');

  // Modals
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [paymentForm, setPaymentForm] = useState(INITIAL_PAYMENT_FORM);

  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [editingExpenseId, setEditingExpenseId] = useState(null);
  const [expenseForm, setExpenseForm] = useState(INITIAL_EXPENSE_FORM);

  const [detailDeal, setDetailDeal] = useState(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 300);
    return () => clearTimeout(t);
  }, [search]);

  const loadCashflow = useCallback(async () => {
    try {
      setLoading(true);
      const params = {};
      if (debouncedSearch.trim()) params.search = debouncedSearch.trim();
      if (startDate) params.startDate = startDate;
      if (endDate) params.endDate = endDate;
      if (expenseStatusFilter) params.expenseStatus = expenseStatusFilter;
      if (expenseCategoryFilter) params.expenseCategory = expenseCategoryFilter;
      if (expenseTypeFilter) params.expenseType = expenseTypeFilter;

      const res = await dashboardService.getSuperAdminCashflow(params);
      if (res.data?.success) {
        const nextData = res.data.data;
        setData(nextData);
        if (detailDeal) {
          const refreshed = (nextData?.closedDeals || []).find((d) => String(d._id) === String(detailDeal._id));
          if (refreshed) setDetailDeal(refreshed);
        }
      }
    } catch (error) {
      setFeedback({
        type: 'error',
        text: error.response?.data?.message || 'Unable to load Super Admin cashflow ledger.',
      });
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSearch, startDate, endDate, expenseStatusFilter, expenseCategoryFilter, expenseTypeFilter]);

  useEffect(() => {
    loadCashflow();
  }, [loadCashflow]);

  const notifyRefresh = () => {
    loadCashflow();
    if (typeof onChanged === 'function') onChanged();
  };

  const summary = data?.summary || {};
  const closedDeals = data?.closedDeals || [];
  const dealOptions = useMemo(() => data?.allClosedDealOptions || [], [data]);
  const expenses = data?.expenses || [];
  const payments = data?.payments || [];
  const categoryBreakdown = data?.categoryBreakdown || [];

  const selectedDealOption = useMemo(
    () => dealOptions.find((d) => String(d._id) === String(paymentForm.dealId)) || null,
    [dealOptions, paymentForm.dealId]
  );

  const openPaymentModal = (deal = null) => {
    const firstDeal = deal || dealOptions[0] || null;
    const defaultPending = firstDeal && firstDeal.pendingAmount > 0 ? String(firstDeal.pendingAmount) : '';
    setPaymentForm({
      ...INITIAL_PAYMENT_FORM,
      dealId: firstDeal?._id || '',
      amount: defaultPending,
      paidAt: todayISO(),
    });
    setPaymentModalOpen(true);
  };

  const openAddExpenseModal = (deal = null, preset = null) => {
    setEditingExpenseId(null);
    const category = preset?.value || (deal ? 'vendor-payout' : 'office-rent');
    const expenseType = deal ? 'deal' : (preset?.expenseType || inferExpenseType(category, deal?._id));
    setExpenseForm({
      ...INITIAL_EXPENSE_FORM,
      title: preset?.presetTitle || '',
      category,
      expenseType,
      isRecurring: Boolean(preset?.defaultRecurring),
      recurringFrequency: preset?.defaultRecurring ? 'monthly' : 'none',
      relatedDeal: deal?._id || '',
      date: todayISO(),
    });
    setExpenseModalOpen(true);
  };

  const openEditExpenseModal = (exp) => {
    setEditingExpenseId(exp._id);
    const relDeal = exp.relatedDeal?._id || exp.relatedDeal || '';
    const category = exp.category || 'office';
    setExpenseForm({
      title: exp.title || '',
      category,
      expenseType: exp.expenseType || inferExpenseType(category, relDeal),
      vendor: exp.vendor || '',
      amount: String(exp.amount ?? ''),
      taxRate: String(exp.taxRate ?? 0),
      date: exp.date ? new Date(exp.date).toISOString().split('T')[0] : todayISO(),
      paymentMethod: exp.paymentMethod || 'Bank Transfer',
      reference: exp.reference || '',
      isRecurring: Boolean(exp.isRecurring),
      recurringFrequency: exp.recurringFrequency && exp.recurringFrequency !== 'none' ? exp.recurringFrequency : 'monthly',
      status: String(exp.status || 'approved').toLowerCase(),
      relatedDeal: relDeal,
      description: exp.description || '',
      receipt: exp.receipt || null,
    });
    setExpenseModalOpen(true);
  };

  const handleSavePayment = async (e) => {
    e.preventDefault();
    if (!paymentForm.dealId) {
      setFeedback({ type: 'error', text: 'Please select a closed/fixed deal first.' });
      return;
    }
    const amt = Number(paymentForm.amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setFeedback({ type: 'error', text: 'Please enter a valid payment amount greater than zero.' });
      return;
    }

    try {
      setSubmitting(true);
      await dashboardService.recordDealPayment({
        dealId: paymentForm.dealId,
        invoiceId: paymentForm.invoiceId || undefined,
        amount: amt,
        method: paymentForm.method,
        paidAt: paymentForm.paidAt,
        reference: paymentForm.reference,
        notes: paymentForm.notes,
      });
      setPaymentModalOpen(false);
      setFeedback({ type: 'success', text: 'Deal payment recorded cleanly.' });
      notifyRefresh();
    } catch (error) {
      setFeedback({
        type: 'error',
        text: error.response?.data?.message || 'Failed to record deal payment.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeletePayment = async (paymentId) => {
    if (!window.confirm('Delete this recorded payment entry? Linked invoice balance will be updated automatically.')) return;
    try {
      await dashboardService.deleteDealPayment(paymentId);
      setFeedback({ type: 'success', text: 'Payment entry removed.' });
      notifyRefresh();
    } catch (error) {
      setFeedback({
        type: 'error',
        text: error.response?.data?.message || 'Failed to delete payment.',
      });
    }
  };

  const handleUploadReceipt = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setUploadingReceipt(true);
      const fd = new FormData();
      fd.append('receipt', file);
      const res = await api.post('/finance/expenses/upload-receipt', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      if (res.data?.success) {
        setExpenseForm((prev) => ({
          ...prev,
          receipt: { name: res.data.data.name, url: res.data.data.url },
        }));
      }
    } catch (error) {
      setFeedback({
        type: 'error',
        text: error.response?.data?.message || 'Failed to upload receipt file.',
      });
    } finally {
      setUploadingReceipt(false);
    }
  };

  const handleSaveExpense = async (e) => {
    e.preventDefault();
    const amt = Number(expenseForm.amount);
    if (!expenseForm.title.trim() || !expenseForm.vendor.trim() || !Number.isFinite(amt) || amt <= 0) {
      setFeedback({ type: 'error', text: 'Title, vendor/payee, and amount (> 0) are required.' });
      return;
    }

    const payload = {
      title: expenseForm.title.trim(),
      category: expenseForm.category,
      expenseType: expenseForm.relatedDeal ? 'deal' : expenseForm.expenseType,
      vendor: expenseForm.vendor.trim(),
      amount: amt,
      taxRate: Number(expenseForm.taxRate) || 0,
      date: expenseForm.date,
      paymentMethod: expenseForm.paymentMethod,
      reference: expenseForm.reference.trim(),
      isRecurring: Boolean(expenseForm.isRecurring),
      recurringFrequency: expenseForm.isRecurring ? (expenseForm.recurringFrequency || 'monthly') : 'none',
      status: expenseForm.status,
      relatedDeal: expenseForm.relatedDeal || null,
      description: expenseForm.description.trim(),
      receipt: expenseForm.receipt || undefined,
    };

    try {
      setSubmitting(true);
      if (editingExpenseId) {
        await dashboardService.updateCashflowExpense(editingExpenseId, payload);
        setFeedback({ type: 'success', text: 'Expense updated successfully.' });
      } else {
        await dashboardService.createCashflowExpense(payload);
        setFeedback({ type: 'success', text: 'Expense added successfully.' });
      }
      setExpenseModalOpen(false);
      notifyRefresh();
    } catch (error) {
      setFeedback({
        type: 'error',
        text: error.response?.data?.message || 'Failed to save expense.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleRepeatExpense = async (exp) => {
    try {
      await dashboardService.repeatCashflowExpense(exp._id, { date: todayISO(), status: 'approved' });
      setFeedback({ type: 'success', text: `Logged "${exp.title}" for ${todayISO()}.` });
      notifyRefresh();
    } catch (error) {
      setFeedback({
        type: 'error',
        text: error.response?.data?.message || 'Failed to repeat expense.',
      });
    }
  };

  const handleQuickExpenseStatus = async (expenseId, status) => {
    try {
      await dashboardService.updateCashflowExpenseStatus(expenseId, status);
      setFeedback({ type: 'success', text: `Expense marked as ${status}.` });
      notifyRefresh();
    } catch (error) {
      setFeedback({
        type: 'error',
        text: error.response?.data?.message || 'Failed to update expense status.',
      });
    }
  };

  const handleDeleteExpense = async (expenseId) => {
    if (!window.confirm('Delete this expense entry permanently?')) return;
    try {
      await dashboardService.deleteCashflowExpense(expenseId);
      setFeedback({ type: 'success', text: 'Expense deleted.' });
      notifyRefresh();
    } catch (error) {
      setFeedback({
        type: 'error',
        text: error.response?.data?.message || 'Failed to delete expense.',
      });
    }
  };

  const liveExpenseTotal = useMemo(() => {
    const base = Number(expenseForm.amount) || 0;
    const taxRate = Number(expenseForm.taxRate) || 0;
    return base + (base * taxRate) / 100;
  }, [expenseForm.amount, expenseForm.taxRate]);

  if (loading && !data) return <Loader />;

  const hasFilters = Boolean(
    search || startDate || endDate || expenseStatusFilter || expenseCategoryFilter || expenseTypeFilter
  );

  return (
    <div className="sa-cashflow-wrap">
      {feedback.text && (
        <div className={`sa-banner ${feedback.type === 'error' ? 'error' : 'success'}`}>
          <span>{feedback.text}</span>
          <button
            type="button"
            className="sa-btn-xs"
            onClick={() => setFeedback({ type: '', text: '' })}
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="sa-cashflow-header">
        <div>
          <h2 className="sa-cashflow-title">Super Admin Office Expenses &amp; Deal Cashflow</h2>
          <p className="sa-cashflow-subtitle">
            Manage sabhi office expenses (rent, bijli, salary, pantry, WiFi, marketing) + fixed deals ka payment received &amp; net profit.
          </p>
        </div>
        <div className="sa-cashflow-actions">
          <button type="button" className="btn-outline-sm" onClick={loadCashflow}>
            <FiRefreshCw /> Refresh
          </button>
          <button
            type="button"
            className="btn-outline-sm"
            onClick={() => openAddExpenseModal(null)}
            style={{ borderColor: '#6366f1', color: '#4338ca' }}
          >
            <FiPlus /> Add Office / Deal Expense
          </button>
          <button
            type="button"
            className="btn-primary-sm"
            onClick={() => openPaymentModal(null)}
            disabled={dealOptions.length === 0}
          >
            <FiDollarSign /> Record Deal Payment
          </button>
        </div>
      </div>

      {/* Top Cashflow KPIs */}
      <div className="sa-kpi-grid">
        <div className="sa-kpi-card">
          <div className="sa-kpi-label">
            <span>Fixed Deals ({summary.totalFixedDeals || 0})</span>
            <FiBriefcase color="#6366f1" />
          </div>
          <div className="sa-kpi-val">{formatCurrency(summary.totalDealValue || 0)}</div>
          <div className="sa-kpi-meta">
            Pending Due: {formatCurrency(summary.totalPendingFromDeals || 0)}
          </div>
        </div>

        <div className="sa-kpi-card">
          <div className="sa-kpi-label">
            <span>Payment Received (Aaya)</span>
            <FiArrowDownLeft color="#059669" />
          </div>
          <div className="sa-kpi-val inflow">{formatCurrency(summary.totalReceived || 0)}</div>
          <div className="sa-kpi-meta">
            Deals: {formatCurrency(summary.totalDealPaymentReceived || 0)} &bull; Invoices:{' '}
            {formatCurrency(summary.otherPaymentReceived || 0)}
          </div>
        </div>

        <div className="sa-kpi-card">
          <div className="sa-kpi-label">
            <span>Total Expenses (Kharch)</span>
            <FiArrowUpRight color="#dc2626" />
          </div>
          <div className="sa-kpi-val outflow">{formatCurrency(summary.totalSpent || 0)}</div>
          <div className="sa-kpi-meta">
            Office: {formatCurrency(summary.officeOverheadTotal || 0)} &bull; Deals:{' '}
            {formatCurrency(summary.dealExpensesTotal || 0)} &bull; Ops:{' '}
            {formatCurrency(summary.operationalExpensesTotal || 0)}
          </div>
        </div>

        <div className="sa-kpi-card">
          <div className="sa-kpi-label">
            <span>Net Profit / Cash Balance</span>
            <FiTrendingUp color={(summary.netBalance || 0) >= 0 ? '#2563eb' : '#dc2626'} />
          </div>
          <div className={`sa-kpi-val ${(summary.netBalance || 0) >= 0 ? 'positive' : 'negative'}`}>
            {formatCurrency(summary.netBalance || 0)}
          </div>
          <div className="sa-kpi-meta">
            HR Payroll Paid: {formatCurrency(summary.payrollPaidTotal || 0)} &bull; After Payroll:{' '}
            {formatCurrency(summary.netAfterPayroll ?? summary.netBalance ?? 0)}
          </div>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="sa-toolbar">
        <div className="sa-filter-group">
          <div className="sa-search-box">
            <FiSearch className="sa-search-icon" />
            <input
              type="text"
              placeholder="Search office bill, rent, vendor, deal, UTR..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <input
            type="date"
            className="sa-input-sm"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            title="From Date"
          />
          <input
            type="date"
            className="sa-input-sm"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            title="To Date"
          />
          {activeSubTab === 'expenses' && (
            <>
              <select
                className="sa-input-sm"
                value={expenseTypeFilter}
                onChange={(e) => setExpenseTypeFilter(e.target.value)}
              >
                <option value="">All Scopes (Office + Deal + Ops)</option>
                <option value="office">Office Costs Only</option>
                <option value="deal">Deal-Linked Costs</option>
                <option value="operational">Business Operations</option>
              </select>
              <select
                className="sa-input-sm"
                value={expenseStatusFilter}
                onChange={(e) => setExpenseStatusFilter(e.target.value)}
              >
                <option value="">All Statuses</option>
                <option value="pending">Pending ({formatCurrency(summary.pendingExpensesTotal || 0)})</option>
                <option value="approved">Approved</option>
                <option value="paid">Paid</option>
                <option value="rejected">Rejected</option>
              </select>
              <select
                className="sa-input-sm"
                value={expenseCategoryFilter}
                onChange={(e) => setExpenseCategoryFilter(e.target.value)}
              >
                <option value="">All Categories</option>
                {EXPENSE_CATEGORY_ITEMS.map((item) => (
                  <option key={item.value} value={item.value}>{item.label}</option>
                ))}
              </select>
            </>
          )}
        </div>
        {hasFilters && (
          <button
            type="button"
            className="sa-btn-xs"
            onClick={() => {
              setSearch('');
              setStartDate('');
              setEndDate('');
              setExpenseStatusFilter('');
              setExpenseCategoryFilter('');
              setExpenseTypeFilter('');
            }}
          >
            Reset Filters
          </button>
        )}
      </div>

      {/* Navigation Tabs */}
      <div className="sa-subtabs">
        <button
          type="button"
          className={`sa-subtab-btn ${activeSubTab === 'deals' ? 'active' : ''}`}
          onClick={() => setActiveSubTab('deals')}
        >
          <FiBriefcase /> Fixed Deals &amp; Collections ({closedDeals.length})
        </button>
        <button
          type="button"
          className={`sa-subtab-btn ${activeSubTab === 'expenses' ? 'active' : ''}`}
          onClick={() => setActiveSubTab('expenses')}
        >
          <FiHome /> All Office &amp; Business Expenses ({expenses.length})
        </button>
        <button
          type="button"
          className={`sa-subtab-btn ${activeSubTab === 'payments' ? 'active' : ''}`}
          onClick={() => setActiveSubTab('payments')}
        >
          <FiDollarSign /> Payments Received Ledger ({payments.length})
        </button>
      </div>

      {/* Tab 1: Fixed Deals */}
      {activeSubTab === 'deals' && (
        <div className="sa-card">
          <div className="sa-table-wrap">
            {closedDeals.length === 0 ? (
              <div className="sa-empty">No closed/won deals found. Mark a deal as Closed Won to manage payments &amp; expenses here.</div>
            ) : (
              <table className="sa-table">
                <thead>
                  <tr>
                    <th>Fixed Deal &amp; Client</th>
                    <th>Deal Value</th>
                    <th>Received (Aaya)</th>
                    <th>Pending Due</th>
                    <th>Deal Spend (Kharch)</th>
                    <th>Net Balance</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {closedDeals.map((deal) => {
                    const pct = deal.dealValue > 0 ? Math.min(100, Math.round((deal.receivedAmount / deal.dealValue) * 100)) : 0;
                    return (
                      <tr key={deal._id}>
                        <td>
                          <div style={{ fontWeight: 700 }}>{deal.title}</div>
                          <div style={{ fontSize: 12, color: '#64748b' }}>
                            {deal.companyName || deal.contactName || 'Direct Client'} &bull;{' '}
                            {deal.wonDate ? formatDate(deal.wonDate) : 'Closed'}
                          </div>
                        </td>
                        <td style={{ fontWeight: 600 }}>{formatCurrency(deal.dealValue)}</td>
                        <td>
                          <div style={{ fontWeight: 700, color: '#059669' }}>
                            {formatCurrency(deal.receivedAmount)}
                          </div>
                          <div className="sa-progress" title={`${pct}% received`}>
                            <div className="sa-progress-fill" style={{ width: `${pct}%` }} />
                          </div>
                        </td>
                        <td style={{ color: deal.pendingAmount > 0 ? '#b45309' : '#64748b', fontWeight: 600 }}>
                          {formatCurrency(deal.pendingAmount)}
                        </td>
                        <td style={{ color: '#dc2626', fontWeight: 600 }}>
                          {formatCurrency(deal.expenseAmount)}
                        </td>
                        <td style={{ fontWeight: 700, color: deal.netProfit >= 0 ? '#2563eb' : '#dc2626' }}>
                          {formatCurrency(deal.netProfit)}
                        </td>
                        <td>
                          <span className={`sa-pill ${deal.paymentStatus}`}>
                            {deal.paymentStatus}
                          </span>
                        </td>
                        <td>
                          <div className="sa-row-actions">
                            <button
                              type="button"
                              className="sa-btn-xs primary"
                              onClick={() => openPaymentModal(deal)}
                            >
                              <FiPlus /> Payment
                            </button>
                            <button
                              type="button"
                              className="sa-btn-xs indigo"
                              onClick={() => openAddExpenseModal(deal)}
                            >
                              <FiPlus /> Expense
                            </button>
                            <button
                              type="button"
                              className="sa-btn-xs"
                              onClick={() => setDetailDeal(deal)}
                            >
                              <FiEye /> Ledger
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* Tab 2: Office & Business Expenses */}
      {activeSubTab === 'expenses' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Quick Office Expense Presets & Category Breakdown */}
          <div className="sa-office-bar">
            <div style={{ fontSize: 12, fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>
              Quick Add Office / Daily Expense (1-Click)
            </div>
            <div className="sa-office-presets">
              {QUICK_OFFICE_PRESETS.map((preset) => (
                <button
                  key={preset.value}
                  type="button"
                  className="sa-preset-btn"
                  onClick={() => openAddExpenseModal(null, preset)}
                >
                  <FiPlus /> {preset.label}
                </button>
              ))}
            </div>

            {categoryBreakdown.length > 0 && (
              <>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#475569', textTransform: 'uppercase', marginTop: 4 }}>
                  Category Spend Breakdown (Click to filter)
                </div>
                <div className="sa-cat-chips">
                  {categoryBreakdown.map((item) => {
                    const isActive = expenseCategoryFilter === item.category;
                    return (
                      <button
                        key={item.category}
                        type="button"
                        className={`sa-cat-chip ${isActive ? 'active' : ''}`}
                        onClick={() => setExpenseCategoryFilter(isActive ? '' : item.category)}
                      >
                        <span>{getExpenseCategoryLabel(item.category)} ({item.count})</span>
                        <strong>{formatCurrency(item.total)}</strong>
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>

          <div className="sa-card">
            <div className="sa-table-wrap">
              {expenses.length === 0 ? (
                <div className="sa-empty">No expenses match your filters. Use the Quick Add buttons above or &ldquo;+ Add Office / Deal Expense&rdquo;.</div>
              ) : (
                <table className="sa-table">
                  <thead>
                    <tr>
                      <th>Expense Title &amp; Bill Ref</th>
                      <th>Category</th>
                      <th>Scope / Linked Deal</th>
                      <th>Vendor / Payee</th>
                      <th>Date &amp; Method</th>
                      <th>Total Amount</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {expenses.map((exp) => {
                      const st = String(exp.status || 'pending').toLowerCase();
                      const scope = exp.expenseType || (exp.relatedDeal ? 'deal' : 'office');
                      const totalAmt = Number(exp.total) > 0 ? exp.total : (Number(exp.amount) || 0) + (Number(exp.tax) || 0);
                      const receiptHref = getReceiptPreviewUrl(exp.receipt);
                      return (
                        <tr key={exp._id}>
                          <td>
                            <div style={{ fontWeight: 600 }}>
                              {exp.title}
                              {exp.isRecurring && (
                                <span className="sa-pill recurring" style={{ marginLeft: 6 }}>
                                  {exp.recurringFrequency || 'monthly'}
                                </span>
                              )}
                              {exp.recurringSource && (
                                <span className="sa-pill recurring" style={{ marginLeft: 6 }}>Auto-generated</span>
                              )}
                            </div>
                            {exp.isRecurring && exp.nextRecurringDate && (
                              <div style={{ fontSize: 11, color: '#64748b' }}>
                                Next due: {formatDate(exp.nextRecurringDate)}
                              </div>
                            )}
                            {(exp.reference || exp.description) && (
                              <div style={{ fontSize: 11, color: '#64748b' }}>
                                {exp.reference ? `Ref: ${exp.reference}` : ''}{exp.reference && exp.description ? ' • ' : ''}
                                {exp.description ? exp.description.slice(0, 60) : ''}
                              </div>
                            )}
                          </td>
                          <td>{getExpenseCategoryLabel(exp.category)}</td>
                          <td>
                            {exp.relatedDeal?.title ? (
                              <span className="sa-pill deal">{exp.relatedDeal.title}</span>
                            ) : (
                              <span className={`sa-pill ${scope}`}>{EXPENSE_SCOPE_LABELS[scope] || 'Office Cost'}</span>
                            )}
                          </td>
                          <td>{exp.vendor}</td>
                          <td>
                            <div>{exp.date ? formatDate(exp.date) : '-'}</div>
                            <div style={{ fontSize: 11, color: '#64748b' }}>{exp.paymentMethod || 'Bank Transfer'}</div>
                          </td>
                          <td style={{ fontWeight: 700, color: '#dc2626' }}>{formatCurrency(totalAmt)}</td>
                          <td>
                            <span className={`sa-pill ${st}`}>{st}</span>
                          </td>
                          <td>
                            <div className="sa-row-actions">
                              {st === 'pending' && (
                                <button
                                  type="button"
                                  className="sa-btn-xs primary"
                                  onClick={() => handleQuickExpenseStatus(exp._id, 'approved')}
                                >
                                  <FiCheckCircle /> Approve
                                </button>
                              )}
                              {(st === 'pending' || st === 'approved') && (
                                <button
                                  type="button"
                                  className="sa-btn-xs indigo"
                                  onClick={() => handleQuickExpenseStatus(exp._id, 'paid')}
                                >
                                  Mark Paid
                                </button>
                              )}
                              <button
                                type="button"
                                className="sa-btn-xs"
                                onClick={() => handleRepeatExpense(exp)}
                                title="Log this recurring/office expense again for today"
                              >
                                <FiCopy /> Repeat
                              </button>
                              {receiptHref && (
                                <a
                                  href={receiptHref}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="sa-btn-xs"
                                >
                                  Receipt
                                </a>
                              )}
                              <button
                                type="button"
                                className="sa-btn-xs"
                                onClick={() => openEditExpenseModal(exp)}
                              >
                                <FiEdit2 /> Edit
                              </button>
                              <button
                                type="button"
                                className="sa-btn-xs danger"
                                onClick={() => handleDeleteExpense(exp._id)}
                              >
                                <FiTrash2 />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Payments Ledger */}
      {activeSubTab === 'payments' && (
        <div className="sa-card">
          <div className="sa-table-wrap">
            {payments.length === 0 ? (
              <div className="sa-empty">No received payments recorded yet.</div>
            ) : (
              <table className="sa-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Deal / Invoice</th>
                    <th>Client</th>
                    <th>Method</th>
                    <th>Reference / UTR</th>
                    <th>Net Received</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((p) => {
                    const net = p.status === 'refunded'
                      ? 0
                      : Math.max(0, (Number(p.amount) || 0) - (Number(p.refundedAmount) || 0));
                    const clientName = p.client?.company || p.client?.name || p.invoice?.client?.company || p.invoice?.client?.name || p.relatedDeal?.company || p.relatedDeal?.contactName || '-';
                    return (
                      <tr key={p._id}>
                        <td>{p.paidAt ? formatDate(p.paidAt) : formatDate(p.createdAt)}</td>
                        <td>
                          {p.relatedDeal?.title && <div style={{ fontWeight: 600 }}>{p.relatedDeal.title}</div>}
                          {p.invoice?.invoiceNumber && (
                            <div style={{ fontSize: 12, color: '#64748b' }}>Invoice #{p.invoice.invoiceNumber}</div>
                          )}
                          {!p.relatedDeal && !p.invoice && '-'}
                        </td>
                        <td>{clientName}</td>
                        <td>{p.method || 'Bank Transfer'}</td>
                        <td>{p.reference || '-'}</td>
                        <td style={{ fontWeight: 700, color: '#059669' }}>{formatCurrency(net)}</td>
                        <td>
                          <span className={`sa-pill ${p.status === 'refunded' ? 'rejected' : 'paid'}`}>
                            {p.status || 'completed'}
                          </span>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="sa-btn-xs danger"
                            onClick={() => handleDeletePayment(p._id)}
                            title="Delete payment"
                          >
                            <FiTrash2 />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* Modal 1: Record Deal Payment */}
      <Modal
        isOpen={paymentModalOpen}
        onClose={() => setPaymentModalOpen(false)}
        title="Record Payment Received on Fixed Deal"
        size="md"
      >
        <form onSubmit={handleSavePayment}>
          <div className="sa-form-grid">
            <div className="sa-form-field">
              <label>Closed / Fixed Deal *</label>
              <select
                required
                value={paymentForm.dealId}
                onChange={(e) => {
                  const chosen = dealOptions.find((d) => String(d._id) === String(e.target.value));
                  setPaymentForm((prev) => ({
                    ...prev,
                    dealId: e.target.value,
                    invoiceId: '',
                    amount: chosen && chosen.pendingAmount > 0 ? String(chosen.pendingAmount) : prev.amount,
                  }));
                }}
              >
                <option value="">Select Closed Deal</option>
                {dealOptions.map((d) => (
                  <option key={d._id} value={d._id}>
                    {d.title} ({formatCurrency(d.dealValue)} &bull; Due: {formatCurrency(d.pendingAmount)})
                  </option>
                ))}
              </select>
            </div>

            {selectedDealOption?.linkedInvoices?.length > 0 && (
              <div className="sa-form-field">
                <label>Link to Invoice (Optional)</label>
                <select
                  value={paymentForm.invoiceId}
                  onChange={(e) => {
                    const inv = selectedDealOption.linkedInvoices.find((i) => String(i._id) === String(e.target.value));
                    setPaymentForm((prev) => ({
                      ...prev,
                      invoiceId: e.target.value,
                      amount: inv && inv.balanceDue > 0 ? String(inv.balanceDue) : prev.amount,
                    }));
                  }}
                >
                  <option value="">Direct Deal Payment (No Invoice)</option>
                  {selectedDealOption.linkedInvoices.map((inv) => (
                    <option key={inv._id} value={inv._id}>
                      {inv.invoiceNumber} (Due: {formatCurrency(inv.balanceDue)})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="sa-form-field">
              <label>Amount Received *</label>
              <input
                type="number"
                min="1"
                step="0.01"
                required
                value={paymentForm.amount}
                onChange={(e) => setPaymentForm((prev) => ({ ...prev, amount: e.target.value }))}
                placeholder="Enter amount received"
              />
            </div>

            <div className="sa-form-field">
              <label>Payment Method</label>
              <select
                value={paymentForm.method}
                onChange={(e) => setPaymentForm((prev) => ({ ...prev, method: e.target.value }))}
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </div>

            <div className="sa-form-field">
              <label>Payment Date</label>
              <input
                type="date"
                value={paymentForm.paidAt}
                onChange={(e) => setPaymentForm((prev) => ({ ...prev, paidAt: e.target.value }))}
              />
            </div>

            <div className="sa-form-field">
              <label>Transaction / UTR Reference</label>
              <input
                type="text"
                value={paymentForm.reference}
                onChange={(e) => setPaymentForm((prev) => ({ ...prev, reference: e.target.value }))}
                placeholder="UTR / Cheque No / Ref ID"
              />
            </div>
          </div>

          <div className="sa-form-field" style={{ marginTop: 14 }}>
            <label>Notes</label>
            <textarea
              rows={2}
              value={paymentForm.notes}
              onChange={(e) => setPaymentForm((prev) => ({ ...prev, notes: e.target.value }))}
              placeholder="Advance, milestone installment, final settlement..."
            />
          </div>

          <div className="sa-modal-footer">
            <button type="button" className="btn-outline-sm" onClick={() => setPaymentModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn-primary-sm" disabled={submitting}>
              {submitting ? 'Saving...' : 'Save Payment Received'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal 2: Add / Edit Office or Business Expense */}
      <Modal
        isOpen={expenseModalOpen}
        onClose={() => setExpenseModalOpen(false)}
        title={editingExpenseId ? 'Edit Expense' : 'Add Office / Business / Deal Expense'}
        size="lg"
      >
        <form onSubmit={handleSaveExpense}>
          <div className="sa-form-grid">
            <div className="sa-form-field">
              <label>Expense Category *</label>
              <select
                value={expenseForm.category}
                onChange={(e) => {
                  const nextCat = e.target.value;
                  const meta = EXPENSE_CATEGORY_ITEMS.find((c) => c.value === nextCat);
                  setExpenseForm((prev) => ({
                    ...prev,
                    category: nextCat,
                    expenseType: prev.relatedDeal ? 'deal' : (meta?.expenseType || prev.expenseType),
                    title: prev.title || (!editingExpenseId ? (meta?.presetTitle || '') : ''),
                    isRecurring: editingExpenseId ? prev.isRecurring : Boolean(meta?.defaultRecurring),
                  }));
                }}
              >
                {EXPENSE_CATEGORY_ITEMS.map((c) => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
              </select>
            </div>

            <div className="sa-form-field">
              <label>Expense Title *</label>
              <input
                type="text"
                required
                value={expenseForm.title}
                onChange={(e) => setExpenseForm((prev) => ({ ...prev, title: e.target.value }))}
                placeholder="e.g. Office Rent Nov, Bijli Bill, Tea & Pantry, Vendor Payout"
              />
            </div>

            <div className="sa-form-field">
              <label>Paid To / Vendor / Staff *</label>
              <input
                type="text"
                required
                value={expenseForm.vendor}
                onChange={(e) => setExpenseForm((prev) => ({ ...prev, vendor: e.target.value }))}
                placeholder="Landlord / DISCOM / Employee / Vendor"
              />
            </div>

            <div className="sa-form-field">
              <label>Expense Scope</label>
              <select
                value={expenseForm.relatedDeal ? 'deal' : expenseForm.expenseType}
                disabled={Boolean(expenseForm.relatedDeal)}
                onChange={(e) => setExpenseForm((prev) => ({ ...prev, expenseType: e.target.value }))}
              >
                <option value="office">Office Cost / Overhead</option>
                <option value="operational">Business Operations / Marketing / IT</option>
                <option value="deal">Deal Expense</option>
              </select>
            </div>

            <div className="sa-form-field">
              <label>Link to Closed Deal (Optional)</label>
              <select
                value={expenseForm.relatedDeal}
                onChange={(e) => {
                  const dealVal = e.target.value;
                  setExpenseForm((prev) => ({
                    ...prev,
                    relatedDeal: dealVal,
                    expenseType: dealVal ? 'deal' : inferExpenseType(prev.category, null),
                  }));
                }}
              >
                <option value="">General Office / Business Expense</option>
                {dealOptions.map((d) => (
                  <option key={d._id} value={d._id}>
                    {d.title} ({d.companyName || 'Deal'})
                  </option>
                ))}
              </select>
            </div>

            <div className="sa-form-field">
              <label>Base Amount *</label>
              <input
                type="number"
                min="1"
                step="0.01"
                required
                value={expenseForm.amount}
                onChange={(e) => setExpenseForm((prev) => ({ ...prev, amount: e.target.value }))}
              />
            </div>

            <div className="sa-form-field">
              <label>GST / Tax Rate (%)</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={expenseForm.taxRate}
                onChange={(e) => setExpenseForm((prev) => ({ ...prev, taxRate: e.target.value }))}
              />
            </div>

            <div className="sa-form-field">
              <label>Expense Date</label>
              <input
                type="date"
                value={expenseForm.date}
                onChange={(e) => setExpenseForm((prev) => ({ ...prev, date: e.target.value }))}
              />
            </div>

            <div className="sa-form-field">
              <label>Payment Method</label>
              <select
                value={expenseForm.paymentMethod}
                onChange={(e) => setExpenseForm((prev) => ({ ...prev, paymentMethod: e.target.value }))}
              >
                {['Bank Transfer', 'UPI', 'Cash', 'Petty Cash', 'Credit Card', 'Cheque'].map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </div>

            <div className="sa-form-field">
              <label>Bill / Invoice / UTR No.</label>
              <input
                type="text"
                value={expenseForm.reference}
                onChange={(e) => setExpenseForm((prev) => ({ ...prev, reference: e.target.value }))}
                placeholder="Bill # or UTR number"
              />
            </div>

            <div className="sa-form-field">
              <label>Status</label>
              <select
                value={expenseForm.status}
                onChange={(e) => setExpenseForm((prev) => ({ ...prev, status: e.target.value }))}
              >
                <option value="approved">Approved</option>
                <option value="paid">Paid</option>
                <option value="pending">Pending</option>
                <option value="rejected">Rejected</option>
              </select>
            </div>

            <div className="sa-form-field">
              <label>Recurring Cycle (Monthly Rent / Bills)</label>
              <select
                value={expenseForm.isRecurring ? (expenseForm.recurringFrequency || 'monthly') : 'none'}
                onChange={(e) => {
                  const val = e.target.value;
                  setExpenseForm((prev) => ({
                    ...prev,
                    isRecurring: val !== 'none',
                    recurringFrequency: val,
                  }));
                }}
              >
                <option value="none">One-Time Expense</option>
                <option value="monthly">Monthly Recurring</option>
                <option value="quarterly">Quarterly Recurring</option>
                <option value="yearly">Yearly Recurring</option>
              </select>
            </div>

            <div className="sa-form-field">
              <label>Upload Bill / Receipt (Optional)</label>
              <input type="file" onChange={handleUploadReceipt} disabled={uploadingReceipt} />
              {expenseForm.receipt?.name && (
                <span style={{ fontSize: 11, color: '#059669' }}>
                  Uploaded: {expenseForm.receipt.name}
                </span>
              )}
            </div>
          </div>

          <div className="sa-form-field" style={{ marginTop: 14 }}>
            <label>Description / Notes</label>
            <textarea
              rows={2}
              value={expenseForm.description}
              onChange={(e) => setExpenseForm((prev) => ({ ...prev, description: e.target.value }))}
              placeholder="Any details about this office or business expense..."
            />
          </div>

          <div style={{ marginTop: 12, fontSize: 13, fontWeight: 700, color: '#0f172a' }}>
            Total Expense (with Tax): {formatCurrency(liveExpenseTotal)}
          </div>

          <div className="sa-modal-footer">
            <button type="button" className="btn-outline-sm" onClick={() => setExpenseModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn-primary-sm" disabled={submitting || uploadingReceipt}>
              {submitting ? 'Saving...' : editingExpenseId ? 'Update Expense' : 'Create Expense'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal 3: Deal Breakdown Ledger */}
      <Modal
        isOpen={Boolean(detailDeal)}
        onClose={() => setDetailDeal(null)}
        title={detailDeal ? `Deal Ledger: ${detailDeal.title}` : 'Deal Ledger'}
        size="lg"
      >
        {detailDeal && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="sa-kpi-grid">
              <div className="sa-kpi-card">
                <div className="sa-kpi-label">Deal Value</div>
                <div className="sa-kpi-val">{formatCurrency(detailDeal.dealValue)}</div>
              </div>
              <div className="sa-kpi-card">
                <div className="sa-kpi-label">Received (Aaya)</div>
                <div className="sa-kpi-val inflow">{formatCurrency(detailDeal.receivedAmount)}</div>
              </div>
              <div className="sa-kpi-card">
                <div className="sa-kpi-label">Spent (Kharch)</div>
                <div className="sa-kpi-val outflow">{formatCurrency(detailDeal.expenseAmount)}</div>
              </div>
              <div className="sa-kpi-card">
                <div className="sa-kpi-label">Net Deal Profit</div>
                <div className={`sa-kpi-val ${detailDeal.netProfit >= 0 ? 'positive' : 'negative'}`}>
                  {formatCurrency(detailDeal.netProfit)}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 10 }}>
              <button
                type="button"
                className="btn-primary-sm"
                onClick={() => openPaymentModal(detailDeal)}
              >
                <FiPlus /> Receive Payment
              </button>
              <button
                type="button"
                className="btn-outline-sm"
                onClick={() => openAddExpenseModal(detailDeal)}
              >
                <FiPlus /> Log Expense on Deal
              </button>
            </div>

            <div>
              <h4 style={{ margin: '0 0 8px', fontSize: 14 }}>Payments Received ({detailDeal.payments?.length || 0})</h4>
              {(!detailDeal.payments || detailDeal.payments.length === 0) ? (
                <div style={{ fontSize: 13, color: '#64748b' }}>No payment records logged yet.</div>
              ) : (
                <table className="sa-table">
                  <thead>
                    <tr><th>Date</th><th>Method</th><th>Ref</th><th>Amount</th><th>Action</th></tr>
                  </thead>
                  <tbody>
                    {detailDeal.payments.map((p) => (
                      <tr key={p._id}>
                        <td>{formatDate(p.paidAt || p.createdAt)}</td>
                        <td>{p.method || 'Bank Transfer'}</td>
                        <td>{p.reference || '-'}</td>
                        <td style={{ color: '#059669', fontWeight: 700 }}>{formatCurrency(p.amount)}</td>
                        <td>
                          <button type="button" className="sa-btn-xs danger" onClick={() => handleDeletePayment(p._id)}>
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div>
              <h4 style={{ margin: '0 0 8px', fontSize: 14 }}>Expenses on this Deal ({detailDeal.expenses?.length || 0})</h4>
              {(!detailDeal.expenses || detailDeal.expenses.length === 0) ? (
                <div style={{ fontSize: 13, color: '#64748b' }}>No expenses linked to this deal yet.</div>
              ) : (
                <table className="sa-table">
                  <thead>
                    <tr><th>Date</th><th>Title</th><th>Vendor</th><th>Total</th><th>Status</th></tr>
                  </thead>
                  <tbody>
                    {detailDeal.expenses.map((exp) => (
                      <tr key={exp._id}>
                        <td>{formatDate(exp.date)}</td>
                        <td>{exp.title}</td>
                        <td>{exp.vendor}</td>
                        <td style={{ color: '#dc2626', fontWeight: 700 }}>
                          {formatCurrency(Number(exp.total) > 0 ? exp.total : exp.amount)}
                        </td>
                        <td><span className={`sa-pill ${String(exp.status || '').toLowerCase()}`}>{exp.status}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default SuperAdminCashflowManager;
