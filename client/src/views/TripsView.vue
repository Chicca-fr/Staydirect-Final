<script setup>
import { computed, onMounted, ref } from 'vue';
import { useBookingsStore } from '../stores/bookings.js';
import { useEmailsStore } from '../stores/emails.js';
import { useRewardsStore } from '../stores/rewards.js';
import { useIntlStore } from '../stores/intl.js';
import { typeLabel, typeBadge, gatewayInfo } from '../constants.js';
import BookingReceipt from '../components/BookingReceipt.vue';
import { t, locale } from '../i18n/index.js';
import {
  moneyBooking,
  moneyDisplay,
  prettyDate,
  prettyRange,
  prettyDateTime,
  todayISO,
  STATUS_LABELS,
  EMAIL_KIND_LABELS,
  coins as fmtCoins,
} from '../format.js';

const store = useBookingsStore();
const emails = useEmailsStore();
const rewards = useRewardsStore();
const intl = useIntlStore();
const today = todayISO();

/**
 * Converts a snapshotted booking amount to the guest's display currency for an at-a-glance
 * comparison. The original amount in the snapshotted stay currency is always shown next to it;
 * the converted value is indicative only and is never stored or used for refunds.
 */
function convertedTotal(b) {
  return moneyDisplay(b.totalAmount ?? b.subtotal, intl.displayCurrency, {
    fromCurrency: b.currency || 'CNY',
    fromRate: b.fxRate ?? 1,
    locale: locale.value,
  });
}

const tab = ref('trips');
const toast = ref('');
const actionError = ref('');
const confirmId = ref(null);
const cancellingId = ref(null);
const busyId = ref(null);
const openEmailId = ref(null);

/* Feedback modal state: null when closed. */
const feedback = ref(null);
const hoverRating = ref(0);

const unreadCount = computed(() => emails.unread);

onMounted(() => {
  store.fetchMine();
  emails.fetch();
});

function flash(message) {
  toast.value = message;
  window.setTimeout(() => {
    if (toast.value === message) toast.value = '';
  }, 6000);
}

function canCancel(b) {
  return (
    b.status === 'confirmed' &&
    b.checkIn > today &&
    !b.guestCheckedInAt &&
    !b.hostCheckedInAt
  );
}

function canCheckIn(b) {
  return b.status === 'confirmed' && !b.guestCheckedInAt && today >= b.checkIn;
}

function canCheckOut(b) {
  return b.status === 'checked_in' && !b.guestCheckedOutAt;
}

async function doCancel(id) {
  actionError.value = '';
  cancellingId.value = id;
  try {
    await store.cancel(id);
    confirmId.value = null;
    flash('Booking cancelled. Your refund is on its way and the dates were released.');
    if (rewards.summary) rewards.fetch();
  } catch (err) {
    actionError.value = err.message;
  } finally {
    cancellingId.value = null;
  }
}

async function doCheckIn(b) {
  actionError.value = '';
  busyId.value = b.id;
  try {
    const updated = await store.checkIn(b.id);
    flash(
      updated.status === 'checked_in'
        ? 'Check-in confirmed by both you and the host — enjoy your stay!'
        : 'Your check-in is confirmed. The host has been asked to confirm on their side too.'
    );
  } catch (err) {
    actionError.value = err.message;
  } finally {
    busyId.value = null;
  }
}

async function doCheckOut(b) {
  actionError.value = '';
  busyId.value = b.id;
  try {
    const updated = await store.checkOut(b.id);
    flash(
      updated.status === 'completed'
        ? 'Check-out confirmed by both sides — this stay is complete. Leave feedback to earn 100 coins!'
        : 'Your check-out is confirmed. Waiting for the host to confirm on their side.'
    );
    if (rewards.summary) rewards.fetch();
  } catch (err) {
    actionError.value = err.message;
  } finally {
    busyId.value = null;
  }
}

/* ---------------- Feedback ---------------- */
function openFeedback(b) {
  hoverRating.value = 0;
  feedback.value = { booking: b, rating: 0, comment: '', error: '', submitting: false };
}

function closeFeedback() {
  if (feedback.value?.submitting) return;
  feedback.value = null;
}

