<script setup>
import { computed, onMounted, ref } from 'vue';
import { useRewardsStore } from '../stores/rewards.js';
import { couponValueLabel } from '../constants.js';
import { money, moneyBooking, prettyDate, prettyDateTime, prettyRange, coins as fmtCoins } from '../format.js';

const store = useRewardsStore();
const toast = ref('');
const actionError = ref('');
const redeemingId = ref(null);

onMounted(() => store.fetch());

const s = computed(() => store.summary);

function flash(message) {
  toast.value = message;
  window.setTimeout(() => {
    if (toast.value === message) toast.value = '';
  }, 6000);
}

/** Redeem tiers come from the server with money values in cents — convert for display. */
function tierMin(tier) {
  return money((tier.minSpend || 0) / 100);
}
function tierCap(tier) {
  return tier.maxDiscount ? money(tier.maxDiscount / 100) : null;
}
function canRedeem(tier) {
  return (s.value?.coins || 0) >= tier.coins;
}

async function redeem(tier) {
  actionError.value = '';
  redeemingId.value = tier.id;
  try {
    const data = await store.redeem(tier.id);
    flash(`Redeemed ${fmtCoins(tier.coins)} coins — coupon ${data.coupon.code} (${couponValueLabel(data.coupon)}) is ready to use at checkout.`);
  } catch (err) {
    actionError.value = err.message;
  } finally {
    redeemingId.value = null;
  }
}

const COUPON_STATUS = { active: 'Active', used: 'Used', expired: 'Expired' };
const COUPON_BADGE = { active: 'badge-confirmed', used: 'badge-neutral', expired: 'badge-archived' };
</script>

