import express from 'express';
import crypto from 'crypto';
import Razorpay from 'razorpay';
import { nanoid } from 'nanoid';
import { db } from '../config/db.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { publicOrder } from '../utils/formatters.js';
import { sendOrderConfirmationEmail } from '../utils/mailer.js';

const router = express.Router();
router.use(requireAuth);

// Lazily initialise Razorpay so the server still boots without keys
function getRazorpay() {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret || keyId.includes('XXXX')) {
    throw new Error('Razorpay keys are not configured. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET to .env');
  }
  return new Razorpay({ key_id: keyId, key_secret: keySecret });
}

// ─── helpers ────────────────────────────────────────────────────────────────

async function orderItems(orderId) {
  const [items] = await db().query(
    'SELECT product_id, seller_id, name, image, price, quantity FROM order_items WHERE order_id = ?',
    [orderId]
  );
  return items.map((item) => ({
    productId: item.product_id,
    sellerId: item.seller_id,
    name: item.name,
    image: item.image,
    price: Number(item.price),
    quantity: Number(item.quantity)
  }));
}

async function getOrderForUser(orderId, user) {
  const params = [orderId];
  let where = 'id = ?';
  if (user.role === 'customer') {
    where += ' AND user_id = ?';
    params.push(user.id);
  } else if (user.role === 'seller') {
    where += ` AND EXISTS (
      SELECT 1 FROM order_items oi
      LEFT JOIN products p ON p.id = oi.product_id
      WHERE oi.order_id = orders.id AND (oi.seller_id = ? OR p.seller_id = ?)
    )`;
    params.push(user.id, user.id);
  }
  const [[order]] = await db().query(`SELECT * FROM orders WHERE ${where}`, params);
  if (!order) return null;
  return publicOrder(order, await orderItems(order.id));
}

/** Normalise cart items and compute totals — shared by both routes */
async function buildOrderData(rawItems, connection) {
  const productIds = rawItems
    .map((i) => i.productId || i.product_id || i.id || i._id)
    .filter(Boolean);

  const [products] = productIds.length
    ? await connection.query(
        `SELECT id, name, image, price, seller_id FROM products WHERE id IN (${productIds.map(() => '?').join(',')})`,
        productIds
      )
    : [[]];

  const productMap = new Map(products.map((p) => [p.id, p]));

  const normalized = rawItems.map((item) => {
    const pid = item.productId || item.product_id || item.id || item._id || null;
    const matched = productMap.get(pid);
    const src = matched || item;
    return {
      productId: matched ? matched.id : null,
      sellerId: matched ? matched.seller_id : null,
      name: src.name || item.name || 'Product',
      image: src.image || item.image || '',
      price: Number(src.price || item.price || 0),
      quantity: Math.max(Number(item.quantity || 1), 1)
    };
  });

  const subtotal = normalized.reduce((s, i) => s + i.price * i.quantity, 0);
  const gst = Number((subtotal * 0.18).toFixed(2));
  const deliveryFee = subtotal >= 50000 ? 0 : 99;
  const totalAmount = Number((subtotal + gst + deliveryFee).toFixed(2));

  return { normalized, subtotal, gst, deliveryFee, totalAmount };
}

// ─── STEP 1 ─ Create a Razorpay order (called before showing the payment UI) ─

router.post('/create-razorpay-order', asyncHandler(async (req, res) => {
  const connection = await db().getConnection();
  try {
    // Resolve items
    let rawItems = Array.isArray(req.body.items) ? req.body.items : [];
    if (!rawItems.length) {
      const [cartRows] = await connection.query(
        `SELECT ci.product_id AS productId, ci.quantity, p.name, p.image, p.price
         FROM cart_items ci JOIN products p ON p.id = ci.product_id WHERE ci.user_id = ?`,
        [req.user.id]
      );
      rawItems = cartRows;
    }
    if (!rawItems.length) {
      return res.status(400).json({ success: false, message: 'Cart is empty' });
    }

    const { totalAmount } = await buildOrderData(rawItems, connection);

    // Razorpay amount is in paise (1 INR = 100 paise)
    const razorpayOrder = await getRazorpay().orders.create({
      amount: Math.round(totalAmount * 100),
      currency: 'INR',
      receipt: `rcpt_${nanoid(10)}`
    });

    res.json({
      success: true,
      razorpayOrderId: razorpayOrder.id,
      amount: razorpayOrder.amount,          // paise
      currency: razorpayOrder.currency,
      keyId: process.env.RAZORPAY_KEY_ID
    });
  } finally {
    connection.release();
  }
}));