async function submitFeedback() {
  const f = feedback.value;
  if (!f) return;
  f.error = '';
  if (!f.rating) {
    f.error = 'Choose a star rating from 1 to 5.';
    return;
  }
  const comment = f.comment.trim();
  if (comment.length < 5) {
    f.error = 'Tell us a little more — at least 5 characters.';
    return;
  }
  f.submitting = true;
  try {
    const result = await store.review(f.booking.id, { rating: f.rating, comment });
    feedback.value = null;
    const parts = [`Thank you for your feedback! +${fmtCoins(result.coinsEarned)} coins added to your balance.`];
    if (result.newAwards?.length) {
      parts.push(`New award${result.newAwards.length > 1 ? 's' : ''}: ${result.newAwards.map((a) => `${a.icon} ${a.title}`).join(', ')}.`);
    }
    flash(parts.join(' '));
    if (rewards.summary) rewards.fetch();
    emails.fetch();
  } catch (err) {
    f.error = err.message;
  } finally {
    f.submitting = false;
  }
}

/* ---------------- Inbox ---------------- */
async function openEmail(e) {
  if (openEmailId.value === e.id) {
    openEmailId.value = null;
    return;
  }
  openEmailId.value = e.id;
  if (!e.readAt) {
    try {
      await emails.markRead(e.id);
    } catch {
      /* non-blocking */
    }
  }
}
</script>

