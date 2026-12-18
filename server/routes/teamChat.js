const router = require('express').Router();
const mongoose = require('mongoose');
const { rateLimit } = require('express-rate-limit');
const { protect, checkModuleAccess } = require('../middlewares/auth');
const { asyncHandler } = require('../utils/asyncHandler');
const { getTenantCompanyId } = require('../utils/tenantHelper');

const schema = new mongoose.Schema({
  company: { type: mongoose.Schema.Types.ObjectId, required: true },
  author: { type: mongoose.Schema.Types.ObjectId, required: true },
  name: { type: String, required: true },
  text: { type: String, required: true, maxlength: 2000 },
  nonce: { type: String, required: true },
}, { timestamps: true });
schema.index({ company: 1, createdAt: -1, _id: -1 });
schema.index({ company: 1, author: 1, nonce: 1 }, { unique: true });
const Message = mongoose.model('TeamMessage', schema);

async function companyFor(user) {
  if ((user.role?.slug || user.role) === 'super_admin') return user.company?._id || user.company || null;
  return getTenantCompanyId(user);
}

async function list(req, res) {
  const company = await companyFor(req.user);
  if (!company) return res.status(403).json({ message: 'Join a company to use team chat.' });
  if (req.query?.latest === '1') {
    const recent = await Message.findOne({ company, author: { $ne: req.user._id } })
      .sort({ createdAt: -1, _id: -1 }).select('_id').lean();
    return res.json({ success: true, data: recent });
  }
  const messages = await Message.find({ company }).sort({ createdAt: -1, _id: -1 })
    .limit(100).select('name author text createdAt').lean();
  return res.json({ success: true, data: messages.reverse() });
}

async function send(req, res) {
  const company = await companyFor(req.user);
  if (!company) return res.status(403).json({ message: 'Company required' });
  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
  const nonce = req.body?.nonce;
  if (!text || text.length > 2000 || typeof nonce !== 'string' || !/^[a-f0-9-]{36}$/i.test(nonce)) {
    return res.status(400).json({ message: 'Invalid chat message' });
  }
  const key = { company, author: req.user._id, nonce };
  const row = await Message.findOneAndUpdate(key, {
    $setOnInsert: { ...key, text, name: req.user.name || 'Team member', createdAt: new Date() },
  }, { upsert: true, new: true, runValidators: true, timestamps: false }).select('name author text createdAt');
  if (row.text !== text) return res.status(409).json({ message: 'Message ID already used' });
  return res.json({ success: true, data: row });
}

router.use(protect, checkModuleAccess('employee'), (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
router.get('/', asyncHandler(list));
router.post('/', rateLimit({ windowMs: 60000, limit: 30, keyGenerator: req => String(req.user._id) }), asyncHandler(send));
module.exports = router;
module.exports.handlers = { list, send };
