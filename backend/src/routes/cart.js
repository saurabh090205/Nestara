import express from 'express';
import { db } from '../config/db.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { publicProduct } from '../utils/formatters.js';

const router = express.Router();
router.use(requireAuth);

async function getCart(userId) {
  const [rows] = await db().query(
    `SELECT ci.quantity, p.*
     FROM cart_items ci
     JOIN products p ON p.id = ci.product_id
     WHERE ci.user_id = ?
     ORDER BY ci.updated_at DESC`,
    [userId]
  );

  const items = rows.map((row) => ({
    productId: row.id,
    quantity: Number(row.quantity),
    product: publicProduct(row),
    name: row.name,
    price: Number(row.price),
    image: row.image
  }));
  const total = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  return { items, total };
}

router.get('/', asyncHandler(async (req, res) => {
  res.json({ success: true, cart: await getCart(req.user.id) });
}));

router.post('/add', asyncHandler(async (req, res) => {
  const { productId, quantity = 1 } = req.body;
  if (!productId) return res.status(400).json({ success: false, message: 'Product is required' });

  const [[product]] = await db().query('SELECT id FROM products WHERE id = ?', [productId]);
  if (!product) return res.status(404).json({ success: false, message: 'Product not found' });

  await db().query(
    `INSERT INTO cart_items (user_id, product_id, quantity)
     VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE quantity = quantity + VALUES(quantity)`,
    [req.user.id, productId, Math.max(Number(quantity), 1)]
  );

  res.json({ success: true, message: 'Added to cart', cart: await getCart(req.user.id) });
}));

router.post('/sync', asyncHandler(async (req, res) => {
  const items = Array.isArray(req.body.items) ? req.body.items : [];
  for (const item of items) {
    const productId = item.productId || item.id;
    const quantity = Math.max(Number(item.quantity || 1), 1);
    if (!productId) continue;
    const [[product]] = await db().query('SELECT id FROM products WHERE id = ?', [productId]);
    if (!product) continue;
    await db().query(
      `INSERT INTO cart_items (user_id, product_id, quantity)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE quantity = quantity + VALUES(quantity)`,
      [req.user.id, productId, quantity]
    );
  }
  res.json({ success: true, cart: await getCart(req.user.id) });
}));

router.put('/:productId', asyncHandler(async (req, res) => {
  const quantity = Math.max(Number(req.body.quantity || 1), 1);
  const [result] = await db().query('UPDATE cart_items SET quantity = ? WHERE user_id = ? AND product_id = ?', [quantity, req.user.id, req.params.productId]);
  if (!result.affectedRows) return res.status(404).json({ success: false, message: 'Cart item not found' });
  res.json({ success: true, cart: await getCart(req.user.id) });
}));

router.delete('/remove/:productId', asyncHandler(async (req, res) => {
  await db().query('DELETE FROM cart_items WHERE user_id = ? AND product_id = ?', [req.user.id, req.params.productId]);
  res.json({ success: true, cart: await getCart(req.user.id) });
}));

router.delete('/', asyncHandler(async (req, res) => {
  await db().query('DELETE FROM cart_items WHERE user_id = ?', [req.user.id]);
  res.json({ success: true, cart: { items: [], total: 0 } });
}));

export default router;