<template>
  <div class="page">
    <div class="container">
      <div class="page-head">
        <div>
          <h1 class="page-title">My trips</h1>
          <p class="page-sub">
            Every booking you have made through StayDirect — payment receipts, the full fee breakdown, two-sided
            check-in &amp; check-out, feedback and your confirmation emails.
          </p>
        </div>
        <div class="actions-row">
          <RouterLink to="/rewards" class="btn btn-outline">Rewards &amp; coupons</RouterLink>
          <RouterLink to="/explore" class="btn btn-primary">Find a stay</RouterLink>
        </div>
      </div>

      <div v-if="toast" class="alert alert-success" style="margin-bottom: 16px" role="status">{{ toast }}</div>
      <div v-if="actionError" class="alert alert-error" style="margin-bottom: 16px" role="alert">{{ actionError }}</div>

      <div class="tabs">
        <button type="button" class="tab" :class="{ active: tab === 'trips' }" @click="tab = 'trips'">
          My bookings ({{ store.items.length }})
        </button>
        <button type="button" class="tab" :class="{ active: tab === 'inbox' }" @click="tab = 'inbox'">
          Inbox<template v-if="unreadCount"> · {{ unreadCount }} unread</template>
        </button>
      </div>

      <!-- ============ Bookings ============ -->
      <template v-if="tab === 'trips'">
        <div v-if="store.loading" class="loading-block">
          <div class="spinner" />
          <span>Loading your trips…</span>
        </div>

        <div v-else-if="store.error" class="alert alert-error">{{ store.error }}</div>

        <div v-else-if="!store.items.length" class="empty">
          <div class="empty-icon">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1Z" /></svg>
          </div>
          <h3>No trips yet</h3>
          <p>Browse abodes, villas, casas and inns listed directly by their hosts, and book your first stay.</p>
          <RouterLink to="/explore" class="btn btn-primary">Explore stays</RouterLink>
        </div>

        <div v-else class="stack">
          <div v-for="b in store.items" :key="b.id" class="item-card">
            <div class="item-card-head">
              <div>
                <div class="amenity-chips" style="margin-bottom: 8px">
                  <span class="badge" :class="typeBadge(b.propertyType)">
                    {{ typeLabel(b.propertyType) }}
                  </span>
                  <span class="badge" :class="'badge-' + b.status">{{ STATUS_LABELS[b.status] || b.status }}</span>
                  <span v-if="b.paymentStatus === 'paid'" class="badge badge-paid">Paid</span>
                  <span v-else-if="b.paymentStatus === 'refunded'" class="badge badge-neutral">Refunded</span>
                </div>
                <RouterLink :to="{ name: 'property', params: { id: b.propertyId } }" class="item-title" style="color: inherit">
                  {{ b.propertyName }}
                </RouterLink>
                <div class="small muted" style="margin-top: 3px">
                  {{ b.propertyCity }} · Booking #{{ b.id }} · Booked {{ prettyDate(b.createdAt) }}
                </div>
              </div>
              <div style="text-align: right">
                <div class="strong" style="font-size: 18px">{{ moneyBooking(b.subtotal, b) }}</div>
                <div v-if="convertedTotal(b)" class="small muted">≈ {{ convertedTotal(b) }} · {{ intl.displayCurrency }} ({{ t('price.indicative') }})</div>
                <div class="small muted">total paid</div>
              </div>
            </div>

            <div class="item-grid">
              <div class="mini-stat">
                <div class="k">Check-in</div>
                <div class="v">{{ prettyDate(b.checkIn) }}</div>
              </div>
              <div class="mini-stat">
                <div class="k">Check-out</div>
                <div class="v">{{ prettyDate(b.checkOut) }}</div>
              </div>
              <div class="mini-stat">
                <div class="k">Stay</div>
                <div class="v">{{ b.nights }} {{ b.nights === 1 ? 'night' : 'nights' }} · {{ b.guests }} {{ b.guests === 1 ? 'guest' : 'guests' }}</div>
              </div>
            </div>

            <!-- Payment receipt -->
            <div v-if="b.paymentRef" class="pay-receipt" style="margin-top: 12px">
              <div class="pay-receipt-head">
                <span class="pay-gw-tag">{{ gatewayInfo(b.paymentGateway).badge }}</span>
                <span class="badge" :class="b.paymentStatus === 'refunded' ? 'badge-neutral' : 'badge-paid'">
                  {{ b.paymentStatus === 'refunded' ? 'Refunded' : 'Paid' }}
                </span>
              </div>
              <div class="breakdown-row"><span>Paid with</span><span class="strong">{{ b.paymentMethod }}</span></div>
              <div class="breakdown-row"><span>Transaction</span><span class="mono">{{ b.paymentRef }}</span></div>
              <div class="breakdown-row"><span>Paid on</span><span>{{ prettyDateTime(b.paidAt) }}</span></div>
              <div v-if="b.refundRef" class="breakdown-row">
                <span>Refund</span><span class="mono">{{ b.refundRef }} · {{ prettyDateTime(b.refundedAt) }}</span>
              </div>
            </div>

            <!-- Fee breakdown in the local currency snapshotted at booking time -->
            <div class="breakdown" style="margin-bottom: 0; margin-top: 12px">
              <div class="breakdown-row">
                <span>{{ moneyBooking(b.nightlyRate, b) }} × {{ b.nights }} nights</span>
                <span>{{ moneyBooking(b.nightlyRate * b.nights, b) }}</span>
              </div>
              <div v-if="b.cleaningFee > 0" class="breakdown-row">
                <span>Cleaning fee</span>
                <span>{{ moneyBooking(b.cleaningFee, b) }}</span>
              </div>
              <div v-if="b.discountAmount > 0" class="breakdown-row discount">
                <span>Coupon {{ b.couponCode }}</span>
                <span>− {{ moneyBooking(b.discountAmount, b) }}</span>
              </div>
              <div class="breakdown-row total">
                <span>Total paid by you</span>
                <span>{{ moneyBooking(b.subtotal, b) }}</span>
              </div>
              <div class="breakdown-row fee">
                <span>Platform fee ({{ Math.round(b.commissionRate * 100) }}%) — paid by host</span>
                <span>{{ moneyBooking(b.commissionAmount, b) }}</span>
              </div>
              <div class="breakdown-row payout">
                <span>Host receives</span>
                <span>{{ moneyBooking(b.payoutAmount, b) }}</span>
              </div>
            </div>

            <!-- Two-sided check-in / check-out handshake -->
            <div v-if="b.status !== 'cancelled'" class="stay-handshake">
              <div class="handshake-title">
                Check-in &amp; check-out
                <span class="badge badge-neutral">Confirmed by both sides</span>
              </div>
              <div class="handshake-grid">
                <div class="handshake-step" :class="{ done: !!b.guestCheckedInAt }">
                  <span class="handshake-dot">{{ b.guestCheckedInAt ? '✓' : '1' }}</span>
                  <div>
                    <div class="handshake-label">Guest check-in</div>
                    <div class="handshake-meta">{{ b.guestCheckedInAt ? prettyDateTime(b.guestCheckedInAt) : 'Not confirmed yet' }}</div>
                  </div>
                </div>
                <div class="handshake-step" :class="{ done: !!b.hostCheckedInAt }">
                  <span class="handshake-dot">{{ b.hostCheckedInAt ? '✓' : '2' }}</span>
                  <div>
                    <div class="handshake-label">Host check-in</div>
                    <div class="handshake-meta">{{ b.hostCheckedInAt ? prettyDateTime(b.hostCheckedInAt) : 'Waiting for host' }}</div>
                  </div>
                </div>
                <div class="handshake-step" :class="{ done: !!b.guestCheckedOutAt }">
                  <span class="handshake-dot">{{ b.guestCheckedOutAt ? '✓' : '3' }}</span>
                  <div>
                    <div class="handshake-label">Guest check-out</div>
                    <div class="handshake-meta">
                      {{ b.guestCheckedOutAt ? prettyDateTime(b.guestCheckedOutAt) : (b.status === 'checked_in' ? 'Not confirmed yet' : 'Opens after check-in') }}
                    </div>
                  </div>
                </div>
                <div class="handshake-step" :class="{ done: !!b.hostCheckedOutAt }">
                  <span class="handshake-dot">{{ b.hostCheckedOutAt ? '✓' : '4' }}</span>
                  <div>
                    <div class="handshake-label">Host check-out</div>
                    <div class="handshake-meta">
                      {{ b.hostCheckedOutAt ? prettyDateTime(b.hostCheckedOutAt) : (b.status === 'checked_in' ? 'Waiting for host' : 'Opens after check-in') }}
                    </div>
                  </div>
                </div>
              </div>
              <p class="small muted" style="margin-top: 10px">
                Both you and the host confirm check-in and check-out. Each timestamp stays visible to both sides, so
                neither party can be surprised about the stay's status.
              </p>
            </div>

            <div v-if="b.status === 'cancelled'" class="alert alert-warn" style="margin-top: 12px">
              Cancelled by {{ b.cancelledBy || 'guest' }}{{ b.cancelReason ? ` — “${b.cancelReason}”` : '' }}.
              The dates were released, no commission is charged<template v-if="b.paymentStatus === 'refunded'">, and your
              payment was refunded<template v-if="b.refundRef"> ({{ b.refundRef }})</template></template>.
            </div>

            <!-- Printable receipt -->
            <details class="receipt-details">
              <summary>{{ t('receipt.print') }}</summary>
              <BookingReceipt :booking="b" />
            </details>

            <!-- Guest actions -->
            <div class="actions-row" style="margin-top: 14px">
              <template v-if="b.status === 'confirmed' && !b.guestCheckedInAt">
                <button
                  v-if="canCheckIn(b)"
                  type="button"
                  class="btn btn-primary btn-sm"
                  :disabled="busyId === b.id"
                  @click="doCheckIn(b)"
                >{{ busyId === b.id ? 'Confirming…' : 'Confirm check-in' }}</button>
                <span v-else class="small muted">Check-in opens on {{ prettyDate(b.checkIn) }}.</span>
              </template>
              <span v-else-if="b.status === 'confirmed' && b.guestCheckedInAt" class="small muted">
                You confirmed check-in — waiting for the host to confirm from their dashboard.
              </span>

              <template v-if="b.status === 'checked_in'">
                <button
                  v-if="canCheckOut(b)"
                  type="button"
                  class="btn btn-primary btn-sm"
                  :disabled="busyId === b.id"
                  @click="doCheckOut(b)"
                >{{ busyId === b.id ? 'Confirming…' : 'Confirm check-out' }}</button>
                <span v-else class="small muted">You confirmed check-out — waiting for the host.</span>
              </template>

              <button
                v-if="b.status === 'completed' && !b.reviewed"
                type="button"
                class="btn btn-primary btn-sm"
                @click="openFeedback(b)"
              >Leave feedback · +100 coins</button>
              <span v-if="b.status === 'completed' && b.reviewed" class="badge badge-completed">Feedback submitted · +100 coins</span>

              <template v-if="canCancel(b)">
                <template v-if="confirmId === b.id">
                  <span class="small strong">Cancel this booking?</span>
                  <button type="button" class="btn btn-danger btn-sm" :disabled="cancellingId === b.id" @click="doCancel(b.id)">
                    {{ cancellingId === b.id ? 'Cancelling…' : 'Yes, cancel & refund' }}
                  </button>
                  <button type="button" class="btn btn-ghost btn-sm" @click="confirmId = null">Keep booking</button>
                </template>
                <button v-else type="button" class="btn btn-outline btn-sm" @click="confirmId = b.id">Cancel booking</button>
              </template>
              <span v-else-if="b.status === 'confirmed' && b.checkIn <= today" class="small muted">
                This stay has started — online cancellation is closed.
              </span>
            </div>
          </div>
        </div>
      </template>

      <!-- ============ Inbox ============ -->
      <template v-else>
        <div v-if="emails.loading" class="loading-block">
          <div class="spinner" />
          <span>Loading your emails…</span>
        </div>
        <div v-else-if="emails.error" class="alert alert-error">{{ emails.error }}</div>
        <div v-else-if="!emails.items.length" class="empty">
          <div class="empty-icon">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></svg>
          </div>
          <h3>No emails yet</h3>
          <p>Booking confirmations, receipts, host notices and feedback requests will appear here.</p>
          <RouterLink to="/explore" class="btn btn-primary">Explore stays</RouterLink>
        </div>
        <div v-else class="stack">
          <p class="small muted" style="margin-bottom: -4px">
            Every confirmation, receipt, cancellation, feedback request and welcome email StayDirect sent to
            your address. Click an email to read it.
          </p>
          <article
            v-for="e in emails.items"
            :key="e.id"
            class="email-card"
            :class="{ unread: !e.readAt, open: openEmailId === e.id }"
            @click="openEmail(e)"
          >
            <div class="email-card-head">
              <div class="amenity-chips">
                <span class="email-kind">{{ EMAIL_KIND_LABELS[e.kind] || e.kind }}</span>
                <span v-if="!e.readAt" class="badge badge-confirmed">New</span>
              </div>
              <span class="small muted">{{ prettyDateTime(e.createdAt) }}</span>
            </div>
            <div class="email-card-subject">{{ e.subject }}</div>
            <div class="small muted">To {{ e.toEmail }}<template v-if="e.bookingId"> · Booking #{{ e.bookingId }}</template></div>
            <pre v-if="openEmailId === e.id" class="email-text" @click.stop>{{ e.body }}</pre>
          </article>
        </div>
      </template>
    </div>

    <!-- Feedback modal -->
    <div v-if="feedback" class="modal-backdrop" @click.self="closeFeedback">
      <div class="modal modal-sm" role="dialog" aria-modal="true" aria-labelledby="fb-title">
        <div class="modal-head">
          <h3 id="fb-title">How was your stay?</h3>
          <button type="button" class="icon-btn" aria-label="Close" @click="closeFeedback">✕</button>
        </div>
        <div class="modal-body">
          <p class="small muted" style="margin-bottom: 14px">
            {{ feedback.booking.propertyName }} · {{ prettyRange(feedback.booking.checkIn, feedback.booking.checkOut) }}
          </p>

          <div class="field">
            <label id="fb-rating-label">Your rating</label>
            <div class="stars" role="radiogroup" aria-labelledby="fb-rating-label">
              <button
                v-for="n in 5"
                :key="n"
                type="button"
                class="star-btn"
                :class="{ active: n <= (hoverRating || feedback.rating) }"
                role="radio"
                :aria-checked="feedback.rating === n"
                :aria-label="`${n} star${n > 1 ? 's' : ''}`"
                @mouseenter="hoverRating = n"
                @mouseleave="hoverRating = 0"
                @click="feedback.rating = n"
              >★</button>
              <span class="small muted" style="margin-left: 8px">
                {{ feedback.rating ? `${feedback.rating} / 5` : 'Tap to rate' }}
              </span>
            </div>
          </div>

          <div class="field" style="margin-top: 12px">
            <label for="fb-comment">Your feedback</label>
            <textarea
              id="fb-comment"
              v-model="feedback.comment"
              class="textarea"
              :class="{ invalid: feedback.error }"
              rows="4"
              maxlength="600"
              placeholder="What did you love? What could the host improve?"
            ></textarea>
            <span class="small muted" style="margin-top: 4px">{{ feedback.comment.length }} / 600 · at least 5 characters</span>
          </div>

          <div v-if="feedback.error" class="alert alert-error" style="margin-top: 12px" role="alert">{{ feedback.error }}</div>

          <div class="coins-earned" style="margin-top: 14px">
            <span class="coin-dot">●</span>
            <div class="small">
              <strong>+100 coins</strong> and the <strong>⭐ Feedback Star</strong> award when you submit.
              Feedback is published on the listing and emailed to the host.
            </div>
          </div>
        </div>
        <div class="modal-foot">
          <button type="button" class="btn btn-ghost btn-sm" :disabled="feedback.submitting" @click="closeFeedback">Cancel</button>
          <button type="button" class="btn btn-primary btn-sm" :disabled="feedback.submitting" @click="submitFeedback">
            {{ feedback.submitting ? 'Sending…' : 'Submit feedback' }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
