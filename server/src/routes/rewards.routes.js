import express from 'express';
import { getDb } from '../db.js';
import { requireAuth } from '../auth.js';
import { settlePastBookings } from '../availability.js';
import { ApiError, todayStr, serializeCoupon, serializeBooking, serializeReview } from '../utils.js';
import { COIN_VALUE_CNY, REDEEM_TIERS, AWARDS, addCoins, issueCoupon } from '../rewards.js';

const router = express.Router();
router.use(requireAuth);

/**
 * GET /api/rewards/summary
 * Everything the Rewards page needs: coin balance, coupons, awards, coin activity,
 * completed stays still waiting for feedback, and feedback already left.
 */
router.get('/summary', (req, res) => {
  const db = getDb();
  settlePastBookings(db);
  const today = todayStr();

  // Expire coupons whose date has passed.
  db.prepare(
    "UPDATE coupons SET status = 'expired' WHERE user_id = ? AND status = 'active' AND expires_at IS NOT NULL AND expires_at < ?"
  ).run(req.user.id, today);

  const user = db.prepare('SELECT id, coins FROM users WHERE id = ?').get(req.user.id);
  const coins = user.coins || 0;

  const coupons = db
    .prepare(
      `SELECT * FROM coupons WHERE user_id = ?
       ORDER BY CASE status WHEN 'active' THEN 0 WHEN 'used' THEN 1 ELSE 2 END, id DESC`
    )
    .all(req.user.id);

  const earned = new Map(
    db.prepare('SELECT code, earned_at FROM user_awards WHERE user_id = ?').all(req.user.id).map((r) => [r.code, r.earned_at])
  );
  const awards = AWARDS.map((a) => ({ ...a, earned: earned.has(a.code), earnedAt: earned.get(a.code) || null }));

  const totals = db
    .prepare(
      `SELECT COALESCE(SUM(CASE WHEN amount > 0 THEN amount ELSE 0 END), 0) AS earned,
              COALESCE(SUM(CASE WHEN amount < 0 THEN -amount ELSE 0 END), 0) AS redeemed
       FROM coin_transactions WHERE user_id = ?`
    )
    .get(req.user.id);

  const activity = db
    .prepare('SELECT * FROM coin_transactions WHERE user_id = ? ORDER BY id DESC LIMIT 20')
    .all(req.user.id)
    .map((t) => ({ id: t.id, amount: t.amount, reason: t.reason, bookingId: t.booking_id, createdAt: t.created_at }));

  const pendingFeedback = db
    .prepare(
      `SELECT b.*, p.name AS property_name, p.city AS property_city, p.type AS property_type,
              u.name AS guest_name, u.email AS guest_email, 0 AS reviewed
       FROM bookings b
       JOIN properties p ON p.id = b.property_id
       JOIN users u ON u.id = b.guest_id
       WHERE b.guest_id = ? AND b.status = 'completed'
         AND NOT EXISTS (SELECT 1 FROM reviews r WHERE r.booking_id = b.id)
       ORDER BY b.check_out DESC, b.id DESC`
    )
    .all(req.user.id)
    .map(serializeBooking);

  const feedbackHistory = db
    .prepare(
      `SELECT r.*, u.name AS guest_name, p.name AS property_name, p.city AS property_city
       FROM reviews r
       JOIN users u ON u.id = r.guest_id
       JOIN properties p ON p.id = r.property_id
       WHERE r.guest_id = ?
       ORDER BY r.id DESC`
    )
    .all(req.user.id)
    .map((r) => ({ ...serializeReview(r), propertyName: r.property_name, propertyCity: r.property_city }));

  res.json({
    coins,
    coinValueCny: COIN_VALUE_CNY,
    coinsValue: Math.round(coins * COIN_VALUE_CNY * 100) / 100,
    lifetimeEarned: totals.earned,
    lifetimeRedeemed: totals.redeemed,
    coupons: coupons.map(serializeCoupon),
    awards,
    activity,
    pendingFeedback,
    feedbackHistory,
    redeemTiers: REDEEM_TIERS,
  });
});

/**
 * POST /api/rewards/redeem { tierId }
 * Exchanges coins for a coupon. The coins are deducted immediately and the coupon is
 * usable at checkout on the next booking.
 */
router.post('/redeem', (req, res) => {
  const db = getDb();
  const tierId = req.body?.tierId;
  const tier = REDEEM_TIERS.find((t) => t.id === tierId);
  if (!tier) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Choose a reward to redeem.', {
      tierId: 'Unknown reward tier.',
    });
  }

  const redeem = db.transaction(() => {
    const user = db.prepare('SELECT id, coins FROM users WHERE id = ?').get(req.user.id);
    if ((user.coins || 0) < tier.coins) {
      throw new ApiError(
        409,
        'NOT_ENOUGH_COINS',
        `You need ${tier.coins} coins for this reward — you currently have ${user.coins || 0}.`
      );
    }
    const balance = addCoins(db, req.user.id, -tier.coins, `Redeemed ${tier.coins} coins for ${tier.label}`);
    const coupon = issueCoupon(db, req.user.id, {
      label: tier.label,
      kind: tier.kind,
      value: tier.value,
      minSpend: tier.minSpend,
      maxDiscount: tier.maxDiscount,
      source: 'redemption',
      expiresDays: tier.expiresDays,
    });
    return { coupon, balance };
  });

  const result = redeem();
  res.status(201).json({ coupon: serializeCoupon(result.coupon), coins: result.balance, tier });
});

export default router;
