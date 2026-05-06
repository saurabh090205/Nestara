import express from 'express';
import bcrypt from 'bcryptjs';
import { nanoid } from 'nanoid';
import { db } from '../config/db.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { publicUser } from '../utils/formatters.js';

const router = express.Router();
router.use(requireAuth, requireRole('seller'));

router.get('/stats', asyncHandler(async (_req, res) => {
  const [[customers]] = await db().query("SELECT COUNT(*) AS count FROM users WHERE role = 'customer'");
  const [[sellers]] = await db().query("SELECT COUNT(*) AS count FROM users WHERE role = 'seller'");
  const [[products]] = await db().query('SELECT COUNT(*) AS count FROM products');
  const [[orders]] = await db().query('SELECT COUNT(*) AS count, COALESCE(SUM(total_amount), 0) AS sales FROM orders');
  res.json({
    success: true,
    stats: {
      customers: customers.count,
      sellers: sellers.count,
      products: products.count,
      orders: orders.count,
      totalSales: Number(orders.sales || 0),
      totalProfit: Number(orders.sales || 0) * 0.2
    }
  });
}));

router.get('/users', asyncHandler(async (req, res) => {
  const role = req.query.role === 'seller' ? 'seller' : 'customer';
  const [rows] = await db().query('SELECT id, name, email, phone, role, status, created_at FROM users WHERE role = ? ORDER BY created_at DESC', [role]);
  res.json({ success: true, users: rows.map(publicUser) });
}));

router.post('/users', asyncHandler(async (req, res) => {
  const { name, email, password, phone = '', role = 'customer' } = req.body;
  const safeRole = role === 'seller' ? 'seller' : 'customer';
  if (!name || !email || !password) {
    return res.status(400).json({ success: false, message: 'Name, email and password are required' });
  }

  const [[existing]] = await db().query('SELECT id FROM users WHERE email = ?', [email.toLowerCase()]);
  if (existing) return res.status(409).json({ success: false, message: 'Email is already registered' });

  const id = nanoid();
  await db().query(
    'INSERT INTO users (id, name, email, password_hash, phone, role) VALUES (?, ?, ?, ?, ?, ?)',
    [id, name.trim(), email.toLowerCase().trim(), await bcrypt.hash(password, 10), phone, safeRole]
  );
  const [[user]] = await db().query('SELECT id, name, email, phone, role, status, created_at FROM users WHERE id = ?', [id]);
  res.status(201).json({ success: true, user: publicUser(user) });
}));

router.patch('/users/:id/status', asyncHandler(async (req, res) => {
  if (req.params.id === req.user.id) {
    return res.status(400).json({ success: false, message: 'You cannot change your own manager status' });
  }
  const status = req.body.status === 'blocked' ? 'blocked' : 'active';
  await db().query('UPDATE users SET status = ? WHERE id = ?', [status, req.params.id]);
  res.json({ success: true, message: 'User status updated' });
}));

export default router;
