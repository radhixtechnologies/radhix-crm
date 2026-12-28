const express = require('express');
const router = express.Router();
const { protect, checkModuleAccess } = require('../middlewares/auth');
const c = require('../controllers/sales/salesPlaybookController');

router.use(protect, checkModuleAccess('sales'));

router.get('/', c.listPlaybooks);
router.post('/', c.createPlaybook);
router.delete('/:id', c.deletePlaybook);

router.get('/price-book', c.listPriceBook);
router.post('/price-book', c.createPriceBookItem);
router.delete('/price-book/:id', c.deletePriceBookItem);

router.get('/duplicates', c.getDuplicateLeads);
router.post('/merge-leads', c.mergeDuplicateLeads);

router.get('/territories', c.listTerritories);
router.post('/territories', c.createTerritory);
router.delete('/territories/:id', c.deleteTerritory);

module.exports = router;
