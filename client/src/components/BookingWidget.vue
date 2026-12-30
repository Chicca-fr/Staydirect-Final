<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useAuthStore } from '../stores/auth.js';
import { useBookingsStore } from '../stores/bookings.js';
import { useRewardsStore } from '../stores/rewards.js';
import { useIntlStore } from '../stores/intl.js';
import { ApiError, api } from '../api.js';
import { typeLabel, typeBadge, gatewayInfo, couponValueLabel } from '../constants.js';
import { currencyMeta } from '../data/currencies.js';
import { money, moneyMinor, minorUnits, coins as fmtCoins, nightsBetween, todayISO, prettyDate, addDaysISO } from '../format.js';
import { t, locale } from '../i18n/index.js';
import LocalTime from './LocalTime.vue';
import BookingReceipt from './BookingReceipt.vue';

const props = defineProps({
  property: { type: Object, required: true },
  commissionRate: { type: Number, default: 0.03 },
});
const emit = defineEmits(['booked']);

const auth = useAuthStore();
const bookings = useBookingsStore();
const rewards = useRewardsStore();
const intl = useIntlStore();
const router = useRouter();
const route = useRoute();

onMounted(() => intl.ensure());

const today = todayISO();
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const IBAN_RE = /^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/;

/** Pre-fills check-in / check-out / guests when arriving from a link (e.g. the home booking preview). */
function initialForm() {
  const q = route.query;
  const ci = typeof q.checkIn === 'string' && DATE_RE.test(q.checkIn) && q.checkIn >= today ? q.checkIn : '';
  const co = typeof q.checkOut === 'string' && DATE_RE.test(q.checkOut) && ci && q.checkOut > ci ? q.checkOut : '';
  const g = Number(q.guests);
  const guests = Number.isInteger(g) && g >= 1 && g <= props.property.maxGuests ? g : 1;
  return { checkIn: ci, checkOut: co, guests };
}

const form = reactive(initialForm());
const fieldErrors = ref({});
const formError = ref('');
const submitting = ref(false);
const result = ref(null); // { booking, payment, emails, coinsEarned, newAwards }
const confirmed = computed(() => result.value?.booking || null);

/* ---------------- Currency: stay's local currency or the guest's display currency ---------------- */
const stayCurrency = computed(() => props.property.currency || 'CNY');
const stayMeta = computed(() => currencyMeta(stayCurrency.value));
/** What the guest chose: '' = the stay's own local currency. */
const chosen = ref(intl.displayCurrency || '');
watch(
  () => intl.displayCurrency,
  (code) => {
    if (code !== chosen.value) chosen.value = code || '';
  }
);
/** Currency actually used for the price breakdown and the charge. */
const currency = computed(() => chosen.value || stayCurrency.value);
const curMeta = computed(() => currencyMeta(currency.value));
const converted = computed(() => currency.value !== stayCurrency.value);
/**
 * Formats a base-CNY amount in the chosen currency, rounded ONCE to the currency's minor unit.
 * This mirrors server/src/intl/currencies.js convertCents() so the breakdown on screen equals the
 * amount the server snapshots when the booking is created (e.g. MAD 2,583.24 x 3 nights = 7,749.72).
 */
const cur = (v) => moneyMinor(minorUnits(v, currency.value), currency.value, locale.value);
const curMinor = (v) => minorUnits(v, currency.value);

/* ---------------- Payment gateway (methods available in the stay's country) ---------------- */
const pay = reactive({
  gateway: 'card',
  cardName: '',
  cardNumber: '',
  expiry: '',
  cvv: '',
  phone: '',
  email: '',
  accountName: '',
  iban: '',
  bank: '',
  upiId: '',
  pixKey: '',
  account: '',
});

const methods = computed(() => {
  if (Array.isArray(props.property.paymentMethods) && props.property.paymentMethods.length) {
    return props.property.paymentMethods;
  }
  return intl.methodsForCountry(props.property.countryCode);
});
const globalMethods = computed(() => methods.value.filter((g) => g.countries === 'global'));
const localMethods = computed(() => methods.value.filter((g) => g.countries !== 'global'));
const activeGateway = computed(() => methods.value.find((g) => g.id === pay.gateway) || gatewayInfo(pay.gateway));
const gatewayFields = computed(() => activeGateway.value?.fields || []);
const isCardGateway = computed(() => pay.gateway === 'card' || pay.gateway === 'mada');
const isMobileGateway = computed(() => ['mpesa', 'mtn_momo', 'airtel_money', 'orange_money', 'fawry'].includes(pay.gateway));
const isEmailGateway = computed(() => ['paypal', 'klarna', 'mercadopago'].includes(pay.gateway));
const isWalletAccount = computed(() => ['alipay', 'wechat_pay'].includes(pay.gateway));

