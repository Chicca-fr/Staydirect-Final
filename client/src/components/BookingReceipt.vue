<script setup>
import { computed } from 'vue';
import { moneyMinor, minorUnits, prettyDate, prettyDateTime } from '../format.js';
import { gatewayInfo } from '../constants.js';
import { t } from '../i18n/index.js';

/**
 * Printable booking receipt. The same structure is rendered on screen and printed to A4 / PDF
 * (the print stylesheet hides everything except .receipt-sheet). Amounts come from the booking
 * snapshot: stay currency (original), the currency the guest paid in (transaction currency) and
 * the exchange rate used at the time.
 */
const props = defineProps({
  booking: { type: Object, required: true },
  guestName: { type: String, default: '' },
  guestEmail: { type: String, default: '' },
  propertyAddress: { type: String, default: '' },
  showActions: { type: Boolean, default: true },
});

const b = computed(() => props.booking);
const stayCur = computed(() => b.value.currency || 'CNY');
const paidCur = computed(() => b.value.paymentCurrency || stayCur.value);
const converted = computed(() => paidCur.value !== stayCur.value);

/** Amount in the stay currency snapshot (rounded once to the currency's minor unit). */
const m = (v) => moneyMinor(minorUnits(v, stayCur.value, b.value.fxRate ?? 1), stayCur.value);
const charged = computed(() => moneyMinor(minorUnits(b.value.totalAmount, paidCur.value, b.value.paymentRate ?? 1), paidCur.value));
const statusLabel = computed(() => (b.value.status === 'cancelled' ? t('receipt.cancelled') : b.value.paymentStatus === 'refunded' ? t('receipt.refunded') : t('receipt.paid')));

function print() {
  window.print();
}
</script>

<template>
  <div class="receipt-wrap">
    <div class="receipt-sheet" data-testid="booking-receipt">
      <div class="receipt-head">
        <div>
          <div class="receipt-brand">Stay<span>Direct</span></div>
          <div class="receipt-muted">{{ t('receipt.title') }}</div>
        </div>
        <div style="text-align: right">
          <span class="receipt-pill" :class="{ cancelled: b.status === 'cancelled' }">{{ statusLabel }}</span>
          <div class="receipt-muted" style="margin-top: 6px">{{ t('receipt.bookingNo') }} #{{ b.id }}</div>
        </div>
      </div>

      <div class="receipt-stay">
        <div class="receipt-stay-name">{{ b.propertyName }}</div>
        <div class="receipt-muted">{{ propertyAddress || b.propertyCity }}</div>
      </div>

      <div class="receipt-grid">
        <div>
          <div class="receipt-k">{{ t('receipt.guest') }}</div>
          <div class="receipt-v">{{ guestName || b.guestName || '—' }}</div>
          <div v-if="guestEmail || b.guestEmail" class="receipt-muted">{{ guestEmail || b.guestEmail }}</div>
        </div>
        <div>
          <div class="receipt-k">{{ t('receipt.bookedOn') }}</div>
          <div class="receipt-v">{{ prettyDateTime(b.createdAt) }}</div>
        </div>
        <div>
          <div class="receipt-k">{{ t('receipt.checkIn') }}</div>
          <div class="receipt-v">{{ prettyDate(b.checkIn) }}</div>
        </div>
        <div>
          <div class="receipt-k">{{ t('receipt.checkOut') }}</div>
          <div class="receipt-v">{{ prettyDate(b.checkOut) }}</div>
        </div>
        <div>
          <div class="receipt-k">{{ t('receipt.stay') }}</div>
          <div class="receipt-v">{{ b.nights }} {{ b.nights === 1 ? t('receipt.night') : t('receipt.nights') }} · {{ b.guests }} {{ b.guests === 1 ? t('receipt.guestOne') : t('receipt.guests') }}</div>
        </div>
        <div>
          <div class="receipt-k">{{ t('receipt.payment') }}</div>
          <div class="receipt-v">{{ gatewayInfo(b.paymentGateway).badge }} · {{ b.paymentMethod }}</div>
          <div class="receipt-muted">{{ b.paymentRef }}<template v-if="b.paidAt"> · {{ prettyDateTime(b.paidAt) }}</template></div>
        </div>
      </div>

      <table class="receipt-table">
        <tbody>
          <tr>
            <td>{{ m(b.nightlyRate) }} × {{ b.nights }} {{ b.nights === 1 ? t('receipt.night') : t('receipt.nights') }}</td>
            <td class="num">{{ moneyMinor(minorUnits(b.nightlyRate, stayCur, b.fxRate ?? 1) * b.nights, stayCur) }}</td>
          </tr>
          <tr v-if="b.cleaningFee > 0">
            <td>{{ t('receipt.cleaning') }}</td>
            <td class="num">{{ m(b.cleaningFee) }}</td>
          </tr>
          <tr v-if="b.discountAmount > 0" class="discount">
            <td>{{ t('receipt.coupon') }} {{ b.couponCode }}</td>
            <td class="num">− {{ m(b.discountAmount) }}</td>
          </tr>
          <tr>
            <td>{{ t('receipt.subtotal') }}</td>
            <td class="num">{{ m(b.subtotal) }}</td>
          </tr>
          <tr v-for="tx in b.taxDetails || []" :key="tx.code">
            <td>{{ tx.name }}<span v-if="tx.ratePercent" class="receipt-muted"> ({{ tx.ratePercent }}%)</span></td>
            <td class="num">{{ m(tx.amount) }}</td>
          </tr>
          <tr class="total">
            <td>{{ t('receipt.total') }}</td>
            <td class="num">{{ converted ? charged : m(b.totalAmount) }}</td>
          </tr>
          <tr v-if="converted">
            <td>{{ t('receipt.totalStay') }} ({{ stayCur }})</td>
            <td class="num">{{ m(b.totalAmount) }}</td>
          </tr>
          <tr v-if="converted">
            <td>{{ t('receipt.rate') }}</td>
            <td class="num">1 CNY = {{ b.paymentRate }} {{ paidCur }}</td>
          </tr>
          <tr>
            <td>{{ t('receipt.fee') }} ({{ Math.round((b.commissionRate || 0.03) * 100) }}%) — {{ t('receipt.paidByHost') }}</td>
            <td class="num">{{ m(b.commissionAmount) }}</td>
          </tr>
          <tr>
            <td>{{ t('receipt.payout') }}</td>
            <td class="num">{{ m(b.payoutAmount) }}</td>
          </tr>
        </tbody>
      </table>

      <div class="receipt-note">
        <strong>{{ t('receipt.sandboxTitle') }}</strong> {{ t('receipt.sandboxBody') }}
        <template v-if="converted"> {{ t('receipt.convBody', { amount: charged, rate: b.paymentRate, cur: paidCur }) }}</template>
        <template v-if="b.status === 'cancelled'">
          {{ t('receipt.cancelledBody') }}<template v-if="b.refundRef"> ({{ t('receipt.refund') }} {{ b.refundRef }})</template>
        </template>
      </div>
      <div class="receipt-foot">{{ t('receipt.foot') }}</div>
    </div>

    <div v-if="showActions" class="receipt-actions no-print">
      <button type="button" class="btn btn-primary" data-testid="print-receipt" @click="print">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9V3h12v6" /><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" /><rect x="6" y="14" width="12" height="8" /></svg>
        {{ t('receipt.print') }}
      </button>
      <span class="small muted">{{ t('receipt.printHint') }}</span>
    </div>
  </div>
</template>
