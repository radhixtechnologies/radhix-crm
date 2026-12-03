const crypto = require('crypto');
const mongoose = require('mongoose');
const Company = require('../models/Company');
const IndustryBooking = require('../models/IndustryBooking');
const RealEstateProperty = require('../models/RealEstateProperty');
const Course = require('../models/Course');
const TravelPackage = require('../models/TravelPackage');
const SalonService = require('../models/SalonService');
const FollowUp = require('../models/FollowUp');
const Employee = require('../models/Employee');
const Notification = require('../models/Notification');
const { INDUSTRY_PRESETS, getIndustryPreset } = require('../utils/industryPresets');
const { intakeLeadWithRouting } = require('../utils/leadIntake');
const { getTenantCompanyId } = require('../utils/tenantHelper');
const { persistAndSyncWhatsAppMessage } = require('./whatsappInboxController');
const { getEffectiveAiConfig, initiateAiCallForLead } = require('../services/aiCallingService');
const runIndustryRetentionReminders = require('../jobs/industryRetentionReminders');
const { collectRetentionCandidates } = runIndustryRetentionReminders;

const sendError = (res, err) => {
  if (err?.name === 'ValidationError') {
    const msg = Object.values(err.errors || {}).map((e) => e.message).join(', ') || err.message;
    return res.status(400).json({ success: false, message: msg });
  }
  if (err?.name === 'CastError') {
    return res.status(400).json({ success: false, message: 'Invalid ID format' });
  }
  return res.status(err.statusCode || 500).json({ success: false, message: err.message });
};

const resolvePublicCompany = async ({ companyId, slug } = {}) => {
  if (companyId && mongoose.isValidObjectId(companyId)) {
    const found = await Company.findById(companyId).select('name logo branding address phone email owner industry').lean();
    if (found) return found;
  }
  if (slug) {
    const found = await Company.findOne({ slug: String(slug).toLowerCase().trim() })
      .select('name logo branding address phone email owner industry')
      .lean();
    if (found) return found;
  }
  return Company.findOne().sort({ createdAt: 1 }).select('name logo branding address phone email owner industry').lean();
};

exports.getIndustryPresets = (req, res) => {
  res.json({ success: true, data: INDUSTRY_PRESETS });
};

exports.getPublicBookingConfig = async (req, res) => {
  try {
    const vertical = req.params.vertical ? String(req.params.vertical).toLowerCase() : '';
    const company = await resolvePublicCompany({
      companyId: req.query?.companyId,
      slug: req.query?.slug,
    });

    const preset = vertical ? getIndustryPreset(vertical) : null;
    const companyScope = company?._id ? { company: company._id } : {};
    let liveOptions = [];

    if (vertical === 'real-estate') {
      const props = await RealEstateProperty.find({ ...companyScope, status: 'available' })
        .sort({ createdAt: -1 })
        .limit(12)
        .select('title price city propertyType')
        .lean();
      liveOptions = props.map((p) => `${p.title} (${p.city} - ₹${Number(p.price || 0).toLocaleString('en-IN')})`);
    } else if (vertical === 'institute') {
      const courses = await Course.find({ ...companyScope, isActive: true }).limit(12).select('name baseFee').lean();
      liveOptions = courses.map((c) => `${c.name} Demo`);
    } else if (vertical === 'travel') {
      const pkgs = await TravelPackage.find({ ...companyScope, active: true }).limit(12).select('name destination durationDays').lean();
      liveOptions = pkgs.map((p) => `${p.name} (${p.destination})`);
    } else if (vertical === 'salon') {
      const svcs = await SalonService.find({ ...companyScope, active: true }).limit(15).select('name durationMinutes price').lean();
      liveOptions = svcs.map((s) => `${s.name} (₹${s.price})`);
    }

    res.json({
      success: true,
      data: {
        company: {
          name: company?.branding?.companyDisplayName || company?.name || 'Radhix Business Cloud',
          logo: company?.branding?.logo || company?.logo || '',
          tagline: company?.branding?.tagline || '',
          phone: company?.branding?.supportPhone || company?.phone || '',
          email: company?.branding?.supportEmail || company?.email || '',
        },
        selectedVertical: preset,
        allVerticals: INDUSTRY_PRESETS,
        liveOptions,
      },
    });
  } catch (error) {
    sendError(res, error);
  }
};

