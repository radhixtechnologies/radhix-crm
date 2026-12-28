const crypto = require('crypto');
const mongoose = require('mongoose');
const LmsCourse = require('../../models/LmsCourse');
const LmsAttempt = require('../../models/LmsAttempt');
const { applyTenantScope, getTenantCompanyId } = require('../../utils/tenantHelper');

const gradeQuiz = (questions = [], answers = [], passingPercent = 60) => {
  const total = questions.length;
  if (total === 0) return { totalQuestions: 0, correctCount: 0, scorePercent: 100, passed: true };
  let correct = 0;
  questions.forEach((q, idx) => {
    if (Number(answers[idx]) === Number(q.correctIndex)) correct += 1;
  });
  const scorePercent = Math.round((correct / total) * 100);
  return { totalQuestions: total, correctCount: correct, scorePercent, passed: scorePercent >= passingPercent };
};

exports.gradeQuiz = gradeQuiz;

exports.getOverview = async (req, res) => {
  try {
    const scope = await applyTenantScope({}, req.user, 'default');
    const [rawCourses, myAttempts] = await Promise.all([
      LmsCourse.find(scope).sort({ createdAt: -1 }).lean(),
      LmsAttempt.find({ ...scope, user: req.user._id }).populate('course', 'title category').sort({ completedAt: -1 }).lean(),
    ]);
    // Strip correctIndex so learners taking quizzes never receive answer keys
    const courses = rawCourses.map((c) => ({
      ...c,
      questions: (c.questions || []).map(({ prompt, options, _id }) => ({ _id, prompt, options })),
    }));
    res.json({ success: true, data: { courses, myAttempts } });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createCourse = async (req, res) => {
  try {
    const { title, category = 'Onboarding', summary = '', content = '', videoUrl = '', passingPercent = 60, questions = [] } = req.body || {};
    if (!title) return res.status(400).json({ success: false, message: 'Course title is required.' });
    const companyId = await getTenantCompanyId(req.user);
    const cleanQuestions = (Array.isArray(questions) ? questions : [])
      .filter((q) => q?.prompt && Array.isArray(q?.options) && q.options.length >= 2)
      .map((q) => ({
        prompt: String(q.prompt).trim(),
        options: q.options.map((o) => String(o).trim()).filter(Boolean),
        correctIndex: Math.max(0, Math.min(q.options.length - 1, Number(q.correctIndex) || 0)),
      }));
    const safeVideo = videoUrl && /^https?:\/\//i.test(String(videoUrl).trim()) ? String(videoUrl).trim() : '';
    const course = await LmsCourse.create({
      company: companyId || null,
      title: String(title).trim(),
      category: String(category).trim(),
      summary: String(summary).trim(),
      content: String(content),
      videoUrl: safeVideo,
      passingPercent: Math.max(10, Math.min(100, Number(passingPercent) || 60)),
      questions: cleanQuestions,
      createdBy: req.user._id,
    });
    res.status(201).json({ success: true, message: `Course "${course.title}" published!`, data: course });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.submitQuiz = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid course id.' });
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const course = await LmsCourse.findOne(scoped).lean();
    if (!course) return res.status(404).json({ success: false, message: 'Course not found.' });

    const answers = Array.isArray(req.body?.answers) ? req.body.answers : [];
    const graded = gradeQuiz(course.questions || [], answers, course.passingPercent || 60);
    const certificateCode = graded.passed ? `CERT-${new Date().getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}` : '';
    const attempt = await LmsAttempt.create({
      company: course.company || null,
      course: course._id,
      user: req.user._id,
      learnerName: req.user.name || req.user.email || 'Employee',
      ...graded,
      certificateCode,
    });

    res.status(201).json({
      success: true,
      message: graded.passed
        ? `Passed with ${graded.scorePercent}%! Certificate ${certificateCode} issued.`
        : `Scored ${graded.scorePercent}% (need ${course.passingPercent}% to pass). Try again!`,
      data: attempt,
    });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.deleteCourse = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid id.' });
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const deleted = await LmsCourse.findOneAndDelete(scoped);
    if (!deleted) return res.status(404).json({ success: false, message: 'Course not found.' });
    res.json({ success: true, message: 'Course deleted.' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