// ─── STEP 2 ─ Verify Razorpay payment & create the confirmed DB order ────────

router.post('/verify-payment', asyncHandler(async (req, res) => {
  const {
    razorpay_order_id,
    razorpay_payment_id,
    razorpay_signature,
    items: rawItems,
    shipping,
    paymentMethod
  } = req.body;

  if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
    return res.status(400).json({ success: false, message: 'Missing Razorpay payment details' });
  }

  // Verify HMAC-SHA256 signature
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  const expectedSig = crypto
    .createHmac('sha256', keySecret)
    .update(`${razorpay_order_id}|${razorpay_payment_id}`)
    .digest('hex');

  if (expectedSig !== razorpay_signature) {
    return res.status(400).json({ success: false, message: 'Payment verification failed — invalid signature' });
  }

  // Signature is valid → create the order in DB
  const connection = await db().getConnection();
  try {
    await connection.beginTransaction();

    let items = Array.isArray(rawItems) ? rawItems : [];
    if (!items.length) {
      const [cartRows] = await connection.query(
        `SELECT ci.product_id AS productId, ci.quantity, p.name, p.image, p.price
         FROM cart_items ci JOIN products p ON p.id = ci.product_id WHERE ci.user_id = ?`,
        [req.user.id]
      );
      items = cartRows;
    }

    if (!items.length) {
      await connection.rollback();
      return res.status(400).json({ success: false, message: 'No items to order' });
    }

    const { normalized, subtotal, gst, deliveryFee, totalAmount } = await buildOrderData(items, connection);

    const id = nanoid();
    const orderNumber = `ORD-${nanoid(9).toUpperCase()}`;

    await connection.query(
      `INSERT INTO orders
       (id, order_number, user_id, status, subtotal, gst, delivery_fee, total_amount,
        payment_method, payment_status, razorpay_order_id, razorpay_payment_id, shipping_json)
       VALUES (?, ?, ?, 'confirmed', ?, ?, ?, ?, ?, 'paid', ?, ?, ?)`,
      [
        id, orderNumber, req.user.id,
        subtotal, gst, deliveryFee, totalAmount,
        paymentMethod || 'card',
        razorpay_order_id,
        razorpay_payment_id,
        JSON.stringify(shipping || {})
      ]
    );

    await connection.query(
      'INSERT INTO order_items (order_id, product_id, seller_id, name, image, price, quantity) VALUES ?',
      [normalized.map((i) => [id, i.productId, i.sellerId, i.name, i.image, i.price, i.quantity])]
    );

    await connection.query('DELETE FROM cart_items WHERE user_id = ?', [req.user.id]);
    await connection.commit();

    const confirmedOrder = await getOrderForUser(id, req.user);

    // Send confirmation email (fire-and-forget)
    const emailTo = req.body.shipping?.email || req.user.email;
    if (emailTo) {
      sendOrderConfirmationEmail({
        to: emailTo,
        customerName: req.user.name,
        order: {
          ...confirmedOrder,
          items: await orderItems(id),
          shipping: req.body.shipping || {}
        }
      });
    }

    res.status(201).json({
      success: true,
      message: 'Payment verified and order confirmed',
      order: confirmedOrder
    });
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
}));

// ─── COD order (no Razorpay) ─────────────────────────────────────────────────

