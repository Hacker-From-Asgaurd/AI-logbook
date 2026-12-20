const bcrypt = require('bcryptjs');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const { signToken } = require('../utils/token');

const INVALID_CREDENTIALS = 'Invalid email or password';

// Compared against when the email is unknown, so response time does not
// reveal whether the account exists.
const DUMMY_HASH = bcrypt.hashSync('dummy-password', 10);

const register = async ({ name, email, password }) => {
  try {
    const user = await User.create({ name, email, password });
    return { user, token: signToken(user) };
  } catch (err) {
    if (err.code === 11000) throw new ApiError(409, 'Email already registered');
    if (err.name === 'ValidationError') throw new ApiError(400, err.message);
    throw err;
  }
};

const login = async ({ email, password }) => {
  const user = await User.findOne({ email }).select('+password');
  const matches = await bcrypt.compare(password, user ? user.password : DUMMY_HASH);

  if (!user || !matches) throw new ApiError(401, INVALID_CREDENTIALS);

  return { user, token: signToken(user) };
};

module.exports = { register, login };
