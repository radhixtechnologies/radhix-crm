const mongoose = require('mongoose');
const ClinicToken = require('../../models/ClinicToken');
const HealthcarePatient = require('../../models/HealthcarePatient');
const Company = require('../../models/Company');
const { getTenantCompanyId } = require('../../utils/tenantHelper');
const { emitTenantEvent } = require('../../utils/realtimeHub');

const todayKey = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

exports.getQueueBoard = async (req, res) => {
  try {
    const companyId = await getTenantCompanyId(req.user);
    const tokenDate = /^\d{4}-\d{2}-\d{2}$/.test(req.query.date || '') ? req.query.date : todayKey();

    const [tokens, patients, company] = await Promise.all([
      ClinicToken.find({
        tokenDate,
        ...(companyId ? { company: companyId } : {}),
      })
        .sort({ tokenNumber: 1 })
        .lean(),
      HealthcarePatient.find({
        ...(companyId ? { company: companyId } : {}),
        status: 'active',
      })
        .select('name phone gender')
        .limit(100)
        .lean()
        .catch(() => []),
      companyId ? Company.findById(companyId).select('name phone address').lean() : null,
    ]);

    const serving = tokens.find((t) => t.status === 'serving') || null;
    const summary = {
      total: tokens.length,
      waiting: tokens.filter((t) => t.status === 'waiting').length,
      serving: serving ? 1 : 0,
      completed: tokens.filter((t) => t.status === 'completed').length,
      revenue: Math.round(tokens.filter((t) => t.paymentStatus === 'paid').reduce((s, t) => s + (t.feeAmount || 0), 0)),
    };

    res.json({
      success: true,
      tokenDate,
      tokens,
      serving,
      summary,
      patients,
      clinic: {
        name: company?.name || 'Radhix Clinic',
        phone: company?.phone || '',
        address: company?.address?.city || '',
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.issueToken = async (req, res) => {
  try {
    const companyId = await getTenantCompanyId(req.user);
    const tokenDate = todayKey();
    const {
      patientId = null,
      patientName,
      patientPhone = '',
      patientAge = '',
      patientGender = '',
      doctorName = 'General Physician',
      department = 'OPD',
      feeAmount = 0,
      paymentStatus = 'paid',
      vitals = {},
    } = req.body || {};

    if (!patientName || !String(patientName).trim()) {
      return res.status(400).json({ success: false, message: 'Patient name is required' });
    }

    const lastToken = await ClinicToken.findOne({
      tokenDate,
      ...(companyId ? { company: companyId } : {}),
    })
      .sort({ tokenNumber: -1 })
      .select('tokenNumber')
      .lean();

    const tokenNumber = (lastToken?.tokenNumber || 0) + 1;

    const token = await ClinicToken.create({
      company: companyId || null,
      tokenNumber,
      tokenDate,
      patient: patientId && mongoose.isValidObjectId(patientId) ? patientId : null,
      patientName: String(patientName).trim(),
      patientPhone: String(patientPhone || '').trim(),
      patientAge: String(patientAge || '').trim(),
      patientGender: String(patientGender || '').trim(),
      doctorName: String(doctorName || 'General Physician').trim(),
      department: String(department || 'OPD').trim(),
      status: 'waiting',
      feeAmount: Math.max(0, Number(feeAmount) || 0),
      paymentStatus: paymentStatus === 'pending' ? 'pending' : 'paid',
      vitals: {
        bp: String(vitals.bp || '').trim(),
        pulse: String(vitals.pulse || '').trim(),
        temp: String(vitals.temp || '').trim(),
        weight: String(vitals.weight || '').trim(),
      },
      createdBy: req.user._id,
    });

    emitTenantEvent(companyId, 'clinic.token', {
      title: `Token #${tokenNumber} — ${token.patientName}`,
      subtitle: `${token.doctorName} · ${token.department}`,
      actionUrl: '/healthcare/clinic-queue',
    });

    res.status(201).json({ success: true, token });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.updateTokenStatus = async (req, res) => {
  try {
    const companyId = await getTenantCompanyId(req.user);
    const { status, paymentStatus } = req.body || {};
    const token = await ClinicToken.findOne({
      _id: req.params.id,
      ...(companyId ? { company: companyId } : {}),
    });
    if (!token) return res.status(404).json({ success: false, message: 'Token not found' });

    if (status === 'serving') {
      // Auto-complete any other currently serving token for this date & doctor
      await ClinicToken.updateMany(
        {
          ...(companyId ? { company: companyId } : {}),
          tokenDate: token.tokenDate,
          doctorName: token.doctorName,
          status: 'serving',
          _id: { $ne: token._id },
        },
        { $set: { status: 'completed' } }
      );
      token.status = 'serving';
    } else if (['waiting', 'completed', 'skipped'].includes(status)) {
      token.status = status;
    }

    if (paymentStatus && ['pending', 'paid'].includes(paymentStatus)) {
      token.paymentStatus = paymentStatus;
    }

    await token.save();

    emitTenantEvent(companyId, 'clinic.token', {
      title: `Token #${token.tokenNumber} → ${token.status.toUpperCase()}`,
      subtitle: token.patientName,
      actionUrl: '/healthcare/clinic-queue',
    });

    res.json({ success: true, token });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.savePrescription = async (req, res) => {
  try {
    const companyId = await getTenantCompanyId(req.user);
    const token = await ClinicToken.findOne({
      _id: req.params.id,
      ...(companyId ? { company: companyId } : {}),
    });
    if (!token) return res.status(404).json({ success: false, message: 'Token not found' });

    const { chiefComplaint = '', diagnosis = '', medicines = [], labTests = [], advice = '', followUpDate = null, vitals = null } = req.body || {};
    if (vitals) {
      token.vitals = {
        bp: String(vitals.bp || '').trim(),
        pulse: String(vitals.pulse || '').trim(),
        temp: String(vitals.temp || '').trim(),
        weight: String(vitals.weight || '').trim(),
      };
    }

    token.prescription = {
      chiefComplaint: String(chiefComplaint || '').trim(),
      diagnosis: String(diagnosis || '').trim(),
      medicines: (Array.isArray(medicines) ? medicines : [])
        .filter((m) => m?.name && String(m.name).trim())
        .map((m) => ({
          name: String(m.name).trim(),
          dosage: String(m.dosage || '1-0-1').trim(),
          timing: String(m.timing || 'After food').trim(),
          duration: String(m.duration || '5 days').trim(),
        })),
      labTests: (Array.isArray(labTests) ? labTests : String(labTests).split(','))
        .map((t) => String(t || '').trim())
        .filter(Boolean),
      advice: String(advice || '').trim(),
      followUpDate: followUpDate ? new Date(followUpDate) : null,
      issuedAt: new Date(),
    };
    if (token.status === 'waiting' || token.status === 'serving') {
      token.status = 'completed';
    }
    await token.save();

    res.json({ success: true, token });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
