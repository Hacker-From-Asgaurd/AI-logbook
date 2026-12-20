const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const User = require('../models/User');
const { verifyToken } = require('../utils/token');

const TOKEN_ERRORS = ['JsonWebTokenError', 'TokenExpiredError', 'NotBeforeError'];

module.exports = asyncHandler(async (req, res, next) => {
  const [scheme, token] = (req.headers.authorization || '').split(' ');

  if (scheme !== 'Bearer' || !token) {
    throw new ApiError(401, 'Authentication required');
  }

  let payload;
  try {
    payload = verifyToken(token);
  } catch (err) {
    if (TOKEN_ERRORS.includes(err.name)) {
      throw new ApiError(401, 'Invalid or expired token');
    }
    throw err; // e.g. missing JWT_SECRET is a server fault, not a 401
  }

  const user = await User.findById(payload.sub);
  if (!user) throw new ApiError(401, 'Invalid or expired token');

  req.user = user;
  next();
});
