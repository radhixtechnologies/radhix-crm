const crypto = require('crypto');
const mongoose = require('mongoose');
const GoodsReceipt = require('../../models/GoodsReceipt');
const VisitorPass = require('../../models/VisitorPass');
const Product = require('../../models/Product');
const ServiceJob = require('../../models/ServiceJob');
const Notification = require('../../models/Notification');
const { applyTenantScope, getTenantCompanyId } = require('../../utils/tenantHelper');

const computeGrnItems = (rawItems = []) => {
  const items = rawItems
    .filter((it) => it && String(it.name || '').trim() && Number(it.receivedQty) > 0)
    .map((it) => {
      const receivedQty = Math.max(0, Number(it.receivedQty) || 0);
      const rate = Math.max(0, Number(it.rate) || 0);
      return {
        name: String(it.name).trim(),
        sku: String(it.sku || '').trim(),
        orderedQty: Math.max(0, Number(it.orderedQty) || receivedQty),
        receivedQty,
        rate,
        amount: Math.round(receivedQty * rate * 100) / 100,
      };
    });
  const totalValue = Math.round(items.reduce((s, it) => s + it.amount, 0) * 100) / 100;
  return { items, totalValue };
};

const buildAmcVisitDates = ({ startDate, visits = 4, intervalDays = 90 }) => {
  const base = startDate ? new Date(startDate) : new Date();
  const count = Math.max(1, Math.min(12, Number(visits) || 4));
  const step = Math.max(7, Math.min(365, Number(intervalDays) || 90));
  const dates = [];
  for (let i = 0; i < count; i += 1) {
    dates.push(new Date(base.getTime() + i * step * 86400000));
  }
  return dates;
};

exports.computeGrnItems = computeGrnItems;
exports.buildAmcVisitDates = buildAmcVisitDates;

