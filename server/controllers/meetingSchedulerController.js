const mongoose = require('mongoose');
const MeetingLink = require('../models/MeetingLink');
const MeetingBooking = require('../models/MeetingBooking');
const { applyTenantScope, getTenantCompanyId } = require('../utils/tenantHelper');
const { intakeLeadWithRouting } = require('../utils/leadIntake');

const slugify = (v) => String(v || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50);

exports.listMeetingLinks = async (req, res) => {
  try {
    const query = await applyTenantScope({}, req.user, 'default');
    const [links, bookings] = await Promise.all([
      MeetingLink.find(query).populate('owner', 'name email').sort({ createdAt: -1 }).lean(),
      MeetingBooking.find(query).populate('meetingLink', 'title slug').sort({ createdAt: -1 }).limit(100).lean(),
    ]);
    res.json({ success: true, data: { links, bookings } });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createMeetingLink = async (req, res) => {
  try {
    const { title, slug, description, durationMinutes = 30, meetingMode = 'google_meet', meetingUrl = '', availableSlots } = req.body || {};
    if (!title || !String(title).trim()) return res.status(400).json({ success: false, message: 'Title is required.' });
    const base = slugify(slug || title) || `meet-${Date.now()}`;
    const exists = await MeetingLink.exists({ slug: base });
    const finalSlug = exists ? `${base}-${Math.random().toString(36).slice(2, 6)}` : base;
    const companyId = await getTenantCompanyId(req.user);

    const slots = Array.isArray(availableSlots) && availableSlots.length
      ? availableSlots
      : ['10:00', '11:30', '14:00', '15:30', '17:00'];

    const doc = await MeetingLink.create({
      company: companyId || null,
      owner: req.user._id,
      slug: finalSlug,
      title: String(title).trim(),
      description: String(description || '').trim(),
      durationMinutes: Math.max(10, Number(durationMinutes) || 30),
      meetingMode: ['google_meet', 'zoom', 'phone', 'office'].includes(meetingMode) ? meetingMode : 'google_meet',
      meetingUrl: String(meetingUrl || '').trim(),
      availableSlots: slots,
    });
    res.status(201).json({ success: true, message: `Booking link "/meet/${doc.slug}" created!`, data: doc });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.deleteMeetingLink = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid id' });
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const deleted = await MeetingLink.findOneAndDelete(scoped);
    if (!deleted) return res.status(404).json({ success: false, message: 'Meeting link not found' });
    res.json({ success: true, message: 'Meeting link deleted.' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.getPublicMeetingLink = async (req, res) => {
  try {
    const slug = slugify(req.params.slug);
    const link = await MeetingLink.findOne({ slug, isActive: true })
      .populate('owner', 'name')
      .select('slug title description durationMinutes meetingMode availableSlots owner')
      .lean();
    if (!link) return res.status(404).json({ success: false, message: 'Booking link not found or inactive.' });
    res.json({ success: true, data: link });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.bookPublicSlot = async (req, res) => {
  try {
    const slug = slugify(req.params.slug);
    const link = await MeetingLink.findOne({ slug, isActive: true });
    if (!link) return res.status(404).json({ success: false, message: 'Booking link not found.' });
    const { guestName, guestEmail = '', guestPhone, date, slotTime, notes = '' } = req.body || {};
    if (!guestName || !guestPhone || !date || !slotTime) {
      return res.status(400).json({ success: false, message: 'Name, phone, date, and slot time are required.' });
    }

    const booking = await MeetingBooking.create({
      company: link.company || null,
      meetingLink: link._id,
      hostUser: link.owner,
      guestName: String(guestName).trim(),
      guestEmail: String(guestEmail || '').trim().toLowerCase(),
      guestPhone: String(guestPhone).trim(),
      date: String(date),
      slotTime: String(slotTime),
      notes: String(notes || '').trim(),
    });
    link.bookingsCount = (link.bookingsCount || 0) + 1;
    await link.save();

    await intakeLeadWithRouting({
      companyId: link.company || null,
      sourceLabel: `Scheduler:${link.slug}`,
      summaryNote: `Booked ${date} at ${slotTime} (${link.title}). ${notes}`,
      leadFields: {
        name: String(guestName).trim(),
        phone: String(guestPhone).trim(),
        email: String(guestEmail || '').trim().toLowerCase(),
        source: 'website',
        status: 'qualified',
        notes: [{ content: `Meeting booked: ${link.title} on ${date} at ${slotTime}\n${notes}`, addedBy: null }],
      },
    }).catch(() => {});

    res.status(201).json({
      success: true,
      message: `Meeting confirmed for ${date} at ${slotTime}!`,
      data: booking,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
