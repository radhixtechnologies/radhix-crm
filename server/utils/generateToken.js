const jwt = require('jsonwebtoken');
const { getJwtSecret } = require('./jwtSecret');

const generateToken = (id) => {
  return jwt.sign({ id }, getJwtSecret(), {
    jwtid: require('node:crypto').randomUUID(),
    expiresIn: process.env.JWT_EXPIRE || '7d',
  });
};

module.exports = generateToken;