function chooseGateway(id) {
  pay.gateway = id;
  fieldErrors.value = {};
}
// Keep the selected gateway valid when the stay (and its country) changes.
watch(
  methods,
  (list) => {
    if (list.length && !list.some((g) => g.id === pay.gateway)) pay.gateway = list[0].id;
  },
  { immediate: true }
);

/* ---------------- Coupons ---------------- */
const couponCode = ref('');
const activeCoupons = computed(() => rewards.activeCoupons);
const selectedCoupon = computed(() => activeCoupons.value.find((c) => c.code === couponCode.value) || null);

onMounted(() => {
  if (auth.isLoggedIn && !rewards.summary) rewards.fetch();
});
watch(
  () => auth.isLoggedIn,
  (loggedIn) => {
    if (loggedIn && !rewards.summary) rewards.fetch();
    if (!loggedIn) couponCode.value = '';
  }
);

/* ---------------- Price calculation (mirrors the server) ---------------- */
const nights = computed(() => nightsBetween(form.checkIn, form.checkOut));
const validRange = computed(() => nights.value > 0);
const guestCount = computed(() => Math.max(1, Number(form.guests) || 1));
const gross = computed(() =>
  validRange.value ? props.property.pricePerNight * nights.value + props.property.cleaningFee : 0
);
const couponError = computed(() => {
  const c = selectedCoupon.value;
  if (!c) return '';
  if (gross.value < c.minSpend) {
    return `This coupon needs a minimum stay value of ${cur(c.minSpend)}.`;
  }
  return '';
});
const discount = computed(() => {
  const c = selectedCoupon.value;
  if (!c || couponError.value) return 0;
  // Same rule as server/src/routes/bookings.routes.js: percent coupons round to whole cents in CNY.
  const d = c.kind === 'percent' ? Math.round(gross.value * 100 * (c.value / 100)) / 100 : c.value;
  const capped = c.maxDiscount !== null && c.maxDiscount !== undefined ? Math.min(d, c.maxDiscount) : d;
  return Math.max(0, Math.round(Math.min(capped, gross.value) * 100) / 100);
});
// What the host receives for the stay after the coupon. Commission = 3% of this amount.
const subtotal = computed(() => Math.round((gross.value - discount.value) * 100) / 100);

/* ---------------- Country taxes (rules from the property detail; live preview from the server) ---------------- */
const taxRules = computed(() => props.property.taxes?.rules || []);
const regulations = computed(() => props.property.taxes?.regulations || null);
const taxPreview = ref(null); // { taxTotal, total, lines: [{ code, name, amount, ... }] }
let taxTimer = null;
let taxSeq = 0;

function taxPreviewFromRules() {
  // Instant estimate using the same arithmetic as server/src/intl/taxes.js, replaced by the
  // authoritative server preview as soon as it arrives.
  const lines = [];
  let total = 0;
  for (const r of taxRules.value) {
    const amountCents =
      Math.round((Math.round(subtotal.value * 100) * (r.rateBp || 0)) / 10000) +
      (r.perGuestNightCents || 0) * guestCount.value * nights.value +
      (r.perNightCents || 0) * nights.value;
    if (amountCents <= 0) continue;
    total += amountCents;
    lines.push({ code: r.code, name: r.name, kind: r.kind, ratePercent: r.ratePercent, amount: amountCents / 100, note: r.note || '' });
  }
  return { lines, taxTotal: Math.round(total) / 100, total: Math.round((subtotal.value + total / 100) * 100) / 100 };
}

const taxLines = computed(() => taxPreview.value?.lines || []);
const taxTotal = computed(() => (validRange.value ? taxPreview.value?.taxTotal || 0 : 0));
const totalToPay = computed(() => Math.round((subtotal.value + taxTotal.value) * 100) / 100);

watch(
  [subtotal, nights, guestCount, validRange, () => props.property.id, () => props.property.countryCode],
  () => {
    taxPreview.value = validRange.value ? taxPreviewFromRules() : null;
    clearTimeout(taxTimer);
    if (!validRange.value || !taxRules.value.length) return;
    const seq = ++taxSeq;
    taxTimer = setTimeout(async () => {
      try {
        const data = await api('/intl/taxes', {
          query: {
            country: props.property.countryCode || '',
            subtotal: subtotal.value,
            nights: nights.value,
            guests: guestCount.value,
          },
        });
        if (seq === taxSeq && data.preview) taxPreview.value = data.preview;
      } catch {
        /* keep the local estimate */
      }
    }, 250);
  },
  { immediate: true }
);

const commission = computed(() => Math.round(subtotal.value * 100 * props.commissionRate) / 100);
const payout = computed(() => Math.round(subtotal.value * 100 - commission.value * 100) / 100);

