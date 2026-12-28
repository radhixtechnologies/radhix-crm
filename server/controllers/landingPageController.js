const mongoose = require('mongoose');
const LandingPage = require('../models/LandingPage');
const { applyTenantScope, getTenantCompanyId } = require('../utils/tenantHelper');
const { intakeLeadWithRouting } = require('../utils/leadIntake');

const slugify = (val) =>
  String(val || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);

exports.listLandingPages = async (req, res) => {
  try {
    const query = await applyTenantScope({}, req.user, 'default');
    const pages = await LandingPage.find(query).sort({ createdAt: -1 }).lean();
    res.json({ success: true, data: pages });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createLandingPage = async (req, res) => {
  try {
    const { title, slug, headline, subheadline, template, ctaText, primaryColor, features, thankYouMessage, isPublished } = req.body || {};
    if (!title || !String(title).trim()) {
      return res.status(400).json({ success: false, message: 'Page title is required.' });
    }
    const baseSlug = slugify(slug || title) || `page-${Date.now()}`;
    const exists = await LandingPage.exists({ slug: baseSlug });
    const finalSlug = exists ? `${baseSlug}-${Math.random().toString(36).slice(2, 6)}` : baseSlug;
    const companyId = await getTenantCompanyId(req.user);

    const page = await LandingPage.create({
      company: companyId || null,
      slug: finalSlug,
      title: String(title).trim(),
      headline: String(headline || title).trim(),
      subheadline: String(subheadline || '').trim(),
      template: ['real_estate', 'agency', 'clinic', 'coaching', 'general'].includes(template) ? template : 'general',
      ctaText: String(ctaText || 'Request Free Callback').trim(),
      primaryColor: /^#[0-9a-fA-F]{3,8}$/.test(primaryColor || '') ? primaryColor : '#4f46e5',
      features: Array.isArray(features) ? features.map((f) => String(f).trim()).filter(Boolean).slice(0, 8) : [],
      thankYouMessage: String(thankYouMessage || 'Thank you! Our team will contact you shortly.').trim(),
      isPublished: isPublished !== false,
      createdBy: req.user._id,
    });
    res.status(201).json({ success: true, message: `Landing page "/p/${page.slug}" published!`, data: page });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.deleteLandingPage = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid id' });
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const deleted = await LandingPage.findOneAndDelete(scoped);
    if (!deleted) return res.status(404).json({ success: false, message: 'Landing page not found' });
    res.json({ success: true, message: 'Landing page deleted.' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.getPublicLandingPage = async (req, res) => {
  try {
    const slug = slugify(req.params.slug);
    const page = await LandingPage.findOneAndUpdate(
      { slug, isPublished: true },
      { $inc: { viewsCount: 1 } },
      { new: true }
    ).select('slug title headline subheadline template ctaText primaryColor features thankYouMessage viewsCount leadsCount').lean();
    if (!page) return res.status(404).json({ success: false, message: 'Landing page not found.' });
    res.json({ success: true, data: page });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.submitPublicLandingLead = async (req, res) => {
  try {
    const slug = slugify(req.params.slug);
    const page = await LandingPage.findOne({ slug, isPublished: true }).lean();
    if (!page) return res.status(404).json({ success: false, message: 'Landing page not found.' });

    const { name, phone, email, message = '' } = req.body || {};
    if (!name || (!phone && !email)) {
      return res.status(400).json({ success: false, message: 'Name and phone or email are required.' });
    }

    await intakeLeadWithRouting({
      companyId: page.company || null,
      sourceLabel: `LandingPage:${page.slug}`,
      summaryNote: message ? String(message).slice(0, 400) : `Submitted from /p/${page.slug}`,
      leadFields: {
        name: String(name).trim().slice(0, 120),
        phone: String(phone || '').trim().slice(0, 40),
        email: String(email || '').trim().toLowerCase().slice(0, 160),
        source: 'website',
        status: 'new',
        notes: [{ content: `Landing page: ${page.title} (/p/${page.slug})\n${message}`, addedBy: null }],
      },
    });
    await LandingPage.findByIdAndUpdate(page._id, { $inc: { leadsCount: 1 } });

    res.status(201).json({ success: true, message: page.thankYouMessage || 'Submitted!' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
