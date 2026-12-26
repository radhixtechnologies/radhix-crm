const Product = require('../models/Product');
const { applyTenantScope, getTenantCompanyId } = require('../utils/tenantHelper');

const escapeRegex = (val) => String(val || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const fail = (res, error) => res.status(500).json({ success: false, message: error.message });

const normalizeProductData = (data) => {
  const normalized = { ...data };
  if (data.price !== undefined) {
    normalized.unitPrice = Number(data.price);
    delete normalized.price;
  } else if (data.unitPrice !== undefined) {
    normalized.unitPrice = Number(data.unitPrice);
  }
  if (data.costPrice !== undefined) normalized.costPrice = Number(data.costPrice);
  if (data.stockQuantity !== undefined) normalized.stockQuantity = Number(data.stockQuantity);
  if (data.minStockLevel !== undefined) normalized.minStockLevel = Number(data.minStockLevel);
  if (data.taxRate !== undefined) normalized.taxRate = Number(data.taxRate);
  delete normalized.company;
  return normalized;
};

exports.getProducts = async (req, res) => {
  try {
    const base = { isActive: { $ne: false } };
    if (req.query.search && String(req.query.search).trim()) {
      const rx = escapeRegex(String(req.query.search).trim());
      base.$or = [{ name: { $regex: rx, $options: 'i' } }, { sku: { $regex: rx, $options: 'i' } }];
    }
    if (req.query.category) base.category = req.query.category;
    const query = await applyTenantScope(base, req.user, 'default');
    res.json({ success: true, data: await Product.find(query).sort({ createdAt: -1 }) });
  } catch (e) {
    fail(res, e);
  }
};

exports.getProduct = async (req, res) => {
  try {
    const query = await applyTenantScope({ _id: req.params.id, isActive: { $ne: false } }, req.user, 'default');
    const data = await Product.findOne(query);
    if (!data) return res.status(404).json({ success: false, message: 'Product not found' });
    res.json({ success: true, data });
  } catch (e) {
    fail(res, e);
  }
};

exports.createProduct = async (req, res) => {
  try {
    const companyId = await getTenantCompanyId(req.user);
    const created = await Product.create({
      ...normalizeProductData(req.body),
      company: companyId || null,
      createdBy: req.user._id,
    });
    res.status(201).json({ success: true, data: created });
  } catch (e) {
    res.status(400).json({ success: false, message: e.message });
  }
};

exports.updateProduct = async (req, res) => {
  try {
    const query = await applyTenantScope({ _id: req.params.id, isActive: { $ne: false } }, req.user, 'default');
    const data = await Product.findOneAndUpdate(query, normalizeProductData(req.body), {
      new: true,
      runValidators: true,
    });
    if (!data) return res.status(404).json({ success: false, message: 'Product not found' });
    res.json({ success: true, data });
  } catch (e) {
    res.status(400).json({ success: false, message: e.message });
  }
};

exports.deleteProduct = async (req, res) => {
  try {
    const query = await applyTenantScope({ _id: req.params.id, isActive: { $ne: false } }, req.user, 'default');
    const data = await Product.findOneAndUpdate(query, { isActive: false }, { new: true });
    if (!data) return res.status(404).json({ success: false, message: 'Product not found' });
    res.json({ success: true, data });
  } catch (e) {
    fail(res, e);
  }
};

exports.stockIn = async (req, res) => {
  try {
    const quantity = Number(req.body.quantity);
    if (!Number.isInteger(quantity) || quantity < 1) {
      return res.status(400).json({ success: false, message: 'Quantity must be a positive whole number' });
    }
    const query = await applyTenantScope({ _id: req.params.id, isActive: { $ne: false } }, req.user, 'default');
    const logEntry = {
      type: 'in',
      quantity,
      notes: String(req.body.notes || '').trim(),
      updatedBy: req.user._id,
      updatedAt: new Date(),
    };
    const data = await Product.findOneAndUpdate(
      query,
      { $inc: { stockQuantity: quantity }, $push: { stockLogs: logEntry } },
      { new: true }
    );
    if (!data) return res.status(404).json({ success: false, message: 'Product not found' });
    res.json({ success: true, message: 'Stock added successfully', data });
  } catch (e) {
    fail(res, e);
  }
};

exports.stockOut = async (req, res) => {
  try {
    const quantity = Number(req.body.quantity);
    if (!Number.isInteger(quantity) || quantity < 1) {
      return res.status(400).json({ success: false, message: 'Quantity must be a positive whole number' });
    }
    const query = await applyTenantScope(
      { _id: req.params.id, isActive: { $ne: false }, stockQuantity: { $gte: quantity } },
      req.user,
      'default'
    );
    const logEntry = {
      type: 'out',
      quantity,
      notes: String(req.body.notes || '').trim(),
      updatedBy: req.user._id,
      updatedAt: new Date(),
    };
    const data = await Product.findOneAndUpdate(
      query,
      { $inc: { stockQuantity: -quantity }, $push: { stockLogs: logEntry } },
      { new: true }
    );
    if (!data) return res.status(400).json({ success: false, message: 'Insufficient stock or invalid product' });
    res.json({ success: true, message: 'Stock removed successfully', data });
  } catch (e) {
    fail(res, e);
  }
};