exports.createPublicBooking = async (req, res) => {
  try {
    const {
      vertical = 'general',
      serviceName,
      preferredDate,
      timeSlot,
      customerName,
      customerPhone,
      customerEmail = '',
      notes = '',
      companyId,
      slug,
    } = req.body || {};

    if (!customerName?.trim() || !customerPhone?.trim() || !preferredDate || !timeSlot?.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Name, phone number, preferred date and time slot are required',
      });
    }

    const company = await resolvePublicCompany({
      companyId: companyId || req.query?.companyId,
      slug: slug || req.query?.slug,
    });
    const preset = getIndustryPreset(vertical);
    const cleanDate = new Date(preferredDate);
    if (Number.isNaN(cleanDate.getTime())) {
      return res.status(400).json({ success: false, message: 'Invalid preferred date' });
    }

    const summaryText = `Online ${preset.name} booking for "${serviceName || preset.suggestedServices[0]}" on ${cleanDate.toLocaleDateString('en-IN')} at ${timeSlot}${notes ? ` — Note: ${notes}` : ''}`;

    const { lead } = await intakeLeadWithRouting({
      leadFields: {
        name: customerName.trim(),
        phone: customerPhone.trim(),
        email: customerEmail.trim(),
        industry: preset.name,
        source: 'website',
        leadTemperature: 'hot',
        isInstituteInquiry: preset.id === 'institute',
        followUpDate: cleanDate,
        followUpTime: timeSlot,
        notes: [{ content: summaryText, addedBy: null }],
      },
      companyId: company?._id || null,
      sourceLabel: `Booking (${preset.shortName || preset.name})`,
      summaryNote: summaryText,
    });

    const confirmationCode = `BK-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const booking = await IndustryBooking.create({
      tenantCompany: company?._id || null,
      lead: lead._id,
      confirmationCode,
      vertical: preset.id,
      serviceName: serviceName?.trim() || preset.suggestedServices[0],
      preferredDate: cleanDate,
      timeSlot: timeSlot.trim(),
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      customerEmail: customerEmail.trim(),
      notes: notes.trim(),
      status: 'pending',
      assignedTo: lead.assignedTo || null,
    });

    // Schedule FollowUp task cleanly
    await FollowUp.create({
      type: 'lead',
      relatedId: lead._id,
      title: `${preset.emoji} Online Booking: ${booking.serviceName} (${confirmationCode})`,
      description: summaryText,
      scheduledDate: cleanDate,
      scheduledTime: timeSlot.trim(),
      typeOfFollowUp: vertical === 'real-estate' ? 'meeting' : 'call',
      status: 'pending',
      assignedTo: lead.assignedTo || null,
      company: company?._id || null,
      createdBy: lead.createdBy || company?.owner || null,
    }).catch(() => {});

    // Send instant WhatsApp confirmation & log to Inbox thread
    const companyDisplay = company?.branding?.companyDisplayName || company?.name || 'Radhix Team';
    const waConfirmMsg = `Namaste ${booking.customerName} ji! ${companyDisplay} me aapka "${booking.serviceName}" slot (${cleanDate.toLocaleDateString('en-IN')} at ${booking.timeSlot}) receive ho gaya hai. Booking Ref: ${confirmationCode}.`;
    await persistAndSyncWhatsAppMessage({
      tenantCompany: company?._id || null,
      lead,
      phone: booking.customerPhone,
      contactName: booking.customerName,
      direction: 'outbound',
      body: waConfirmMsg,
      status: 'sent',
    }).catch(() => {});

    // Bell Notification to assignee / owner
    let notifyUserId = company?.owner || null;
    if (lead.assignedTo) {
      const emp = await Employee.findById(lead.assignedTo).select('user').lean();
      if (emp?.user) notifyUserId = emp.user;
    }
    if (notifyUserId) {
      Notification.create({
        user: notifyUserId,
        title: `${preset.emoji} New Online Booking (${confirmationCode})`,
        message: `${booking.customerName} booked ${booking.serviceName} for ${cleanDate.toLocaleDateString('en-IN')} (${booking.timeSlot})`,
        type: 'success',
        actionUrl: '/industry/automation',
      }).catch(() => {});
    }

    // Optional instant AI Confirmation Call if enabled
    getEffectiveAiConfig({ companyId: company?._id })
      .then((aiCfg) => {
        if (aiCfg?.enabled && aiCfg?.autoCallNewLeads) {
          return initiateAiCallForLead({
            lead,
            companyId: company?._id,
            customScript: `Confirm ${booking.customerName}'s ${booking.serviceName} booking for ${cleanDate.toLocaleDateString('en-IN')} at ${booking.timeSlot}. ${preset.aiScript}`,
          });
        }
        return null;
      })
      .catch(() => {});

    res.status(201).json({
      success: true,
      data: booking,
      message: `Booking confirmed! Reference Code: ${confirmationCode}`,
    });
  } catch (error) {
    sendError(res, error);
  }
};

