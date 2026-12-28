const mongoose = require('mongoose');
const Warehouse = require('../models/Warehouse');
const StockTransfer = require('../models/StockTransfer');
const { applyTenantScope, getTenantCompanyId } = require('../utils/tenantHelper');

exports.listWarehouses = async (req, res) => {
  try {
    const query = await applyTenantScope({}, req.user, 'default');
    const [warehouses, transfers] = await Promise.all([
      Warehouse.find(query).sort({ createdAt: -1 }).lean(),
      StockTransfer.find(query)
        .populate('fromWarehouse', 'name code')
        .populate('toWarehouse', 'name code')
        .sort({ createdAt: -1 })
        .limit(100)
        .lean(),
    ]);
    res.json({ success: true, data: { warehouses, transfers } });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createWarehouse = async (req, res) => {
  try {
    const { name, code, city, managerName, capacityUnits = 1000, currentStockUnits = 0 } = req.body || {};
    if (!name || !code) return res.status(400).json({ success: false, message: 'Warehouse name and code are required.' });
    const companyId = await getTenantCompanyId(req.user);
    const wh = await Warehouse.create({
      company: companyId || null,
      name: String(name).trim(),
      code: String(code).trim().toUpperCase(),
      city: String(city || '').trim(),
      managerName: String(managerName || '').trim(),
      capacityUnits: Math.max(0, Number(capacityUnits) || 1000),
      currentStockUnits: Math.max(0, Number(currentStockUnits) || 0),
    });
    res.status(201).json({ success: true, message: `Warehouse "${wh.name}" added!`, data: wh });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.transferStock = async (req, res) => {
  try {
    const { fromWarehouseId, toWarehouseId, productName, quantity, reference = '', notes = '' } = req.body || {};
    if (!mongoose.isValidObjectId(fromWarehouseId) || !mongoose.isValidObjectId(toWarehouseId)) {
      return res.status(400).json({ success: false, message: 'Select valid source and destination warehouses.' });
    }
    if (String(fromWarehouseId) === String(toWarehouseId)) {
      return res.status(400).json({ success: false, message: 'Source and destination warehouses must differ.' });
    }
    const qty = Number(quantity);
    if (!productName || !Number.isFinite(qty) || qty <= 0) {
      return res.status(400).json({ success: false, message: 'Product name and positive quantity are required.' });
    }
    const fromQ = await applyTenantScope({ _id: fromWarehouseId }, req.user, 'default');
    const toQ = await applyTenantScope({ _id: toWarehouseId }, req.user, 'default');
    const [fromWh, toWh] = await Promise.all([Warehouse.findOne(fromQ), Warehouse.findOne(toQ)]);
    if (!fromWh || !toWh) return res.status(404).json({ success: false, message: 'Warehouse not found.' });
    if (fromWh.currentStockUnits < qty) {
      return res.status(400).json({ success: false, message: `Insufficient stock in ${fromWh.name} (${fromWh.currentStockUnits} available).` });
    }

    fromWh.currentStockUnits -= qty;
    toWh.currentStockUnits += qty;
    await Promise.all([fromWh.save(), toWh.save()]);

    const companyId = await getTenantCompanyId(req.user);
    const transfer = await StockTransfer.create({
      company: companyId || null,
      fromWarehouse: fromWh._id,
      toWarehouse: toWh._id,
      productName: String(productName).trim(),
      quantity: qty,
      reference: String(reference || `TRF-${Date.now().toString().slice(-6)}`).trim(),
      notes: String(notes || '').trim(),
      createdBy: req.user._id,
    });
    res.status(201).json({ success: true, message: `Transferred ${qty} units of ${productName}!`, data: transfer });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};
