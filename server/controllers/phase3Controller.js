const crypto = require('crypto');
const mongoose = require('mongoose');
const ExportInvoice = require('../models/ExportInvoice');
const SocialPost = require('../models/SocialPost');
const GeoFenceZone = require('../models/GeoFenceZone');
const AssetAudit = require('../models/AssetAudit');
const Asset = require('../models/Asset');
const { applyTenantScope, getTenantCompanyId } = require('../utils/tenantHelper');

const computeExportAmounts = ({ foreignAmount = 0, exchangeRate = 1, supplyType = 'lut_zero_rated', igstRate = 18 }) => {
  const amt = Math.max(0, Number(foreignAmount) || 0);
  const rate = Math.max(0.01, Number(exchangeRate) || 1);
  const inrEquivalent = Math.round(amt * rate * 100) / 100;
  const igstAmount = supplyType === 'igst_paid' ? Math.round(((inrEquivalent * (Number(igstRate) || 0)) / 100) * 100) / 100 : 0;
  return { foreignAmount: amt, exchangeRate: rate, inrEquivalent, igstAmount };
};

const haversineMeters = (lat1, lng1, lat2, lng2) => {
  const toRad = (d) => (d * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
};

const evaluateGeoFence = ({ userLat, userLng, zone }) => {
  const distanceMeters = haversineMeters(Number(userLat), Number(userLng), Number(zone.lat), Number(zone.lng));
  const radius = Number(zone.radiusMeters) || 150;
  return { inside: distanceMeters <= radius, distanceMeters, radiusMeters: radius };
};

exports.computeExportAmounts = computeExportAmounts;
exports.haversineMeters = haversineMeters;
exports.evaluateGeoFence = evaluateGeoFence;

// 1. Multi-Currency Export / LUT Invoices
exports.listExportInvoices = async (req, res) => {
  try {
    const scope = await applyTenantScope({}, req.user, 'default');
    const items = await ExportInvoice.find(scope).sort({ issueDate: -1 }).limit(150).lean();
    const totalInr = Math.round(items.reduce((s, i) => s + Number(i.inrEquivalent || 0), 0) * 100) / 100;
    const paidInr = Math.round(items.filter((i) => i.status === 'paid').reduce((s, i) => s + Number(i.inrEquivalent || 0), 0) * 100) / 100;
    res.json({ success: true, data: { items, summary: { count: items.length, totalInr, paidInr } } });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createExportInvoice = async (req, res) => {
  try {
    const { clientName, clientCountry = 'USA', clientAddress = '', currency = 'USD', exchangeRate = 84, foreignAmount, supplyType = 'lut_zero_rated', lutNumber = '', portCode = '', shippingBillNo = '', description = 'Export of Software & Services' } = req.body || {};
    if (!clientName || !(Number(foreignAmount) > 0)) return res.status(400).json({ success: false, message: 'Client name and amount > 0 are required.' });
    const calcs = computeExportAmounts({ foreignAmount, exchangeRate, supplyType });
    const companyId = await getTenantCompanyId(req.user);
    const invoiceNumber = `EXP-${new Date().getFullYear()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const doc = await ExportInvoice.create({
      company: companyId || null,
      invoiceNumber,
      clientName: String(clientName).trim(),
      clientCountry: String(clientCountry || 'USA').trim(),
      clientAddress: String(clientAddress || '').trim(),
      currency,
      ...calcs,
      supplyType,
      lutNumber: String(lutNumber || '').trim(),
      portCode: String(portCode || '').trim().toUpperCase(),
      shippingBillNo: String(shippingBillNo || '').trim(),
      description: String(description || '').trim(),
      createdBy: req.user._id,
    });
    res.status(201).json({ success: true, message: `Export invoice ${invoiceNumber} created!`, data: doc });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.updateExportInvoiceStatus = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid id.' });
    const status = ['draft', 'sent', 'paid'].includes(req.body?.status) ? req.body.status : 'sent';
    const doc = await ExportInvoice.findOneAndUpdate(
      await applyTenantScope({ _id: req.params.id }, req.user, 'default'),
      { $set: { status } },
      { new: true }
    );
    if (!doc) return res.status(404).json({ success: false, message: 'Export invoice not found.' });
    res.json({ success: true, message: `Marked ${status}.`, data: doc });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.deleteExportInvoice = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid id.' });
    const deleted = await ExportInvoice.findOneAndDelete(await applyTenantScope({ _id: req.params.id }, req.user, 'default'));
    if (!deleted) return res.status(404).json({ success: false, message: 'Not found.' });
    res.json({ success: true, message: 'Export invoice deleted.' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// 2. Social Media Content Calendar
exports.listSocialPosts = async (req, res) => {
  try {
    const scope = await applyTenantScope({}, req.user, 'default');
    const items = await SocialPost.find(scope).sort({ scheduledFor: 1 }).limit(200).lean();
    res.json({ success: true, data: items });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createSocialPost = async (req, res) => {
  try {
    const { title, platform = 'instagram', campaignTag = '', caption, hashtags = '', mediaUrl = '', scheduledFor, status = 'draft' } = req.body || {};
    if (!title || !caption) return res.status(400).json({ success: false, message: 'Title and caption are required.' });
    const companyId = await getTenantCompanyId(req.user);
    const doc = await SocialPost.create({
      company: companyId || null,
      title: String(title).trim(),
      platform,
      campaignTag: String(campaignTag || '').trim(),
      caption: String(caption).trim(),
      hashtags: String(hashtags || '').trim(),
      mediaUrl: String(mediaUrl || '').trim(),
      scheduledFor: scheduledFor ? new Date(scheduledFor) : new Date(),
      status: ['draft', 'approved', 'scheduled', 'published'].includes(status) ? status : 'draft',
      createdBy: req.user._id,
    });
    res.status(201).json({ success: true, message: 'Social post saved to calendar!', data: doc });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.updateSocialPostStatus = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid id.' });
    const status = ['draft', 'approved', 'scheduled', 'published'].includes(req.body?.status) ? req.body.status : 'draft';
    const doc = await SocialPost.findOneAndUpdate(
      await applyTenantScope({ _id: req.params.id }, req.user, 'default'),
      { $set: { status } },
      { new: true }
    );
    if (!doc) return res.status(404).json({ success: false, message: 'Post not found.' });
    res.json({ success: true, message: `Post moved to ${status}.`, data: doc });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.deleteSocialPost = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid id.' });
    const deleted = await SocialPost.findOneAndDelete(await applyTenantScope({ _id: req.params.id }, req.user, 'default'));
    if (!deleted) return res.status(404).json({ success: false, message: 'Post not found.' });
    res.json({ success: true, message: 'Post removed.' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// 3. Geo-Fenced Attendance Zones & Asset QR Audit
exports.getGeoAndAssetOverview = async (req, res) => {
  try {
    const scope = await applyTenantScope({}, req.user, 'default');
    const [zones, assets, audits] = await Promise.all([
      GeoFenceZone.find(scope).sort({ createdAt: -1 }).limit(50).lean(),
      Asset.find(scope).select('assetId name type brand model serialNumber currentStatus').sort({ createdAt: -1 }).limit(150).lean(),
      AssetAudit.find(scope).populate('auditedBy', 'name').sort({ auditedAt: -1 }).limit(100).lean(),
    ]);
    res.json({ success: true, data: { zones, assets, audits } });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createGeoZone = async (req, res) => {
  try {
    const { name, address = '', lat, lng, radiusMeters = 150 } = req.body || {};
    if (!name || !Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng))) {
      return res.status(400).json({ success: false, message: 'Zone name, latitude, and longitude are required.' });
    }
    const companyId = await getTenantCompanyId(req.user);
    const doc = await GeoFenceZone.create({
      company: companyId || null,
      name: String(name).trim(),
      address: String(address || '').trim(),
      lat: Number(lat),
      lng: Number(lng),
      radiusMeters: Math.max(20, Math.min(5000, Number(radiusMeters) || 150)),
      createdBy: req.user._id,
    });
    res.status(201).json({ success: true, message: `Geo-fence "${doc.name}" created!`, data: doc });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.verifyGeoPunch = async (req, res) => {
  try {
    const { zoneId, lat, lng } = req.body || {};
    if (!mongoose.isValidObjectId(zoneId) || !Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng))) {
      return res.status(400).json({ success: false, message: 'Select a zone and share valid GPS coordinates.' });
    }
    const zone = await GeoFenceZone.findOne(await applyTenantScope({ _id: zoneId }, req.user, 'default')).lean();
    if (!zone) return res.status(404).json({ success: false, message: 'Geo-fence zone not found.' });
    const result = evaluateGeoFence({ userLat: lat, userLng: lng, zone });
    res.json({
      success: true,
      data: { ...result, zoneName: zone.name },
      message: result.inside
        ? `Inside "${zone.name}" (${result.distanceMeters}m away) — Attendance punch allowed!`
        : `Outside "${zone.name}" (${result.distanceMeters}m > ${result.radiusMeters}m limit).`,
    });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.deleteGeoZone = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid id.' });
    const deleted = await GeoFenceZone.findOneAndDelete(await applyTenantScope({ _id: req.params.id }, req.user, 'default'));
    if (!deleted) return res.status(404).json({ success: false, message: 'Zone not found.' });
    res.json({ success: true, message: 'Geo-fence zone removed.' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.recordAssetAudit = async (req, res) => {
  try {
    const { assetId = null, assetCode, assetName, condition = 'verified', location = '', notes = '' } = req.body || {};
    if (!assetCode || !assetName) return res.status(400).json({ success: false, message: 'Asset code and name are required.' });
    const companyId = await getTenantCompanyId(req.user);
    const doc = await AssetAudit.create({
      company: companyId || null,
      asset: assetId && mongoose.isValidObjectId(assetId) ? assetId : null,
      assetCode: String(assetCode).trim(),
      assetName: String(assetName).trim(),
      condition: ['verified', 'damaged', 'missing', 'under_repair'].includes(condition) ? condition : 'verified',
      location: String(location || '').trim(),
      notes: String(notes || '').trim(),
      auditedBy: req.user._id,
    });
    res.status(201).json({ success: true, message: `Audit logged for ${doc.assetCode} (${doc.condition}).`, data: doc });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};
