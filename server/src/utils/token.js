const jwt = require('jsonwebtoken');

const getSecret = () => {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET is not set');
  return secret;
};

const signToken = (user) =>
  jwt.sign({ sub: user.id }, getSecret(), {
    algorithm: 'HS256',
    expiresIn: process.env.JWT_EXPIRES_IN || '1d',
  });

const verifyToken = (token) =>
  jwt.verify(token, getSecret(), { algorithms: ['HS256'] });

module.exports = { signToken, verifyToken };