// Reset the form whenever another property is opened (keeping dates passed in the URL).
watch(
  () => props.property.id,
  () => {
    Object.assign(form, initialForm());
    fieldErrors.value = {};
    formError.value = '';
    result.value = null;
    couponCode.value = '';
    Object.assign(pay, {
      gateway: methods.value[0]?.id || 'card', cardName: '', cardNumber: '', expiry: '', cvv: '', phone: '', email: '',
      accountName: '', iban: '', bank: '', upiId: '', pixKey: '', account: '',
    });
  }
);

// Keep check-out after check-in: when the guest moves check-in to or past check-out,
// check-out moves to the day after check-in (same rule as the home-page search preview).
watch(
  () => form.checkIn,
  (value) => {
    if (value && form.checkOut && form.checkOut <= value) form.checkOut = addDaysISO(value, 1);
  }
);

function validate() {
  const errors = {};
  if (!form.checkIn) errors.checkIn = t('err.checkin.choose');
  else if (form.checkIn < today) errors.checkIn = t('err.checkin.past');
  if (!form.checkOut) errors.checkOut = t('err.checkout.choose');
  else if (form.checkIn && form.checkOut <= form.checkIn) errors.checkOut = t('err.checkout.after');
  else if (nights.value > 30) errors.checkOut = t('err.checkout.max');
  const g = Number(form.guests);
  if (!Number.isInteger(g) || g < 1 || g > props.property.maxGuests) {
    errors.guests = t('err.guests.max', { n: props.property.maxGuests });
  }
  if (couponError.value) errors.couponCode = couponError.value;

  // Payment gateway fields (mirrors server/src/payments.js validatePayment)
  const gw = pay.gateway;
  if (isCardGateway.value) {
    if (pay.cardName.trim().length < 2) errors.cardName = t('err.card.name');
    const digits = pay.cardNumber.replace(/[\s-]/g, '');
    if (!/^\d{13,19}$/.test(digits)) errors.cardNumber = t('err.card.number');
    if (!/^(0[1-9]|1[0-2])\/(\d{2}|\d{4})$/.test(pay.expiry.trim())) errors.expiry = t('err.card.expiry');
    if (!/^\d{3,4}$/.test(pay.cvv.trim())) errors.cvv = t('err.card.cvv');
  } else if (isMobileGateway.value) {
    const digits = pay.phone.replace(/[\s-]/g, '').replace(/^\+/, '');
    if (!/^\d{9,15}$/.test(digits)) {
      errors.phone = gw === 'mpesa'
        ? t('err.mobile.phone', { method: 'M-Pesa (2547XXXXXXXX)' })
        : gw === 'mtn_momo'
          ? t('err.mobile.phone', { method: 'MTN MoMo (23324XXXXXXX)' })
          : t('err.mobile.phone', { method: activeGateway.value.name });
    }
  } else if (gw === 'paynow') {
    const digits = pay.phone.replace(/[\s-]/g, '').replace(/^\+65/, '').replace(/^\+/, '');
    if (!/^\d{8}$/.test(digits)) errors.phone = t('err.paynow.phone');
  } else if (isEmailGateway.value) {
    if (!EMAIL_RE.test(pay.email.trim())) errors.email = t('err.email.account', { method: activeGateway.value.name });
  } else if (gw === 'sepa') {
    if (pay.accountName.trim().length < 2) errors.accountName = t('err.sepa.name');
    const iban = pay.iban.replace(/\s+/g, '').toUpperCase();
    if (!IBAN_RE.test(iban)) errors.iban = t('err.sepa.iban');
  } else if (gw === 'ideal') {
    if (!intl.idealBanks[pay.bank]) errors.bank = t('err.ideal.bank');
  } else if (gw === 'upi') {
    if (!/^[a-zA-Z0-9._-]{2,}@[a-zA-Z]{2,}$/.test(pay.upiId.trim())) errors.upiId = t('err.upi.id');
  } else if (gw === 'pix') {
    if (!/^[A-Za-z0-9@._+\-:]{3,80}$/.test(pay.pixKey.trim())) errors.pixKey = t('err.pix.key');
  } else if (isWalletAccount.value) {
    const acc = pay.account.trim();
    if (acc && (acc.length < 3 || acc.length > 80)) errors.account = t('err.wallet.account');
  }
  return errors;
}

function paymentPayload() {
  const base = { gateway: pay.gateway, currency: currency.value };
  const gw = pay.gateway;
  if (isCardGateway.value) {
    return { ...base, cardName: pay.cardName.trim(), cardNumber: pay.cardNumber.trim(), expiry: pay.expiry.trim(), cvv: pay.cvv.trim() };
  }
  if (isMobileGateway.value || gw === 'paynow') return { ...base, phone: pay.phone.trim() };
  if (isEmailGateway.value) return { ...base, email: pay.email.trim() };
  if (gw === 'sepa') return { ...base, accountName: pay.accountName.trim(), iban: pay.iban.trim() };
  if (gw === 'ideal') return { ...base, bank: pay.bank };
  if (gw === 'upi') return { ...base, upiId: pay.upiId.trim() };
  if (gw === 'pix') return { ...base, pixKey: pay.pixKey.trim() };
  if (isWalletAccount.value) return { ...base, account: pay.account.trim() };
  return base; // Apple Pay, Google Pay, Bancontact, BLIK, Boleto
}

