import jwt from 'jsonwebtoken';
import { db } from '../config/db.js';

export async function requireAuth(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) return res.status(401).json({ success: false, message: 'Authentication required' });

    const payload = jwt.verify(token, process.env.JWT_SECRET || 'dev-secret-change-me');
    const [[user]] = await db().query(
      'SELECT id, name, email, phone, role, status, created_at FROM users WHERE id = ?',
      [payload.id]
    );

    if (!user || user.status !== 'active') {
      return res.status(401).json({ success: false, message: 'Invalid or blocked account' });
    }

    req.user = user;
    next();
  } catch {
    res.status(401).json({ success: false, message: 'Invalid token' });
  }
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user?.role)) {
      return res.status(403).json({ success: false, message: 'Permission denied' });
    }
    next();
  };
}
