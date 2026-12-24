import mongoose from 'mongoose';
import { isDbConnected } from '../config/db.js';

export function requireDb(req, res, next) {
  if (!isDbConnected()) {
    return res.status(503).json({
      ok: false,
      code: 'DB_NOT_CONNECTED',
      error: 'MongoDB is not connected. Configure MONGODB_URI in backend/.env to enable persistent data.',
    });
  }
  next();
}

export function validateObjectId(paramName = 'id') {
  return (req, res, next) => {
    const val = req.params[paramName];
    if (!mongoose.Types.ObjectId.isValid(val)) {
      return res.status(400).json({ ok: false, error: `Invalid ${paramName}` });
    }
    next();
  };
}
