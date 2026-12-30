import express from 'express';
import { getDb } from '../db.js';
import { optionalAuth } from '../auth.js';
import { recommendForUser } from '../intl/recommendations.js';

const router = express.Router();

/**
 * GET /api/recommendations?limit=8
 * Location-based recommendations for the visitor:
 *  - signed-in guest with a stay history → stays in / near the destination of their last stay;
 *  - otherwise their country of residence;
 *  - otherwise the top-rated stays.
 * Anonymous visitors are welcome: optionalAuth only personalises when a token is sent.
 */
router.get('/', optionalAuth, (req, res) => {
  const db = getDb();
  const limit = Number(req.query.limit) || 8;
  res.json(recommendForUser(db, req.user || null, { limit }));
});

export default router;