async function submit() {
  if (!auth.isLoggedIn) {
    router.push({ name: 'auth', query: { mode: 'signin', redirect: route.fullPath } });
    return;
  }
  formError.value = '';
  fieldErrors.value = validate();
  if (Object.keys(fieldErrors.value).length) return;

  submitting.value = true;
  try {
    const data = await bookings.create({
      propertyId: props.property.id,
      checkIn: form.checkIn,
      checkOut: form.checkOut,
      guests: Number(form.guests),
      couponCode: couponCode.value || undefined,
      payment: paymentPayload(),
    });
    result.value = data;
    if (rewards.summary) rewards.fetch();
    emit('booked');
  } catch (err) {
    if (err instanceof ApiError) {
      formError.value = err.message;
      fieldErrors.value = err.fields || {};
    } else {
      formError.value = 'Booking failed. Please try again.';
    }
  } finally {
    submitting.value = false;
  }
}

function bookAnother() {
  result.value = null;
  form.checkIn = today;
  form.checkOut = addDaysISO(today, 1);
  form.guests = 1;
  couponCode.value = '';
  Object.assign(pay, { cardName: '', cardNumber: '', expiry: '', cvv: '', phone: '', email: '', accountName: '', iban: '', bank: '', upiId: '', pixKey: '', account: '' });
}

/** Receipt helper: amounts in the stay currency snapshotted on the booking (rounded once per amount). */
const paidMinor = (v) => minorUnits(v, confirmed.value?.currency || stayCurrency.value, confirmed.value?.fxRate ?? 1);
const paid = (v) => moneyMinor(paidMinor(v), confirmed.value?.currency || stayCurrency.value, locale.value);
/** What the guest was actually charged (may be a different currency from the stay's). */
const chargedText = computed(() => {
  const b = confirmed.value;
  if (!b) return '';
  if (b.paymentCurrency && b.paymentCurrency !== b.currency) {
    return moneyMinor(minorUnits(b.totalAmount, b.paymentCurrency, b.paymentRate), b.paymentCurrency, locale.value);
  }
  return paid(b.totalAmount);
});
const wasConverted = computed(() => {
  const b = confirmed.value;
  return Boolean(b && b.paymentCurrency && b.paymentCurrency !== b.currency);
});
/** What the guest is charged in the currency they chose (shown above the Pay button). */
const chargeText = computed(() => {
  if (!converted.value) return cur(totalToPay.value);
  return cur(totalToPay.value);
});
const stayTotalText = computed(() => moneyMinor(minorUnits(totalToPay.value, stayCurrency.value), stayCurrency.value, locale.value));
</script>

