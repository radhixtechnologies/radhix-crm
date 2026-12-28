const crypto = require('crypto');
const mongoose = require('mongoose');
const ServiceJob = require('../models/ServiceJob');
const { applyTenantScope, getTenantCompanyId } = require('../utils/tenantHelper');

const generateOtp = () => String(crypto.randomInt(1000, 9999));

exports.listJobs = async (req, res) => {
  try {
    const scope = await applyTenantScope({}, req.user, 'default');
    const jobs = await ServiceJob.find(scope).sort({ scheduledDate: 1, createdAt: -1 }).lean();
    res.json({ success: true, data: jobs });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createJob = async (req, res) => {
  try {
    const { customerName, customerPhone = '', address = '', serviceType = 'AMC Visit', technicianName = '', scheduledDate, checklist = [], notes = '' } = req.body || {};
    if (!customerName) return res.status(400).json({ success: false, message: 'Customer name is required.' });
    const companyId = await getTenantCompanyId(req.user);
    const jobNumber = `SRV-${new Date().getFullYear()}-${String(Date.now()).slice(-5)}`;
    const cleanChecklist = (Array.isArray(checklist) ? checklist : String(checklist || '').split('\n'))
      .map((item) => (typeof item === 'string' ? item.trim() : String(item?.label || '').trim()))
      .filter(Boolean)
      .map((label) => ({ label, done: false }));

    const doc = await ServiceJob.create({
      company: companyId || null,
      jobNumber,
      customerName: String(customerName).trim(),
      customerPhone: String(customerPhone).trim(),
      address: String(address).trim(),
      serviceType: String(serviceType || 'AMC Visit').trim(),
      technicianName: String(technicianName).trim(),
      scheduledDate: scheduledDate ? new Date(scheduledDate) : new Date(),
      checklist: cleanChecklist,
      notes: String(notes).trim(),
      createdBy: req.user._id,
    });
    res.status(201).json({ success: true, message: `Service Job ${jobNumber} dispatched!`, data: doc });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.toggleChecklistItem = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid id.' });
    const idx = Number(req.body?.index);
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const job = await ServiceJob.findOne(scoped);
    if (!job || !job.checklist[idx]) return res.status(404).json({ success: false, message: 'Job or checklist item not found.' });
    job.checklist[idx].done = !job.checklist[idx].done;
    if (job.status === 'scheduled') job.status = 'in_progress';
    await job.save();
    res.json({ success: true, data: job });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.generateCompletionOtp = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid id.' });
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const job = await ServiceJob.findOne(scoped);
    if (!job) return res.status(404).json({ success: false, message: 'Service job not found.' });
    const otp = generateOtp();
    job.completionOtp = otp;
    job.status = 'in_progress';
    await job.save();
    res.json({ success: true, message: `Customer sign-off OTP generated: ${otp}`, data: { otp } });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.verifyOtpAndComplete = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid id.' });
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const job = await ServiceJob.findOne(scoped).select('+completionOtp');
    if (!job) return res.status(404).json({ success: false, message: 'Service job not found.' });
    const supplied = String(req.body?.otp || '').trim();
    if (!job.completionOtp || supplied !== job.completionOtp) {
      return res.status(400).json({ success: false, message: 'Invalid completion OTP.' });
    }
    job.status = 'completed';
    job.otpVerifiedAt = new Date();
    job.completionOtp = '';
    await job.save();
    res.json({ success: true, message: `Job ${job.jobNumber} signed off & completed!`, data: job });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.deleteJob = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid id.' });
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const deleted = await ServiceJob.findOneAndDelete(scoped);
    if (!deleted) return res.status(404).json({ success: false, message: 'Job not found.' });
    res.json({ success: true, message: 'Service job deleted.' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
