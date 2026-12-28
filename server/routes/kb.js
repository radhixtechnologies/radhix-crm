const express = require('express');
const rateLimit = require('express-rate-limit');
const router = express.Router();
const { protect, authorize } = require('../middlewares/auth');
const ctrl = require('../controllers/kbController');

const voteLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 60 });

// Public knowledge base routes BEFORE protect
router.get('/public', ctrl.listPublicArticles);
router.get('/public/:slug', ctrl.getPublicArticle);
router.post('/public/:slug/vote', voteLimiter, ctrl.votePublicArticle);

router.use(protect);
router.get('/', ctrl.listArticles);
router.post('/', authorize('super_admin', 'admin', 'support_manager', 'hrm_admin'), ctrl.createArticle);
router.put('/:id', authorize('super_admin', 'admin', 'support_manager', 'hrm_admin'), ctrl.updateArticle);
router.delete('/:id', authorize('super_admin', 'admin', 'support_manager'), ctrl.deleteArticle);

module.exports = router;
