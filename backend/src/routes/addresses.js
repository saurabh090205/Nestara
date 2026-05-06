import express from 'express';
import { nanoid } from 'nanoid';
import { db } from '../config/db.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = express.Router();
router.use(requireAuth);

function publicAddress(row) {
  return {
    id: row.id,
    label: row.label,
    fullName: row.full_name,
    phone: row.phone,
    address: row.address,
    city: row.city,
    state: row.state,
    pincode: row.pincode,
    isDefault: Boolean(row.is_default),
    createdAt: row.created_at
  };
}

// GET all addresses for the logged-in user
router.get('/', asyncHandler(async (req, res) => {
  const [rows] = await db().query(
    'SELECT * FROM user_addresses WHERE user_id = ? ORDER BY is_default DESC, created_at DESC',
    [req.user.id]
  );
  res.json({ success: true, addresses: rows.map(publicAddress) });
}));

// POST create a new address
router.post('/', asyncHandler(async (req, res) => {
  const { label = 'Home', fullName, phone, address, city, state, pincode, isDefault = false } = req.body;

  if (!fullName || !phone || !address || !city || !state || !pincode) {
    return res.status(400).json({ success: false, message: 'All address fields are required' });
  }

  const id = nanoid();

  // If this is set as default, unset all others first
  if (isDefault) {
    await db().query('UPDATE user_addresses SET is_default = 0 WHERE user_id = ?', [req.user.id]);
  }

  // If this is the first address, make it default automatically
  const [[{ count }]] = await db().query(
    'SELECT COUNT(*) AS count FROM user_addresses WHERE user_id = ?',
    [req.user.id]
  );
  const makeDefault = isDefault || count === 0;

  await db().query(
    `INSERT INTO user_addresses (id, user_id, label, full_name, phone, address, city, state, pincode, is_default)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, req.user.id, label, fullName, phone, address, city, state, pincode, makeDefault ? 1 : 0]
  );

  const [[row]] = await db().query('SELECT * FROM user_addresses WHERE id = ?', [id]);
  res.status(201).json({ success: true, address: publicAddress(row) });
}));

// PUT update an existing address
router.put('/:id', asyncHandler(async (req, res) => {
  const [[existing]] = await db().query(
    'SELECT * FROM user_addresses WHERE id = ? AND user_id = ?',
    [req.params.id, req.user.id]
  );
  if (!existing) return res.status(404).json({ success: false, message: 'Address not found' });

  const { label, fullName, phone, address, city, state, pincode, isDefault } = req.body;

  if (isDefault) {
    await db().query('UPDATE user_addresses SET is_default = 0 WHERE user_id = ?', [req.user.id]);
  }

  await db().query(
    `UPDATE user_addresses
     SET label = ?, full_name = ?, phone = ?, address = ?, city = ?, state = ?, pincode = ?, is_default = ?
     WHERE id = ? AND user_id = ?`,
    [
      label ?? existing.label,
      fullName ?? existing.full_name,
      phone ?? existing.phone,
      address ?? existing.address,
      city ?? existing.city,
      state ?? existing.state,
      pincode ?? existing.pincode,
      isDefault ? 1 : existing.is_default,
      req.params.id,
      req.user.id
    ]
  );

  const [[row]] = await db().query('SELECT * FROM user_addresses WHERE id = ?', [req.params.id]);
  res.json({ success: true, address: publicAddress(row) });
}));

// PATCH set an address as default
router.patch('/:id/default', asyncHandler(async (req, res) => {
  const [[existing]] = await db().query(
    'SELECT id FROM user_addresses WHERE id = ? AND user_id = ?',
    [req.params.id, req.user.id]
  );
  if (!existing) return res.status(404).json({ success: false, message: 'Address not found' });

  await db().query('UPDATE user_addresses SET is_default = 0 WHERE user_id = ?', [req.user.id]);
  await db().query('UPDATE user_addresses SET is_default = 1 WHERE id = ?', [req.params.id]);

  res.json({ success: true, message: 'Default address updated' });
}));

// DELETE an address
router.delete('/:id', asyncHandler(async (req, res) => {
  const [[existing]] = await db().query(
    'SELECT * FROM user_addresses WHERE id = ? AND user_id = ?',
    [req.params.id, req.user.id]
  );
  if (!existing) return res.status(404).json({ success: false, message: 'Address not found' });

  await db().query('DELETE FROM user_addresses WHERE id = ?', [req.params.id]);

  // If deleted address was default, promote the most recent remaining one
  if (existing.is_default) {
    await db().query(
      `UPDATE user_addresses SET is_default = 1
       WHERE user_id = ? ORDER BY created_at DESC LIMIT 1`,
      [req.user.id]
    );
  }

  res.json({ success: true, message: 'Address deleted' });
}));

export default router;
