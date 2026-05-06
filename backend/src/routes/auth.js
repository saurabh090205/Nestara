import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { nanoid } from 'nanoid';
import { db } from '../config/db.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { publicUser } from '../utils/formatters.js';

const router = express.Router();

function signToken(user) {
  return jwt.sign(
    { id: user.id, role: user.role },
    process.env.JWT_SECRET || 'dev-secret-change-me',
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
}

router.post('/signup', asyncHandler(async (req, res) => {
  const { name, email, password, phone = '', role = 'customer' } = req.body;
  const safeRole = role === 'seller' ? 'seller' : 'customer';

  if (!name || !email || !password) {
    return res.status(400).json({ success: false, message: 'Name, email and password are required' });
  }

  const [[existing]] = await db().query('SELECT id FROM users WHERE email = ?', [email]);
  if (existing) return res.status(409).json({ success: false, message: 'Email is already registered' });

  const id = nanoid();
  const hash = await bcrypt.hash(password, 10);
  await db().query(
    'INSERT INTO users (id, name, email, password_hash, phone, role) VALUES (?, ?, ?, ?, ?, ?)',
    [id, name, email.toLowerCase(), hash, phone, safeRole]
  );

  const [[user]] = await db().query('SELECT id, name, email, phone, role, status, created_at FROM users WHERE id = ?', [id]);
  res.status(201).json({ success: true, token: signToken(user), user: publicUser(user) });
}));

router.post('/login', asyncHandler(async (req, res) => {
  const { email, password, role } = req.body;
  if (!email || !password) {
    return res.status(400).json({ success: false, message: 'Email and password are required' });
  }

  const [[user]] = await db().query('SELECT * FROM users WHERE email = ?', [email.toLowerCase()]);
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    return res.status(401).json({ success: false, message: 'Invalid email or password' });
  }
  if (user.status !== 'active') return res.status(403).json({ success: false, message: 'Account is blocked' });
  if (role && user.role !== role) return res.status(403).json({ success: false, message: `This account is not a ${role}` });

  res.json({ success: true, token: signToken(user), user: publicUser(user) });
}));

router.get('/me', requireAuth, asyncHandler(async (req, res) => {
  res.json({ success: true, user: publicUser(req.user) });
}));

router.put('/profile', requireAuth, asyncHandler(async (req, res) => {
  const { name, phone = '' } = req.body;
  if (!name) return res.status(400).json({ success: false, message: 'Name is required' });

  await db().query('UPDATE users SET name = ?, phone = ? WHERE id = ?', [name, phone, req.user.id]);
  const [[user]] = await db().query('SELECT id, name, email, phone, role, status, created_at FROM users WHERE id = ?', [req.user.id]);
  res.json({ success: true, message: 'Profile updated', user: publicUser(user) });
}));

router.put('/password', requireAuth, asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  if (!currentPassword || !newPassword) {
    return res.status(400).json({ success: false, message: 'Current and new password are required' });
  }

  const [[user]] = await db().query('SELECT password_hash FROM users WHERE id = ?', [req.user.id]);
  if (!(await bcrypt.compare(currentPassword, user.password_hash))) {
    return res.status(400).json({ success: false, message: 'Current password is incorrect' });
  }

  await db().query('UPDATE users SET password_hash = ? WHERE id = ?', [await bcrypt.hash(newPassword, 10), req.user.id]);
  res.json({ success: true, message: 'Password updated' });
}));

export default router;
