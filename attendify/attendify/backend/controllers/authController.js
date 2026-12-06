const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const users = require('../models/userModel');
const { ApiError, asyncHandler } = require('../utils/errors');
const { validate } = require('../utils/validate');
const { verifyFirebaseIdToken } = require('../utils/firebaseVerify');

const signToken = (user) =>
  jwt.sign({ sub: user.id, version: user.token_version }, env.jwtSecret, { expiresIn: env.jwtExpiresIn });
const publicUser = ({ id, name, email }) => ({ id, name, email });

exports.config = (req, res) => {
  res.json({ firebaseEnabled: Boolean(env.firebase.projectId) });
};

exports.login = asyncHandler(async (req, res) => {
  const { email, password } = validate(req.body, {
    email: { type: 'email', required: true },
    password: { type: 'string', required: true, raw: true, max: 72 },
  });
  const user = await users.findByEmail(email);
  if (!user || !(await bcrypt.compare(password, user.password_hash))) throw new ApiError(401, 'Invalid email or password');
  res.json({ token: signToken(user), user: publicUser(user) });
});

exports.firebaseLogin = asyncHandler(async (req, res) => {
  const { idToken } = validate(req.body, {
    idToken: { type: 'string', required: true, raw: true, max: 8192 },
  });
  let claims;
  try {
    claims = await verifyFirebaseIdToken(idToken, env.firebase.projectId);
  } catch (err) {
    throw new ApiError(401, `Firebase authentication failed: ${err.message}`);
  }

  if (
    env.firebase.allowedEmails.length
    && !env.firebase.allowedEmails.includes(claims.email.toLowerCase())
  ) {
    throw new ApiError(403, `${claims.email} is not in FIREBASE_ALLOWED_EMAILS`);
  }

  let user = await users.findByEmail(claims.email);
  if (!user) {
    const randomHash = await bcrypt.hash(crypto.randomBytes(24).toString('hex'), 10);
    await users.create({ name: claims.name, email: claims.email, passwordHash: randomHash });
    user = await users.findByEmail(claims.email);
  }
  res.json({ token: signToken(user), user: publicUser(user) });
});

exports.me = (req, res) => res.json({ user: req.user });

exports.updateProfile = asyncHandler(async (req, res) => {
  const data = validate(req.body, {
    name: { type: 'string', required: true, max: 100 },
    email: { type: 'email', required: true, max: 150 },
  });
  await users.updateProfile(req.user.id, data);
  res.json({ message: 'Profile updated', user: { id: req.user.id, ...data } });
});

exports.changePassword = asyncHandler(async (req, res) => {
  const { current_password, new_password } = validate(req.body, {
    current_password: { type: 'string', required: true, raw: true, max: 72 },
    new_password: { type: 'string', required: true, raw: true, minLength: 8, max: 72 },
  });
  const user = await users.findById(req.user.id);
  if (!(await bcrypt.compare(current_password, user.password_hash))) throw new ApiError(400, 'Current password is incorrect');
  await users.updatePassword(user.id, await bcrypt.hash(new_password, 12));
  // Issue a fresh token so this session stays signed in
  res.json({ message: 'Password changed', token: signToken(await users.findById(user.id)) });
});
