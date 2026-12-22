const request = require('supertest');
const app = require('./app');

let userCounter = 0;

const registerUser = async (overrides = {}) => {
  userCounter += 1;
  const payload = {
    name: `Test User ${userCounter}`,
    email: `user${userCounter}@example.com`,
    password: 'Password123!',
    ...overrides,
  };

  const res = await request(app).post('/api/auth/register').send(payload);
  return {
    res,
    user: res.body.user,
    token: res.body.token,
    credentials: payload,
  };
};

module.exports = { registerUser };