exports.getIndustryAutomationDashboard = async (req, res) => {
  try {
    const companyId = await getTenantCompanyId(req.user);
    const roleSlug = typeof req.user?.role === 'object' ? req.user.role?.slug : req.user?.role;
    const isSuperAdmin = roleSlug === 'super_admin';

    if (!isSuperAdmin && !companyId) {
      return res.json({
        success: true,
        data: {
          presets: INDUSTRY_PRESETS,
          bookings: [],
          retention: { expiringGymMembers: [], dueInstallments: [], serviceDueJobs: [], upcomingBookings: [] },
        },
      });
    }

    const { vertical = '' } = req.query;
    const bookingQuery = {};
    if (vertical) bookingQuery.vertical = vertical;
    if (!isSuperAdmin && companyId) bookingQuery.tenantCompany = companyId;

    const [bookings, retention] = await Promise.all([
      IndustryBooking.find(bookingQuery)
        .populate('lead', 'name status leadTemperature')
        .sort({ createdAt: -1 })
        .limit(50)
        .lean(),
      collectRetentionCandidates(isSuperAdmin ? null : companyId),
    ]);

    res.json({
      success: true,
      data: {
        presets: INDUSTRY_PRESETS,
        bookings,
        retention,
      },
    });
  } catch (error) {
    sendError(res, error);
  }
};

exports.updateBookingStatus = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid booking ID' });
    }
    const { status } = req.body || {};
    if (!['pending', 'confirmed', 'completed', 'cancelled'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid booking status' });
    }

    const companyId = await getTenantCompanyId(req.user);
    const roleSlug = typeof req.user?.role === 'object' ? req.user.role?.slug : req.user?.role;
    const query = { _id: req.params.id };
    if (roleSlug !== 'super_admin') {
      if (!companyId) return res.status(403).json({ success: false, message: 'Tenant organization required' });
      query.tenantCompany = companyId;
    }

    const booking = await IndustryBooking.findOneAndUpdate(
      query,
      { status },
      { new: true }
    );
    if (!booking) return res.status(404).json({ success: false, message: 'Booking not found' });

    if (status === 'confirmed') {
      await persistAndSyncWhatsAppMessage({
        tenantCompany: booking.tenantCompany,
        phone: booking.customerPhone,
        contactName: booking.customerName,
        direction: 'outbound',
        body: `✅ Confirmed! Namaste ${booking.customerName} ji, aapka slot "${booking.serviceName}" (${new Date(booking.preferredDate).toLocaleDateString('en-IN')} at ${booking.timeSlot}, Ref: ${booking.confirmationCode}) confirm ho gaya hai.`,
        status: 'sent',
      }).catch(() => {});
    }

    res.json({ success: true, data: booking, message: `Booking marked as ${status}` });
  } catch (error) {
    sendError(res, error);
  }
};

exports.triggerRetentionRemindersNow = async (req, res) => {
  try {
    const companyId = await getTenantCompanyId(req.user);
    const roleSlug = typeof req.user?.role === 'object' ? req.user.role?.slug : req.user?.role;
    if (roleSlug !== 'super_admin' && !companyId) {
      return res.status(403).json({ success: false, message: 'Tenant organization required' });
    }
    const company = companyId
      ? await Company.findById(companyId).select('name branding.companyDisplayName').lean()
      : null;
    const result = await runIndustryRetentionReminders({
      companyId: roleSlug === 'super_admin' && !companyId ? null : companyId,
      companyName: company?.branding?.companyDisplayName || company?.name || 'Radhix Technologies',
    });
    res.json({
      success: true,
      data: result,
      message: `Retention sweep finished — ${result.sentCount} new reminder(s) dispatched!`,
    });
  } catch (error) {
    sendError(res, error);
  }
};