<template>
  <div class="page">
    <div class="container">
      <div class="page-head">
        <div>
          <span class="eyebrow">StayDirect rewards</span>
          <h1 class="page-title" style="margin-top: 6px">Coins, awards &amp; coupons</h1>
          <p class="page-sub">
            Earn coins every time you book and every time you leave feedback. Redeem them for coupons, unlock awards
            and watch your savings grow at checkout.
          </p>
        </div>
        <div class="actions-row">
          <RouterLink to="/trips" class="btn btn-outline">My trips</RouterLink>
          <RouterLink to="/explore" class="btn btn-primary">Find a stay</RouterLink>
        </div>
      </div>

      <div v-if="toast" class="alert alert-success" style="margin-bottom: 16px" role="status">{{ toast }}</div>
      <div v-if="actionError" class="alert alert-error" style="margin-bottom: 16px" role="alert">{{ actionError }}</div>

      <div v-if="store.loading && !s" class="loading-block">
        <div class="spinner" />
        <span>Loading your rewards…</span>
      </div>
      <div v-else-if="store.error && !s" class="alert alert-error">{{ store.error }}</div>

      <template v-else-if="s">
        <!-- Wallet -->
        <div class="rewards-top">
          <div class="coin-wallet">
            <div class="small" style="opacity: 0.8; letter-spacing: 0.08em; text-transform: uppercase; font-weight: 700">Your coin balance</div>
            <div class="coin-wallet-amount"><span class="coin-dot big">●</span>{{ fmtCoins(s.coins) }}<span class="coin-wallet-unit">coins</span></div>
            <div class="coin-wallet-worth">Worth <strong>{{ money(s.coinsValue) }}</strong> in StayDirect credit · 1 coin = {{ money(s.coinValueCny) }}</div>
            <div class="coin-wallet-stats">
              <div><div class="k">Lifetime earned</div><div class="v">+{{ fmtCoins(s.lifetimeEarned) }}</div></div>
              <div><div class="k">Lifetime redeemed</div><div class="v">−{{ fmtCoins(s.lifetimeRedeemed) }}</div></div>
              <div><div class="k">Active coupons</div><div class="v">{{ store.activeCoupons.length }}</div></div>
            </div>
          </div>

          <div class="card rewards-how">
            <h3 style="font-family: var(--font-display); font-size: 22px; margin-bottom: 10px">How rewards work</h3>
            <ul class="rewards-how-list">
              <li><strong>Book a stay</strong> — earn 1 coin for every ¥10 you pay (in your local currency's equivalent).</li>
              <li><strong>Leave feedback</strong> — +100 coins and the ⭐ Feedback Star award after every completed stay.</li>
              <li><strong>Redeem coins</strong> — swap them for coupons below; coupons apply instantly at checkout.</li>
              <li><strong>Unlock awards</strong> — book more, explore more countries and share more feedback to collect them all.</li>
            </ul>
          </div>
        </div>

        <!-- Redeem -->
        <section style="margin-top: 28px">
          <div class="section-head" style="margin-bottom: 14px">
            <div>
              <h2 class="section-title" style="font-size: 26px">Redeem coins for coupons</h2>
              <p class="section-sub">Each coupon is valid for 90 days and can be applied to any booking at checkout.</p>
            </div>
          </div>
          <div class="tier-grid">
            <div v-for="t in s.redeemTiers" :key="t.id" class="tier-card" :class="{ locked: !canRedeem(t) }">
              <div class="tier-title">{{ t.title }}</div>
              <div class="small muted">{{ t.label }}</div>
              <div class="tier-meta">
                <div><span class="k">Cost</span><span class="v">{{ fmtCoins(t.coins) }} coins</span></div>
                <div><span class="k">Minimum stay value</span><span class="v">{{ tierMin(t) }}</span></div>
                <div v-if="tierCap(t)"><span class="k">Maximum discount</span><span class="v">{{ tierCap(t) }}</span></div>
                <div><span class="k">Valid for</span><span class="v">{{ t.expiresDays }} days</span></div>
              </div>
              <button
                type="button"
                class="btn btn-sm btn-block"
                :class="canRedeem(t) ? 'btn-primary' : 'btn-outline'"
                :disabled="!canRedeem(t) || redeemingId === t.id"
                @click="redeem(t)"
              >
                <template v-if="redeemingId === t.id">Redeeming…</template>
                <template v-else-if="canRedeem(t)">Redeem · {{ fmtCoins(t.coins) }} coins</template>
                <template v-else>Need {{ fmtCoins(t.coins - s.coins) }} more coins</template>
              </button>
            </div>
          </div>
        </section>

        <!-- Coupons -->
        <section style="margin-top: 32px">
          <div class="section-head" style="margin-bottom: 14px">
            <div>
              <h2 class="section-title" style="font-size: 26px">Your coupons ({{ s.coupons.length }})</h2>
              <p class="section-sub">Pick any active coupon in the booking widget on a listing — the discount is applied before the 3% fee.</p>
            </div>
          </div>
          <div v-if="!s.coupons.length" class="empty" style="padding: 30px 20px">
            <h3>No coupons yet</h3>
            <p>New members get a welcome coupon, feedback earns coins and coins can be redeemed above.</p>
          </div>
          <div v-else class="coupon-grid">
            <div v-for="c in s.coupons" :key="c.id" class="coupon-card" :class="'coupon-' + c.status">
              <div class="coupon-value">{{ couponValueLabel(c) }}</div>
              <div class="coupon-label">{{ c.label }}</div>
              <div class="coupon-code mono">{{ c.code }}</div>
              <div class="coupon-meta small muted">
                <span>Min. stay {{ money(c.minSpend) }}</span>
                <span v-if="c.maxDiscount !== null && c.maxDiscount !== undefined">Max. discount {{ money(c.maxDiscount) }}</span>
                <span v-if="c.expiresAt">Expires {{ prettyDate(c.expiresAt) }}</span>
              </div>
              <div class="coupon-foot">
                <span class="badge" :class="COUPON_BADGE[c.status] || 'badge-neutral'">{{ COUPON_STATUS[c.status] || c.status }}</span>
                <span class="small muted">from {{ c.source }}</span>
              </div>
            </div>
          </div>
        </section>

        <!-- Awards -->
        <section style="margin-top: 32px">
          <div class="section-head" style="margin-bottom: 14px">
            <div>
              <h2 class="section-title" style="font-size: 26px">Awards</h2>
              <p class="section-sub">{{ s.awards.filter((a) => a.earned).length }} of {{ s.awards.length }} unlocked — they are badges for booking, exploring and sharing feedback.</p>
            </div>
          </div>
          <div class="award-grid">
            <div v-for="a in s.awards" :key="a.code" class="award-card" :class="{ earned: a.earned }">
              <div class="award-icon">{{ a.icon }}</div>
              <div>
                <div class="award-title">{{ a.title }}</div>
                <div class="small muted">{{ a.description }}</div>
                <div class="award-meta small">
                  <span v-if="a.earned" class="award-earned">✓ Earned {{ prettyDate(a.earnedAt) }}</span>
                  <span v-else class="muted">Locked</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <!-- Pending feedback -->
        <section v-if="s.pendingFeedback.length" style="margin-top: 32px">
          <div class="section-head" style="margin-bottom: 14px">
            <div>
              <h2 class="section-title" style="font-size: 26px">Stays waiting for your feedback</h2>
              <p class="section-sub">Each completed stay earns you +100 coins once you rate it and share a few words.</p>
            </div>
          </div>
          <div class="stack">
            <div v-for="b in s.pendingFeedback" :key="b.id" class="item-card" style="padding: 16px 18px">
              <div class="item-card-head">
                <div>
                  <div class="item-title" style="font-size: 17px">{{ b.propertyName }}</div>
                  <div class="small muted">{{ b.propertyCity }} · {{ prettyRange(b.checkIn, b.checkOut) }} · {{ moneyBooking(b.subtotal, b) }}</div>
                </div>
                <RouterLink to="/trips" class="btn btn-primary btn-sm">Leave feedback · +100 coins</RouterLink>
              </div>
            </div>
          </div>
        </section>

        <!-- Feedback history -->
        <section v-if="s.feedbackHistory.length" style="margin-top: 32px">
          <div class="section-head" style="margin-bottom: 14px">
            <div>
              <h2 class="section-title" style="font-size: 26px">Your feedback</h2>
              <p class="section-sub">Published on the listing and visible to the host.</p>
            </div>
          </div>
          <div class="stack">
            <div v-for="r in s.feedbackHistory" :key="r.id" class="item-card" style="padding: 16px 18px">
              <div class="item-card-head">
                <div>
                  <div class="item-title" style="font-size: 17px">{{ r.propertyName }}</div>
                  <div class="small muted">{{ r.propertyCity }} · {{ prettyDate(r.createdAt) }}</div>
                </div>
                <div style="text-align: right">
                  <div class="stars-static" :aria-label="`${r.rating} out of 5 stars`">{{ '★'.repeat(r.rating) }}<span class="muted">{{ '★'.repeat(5 - r.rating) }}</span></div>
                  <div class="small" style="color: var(--gold)">+{{ fmtCoins(r.coinsAwarded) }} coins</div>
                </div>
              </div>
              <p class="small" style="margin-top: 10px; color: var(--ink-soft)">{{ r.comment }}</p>
            </div>
          </div>
        </section>

        <!-- Coin activity -->
        <section style="margin-top: 32px; padding-bottom: 20px">
          <div class="section-head" style="margin-bottom: 14px">
            <div>
              <h2 class="section-title" style="font-size: 26px">Coin activity</h2>
              <p class="section-sub">Every coin earned and redeemed, newest first.</p>
            </div>
          </div>
          <div v-if="!s.activity.length" class="empty" style="padding: 30px 20px">
            <h3>No activity yet</h3>
            <p>Book a stay or leave feedback to start earning coins.</p>
          </div>
          <div v-else class="table-wrap">
            <table class="table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Reason</th>
                  <th class="num">Coins</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="t in s.activity" :key="t.id">
                  <td>{{ prettyDateTime(t.createdAt) }}</td>
                  <td>{{ t.reason }}</td>
                  <td class="num strong" :style="{ color: t.amount > 0 ? 'var(--teal)' : 'var(--primary-dark)' }">
                    {{ t.amount > 0 ? '+' : '−' }}{{ fmtCoins(Math.abs(t.amount)) }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </template>
    </div>
  </div>
</template>
