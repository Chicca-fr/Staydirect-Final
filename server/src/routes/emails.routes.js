import express from 'express';
import { getDb } from '../db.js';
import { requireAuth } from '../auth.js';
import { ApiError, serializeEmail } from '../utils.js';

const router = express.Router();
router.use(requireAuth);

/**
 * GET /api/emails — the signed-in user's email outbox/inbox: booking confirmations,
 * host booking notices, review requests and review notifications sent to their address.
 */
router.get('/', (req, res) => {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT * FROM emails
       WHERE user_id = ? OR lower(to_email) = lower(?)
       ORDER BY created_at DESC, id DESC`
    )
    .all(req.user.id, req.user.email);
  res.json({
    items: rows.map(serializeEmail),
    unread: rows.filter((r) => !r.read_at).length,
  });
});

/** POST /api/emails/:id/read — marks one of the user's emails as read. */
router.post('/:id/read', (req, res) => {
  const db = getDb();
  const info = db
    .prepare(
      `UPDATE emails SET read_at = COALESCE(read_at, datetime('now'))
       WHERE id = ? AND (user_id = ? OR lower(to_email) = lower(?))`
    )
    .run(Number(req.params.id), req.user.id, req.user.email);
  if (info.changes === 0) throw new ApiError(404, 'EMAIL_NOT_FOUND', 'Email not found.');
  const row = db.prepare('SELECT * FROM emails WHERE id = ?').get(Number(req.params.id));
  res.json({ email: serializeEmail(row) });
});

export default router;
