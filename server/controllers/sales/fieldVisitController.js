const mongoose = require('mongoose');
const FieldVisit = require('../../models/FieldVisit');
const Employee = require('../../models/Employee');
const { getTenantCompanyId } = require('../../utils/tenantHelper');
const { getRoleSlug } = require('../../middlewares/auth');
const { emitTenantEvent } = require('../../utils/realtimeHub');
const { recordLeadRemarkAndFollowUp } = require('../../utils/followUpSync');
const Lead = require('../../models/Lead');

const isManagerOrAdmin = (user) => {
  const role = getRoleSlug(user);
  return role === 'super_admin' || role === 'admin' || role?.endsWith('_manager') || role?.endsWith('_admin');
};

const haversineKm = (lat1, lng1, lat2, lng2) => {
  if ([lat1, lng1, lat2, lng2].some((v) => typeof v !== 'number' || Number.isNaN(v))) return 0;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 100) / 100;
};

const cleanGeo = (raw = {}) => {
  const lat = raw.lat === '' || raw.lat === null || raw.lat === undefined ? null : Number(raw.lat);
  const lng = raw.lng === '' || raw.lng === null || raw.lng === undefined ? null : Number(raw.lng);
  const accuracy = raw.accuracy === '' || raw.accuracy === null || raw.accuracy === undefined ? null : Number(raw.accuracy);
  return {
    lat: Number.isFinite(lat) && lat >= -90 && lat <= 90 ? lat : null,
    lng: Number.isFinite(lng) && lng >= -180 && lng <= 180 ? lng : null,
    accuracy: Number.isFinite(accuracy) && accuracy >= 0 ? Math.round(accuracy) : null,
    address: String(raw.address || '').trim().slice(0, 300),
  };
};

const csvEscape = (value) => {
  const str = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
};

