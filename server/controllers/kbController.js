const mongoose = require('mongoose');
const KbArticle = require('../models/KbArticle');
const { applyTenantScope, getTenantCompanyId } = require('../utils/tenantHelper');

const slugify = (text) =>
  String(text || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 90) || `article-${Date.now()}`;

exports.listArticles = async (req, res) => {
  try {
    const query = await applyTenantScope({}, req.user, 'default');
    if (req.query.category) query.category = String(req.query.category).trim();
    const articles = await KbArticle.find(query).sort({ updatedAt: -1 }).lean();
    res.json({ success: true, data: articles });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createArticle = async (req, res) => {
  try {
    const { title, category = 'Getting Started', summary = '', content, tags = [], isPublished = true } = req.body || {};
    if (!title || !content) {
      return res.status(400).json({ success: false, message: 'Title and article content are required.' });
    }
    const companyId = await getTenantCompanyId(req.user);
    const baseSlug = slugify(req.body.slug || title);
    const existing = await KbArticle.findOne({ company: companyId || null, slug: baseSlug }).lean();
    const slug = existing ? `${baseSlug}-${Date.now().toString().slice(-4)}` : baseSlug;

    const doc = await KbArticle.create({
      company: companyId || null,
      slug,
      title: String(title).trim(),
      category: String(category || 'Getting Started').trim(),
      summary: String(summary || '').trim(),
      content: String(content),
      tags: Array.isArray(tags) ? tags.map((t) => String(t).trim()).filter(Boolean) : [],
      isPublished: Boolean(isPublished),
      createdBy: req.user._id,
    });
    res.status(201).json({ success: true, message: `Article "${doc.title}" saved!`, data: doc });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.updateArticle = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid article id.' });
    }
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const updates = {};
    for (const key of ['title', 'category', 'summary', 'content']) {
      if (req.body?.[key] !== undefined) updates[key] = String(req.body[key]);
    }
    if (req.body?.isPublished !== undefined) updates.isPublished = Boolean(req.body.isPublished);
    if (Array.isArray(req.body?.tags)) updates.tags = req.body.tags.map((t) => String(t).trim()).filter(Boolean);

    const updated = await KbArticle.findOneAndUpdate(scoped, { $set: updates }, { new: true });
    if (!updated) return res.status(404).json({ success: false, message: 'Article not found.' });
    res.json({ success: true, message: 'Article updated.', data: updated });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.deleteArticle = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid article id.' });
    }
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const deleted = await KbArticle.findOneAndDelete(scoped);
    if (!deleted) return res.status(404).json({ success: false, message: 'Article not found.' });
    res.json({ success: true, message: 'Article deleted.' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Public Knowledge Base endpoints (before protect)
exports.listPublicArticles = async (req, res) => {
  try {
    const filter = { isPublished: true };
    if (req.query.q) {
      const safe = String(req.query.q).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [{ title: new RegExp(safe, 'i') }, { summary: new RegExp(safe, 'i') }, { content: new RegExp(safe, 'i') }];
    }
    if (req.query.category && req.query.category !== 'all') {
      filter.category = String(req.query.category).trim();
    }
    const articles = await KbArticle.find(filter)
      .select('slug title category summary content tags views helpfulYes helpfulNo updatedAt')
      .sort({ views: -1, updatedAt: -1 })
      .limit(100)
      .lean();
    const categories = [...new Set(articles.map((a) => a.category))];
    res.json({ success: true, data: { articles, categories } });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.getPublicArticle = async (req, res) => {
  try {
    const slug = String(req.params.slug || '').trim().toLowerCase();
    const article = await KbArticle.findOneAndUpdate(
      { slug, isPublished: true },
      { $inc: { views: 1 } },
      { new: true }
    ).select('slug title category summary content tags views helpfulYes helpfulNo updatedAt').lean();
    if (!article) return res.status(404).json({ success: false, message: 'Article not found.' });
    res.json({ success: true, data: article });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.votePublicArticle = async (req, res) => {
  try {
    const slug = String(req.params.slug || '').trim().toLowerCase();
    const helpful = req.body?.helpful !== false;
    const field = helpful ? 'helpfulYes' : 'helpfulNo';
    const article = await KbArticle.findOneAndUpdate(
      { slug, isPublished: true },
      { $inc: { [field]: 1 } },
      { new: true }
    ).select('helpfulYes helpfulNo').lean();
    if (!article) return res.status(404).json({ success: false, message: 'Article not found.' });
    res.json({ success: true, message: 'Thanks for your feedback!', data: article });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};
