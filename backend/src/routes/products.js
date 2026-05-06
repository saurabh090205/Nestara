import express from 'express';
import { nanoid } from 'nanoid';
import { db } from '../config/db.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { publicProduct } from '../utils/formatters.js';

const router = express.Router();

router.get('/', asyncHandler(async (req, res) => {
  const where = [];
  const params = [];

  if (req.query.featured === 'true') where.push('is_featured = 1');
  if (req.query.category) {
    where.push('category = ?');
    params.push(req.query.category);
  }
  if (req.query.room) {
    where.push('room = ?');
    params.push(req.query.room);
  }
  if (req.query.sellerId) {
    where.push('seller_id = ?');
    params.push(req.query.sellerId);
  }
  if (req.query.search) {
    where.push('(name LIKE ? OR description LIKE ? OR category LIKE ?)');
    const q = `%${req.query.search}%`;
    params.push(q, q, q);
  }

  const limit = Math.min(Number(req.query.limit || 100), 100);
  const sql = `SELECT * FROM products ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY created_at DESC LIMIT ?`;
  const [rows] = await db().query(sql, [...params, limit]);
  res.json({ success: true, products: rows.map(publicProduct) });
}));

router.get('/featured', asyncHandler(async (_req, res) => {
  const [rows] = await db().query('SELECT * FROM products WHERE is_featured = 1 ORDER BY created_at DESC LIMIT 8');
  res.json({ success: true, products: rows.map(publicProduct) });
}));

router.get('/seed', asyncHandler(async (_req, res) => {
  const [rows] = await db().query('SELECT * FROM products ORDER BY created_at DESC');
  res.json({ success: true, message: 'Seed data is available', products: rows.map(publicProduct) });
}));

router.get('/:id', asyncHandler(async (req, res) => {
  const [[product]] = await db().query('SELECT * FROM products WHERE id = ?', [req.params.id]);
  if (!product) return res.status(404).json({ success: false, message: 'Product not found' });
  res.json({ success: true, product: publicProduct(product) });
}));

router.post('/', requireAuth, requireRole('seller'), asyncHandler(async (req, res) => {
  const id = nanoid();
  const {
    name, description = '', price, image = '', material = '', category = '',
    room = '', stock = 25, isFeatured = false, isOnSale = false, discount = 0
  } = req.body;

  const numericPrice = Number(price);
  const numericStock = Number(stock);
  const numericDiscount = Number(discount);
  if (!name || !Number.isFinite(numericPrice) || numericPrice <= 0) {
    return res.status(400).json({ success: false, message: 'A valid name and price are required' });
  }
  if (!Number.isInteger(numericStock) || numericStock < 0) {
    return res.status(400).json({ success: false, message: 'Stock must be a valid non-negative number' });
  }
  if (!Number.isFinite(numericDiscount) || numericDiscount < 0 || numericDiscount > 100) {
    return res.status(400).json({ success: false, message: 'Discount must be between 0 and 100' });
  }

  await db().query(
    `INSERT INTO products
     (id, name, description, price, image, material, category, room, stock, is_featured, is_on_sale, discount_percent, seller_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, name.trim(), description, numericPrice, image, material, category, room, numericStock, Boolean(isFeatured), Boolean(isOnSale), numericDiscount, req.user.id]
  );

  const [[product]] = await db().query('SELECT * FROM products WHERE id = ?', [id]);
  res.status(201).json({ success: true, product: publicProduct(product) });
}));

router.put('/:id', requireAuth, requireRole('seller'), asyncHandler(async (req, res) => {
  const [[existing]] = await db().query('SELECT * FROM products WHERE id = ?', [req.params.id]);
  if (!existing) return res.status(404).json({ success: false, message: 'Product not found' });

  const next = { ...publicProduct(existing), ...req.body };
  const numericPrice = Number(next.price);
  const numericStock = Number(next.stock);
  const numericDiscount = Number(next.discount || 0);
  if (!next.name || !Number.isFinite(numericPrice) || numericPrice <= 0) {
    return res.status(400).json({ success: false, message: 'A valid name and price are required' });
  }
  if (!Number.isInteger(numericStock) || numericStock < 0) {
    return res.status(400).json({ success: false, message: 'Stock must be a valid non-negative number' });
  }
  if (!Number.isFinite(numericDiscount) || numericDiscount < 0 || numericDiscount > 100) {
    return res.status(400).json({ success: false, message: 'Discount must be between 0 and 100' });
  }
  await db().query(
    `UPDATE products SET name=?, description=?, price=?, image=?, material=?, category=?, room=?, stock=?,
     is_featured=?, is_on_sale=?, discount_percent=? WHERE id=?`,
    [
      next.name.trim(), next.description, numericPrice, next.image, next.material, next.category, next.room,
      numericStock, Boolean(next.isFeatured), Boolean(next.isOnSale), numericDiscount, req.params.id
    ]
  );

  const [[product]] = await db().query('SELECT * FROM products WHERE id = ?', [req.params.id]);
  res.json({ success: true, product: publicProduct(product) });
}));

router.delete('/:id', requireAuth, requireRole('seller'), asyncHandler(async (req, res) => {
  const [[existing]] = await db().query('SELECT * FROM products WHERE id = ?', [req.params.id]);
  if (!existing) return res.status(404).json({ success: false, message: 'Product not found' });

  await db().query('DELETE FROM products WHERE id = ?', [req.params.id]);
  res.json({ success: true, message: 'Product deleted' });
}));

export default router;
