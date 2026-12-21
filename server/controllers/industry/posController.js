const mongoose = require('mongoose');
const PosOrder = require('../../models/PosOrder');
const RetailProduct = require('../../models/RetailProduct');
const RestaurantMenuItem = require('../../models/RestaurantMenuItem');
const SalonService = require('../../models/SalonService');
const Product = require('../../models/Product');
const Company = require('../../models/Company');
const { getTenantCompanyId } = require('../../utils/tenantHelper');
const { emitTenantEvent } = require('../../utils/realtimeHub');

const buildReceiptNumber = async (companyId) => {
  const now = new Date();
  const ymd = `${now.getFullYear().toString().slice(-2)}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
  const count = await PosOrder.countDocuments({
    ...(companyId ? { company: companyId } : {}),
    createdAt: {
      $gte: new Date(now.getFullYear(), now.getMonth(), now.getDate()),
    },
  });
  const seq = String(count + 1).padStart(4, '0');
  const suffix = Math.random().toString(36).slice(2, 4).toUpperCase();
  return `POS-${ymd}-${seq}${suffix}`;
};

exports.getPosCatalog = async (req, res) => {
  try {
    const companyId = await getTenantCompanyId(req.user);
    const filter = companyId ? { company: companyId } : {};

    const [retailItems, menuItems, salonServices, invProducts, company] = await Promise.all([
      RetailProduct.find({ ...filter, status: 'active' }).select('name sku category salePrice stockQuantity').limit(150).lean().catch(() => []),
      RestaurantMenuItem.find({ ...filter, isAvailable: { $ne: false } }).select('name category price').limit(150).lean().catch(() => []),
      SalonService.find({ ...filter, status: { $ne: 'inactive' } }).select('name category price durationMinutes').limit(150).lean().catch(() => []),
      Product.find({ ...filter, isActive: { $ne: false } }).select('name sku category price stockQuantity').limit(150).lean().catch(() => []),
      companyId ? Company.findById(companyId).select('name address phone gstin upiId upiName').lean() : null,
    ]);

    const catalog = [
      ...retailItems.map((i) => ({
        sourceType: 'retail',
        sourceId: i._id,
        name: i.name,
        sku: i.sku || '',
        category: i.category || 'Retail',
        unitPrice: Number(i.salePrice || 0),
        stockQuantity: i.stockQuantity ?? null,
        gstRate: 18,
      })),
      ...menuItems.map((i) => ({
        sourceType: 'restaurant',
        sourceId: i._id,
        name: i.name,
        sku: '',
        category: i.category || 'Food & Beverage',
        unitPrice: Number(i.price || 0),
        stockQuantity: null,
        gstRate: 5,
      })),
      ...salonServices.map((i) => ({
        sourceType: 'salon',
        sourceId: i._id,
        name: i.name,
        sku: '',
        category: i.category || 'Salon Service',
        unitPrice: Number(i.price || 0),
        stockQuantity: null,
        gstRate: 18,
      })),
      ...invProducts.map((i) => ({
        sourceType: 'inventory',
        sourceId: i._id,
        name: i.name,
        sku: i.sku || '',
        category: i.category || 'Inventory',
        unitPrice: Number(i.price || 0),
        stockQuantity: i.stockQuantity ?? null,
        gstRate: 18,
      })),
    ];

    res.json({
      success: true,
      catalog,
      store: {
        name: company?.name || 'Radhix Store',
        phone: company?.phone || '',
        gstin: company?.gstin || '',
        address: company?.address?.city ? `${company.address.street || ''} ${company.address.city}`.trim() : '',
        upiId: company?.upiId || '',
        upiName: company?.upiName || company?.name || 'Radhix Store',
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createPosOrder = async (req, res) => {
  try {
    const companyId = await getTenantCompanyId(req.user);
    const {
      items = [],
      businessMode = 'retail',
      tableOrRoom = '',
      customerName = 'Walk-in Customer',
      customerPhone = '',
      discount = 0,
      paymentMode = 'upi',
      cashTendered = 0,
      notes = '',
      applyGst = true,
    } = req.body || {};

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, message: 'Cart cannot be empty' });
    }

    const cleanItems = items.map((item) => {
      const qty = Math.max(1, Number(item.quantity) || 1);
      const price = Math.max(0, Number(item.unitPrice) || 0);
      const gst = applyGst ? Math.min(28, Math.max(0, Number(item.gstRate) || 0)) : 0;
      const lineTotal = Math.round(qty * price * 100) / 100;
      return {
        sourceType: ['retail', 'restaurant', 'salon', 'inventory', 'custom'].includes(item.sourceType) ? item.sourceType : 'custom',
        sourceId: item.sourceId && mongoose.isValidObjectId(item.sourceId) ? item.sourceId : null,
        name: String(item.name || 'Item').trim().slice(0, 180),
        sku: String(item.sku || '').trim(),
        quantity: qty,
        unitPrice: price,
        gstRate: gst,
        lineTotal,
      };
    });

    const subtotal = Math.round(cleanItems.reduce((s, i) => s + i.lineTotal, 0) * 100) / 100;
    const safeDiscount = Math.min(subtotal, Math.max(0, Number(discount) || 0));
    const discountRatio = subtotal > 0 ? (subtotal - safeDiscount) / subtotal : 1;
    const taxAmount = applyGst
      ? Math.round(cleanItems.reduce((s, i) => s + (i.lineTotal * discountRatio * i.gstRate) / 100, 0) * 100) / 100
      : 0;
    const grandTotal = Math.round(Math.max(0, subtotal - safeDiscount + taxAmount));
    const receiptNumber = await buildReceiptNumber(companyId);

    const order = await PosOrder.create({
      company: companyId || null,
      receiptNumber,
      businessMode,
      tableOrRoom: String(tableOrRoom || '').trim(),
      customerName: String(customerName || 'Walk-in Customer').trim(),
      customerPhone: String(customerPhone || '').trim(),
      items: cleanItems,
      subtotal,
      discount: safeDiscount,
      taxAmount,
      grandTotal,
      paymentMode,
      cashTendered: Math.max(0, Number(cashTendered) || 0),
      status: 'paid',
      notes: String(notes || '').trim(),
      cashier: req.user._id,
    });

    // Deduct stock atomically for linked RetailProduct items
    for (const item of cleanItems) {
      if (item.sourceType === 'retail' && item.sourceId) {
        await RetailProduct.findOneAndUpdate(
          { _id: item.sourceId, ...(companyId ? { company: companyId } : {}), stockQuantity: { $gte: item.quantity } },
          { $inc: { stockQuantity: -item.quantity } }
        ).catch(() => {});
      }
    }

    emitTenantEvent(companyId, 'pos.order', {
      title: `POS Bill ${receiptNumber} — ₹${grandTotal.toLocaleString('en-IN')}`,
      subtitle: `${order.customerName} · ${paymentMode.toUpperCase()}`,
      actionUrl: '/industry/pos',
    });

    res.status(201).json({ success: true, order });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.getPosOrdersAndZReport = async (req, res) => {
  try {
    const companyId = await getTenantCompanyId(req.user);
    const filter = companyId ? { company: companyId } : {};
    const orders = await PosOrder.find(filter)
      .populate('cashier', 'name')
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayPaid = orders.filter((o) => o.status === 'paid' && new Date(o.createdAt) >= todayStart);

    const zReport = {
      todayOrders: todayPaid.length,
      todaySales: Math.round(todayPaid.reduce((s, o) => s + o.grandTotal, 0)),
      todayTax: Math.round(todayPaid.reduce((s, o) => s + o.taxAmount, 0)),
      todayDiscount: Math.round(todayPaid.reduce((s, o) => s + o.discount, 0)),
      byPaymentMode: todayPaid.reduce((acc, o) => {
        acc[o.paymentMode] = (acc[o.paymentMode] || 0) + o.grandTotal;
        return acc;
      }, {}),
    };

    res.json({ success: true, orders, zReport });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.voidPosOrder = async (req, res) => {
  try {
    const companyId = await getTenantCompanyId(req.user);
    const order = await PosOrder.findOne({
      _id: req.params.id,
      ...(companyId ? { company: companyId } : {}),
    });
    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });
    order.status = 'void';
    await order.save();
    res.json({ success: true, order });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
