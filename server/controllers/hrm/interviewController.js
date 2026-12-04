const mongoose = require('mongoose');
const Interview = require('../../models/Interview');
const JobApplication = require('../../models/JobApplication');
const logActivity = require('../../utils/activityLogger');
const { applyTenantScope, getTenantCompanyId } = require('../../utils/tenantHelper');

// @desc    Schedule an interview
// @route   POST /api/hrm/interviews
// @access  Private
exports.scheduleInterview = async (req, res) => {
  try {
    const {
      applicationId,
      type,
      scheduledDate,
      scheduledTime,
      location,
      meetingLink,
      interviewers,
    } = req.body;

    if (!mongoose.isValidObjectId(applicationId)) {
      return res.status(400).json({ success: false, message: 'Invalid application id' });
    }
    const application = await JobApplication.findOne(await applyTenantScope({ _id: applicationId }, req.user, 'default'));
    if (!application) {
      return res.status(404).json({
        success: false,
        message: 'Job application not found',
      });
    }

    const companyId = await getTenantCompanyId(req.user);
    const interview = await Interview.create({
      company: companyId || application.company || null,
      application: applicationId,
      type,
      scheduledDate,
      scheduledTime,
      location,
      meetingLink,
      interviewers,
      scheduledBy: req.user._id,
    });

    // Update application status
    application.status = 'interview';
    application.atsStage = type === 'technical' ? 'technical_interview' :
      type === 'hr' ? 'hr_interview' :
        type === 'final' ? 'final_interview' : 'phone_screening';
    if (!application.interviewHistory) {
      application.interviewHistory = [];
    }
    application.interviewHistory.push({
      interviewId: interview._id,
      type,
      date: scheduledDate,
      status: 'scheduled',
    });
    await application.save();

    await logActivity(req.user._id, 'scheduled_interview', `Scheduled ${type} interview for ${application.applicantName}`);

    res.status(201).json({
      success: true,
      data: interview,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Get all interviews
// @route   GET /api/hrm/interviews
// @access  Private
exports.getInterviews = async (req, res) => {
  try {
    const { status, applicationId, date } = req.query;
    let query = {};

    if (status) query.status = status;
    if (applicationId && mongoose.isValidObjectId(applicationId)) query.application = applicationId;
    if (date) {
      const startDate = new Date(date);
      const endDate = new Date(date);
      endDate.setDate(endDate.getDate() + 1);
      query.scheduledDate = { $gte: startDate, $lt: endDate };
    }

    query = await applyTenantScope(query, req.user, 'default');

    const interviews = await Interview.find(query)
      .populate('application', 'applicantName email phone')
      .populate('interviewers.user', 'name email')
      .populate('scheduledBy', 'name email')
      .populate('evaluatedBy', 'name email')
      .sort({ scheduledDate: 1 })
      .lean();

    res.status(200).json({
      success: true,
      count: interviews.length,
      data: interviews,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Get single interview
// @route   GET /api/hrm/interviews/:id
// @access  Private
exports.getInterview = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid interview id' });
    }
    const interview = await Interview.findOne(await applyTenantScope({ _id: req.params.id }, req.user, 'default'))
      .populate('application')
      .populate('interviewers.user', 'name email')
      .populate('scheduledBy', 'name email')
      .populate('evaluatedBy', 'name email');

    if (!interview) {
      return res.status(404).json({
        success: false,
        message: 'Interview not found',
      });
    }

    res.status(200).json({
      success: true,
      data: interview,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Update interview
// @route   PUT /api/hrm/interviews/:id
// @access  Private
exports.updateInterview = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid interview id' });
    }
    const filter = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const interview = await Interview.findOne(filter);

    if (!interview) {
      return res.status(404).json({
        success: false,
        message: 'Interview not found',
      });
    }

    const updates = { ...(req.body || {}) };
    delete updates._id;
    delete updates.company;
    delete updates.scheduledBy;
    const updated = await Interview.findOneAndUpdate(
      filter,
      updates,
      { new: true, runValidators: true }
    )
      .populate('application')
      .populate('interviewers.user', 'name email');

    await logActivity(req.user._id, 'updated_interview', `Updated interview ${interview._id}`);

    res.status(200).json({
      success: true,
      data: updated,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Submit interview evaluation
// @route   POST /api/hrm/interviews/:id/evaluate
// @access  Private
exports.evaluateInterview = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid interview id' });
    }
    const interview = await Interview.findOne(await applyTenantScope({ _id: req.params.id }, req.user, 'default'));

    if (!interview) {
      return res.status(404).json({
        success: false,
        message: 'Interview not found',
      });
    }

    interview.evaluation = req.body.evaluation;
    interview.status = 'completed';
    interview.evaluatedBy = req.user._id;
    interview.evaluatedAt = Date.now();

    await interview.save();

    // Update application evaluation
    const application = await JobApplication.findById(interview.application);
    if (application) {
      application.evaluation = {
        rating: req.body.evaluation.overallRating,
        strengths: req.body.evaluation.strengths,
        weaknesses: req.body.evaluation.areasForImprovement,
        fitScore: calculateFitScore(req.body.evaluation),
        recommendation: req.body.evaluation.recommendation,
      };

      const historyItem = (application.interviewHistory || []).find(
        h => String(h.interviewId) === String(interview._id)
      );
      if (historyItem) {
        historyItem.status = 'completed';
        historyItem.rating = req.body.evaluation.overallRating;
      }

      await application.save();
    }

    await logActivity(req.user._id, 'evaluated_interview', `Evaluated interview ${interview._id}`);

    res.status(200).json({
      success: true,
      data: interview,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Cancel/Reschedule interview
// @route   PUT /api/hrm/interviews/:id/reschedule
// @access  Private
exports.rescheduleInterview = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid interview id' });
    }
    const { scheduledDate, scheduledTime, reason } = req.body;

    const interview = await Interview.findOne(await applyTenantScope({ _id: req.params.id }, req.user, 'default'));

    if (!interview) {
      return res.status(404).json({
        success: false,
        message: 'Interview not found',
      });
    }

    interview.scheduledDate = scheduledDate;
    interview.scheduledTime = scheduledTime;
    interview.status = 'rescheduled';
    if (reason) interview.evaluation = { ...(interview.evaluation || {}), notes: reason };

    await interview.save();

    await logActivity(req.user._id, 'rescheduled_interview', `Rescheduled interview ${interview._id}`);

    res.status(200).json({
      success: true,
      data: interview,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};


// Helper function
function calculateFitScore(evaluation) {
  const scores = [
    evaluation.technicalSkills || 0,
    evaluation.communication || 0,
    evaluation.problemSolving || 0,
    evaluation.culturalFit || 0,
  ];
  const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
  return Math.round(avg * 2);
}

// @desc    Get my scheduled interviews (for employees)
// @route   GET /api/hrm/interviews/my-interviews
// @access  Private
exports.getMyInterviews = async (req, res) => {
  try {
    const filter = await applyTenantScope({
      'interviewers.user': req.user._id,
      status: { $in: ['scheduled', 'in_progress'] }
    }, req.user, 'default');
    const interviews = await Interview.find(filter)
      .populate({
        path: 'application',
        select: 'applicantName email phone jobPosting',
        populate: {
          path: 'jobPosting',
          select: 'title'
        }
      })
      .sort({ scheduledDate: 1 });

    res.status(200).json({
      success: true,
      count: interviews.length,
      data: interviews
    });
  } catch (error) {
    console.error('Error fetching my interviews:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch interviews',
      error: error.message
    });
  }
};
