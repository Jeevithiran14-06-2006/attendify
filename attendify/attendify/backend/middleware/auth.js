const jwt = require('jsonwebtoken');
const env = require('../config/env');
const users = require('../models/userModel');
const { ApiError, asyncHandler } = require('../utils/errors');

module.exports = asyncHandler(async (req, res, next) => {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  if (scheme !== 'Bearer' || !token) throw new ApiError(401, 'Authentication required');

  let payload;
  try {
    payload = jwt.verify(token, env.jwtSecret);
  } catch {
    throw new ApiError(401, 'Session expired. Please sign in again.');
  }

  const user = await users.findById(payload.sub);
  // token_version changes on password change, which signs out older sessions
  if (!user || user.token_version !== payload.version) throw new ApiError(401, 'Session expired. Please sign in again.');

  req.user = { id: user.id, name: user.name, email: user.email };
  next();
});