<template>
  <div class="booking-card">
    <!-- Confirmation state -->
    <div v-if="confirmed" class="confirm-box">
      <div class="confirm-icon">
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
          <path d="M4 12.5 9.5 18 20 6.5" />
        </svg>
      </div>
      <h3>{{ t('bk.confirmed') }}</h3>
      <p>Reference #{{ confirmed.id }} · {{ prettyDate(confirmed.checkIn) }} → {{ prettyDate(confirmed.checkOut) }}</p>

      <!-- Payment receipt -->
      <div class="pay-receipt" style="text-align: left">
        <div class="pay-receipt-head">
          <span class="pay-gw-tag">{{ gatewayInfo(confirmed.paymentGateway).badge }}</span>
          <span class="badge badge-paid">{{ confirmed.paymentStatus === 'paid' ? 'Paid' : confirmed.paymentStatus }}</span>
        </div>
        <div class="breakdown-row"><span>{{ t('bk.paidWith') }}</span><span class="strong">{{ confirmed.paymentMethod }}</span></div>
        <div class="breakdown-row"><span>{{ t('bk.transaction') }}</span><span class="mono">{{ confirmed.paymentRef }}</span></div>
        <div class="breakdown-row"><span>{{ t('bk.currency') }}</span><span>{{ confirmed.currency }} ({{ currencyMeta(confirmed.currency).name }})</span></div>
        <div v-if="wasConverted" class="breakdown-row">
          <span>Charged in {{ confirmed.paymentCurrency }}</span>
          <span class="strong">{{ chargedText }} <span class="muted small">· 1 CNY = {{ confirmed.paymentRate }} {{ confirmed.paymentCurrency }}</span></span>
        </div>
      </div>

      <div class="breakdown" style="text-align: left; margin-top: 12px">
        <div class="breakdown-row">
          <span>{{ paid(confirmed.nightlyRate) }} × {{ confirmed.nights }} {{ confirmed.nights === 1 ? 'night' : 'nights' }}</span>
          <span>{{ moneyMinor(paidMinor(confirmed.nightlyRate) * confirmed.nights, confirmed.currency, locale) }}</span>
        </div>
        <div v-if="confirmed.cleaningFee > 0" class="breakdown-row">
          <span>{{ t('bk.cleaning') }}</span>
          <span>{{ paid(confirmed.cleaningFee) }}</span>
        </div>
        <div v-if="confirmed.discountAmount > 0" class="breakdown-row discount">
          <span>Coupon {{ confirmed.couponCode }}</span>
          <span>− {{ paid(confirmed.discountAmount) }}</span>
        </div>
        <div class="breakdown-row"><span>{{ t('bk.subtotal') }}</span><span>{{ paid(confirmed.subtotal) }}</span></div>
        <template v-if="confirmed.taxDetails?.length">
          <div v-for="tx in confirmed.taxDetails" :key="tx.code" class="breakdown-row tax-row">
            <span>{{ tx.name }}<span v-if="tx.ratePercent" class="muted"> ({{ tx.ratePercent }}%)</span></span>
            <span>{{ paid(tx.amount) }}</span>
          </div>
        </template>
        <div class="breakdown-row total"><span>{{ t('bk.youPaid') }}</span><span>{{ chargedText }}</span></div>
        <div class="breakdown-row fee"><span>{{ t('bk.platformFee') }} ({{ Math.round(confirmed.commissionRate * 100) }}%)</span><span>{{ paid(confirmed.commissionAmount) }}</span></div>
        <div class="breakdown-row payout"><span>{{ t('bk.hostReceives') }}</span><span>{{ paid(confirmed.payoutAmount) }}</span></div>
      </div>

      <div v-if="result.coinsEarned > 0" class="coins-earned" style="text-align: left">
        <span class="coin-dot">●</span>
        <div>
          <strong>+{{ fmtCoins(result.coinsEarned) }} coins earned</strong>
          <div class="small muted">1 coin = ¥0.10 · redeem them for coupons in Rewards</div>
          <div v-if="result.newAwards?.length" class="small" style="margin-top: 4px">
            New award{{ result.newAwards.length > 1 ? 's' : '' }}:
            <span v-for="a in result.newAwards" :key="a.code" class="award-pill">{{ a.icon }} {{ a.title }}</span>
          </div>
        </div>
      </div>

      <!-- Confirmation email preview -->
      <details v-if="result.emails?.length" class="email-preview" style="text-align: left">
        <summary>📧 Confirmation email sent to {{ result.emails[0].toEmail }}</summary>
        <div class="email-preview-body">
          <div class="email-subject">{{ result.emails[0].subject }}</div>
          <pre class="email-text">{{ result.emails[0].body }}</pre>
        </div>
      </details>

      <div class="stack" style="gap: 8px; margin-top: 12px">
        <RouterLink to="/trips" class="btn btn-primary btn-block">{{ t('bk.viewTrips') }}</RouterLink>
        <button type="button" class="btn btn-outline btn-block" @click="bookAnother">{{ t('bk.bookAnother') }}</button>
      </div>

      <!-- Printable receipt (print / save as PDF) -->
      <details class="receipt-details">
        <summary>{{ t('receipt.print') }}</summary>
        <BookingReceipt :booking="confirmed" :guest-name="auth.user?.name || ''" :guest-email="auth.user?.email || ''" :property-address="[property.address, property.cityName || property.city, property.country].filter(Boolean).join(', ')" />
      </details>
    </div>

    <!-- Booking form -->
    <template v-else>
      <div class="booking-price">
        <div class="price">{{ cur(property.pricePerNight) }} <span>{{ t('bk.night') }}</span></div>
        <span class="badge" :class="typeBadge(property.type)">
          {{ typeLabel(property.type) }}
        </span>
      </div>
      <p class="small muted" style="margin: -8px 0 8px">
        <template v-if="converted">
          {{ t('bk.pricesIn') }} <strong>{{ currency }} — {{ curMeta.name }}</strong> ·
          {{ t('bk.localCurrency') }} {{ property.country || property.city }}: <strong>{{ money(property.pricePerNight, stayCurrency, null, locale) }}</strong>
        </template>
        <template v-else>
          {{ t('bk.pricesIn') }} <strong>{{ currency }} — {{ curMeta.name }}</strong> ({{ t('bk.localCurrency') }} {{ property.country || property.city }}).
        </template>
      </p>

      <!-- Display currency for this booking -->
      <div class="bk-currency-row">
        <label for="bk-currency" class="small">{{ t('bk.showIn') }}</label>
        <select id="bk-currency" class="select select-sm" :value="chosen" data-testid="booking-currency" @change="intl.setDisplayCurrency($event.target.value)">
          <option value="">{{ stayCurrency }} — {{ t('bk.localOption') }}</option>
          <option v-for="c in intl.currencies" :key="c.code" :value="c.code">{{ c.code }} — {{ c.name }}</option>
        </select>
      </div>

      <LocalTime v-if="property.timezone" :timezone="property.timezone" :label="t('bk.localTime')" compact />

      <div v-if="formError" class="alert alert-error" style="margin-bottom: 12px" role="alert">
        {{ formError }}
      </div>

      <div class="booking-dates">
        <div class="field">
          <label for="bk-checkin">{{ t('bk.checkin') }}</label>
          <input id="bk-checkin" v-model="form.checkIn" type="date" class="input" :class="{ invalid: fieldErrors.checkIn }" :min="today" />
          <span v-if="fieldErrors.checkIn" class="field-error">{{ fieldErrors.checkIn }}</span>
        </div>
        <div class="field">
          <label for="bk-checkout">{{ t('bk.checkout') }}</label>
          <input id="bk-checkout" v-model="form.checkOut" type="date" class="input" :class="{ invalid: fieldErrors.checkOut }" :min="form.checkIn || today" />
          <span v-if="fieldErrors.checkOut" class="field-error">{{ fieldErrors.checkOut }}</span>
        </div>
      </div>

      <div class="field" style="margin-top: 12px">
        <label for="bk-guests">{{ t('bk.guests') }}</label>
        <select id="bk-guests" v-model.number="form.guests" class="select" :class="{ invalid: fieldErrors.guests }">
          <option v-for="n in property.maxGuests" :key="n" :value="n">{{ n }} {{ n === 1 ? t('bk.guest') : t('bk.guestsPlural') }}</option>
        </select>
        <span v-if="fieldErrors.guests" class="field-error">{{ fieldErrors.guests }}</span>
      </div>

      <!-- Coupon -->
      <div v-if="auth.isLoggedIn" class="field" style="margin-top: 12px">
        <label for="bk-coupon">{{ t('bk.coupon') }}</label>
        <select id="bk-coupon" v-model="couponCode" class="select" :class="{ invalid: fieldErrors.couponCode }">
          <option value="">{{ t('bk.noCoupon') }}</option>
          <option v-for="c in activeCoupons" :key="c.id" :value="c.code">
            {{ c.code }} — {{ couponValueLabel(c) }} ({{ c.label }})
          </option>
        </select>
        <span v-if="couponError" class="field-error">{{ couponError }}</span>
        <span v-else-if="fieldErrors.couponCode" class="field-error">{{ fieldErrors.couponCode }}</span>
        <span v-else-if="selectedCoupon" class="small" style="color: var(--teal); margin-top: 4px">
          Coupon applied: − {{ cur(discount) }}
        </span>
        <span v-else-if="!activeCoupons.length" class="small muted" style="margin-top: 4px">
          No active coupons yet — leave feedback or redeem coins in Rewards.
        </span>
      </div>

      <div v-if="validRange" class="breakdown">
        <div class="breakdown-row">
          <span>{{ cur(property.pricePerNight) }} × {{ nights }} {{ nights === 1 ? 'night' : 'nights' }}</span>
          <span>{{ moneyMinor(curMinor(property.pricePerNight) * nights, currency, locale) }}</span>
        </div>
        <div v-if="property.cleaningFee > 0" class="breakdown-row">
          <span>{{ t('bk.cleaning') }}</span>
          <span>{{ cur(property.cleaningFee) }}</span>
        </div>
        <div v-if="discount > 0" class="breakdown-row discount">
          <span>Coupon {{ selectedCoupon?.code }}</span>
          <span>− {{ cur(discount) }}</span>
        </div>
        <div class="breakdown-row"><span>{{ t('bk.subtotal') }}</span><span>{{ cur(subtotal) }}</span></div>
        <template v-if="taxLines.length">
          <div v-for="tx in taxLines" :key="tx.code" class="breakdown-row tax-row" :title="tx.note || ''">
            <span>{{ tx.name }}<span v-if="tx.ratePercent" class="muted"> ({{ tx.ratePercent }}%)</span></span>
            <span>{{ cur(tx.amount) }}</span>
          </div>
        </template>
        <div class="breakdown-row total">
          <span>{{ t('bk.totalToPay') }}</span>
          <span>{{ cur(totalToPay) }}</span>
        </div>
        <div class="breakdown-row"><span>{{ t('bk.guestServiceFee') }}</span><span style="color: var(--teal); font-weight: 650">{{ cur(0) }}</span></div>
      </div>
      <div v-if="converted && validRange" class="charge-note" data-testid="charge-note">
        You will be charged <strong>{{ chargeText }}</strong> — the stay's total is <strong>{{ stayTotalText }}</strong>
        ({{ stayCurrency }}), converted at 1 CNY = {{ curMeta.rate }} {{ currency }} ({{ t('bk.indicativeRate') }}).
        The conversion is locked at checkout; the amount snapshotted on your booking is the amount you pay.
      </div>

      <div v-if="validRange" class="fee-note" style="margin-bottom: 14px">
        {{ t('bk.feeNote') }}
        <span class="small muted" style="display: block; margin-top: 4px">
          {{ t('bk.platformFee') }} {{ cur(commission) }} · {{ t('bk.hostReceives') }} {{ cur(payout) }}
        </span>
        <span v-if="taxLines.length" class="small muted" style="display: block; margin-top: 4px">{{ t('bk.taxesNote') }}</span>
      </div>

      <!-- Payment gateway picker: methods available in the stay's country -->
      <div class="pay-section">
        <div class="pay-title">{{ t('bk.payWith') }}</div>
        <div v-if="localMethods.length" class="pay-subtitle">{{ t('bk.localMethods') }} {{ property.country || property.countryCode }}</div>
        <div v-if="localMethods.length" class="pay-grid" role="radiogroup" :aria-label="`${t('bk.localMethods')} ${property.country || ''}`">
          <button
            v-for="g in localMethods"
            :key="g.id"
            type="button"
            class="pay-option"
            :class="{ active: pay.gateway === g.id }"
            role="radio"
            :aria-checked="pay.gateway === g.id"
            :data-gateway="g.id"
            @click="chooseGateway(g.id)"
          >
            <span class="pay-option-badge">{{ g.badge }}</span>
            <span class="pay-option-name">{{ g.name }}</span>
            <span class="pay-option-tag">{{ g.tagline }}</span>
          </button>
        </div>
        <div class="pay-subtitle" :class="{ spaced: localMethods.length }">{{ t('bk.globalMethods') }}</div>
        <div class="pay-grid" role="radiogroup" :aria-label="t('bk.globalMethods')">
          <button
            v-for="g in globalMethods"
            :key="g.id"
            type="button"
            class="pay-option"
            :class="{ active: pay.gateway === g.id }"
            role="radio"
            :aria-checked="pay.gateway === g.id"
            :data-gateway="g.id"
            @click="chooseGateway(g.id)"
          >
            <span class="pay-option-badge">{{ g.badge }}</span>
            <span class="pay-option-name">{{ g.name }}</span>
            <span class="pay-option-tag">{{ g.tagline }}</span>
          </button>
        </div>
        <span v-if="fieldErrors.gateway" class="field-error">{{ fieldErrors.gateway }}</span>

        <!-- Card fields (card + mada) -->
        <template v-if="isCardGateway">
          <div class="field">
            <label for="pay-name">{{ t('bk.cardName') }}</label>
            <input id="pay-name" v-model="pay.cardName" class="input" :class="{ invalid: fieldErrors.cardName }" autocomplete="cc-name" placeholder="ALEX WANG" />
            <span v-if="fieldErrors.cardName" class="field-error">{{ fieldErrors.cardName }}</span>
          </div>
          <div class="field">
            <label for="pay-card">{{ t('bk.cardNumber') }}</label>
            <input id="pay-card" v-model="pay.cardNumber" class="input" :class="{ invalid: fieldErrors.cardNumber }" inputmode="numeric" autocomplete="cc-number" placeholder="4242 4242 4242 4242" />
            <span v-if="fieldErrors.cardNumber" class="field-error">{{ fieldErrors.cardNumber }}</span>
          </div>
          <div class="form-row">
            <div class="field">
              <label for="pay-exp">{{ t('bk.expiry') }}</label>
              <input id="pay-exp" v-model="pay.expiry" class="input" :class="{ invalid: fieldErrors.expiry }" autocomplete="cc-exp" placeholder="MM/YY" />
              <span v-if="fieldErrors.expiry" class="field-error">{{ fieldErrors.expiry }}</span>
            </div>
            <div class="field">
              <label for="pay-cvv">{{ t('bk.cvv') }}</label>
              <input id="pay-cvv" v-model="pay.cvv" class="input" :class="{ invalid: fieldErrors.cvv }" inputmode="numeric" autocomplete="cc-csc" placeholder="123" />
              <span v-if="fieldErrors.cvv" class="field-error">{{ fieldErrors.cvv }}</span>
            </div>
          </div>
        </template>

        <!-- Mobile money / PayNow / Fawry phone -->
        <template v-else-if="isMobileGateway || pay.gateway === 'paynow'">
          <div class="field">
            <label for="pay-phone">{{ pay.gateway === 'paynow' ? 'PayNow mobile number (Singapore)' : t('bk.mobilePhone', { method: activeGateway.name }) }}</label>
            <input
              id="pay-phone"
              v-model="pay.phone"
              class="input"
              :class="{ invalid: fieldErrors.phone }"
              inputmode="tel"
              :placeholder="pay.gateway === 'mpesa' ? '2547XXXXXXXX' : pay.gateway === 'paynow' ? '8-digit mobile' : 'Country code + number'"
            />
            <span v-if="fieldErrors.phone" class="field-error">{{ fieldErrors.phone }}</span>
            <span v-else class="small muted" style="margin-top: 4px">{{ t('bk.mobileHint') }}</span>
          </div>
        </template>

        <!-- PayPal / Klarna / Mercado Pago email -->
        <template v-else-if="isEmailGateway">
          <div class="field">
            <label for="pay-email">{{ t('bk.emailAccount', { method: activeGateway.name }) }}</label>
            <input id="pay-email" v-model="pay.email" class="input" :class="{ invalid: fieldErrors.email }" type="email" autocomplete="email" placeholder="you@example.com" />
            <span v-if="fieldErrors.email" class="field-error">{{ fieldErrors.email }}</span>
          </div>
        </template>

        <!-- SEPA direct debit -->
        <template v-else-if="pay.gateway === 'sepa'">
          <div class="field">
            <label for="pay-holder">{{ t('bk.sepaName') }}</label>
            <input id="pay-holder" v-model="pay.accountName" class="input" :class="{ invalid: fieldErrors.accountName }" autocomplete="name" placeholder="ALEX WANG" />
            <span v-if="fieldErrors.accountName" class="field-error">{{ fieldErrors.accountName }}</span>
          </div>
          <div class="field">
            <label for="pay-iban">{{ t('bk.iban') }}</label>
            <input id="pay-iban" v-model="pay.iban" class="input" :class="{ invalid: fieldErrors.iban }" placeholder="DE89 3704 0044 0532 0130 00" />
            <span v-if="fieldErrors.iban" class="field-error">{{ fieldErrors.iban }}</span>
          </div>
        </template>

        <!-- iDEAL bank picker -->
        <template v-else-if="pay.gateway === 'ideal'">
          <div class="field">
            <label for="pay-bank">{{ t('bk.chooseBank') }}</label>
            <select id="pay-bank" v-model="pay.bank" class="select" :class="{ invalid: fieldErrors.bank }">
              <option value="">— {{ t('bk.chooseBank') }} —</option>
              <option v-for="(name, key) in intl.idealBanks" :key="key" :value="key">{{ name }}</option>
            </select>
            <span v-if="fieldErrors.bank" class="field-error">{{ fieldErrors.bank }}</span>
          </div>
        </template>

        <!-- UPI -->
        <template v-else-if="pay.gateway === 'upi'">
          <div class="field">
            <label for="pay-upi">{{ t('bk.upi') }}</label>
            <input id="pay-upi" v-model="pay.upiId" class="input" :class="{ invalid: fieldErrors.upiId }" placeholder="name@okhdfcbank" />
            <span v-if="fieldErrors.upiId" class="field-error">{{ fieldErrors.upiId }}</span>
          </div>
        </template>

        <!-- Pix -->
        <template v-else-if="pay.gateway === 'pix'">
          <div class="field">
            <label for="pay-pix">{{ t('bk.pix') }}</label>
            <input id="pay-pix" v-model="pay.pixKey" class="input" :class="{ invalid: fieldErrors.pixKey }" placeholder="CPF/CNPJ, email, phone or random key" />
            <span v-if="fieldErrors.pixKey" class="field-error">{{ fieldErrors.pixKey }}</span>
          </div>
        </template>

        <!-- Alipay / WeChat Pay account (optional) -->
        <template v-else-if="isWalletAccount">
          <div class="field">
            <label for="pay-account">{{ t('bk.walletAccount') }}</label>
            <input id="pay-account" v-model="pay.account" class="input" :class="{ invalid: fieldErrors.account }" placeholder="+86 138… or you@example.com" />
            <span v-if="fieldErrors.account" class="field-error">{{ fieldErrors.account }}</span>
          </div>
        </template>

        <p v-if="gatewayFields.length === 0 && !isMobileGateway && !isEmailGateway" class="small muted" style="margin-top: 8px">
          {{ activeGateway.tagline }}
        </p>

        <p class="pay-sandbox-note">
          🔒 {{ t('bk.sandbox') }}
        </p>
      </div>

      <button type="button" class="btn btn-primary btn-lg btn-block" :disabled="submitting" @click="submit">
        <template v-if="submitting">{{ t('bk.processing') }}</template>
        <template v-else-if="!auth.isLoggedIn">{{ t('bk.signinToPay') }}</template>
        <template v-else-if="validRange">{{ t('bk.payNow', { amount: cur(totalToPay) }) }}</template>
        <template v-else>{{ t('bk.reserve') }}</template>
      </button>

      <p class="small muted" style="margin-top: 10px; text-align: center">
        {{ t('bk.freeCancel') }}
      </p>
    </template>
  </div>
</template>