exports.getFieldVisits = async (req, res) => {
  try {
    const companyId = await getTenantCompanyId(req.user);
    const manager = isManagerOrAdmin(req.user);
    const { dateFrom, dateTo, userId, status, search } = req.query;

    const filter = {};
    if (companyId) filter.company = companyId;
    if (!manager) {
      filter.user = req.user._id;
    } else if (userId && mongoose.isValidObjectId(userId)) {
      filter.user = userId;
    }

    if (status && ['active', 'completed', 'cancelled'].includes(status)) {
      filter.status = status;
    }

    if (dateFrom || dateTo) {
      filter.checkInAt = {};
      if (dateFrom) filter.checkInAt.$gte = new Date(`${dateFrom}T00:00:00.000Z`);
      if (dateTo) filter.checkInAt.$lte = new Date(`${dateTo}T23:59:59.999Z`);
    }

    if (search && String(search).trim()) {
      const rx = new RegExp(String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [
        { prospectName: rx },
        { prospectPhone: rx },
        { notes: rx },
        { 'checkInLocation.address': rx },
      ];
    }

    const visits = await FieldVisit.find(filter)
      .populate('user', 'name email')
      .populate('lead', 'name phone status')
      .populate('client', 'name companyName')
      .sort({ checkInAt: -1 })
      .limit(200)
      .lean();

    const activeMine = await FieldVisit.findOne({
      ...(companyId ? { company: companyId } : {}),
      user: req.user._id,
      status: 'active',
    }).lean();

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayVisits = visits.filter((v) => new Date(v.checkInAt) >= todayStart);

    const summary = {
      totalVisits: visits.length,
      todayVisits: todayVisits.length,
      activeCount: visits.filter((v) => v.status === 'active').length,
      completedCount: visits.filter((v) => v.status === 'completed').length,
      totalDistanceKm: Math.round(visits.reduce((sum, v) => sum + (v.distanceKm || 0), 0) * 100) / 100,
      avgDurationMinutes: (() => {
        const done = visits.filter((v) => v.status === 'completed' && v.durationMinutes > 0);
        if (!done.length) return 0;
        return Math.round(done.reduce((sum, v) => sum + v.durationMinutes, 0) / done.length);
      })(),
    };

    res.json({ success: true, visits, activeMine, summary, isManager: manager });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.checkInVisit = async (req, res) => {
  try {
    const companyId = await getTenantCompanyId(req.user);
    const {
      prospectName,
      prospectPhone = '',
      purpose = 'sales_pitch',
      leadId = null,
      clientId = null,
      location = {},
      notes = '',
    } = req.body || {};

    if (!prospectName || !String(prospectName).trim()) {
      return res.status(400).json({ success: false, message: 'Prospect / Client name is required' });
    }

    const existingActive = await FieldVisit.findOne({
      ...(companyId ? { company: companyId } : {}),
      user: req.user._id,
      status: 'active',
    });
    if (existingActive) {
      return res.status(400).json({
        success: false,
        message: `You already have an active check-in at "${existingActive.prospectName}". Check out first.`,
      });
    }

    const emp = await Employee.findOne({ user: req.user._id, deletedAt: null }).select('_id').lean();
    const checkInLoc = cleanGeo(location);

    // Calculate distance from this user's previous check-in today
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const prevVisit = await FieldVisit.findOne({
      ...(companyId ? { company: companyId } : {}),
      user: req.user._id,
      checkInAt: { $gte: startOfDay },
      'checkInLocation.lat': { $ne: null },
    }).sort({ checkInAt: -1 }).lean();

    const distanceKm = prevVisit
      ? haversineKm(prevVisit.checkInLocation?.lat, prevVisit.checkInLocation?.lng, checkInLoc.lat, checkInLoc.lng)
      : 0;

    const visit = await FieldVisit.create({
      company: companyId || null,
      user: req.user._id,
      employee: emp?._id || null,
      lead: leadId && mongoose.isValidObjectId(leadId) ? leadId : null,
      client: clientId && mongoose.isValidObjectId(clientId) ? clientId : null,
      prospectName: String(prospectName).trim(),
      prospectPhone: String(prospectPhone || '').trim(),
      purpose,
      status: 'active',
      checkInAt: new Date(),
      checkInLocation: checkInLoc,
      distanceKm,
      notes: String(notes || '').trim(),
    });

    emitTenantEvent(companyId, 'fieldvisit.checkedin', {
      title: `${req.user.name || 'Rep'} checked in at ${visit.prospectName}`,
      subtitle: checkInLoc.address || (checkInLoc.lat ? `GPS ${checkInLoc.lat.toFixed(4)}, ${checkInLoc.lng.toFixed(4)}` : 'Location recorded'),
      actionUrl: '/sales/field-visits',
    });

    res.status(201).json({ success: true, visit });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.checkOutVisit = async (req, res) => {
  try {
    const companyId = await getTenantCompanyId(req.user);
    const visit = await FieldVisit.findOne({
      _id: req.params.id,
      ...(companyId ? { company: companyId } : {}),
    });
    if (!visit) {
      return res.status(404).json({ success: false, message: 'Field visit not found' });
    }
    if (!isManagerOrAdmin(req.user) && visit.user.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Not authorized to check out this visit' });
    }
    if (visit.status !== 'active') {
      return res.status(400).json({ success: false, message: 'Visit is already closed' });
    }

    const { location = {}, outcome = '', notes = '', nextFollowUpDate = null } = req.body || {};
    const now = new Date();
    const durationMinutes = Math.max(1, Math.round((now.getTime() - new Date(visit.checkInAt).getTime()) / 60000));

    visit.status = 'completed';
    visit.checkOutAt = now;
    visit.durationMinutes = durationMinutes;
    visit.checkOutLocation = cleanGeo(location);
    visit.outcome = outcome || '';
    if (notes) visit.notes = String(notes).trim();
    if (nextFollowUpDate) visit.nextFollowUpDate = new Date(nextFollowUpDate);

    await visit.save();

    // Sync remark onto linked lead if present
    if (visit.lead) {
      const lead = await Lead.findById(visit.lead);
      if (lead) {
        const remarkText = `[Field Visit - ${durationMinutes}m] Outcome: ${visit.outcome || 'completed'}. ${visit.notes || ''}`.trim();
        await recordLeadRemarkAndFollowUp({
          lead,
          user: req.user,
          content: remarkText,
          remarkType: 'meeting',
          nextFollowUpDate: visit.nextFollowUpDate,
          createFollowUpTask: Boolean(visit.nextFollowUpDate),
        }).catch(() => {});
      }
    }

    emitTenantEvent(companyId, 'fieldvisit.checkedout', {
      title: `Visit completed: ${visit.prospectName}`,
      subtitle: `${req.user.name || 'Rep'} · ${durationMinutes} min · ${visit.outcome || 'Done'}`,
      actionUrl: '/sales/field-visits',
    });

    res.json({ success: true, visit });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.exportFieldVisitsCsv = async (req, res) => {
  try {
    const companyId = await getTenantCompanyId(req.user);
    const manager = isManagerOrAdmin(req.user);
    const filter = {};
    if (companyId) filter.company = companyId;
    if (!manager) filter.user = req.user._id;

    const visits = await FieldVisit.find(filter).populate('user', 'name email').sort({ checkInAt: -1 }).limit(1000).lean();
    const header = ['Date', 'Rep', 'Prospect', 'Phone', 'Purpose', 'Status', 'Duration (min)', 'Distance (km)', 'Outcome', 'GPS Lat', 'GPS Lng', 'Notes'];
    const rows = visits.map((v) => [
      csvEscape(v.checkInAt ? new Date(v.checkInAt).toISOString() : ''),
      csvEscape(v.user?.name || ''),
      csvEscape(v.prospectName),
      csvEscape(v.prospectPhone),
      csvEscape(v.purpose),
      csvEscape(v.status),
      csvEscape(v.durationMinutes || 0),
      csvEscape(v.distanceKm || 0),
      csvEscape(v.outcome || ''),
      csvEscape(v.checkInLocation?.lat ?? ''),
      csvEscape(v.checkInLocation?.lng ?? ''),
      csvEscape(v.notes || ''),
    ].join(','));

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="field-visits.csv"');
    res.send([header.join(','), ...rows].join('\n'));
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