router.post('/cod', asyncHandler(async (req, res) => {
  const connection = await db().getConnection();
  try {
    await connection.beginTransaction();

    let items = Array.isArray(req.body.items) ? req.body.items : [];
    if (!items.length) {
      const [cartRows] = await connection.query(
        `SELECT ci.product_id AS productId, ci.quantity, p.name, p.image, p.price
         FROM cart_items ci JOIN products p ON p.id = ci.product_id WHERE ci.user_id = ?`,
        [req.user.id]
      );
      items = cartRows;
    }

    if (!items.length) {
      await connection.rollback();
      return res.status(400).json({ success: false, message: 'No items to order' });
    }

    const { normalized, subtotal, gst, deliveryFee, totalAmount } = await buildOrderData(items, connection);

    const id = nanoid();
    const orderNumber = `ORD-${nanoid(9).toUpperCase()}`;

    await connection.query(
      `INSERT INTO orders
       (id, order_number, user_id, status, subtotal, gst, delivery_fee, total_amount,
        payment_method, payment_status, shipping_json)
       VALUES (?, ?, ?, 'pending', ?, ?, ?, ?, 'cod', 'pending', ?)`,
      [id, orderNumber, req.user.id, subtotal, gst, deliveryFee, totalAmount, JSON.stringify(req.body.shipping || {})]
    );

    await connection.query(
      'INSERT INTO order_items (order_id, product_id, seller_id, name, image, price, quantity) VALUES ?',
      [normalized.map((i) => [id, i.productId, i.sellerId, i.name, i.image, i.price, i.quantity])]
    );

    await connection.query('DELETE FROM cart_items WHERE user_id = ?', [req.user.id]);
    await connection.commit();

    const codOrder = await getOrderForUser(id, req.user);

    // Send confirmation email (fire-and-forget)
    const emailTo = req.body.shipping?.email || req.user.email;
    if (emailTo) {
      sendOrderConfirmationEmail({
        to: emailTo,
        customerName: req.user.name,
        order: {
          ...codOrder,
          items: await orderItems(id),
          shipping: req.body.shipping || {}
        }
      });
    }

    res.status(201).json({
      success: true,
      message: 'COD order placed',
      order: codOrder
    });
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
}));

// ─── Keep old POST / for backward compat (marks payment_status pending) ──────

router.post('/', asyncHandler(async (req, res) => {
  const connection = await db().getConnection();
  try {
    await connection.beginTransaction();

    let items = Array.isArray(req.body.items) ? req.body.items : [];
    if (!items.length) {
      const [cartRows] = await connection.query(
        `SELECT ci.product_id AS productId, ci.quantity, p.name, p.image, p.price
         FROM cart_items ci JOIN products p ON p.id = ci.product_id WHERE ci.user_id = ?`,
        [req.user.id]
      );
      items = cartRows;
    }

    if (!items.length) {
      await connection.rollback();
      return res.status(400).json({ success: false, message: 'No items to order' });
    }

    const { normalized, subtotal, gst, deliveryFee, totalAmount } = await buildOrderData(items, connection);

    const id = nanoid();
    const orderNumber = `ORD-${nanoid(9).toUpperCase()}`;

    await connection.query(
      `INSERT INTO orders
       (id, order_number, user_id, status, subtotal, gst, delivery_fee, total_amount,
        payment_method, payment_status, shipping_json)
       VALUES (?, ?, ?, 'pending', ?, ?, ?, ?, ?, 'pending', ?)`,
      [
        id, orderNumber, req.user.id,
        subtotal, gst, deliveryFee, totalAmount,
        req.body.paymentMethod || 'card',
        JSON.stringify(req.body.shipping || {})
      ]
    );

    await connection.query(
      'INSERT INTO order_items (order_id, product_id, seller_id, name, image, price, quantity) VALUES ?',
      [normalized.map((i) => [id, i.productId, i.sellerId, i.name, i.image, i.price, i.quantity])]
    );

    await connection.query('DELETE FROM cart_items WHERE user_id = ?', [req.user.id]);
    await connection.commit();

    res.status(201).json({ success: true, message: 'Order placed', order: await getOrderForUser(id, req.user) });
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
}));

// ─── Read routes ──────────────────────────────────────────────────────────────

router.get('/my', asyncHandler(async (req, res) => {
  const [orders] = await db().query('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC', [req.user.id]);
  const result = [];
  for (const order of orders) result.push(publicOrder(order, await orderItems(order.id)));
  res.json({ success: true, orders: result });
}));

router.get('/seller', requireRole('seller'), asyncHandler(async (req, res) => {
  const [rows] = await db().query(
    `SELECT DISTINCT o.* FROM orders o
     JOIN order_items oi ON oi.order_id = o.id
     LEFT JOIN products p ON p.id = oi.product_id
     ORDER BY o.created_at DESC`
  );
  const result = [];
  for (const order of rows) result.push(publicOrder(order, await orderItems(order.id)));
  res.json({ success: true, orders: result });
}));

router.get('/:id', asyncHandler(async (req, res) => {
  const order = await getOrderForUser(req.params.id, req.user);
  if (!order) return res.status(404).json({ success: false, message: 'Order not found' });
  res.json({ success: true, order });
}));

router.patch('/:id/status', requireRole('seller'), asyncHandler(async (req, res) => {
  const allowed = ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled'];
  if (!allowed.includes(req.body.status)) {
    return res.status(400).json({ success: false, message: 'Invalid status' });
  }
  await db().query('UPDATE orders SET status = ? WHERE id = ?', [req.body.status, req.params.id]);
  res.json({ success: true, order: await getOrderForUser(req.params.id, req.user) });
}));

export default router;
