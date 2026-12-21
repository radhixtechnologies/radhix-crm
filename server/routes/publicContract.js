const express = require('express');
const router = express.Router();
const { getPublicContract, signPublicContract } = require('../controllers/sales/contractController');

router.get('/:token', getPublicContract);
router.post('/:token/sign', signPublicContract);

module.exports = router;