exports.getOverview = async (req, res) => {
  try {
    const scope = await applyTenantScope({}, req.user, 'default');
    const [grns, visitors, products, amcJobs] = await Promise.all([
      GoodsReceipt.find(scope).sort({ receivedAt: -1 }).limit(120).lean(),
      VisitorPass.find(scope).sort({ checkInAt: -1 }).limit(150).lean(),
      Product.find(scope).select('name sku stockQuantity minStockLevel unit unitPrice').lean(),
      ServiceJob.find({ ...scope, serviceType: /AMC/i }).sort({ scheduledDate: 1 }).limit(60).lean(),
    ]);
    const lowStock = products.filter((p) => Number(p.stockQuantity || 0) <= Number(p.minStockLevel || 0));
    res.json({ success: true, data: { grns, visitors, lowStock, amcJobs } });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createGrn = async (req, res) => {
  try {
    const { vendorName, poReference = '', warehouseName = 'Main Warehouse', items = [], notes = '' } = req.body || {};
    if (!vendorName || !String(vendorName).trim()) return res.status(400).json({ success: false, message: 'Vendor name is required.' });
    const { items: cleanItems, totalValue } = computeGrnItems(items);
    if (!cleanItems.length) return res.status(400).json({ success: false, message: 'Add at least one received item.' });

    const companyId = await getTenantCompanyId(req.user);
    const suffix = `${String(Date.now()).slice(-4)}${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const grnNumber = `GRN-${new Date().getFullYear()}-${suffix}`;
    const doc = await GoodsReceipt.create({
      company: companyId || null,
      grnNumber,
      vendorName: String(vendorName).trim(),
      poReference: String(poReference || '').trim(),
      warehouseName: String(warehouseName || 'Main Warehouse').trim(),
      items: cleanItems,
      totalValue,
      status: cleanItems.some((it) => it.receivedQty < it.orderedQty) ? 'partial' : 'received',
      notes: String(notes || '').trim(),
      createdBy: req.user._id,
    });

    // Auto-increment matching tenant Product stock when SKU matches
    for (const it of cleanItems) {
      if (!it.sku) continue;
      await Product.updateOne(
        { sku: it.sku, ...(companyId ? { company: companyId } : {}) },
        {
          $inc: { stockQuantity: it.receivedQty },
          $push: { stockLogs: { type: 'in', quantity: it.receivedQty, notes: `GRN ${grnNumber}`, updatedBy: req.user._id } },
        }
      ).catch(() => {});
    }

    res.status(201).json({ success: true, message: `GRN ${grnNumber} recorded & stock synced!`, data: doc });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.deleteGrn = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid id.' });
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const deleted = await GoodsReceipt.findOneAndDelete(scoped);
    if (!deleted) return res.status(404).json({ success: false, message: 'GRN not found.' });
    res.json({ success: true, message: 'GRN removed.' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.checkInVisitor = async (req, res) => {
  try {
    const { visitorName, phone = '', companyName = '', purpose = 'Business Meeting', hostName, vehicleNumber = '', notes = '' } = req.body || {};
    if (!visitorName || !hostName) return res.status(400).json({ success: false, message: 'Visitor name and host name are required.' });
    const companyId = await getTenantCompanyId(req.user);
    const passNumber = `VP-${String(Date.now()).slice(-4)}${crypto.randomBytes(1).toString('hex').toUpperCase()}`;
    const badgeCode = String(crypto.randomInt(1000, 9999));
    const doc = await VisitorPass.create({
      company: companyId || null,
      passNumber,
      visitorName: String(visitorName).trim(),
      phone: String(phone || '').trim(),
      companyName: String(companyName || '').trim(),
      purpose: String(purpose || 'Business Meeting').trim(),
      hostName: String(hostName).trim(),
      badgeCode,
      vehicleNumber: String(vehicleNumber || '').trim().toUpperCase(),
      notes: String(notes || '').trim(),
      createdBy: req.user._id,
    });

    Notification.create({
      user: req.user._id,
      type: 'info',
      title: `Visitor Checked In: ${doc.visitorName}`,
      message: `${doc.visitorName} (${doc.companyName || 'Guest'}) is waiting for ${doc.hostName}. Pass #${doc.passNumber}.`,
      actionUrl: '/operations/grn-visitors',
      isRead: false,
    }).catch(() => {});

    res.status(201).json({ success: true, message: `Gate Pass ${passNumber} issued (Badge ${badgeCode})!`, data: doc });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.checkOutVisitor = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid id.' });
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const doc = await VisitorPass.findOneAndUpdate(
      scoped,
      { $set: { status: 'checked_out', checkOutAt: new Date() } },
      { new: true }
    );
    if (!doc) return res.status(404).json({ success: false, message: 'Visitor pass not found.' });
    res.json({ success: true, message: `${doc.visitorName} checked out.`, data: doc });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.deleteVisitor = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid id.' });
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const deleted = await VisitorPass.findOneAndDelete(scoped);
    if (!deleted) return res.status(404).json({ success: false, message: 'Pass not found.' });
    res.json({ success: true, message: 'Visitor pass removed.' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.scheduleAmcVisits = async (req, res) => {
  try {
    const { customerName, customerPhone = '', address = '', technicianName = '', startDate, visits = 4, intervalDays = 90, serviceType = 'AMC Preventive Maintenance' } = req.body || {};
    if (!customerName || !String(customerName).trim()) return res.status(400).json({ success: false, message: 'Customer name is required.' });
    const companyId = await getTenantCompanyId(req.user);
    const dates = buildAmcVisitDates({ startDate, visits, intervalDays });
    const createdJobs = await ServiceJob.insertMany(
      dates.map((dt, idx) => ({
        company: companyId || null,
        jobNumber: `AMC-${new Date().getFullYear()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}-${idx + 1}`,
        customerName: String(customerName).trim(),
        customerPhone: String(customerPhone || '').trim(),
        address: String(address || '').trim(),
        serviceType: String(serviceType || 'AMC Preventive Maintenance').trim(),
        technicianName: String(technicianName || '').trim(),
        scheduledDate: dt,
        status: 'scheduled',
        checklist: [
          { label: 'Inspect hardware / equipment health', done: false },
          { label: 'Clean / lubricate / update firmware', done: false },
          { label: 'Customer sign-off & OTP confirmation', done: false },
        ],
        createdBy: req.user._id,
      }))
    );
    res.status(201).json({ success: true, message: `Scheduled ${createdJobs.length} AMC visits automatically!`, data: createdJobs });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};
