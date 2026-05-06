import express from 'express';
import { db } from '../config/db.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { publicProduct } from '../utils/formatters.js';

const router = express.Router();
router.use(requireAuth);

async function getWishlist(userId) {
  const [rows] = await db().query(
    `SELECT p.*, wi.created_at AS wishlisted_at
     FROM wishlist_items wi
     JOIN products p ON p.id = wi.product_id
     WHERE wi.user_id = ?
     ORDER BY wi.created_at DESC`,
    [userId]
  );
  return rows.map((row) => ({ ...publicProduct(row), wishlistedAt: row.wishlisted_at }));
}

// GET all wishlist items
router.get('/', asyncHandler(async (req, res) => {
  res.json({ success: true, wishlist: await getWishlist(req.user.id) });
}));

// POST add a product to wishlist
router.post('/:productId', asyncHandler(async (req, res) => {
  const [[product]] = await db().query('SELECT id FROM products WHERE id = ?', [req.params.productId]);
  if (!product) return res.status(404).json({ success: false, message: 'Product not found' });

  await db().query(
    'INSERT IGNORE INTO wishlist_items (user_id, product_id) VALUES (?, ?)',
    [req.user.id, req.params.productId]
  );

  res.json({ success: true, message: 'Added to wishlist', wishlist: await getWishlist(req.user.id) });
}));

// DELETE remove a product from wishlist
router.delete('/:productId', asyncHandler(async (req, res) => {
  await db().query(
    'DELETE FROM wishlist_items WHERE user_id = ? AND product_id = ?',
    [req.user.id, req.params.productId]
  );
  res.json({ success: true, message: 'Removed from wishlist', wishlist: await getWishlist(req.user.id) });
}));

// POST bulk sync wishlist from localStorage
router.post('/sync', asyncHandler(async (req, res) => {
  const productIds = Array.isArray(req.body.productIds) ? req.body.productIds : [];

  for (const productId of productIds) {
    if (!productId) continue;
    const [[product]] = await db().query('SELECT id FROM products WHERE id = ?', [productId]);
    if (!product) continue;
    await db().query(
      'INSERT IGNORE INTO wishlist_items (user_id, product_id) VALUES (?, ?)',
      [req.user.id, productId]
    );
  }

  res.json({ success: true, wishlist: await getWishlist(req.user.id) });
}));

// DELETE clear entire wishlist
router.delete('/', asyncHandler(async (req, res) => {
  await db().query('DELETE FROM wishlist_items WHERE user_id = ?', [req.user.id]);
  res.json({ success: true, message: 'Wishlist cleared' });
}));

export default router;
