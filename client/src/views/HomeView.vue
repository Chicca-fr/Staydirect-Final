<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { usePropertiesStore } from '../stores/properties.js';
import { useIntlStore } from '../stores/intl.js';
import { api } from '../api.js';
import PropertyCover from '../components/PropertyCover.vue';
import GradeBadge from '../components/GradeBadge.vue';
import StayRail from '../components/StayRail.vue';
import GeoPicker from '../components/GeoPicker.vue';
import { PROPERTY_TYPES, typeLabel, typeBadge } from '../constants.js';
import { FEATURED_AFRICAN_CITIES } from '../data/cities.js';
import { minorUnits, moneyMinor, todayISO, addDaysISO, nightsBetween } from '../format.js';
import { t, locale } from '../i18n/index.js';

const router = useRouter();
const store = usePropertiesStore();
const intl = useIntlStore();
const today = todayISO();

/* ---------------- Search ---------------- */
const search = reactive({
  geo: {
    countryCode: null,
    countryName: '',
    regionId: null,
    regionName: '',
    districtId: null,
    districtName: '',
    cityId: null,
    cityName: '',
  },
  checkIn: '',
  checkOut: '',
  guests: 2,
});
const searchError = ref('');

/** A date range always stays valid: when check-out is not later than check-in, move it to the
 *  next night instead of clearing it (one night minimum — the server enforces the same rule). */
function keepRangeValid(form) {
  if (form.checkIn && form.checkOut && form.checkOut <= form.checkIn) {
    form.checkOut = addDaysISO(form.checkIn, 1);
  }
}
watch(() => search.checkIn, () => keepRangeValid(search));

/* ---------------- Location-based recommendations ---------------- */
const reco = ref({ label: '', basis: '', items: [] });

async function loadRecommendations() {
  try {
    const data = await api('/recommendations', { query: { limit: 8 } });
    reco.value = { label: data.label || '', basis: data.basis || '', items: data.items || [] };
  } catch {
    reco.value = { label: '', basis: '', items: [] };
  }
}

onMounted(() => {
  store.search({ sort: 'recommended' });
  loadRecommendations();
  intl.ensure();
});

function goSearch() {
  searchError.value = '';
  keepRangeValid(search);
  if (search.checkIn && search.checkIn < today) {
    searchError.value = t('search.pastDate');
    return;
  }
  const g = search.geo || {};
  router.push({
    name: 'explore',
    query: {
      country: g.countryCode || undefined,
      region: g.regionId || undefined,
      cityId: g.cityId || undefined,
      checkIn: search.checkIn || undefined,
      checkOut: search.checkOut || undefined,
      guests: search.guests || undefined,
    },
  });
}

/* ---------------- Clickable stay-type cards ---------------- */
const typeCards = computed(() =>
  PROPERTY_TYPES.map((type, i) => ({
    ...type,
    count: store.items.filter((p) => p.type === type.value).length,
    sample: { id: i + 1, type: type.value, city: '' },
  }))
);

const featured = computed(() => store.items.slice(0, 10));

/* ---------------- Live booking preview (what a guest sees before booking) ---------------- */
const FALLBACK_PREVIEW = {
  id: null,
  name: 'Riad Olive Grove Villa',
  city: 'Marrakech',
  country: 'Morocco',
  countryCode: 'MA',
  currency: 'MAD',
  type: 'villa',
  pricePerNight: 1680,
  cleaningFee: 220,
  maxGuests: 6,
  grade: 5,
};

const previewStay = computed(
  () => store.items.find((p) => p.type === 'villa') || store.items.find((p) => p.grade) || store.items[0] || FALLBACK_PREVIEW
);

/**
 * Prices in the local currency of the stay's country, converted ONCE per line to the
 * currency's minor unit (see client/src/format.js and server/src/money.js). This keeps the
 * preview honest: "MAD 2,583.24 × 3 nights" shows 7,749.72, not 7,749.71.
 */
const previewCurrency = computed(() => previewStay.value.currency || 'CNY');
const previewMinor = (valueCny) => minorUnits(valueCny, previewCurrency.value);
const previewCur = (valueCny) => moneyMinor(previewMinor(valueCny), previewCurrency.value);

const preview = reactive({
  checkIn: addDaysISO(today, 14),
  checkOut: addDaysISO(today, 17),
  guests: 2,
});

watch(() => preview.checkIn, () => keepRangeValid(preview));

const previewNights = computed(() => nightsBetween(preview.checkIn, preview.checkOut));
const previewSubtotal = computed(() =>
  previewNights.value > 0
    ? previewStay.value.pricePerNight * previewNights.value + (previewStay.value.cleaningFee || 0)
    : 0
);

/** Country taxes for the preview stay (fetched from /api/intl/taxes, mirrored by a local estimate). */
const previewTax = ref({ totalCents: 0, lines: [] });
let taxSeq = 0;

function estimateTax() {
  const country = previewStay.value.countryCode;
  const subtotal = previewSubtotal.value;
  const nights = previewNights.value;
  const guests = preview.guests;
  if (!country || subtotal <= 0) return { totalCents: 0, lines: [] };
  const rules = intl.summary?.taxRulesByCountry?.[country] || [];
  const lines = [];
  let total = 0;
  for (const r of rules) {
    let amount = 0;
    if (r.kind === 'percent') amount = Math.round((subtotal * r.rateBp) / 10000);
    else if (r.kind === 'per_guest_night') amount = (r.perGuestNightCents || 0) * guests * nights;
    else if (r.kind === 'per_night') amount = (r.perNightCents || 0) * nights;
    else amount = r.fixedCents || 0;
    if (amount > 0) {
      lines.push({ code: r.code, name: r.name, amount });
      total += amount;
    }
  }
  return { totalCents: total, lines };
}

watch(
  [previewSubtotal, previewNights, () => preview.guests, () => previewStay.value.countryCode, () => previewStay.value.id],
  async ([subtotal, nights, guests, country]) => {
    const seq = ++taxSeq;
    if (!country || subtotal <= 0 || nights <= 0) {
      previewTax.value = { totalCents: 0, lines: [] };
      return;
    }
    previewTax.value = estimateTax();
    try {
      const data = await api('/intl/taxes', {
        query: { country, subtotal, nights, guests, currency: previewStay.value.currency || undefined },
      });
      if (seq === taxSeq && data?.preview) {
        previewTax.value = { totalCents: data.preview.taxTotal, lines: data.preview.lines || [] };
      }
    } catch {
      /* keep the local estimate */
    }
  },
  { immediate: true }
);

const previewTaxTotal = computed(() => previewTax.value.totalCents || 0);
const previewTotal = computed(() => previewSubtotal.value + previewTaxTotal.value);
/** The same total in the guest's chosen display currency (indicative), when one is active. */
const previewTotalConverted = computed(() => {
  const dc = intl.displayCurrency;
  if (!dc || dc === previewCurrency.value) return '';
  const meta = intl.currencies.find((c) => c.code === dc);
  if (!meta) return '';
  return moneyMinor(minorUnits(previewTotal.value, dc), dc, locale.value);
});
const previewLink = computed(() => {
  if (!previewStay.value.id || previewNights.value <= 0) return { name: 'explore' };
  return {
    name: 'property',
    params: { id: previewStay.value.id },
    query: { checkIn: preview.checkIn, checkOut: preview.checkOut, guests: preview.guests },
  };
});

/* ---------------- Guest booking steps ---------------- */
const BOOKING_STEPS = [1, 2, 3, 4].map((n) => ({
  titleKey: `home.steps.${n}.title`,
  textKey: `home.steps.${n}.text`,
}));

const TRUST = [
  'home.trust.availability',
  'home.trust.fees',
  'home.trust.cancel',
  'home.trust.grades',
  'home.trust.pay',
  'home.trust.currency',
  'home.trust.taxes',
  'home.trust.distances',
];
</script>

<template>
  <div>
    <!-- Hero: guest search + live booking preview -->
    <section class="hero sd-home">
      <div class="container hero-grid">
        <div class="sd-intro">
          <div class="sd-copy">
          <span class="eyebrow">{{ t('home.eyebrow') }}</span>
          <h1 class="hero-title">{{ t('home.title1') }}<br /><em>{{ t('home.title2') }}</em></h1>
          <p class="hero-sub">{{ t('home.sub') }}</p>

          </div>
          <RouterLink v-if="previewStay.id" class="sd-photo"
            :to="{ name: 'property', params: { id: previewStay.id } }">
            <PropertyCover :property="previewStay" :show-city="false" :show-badge="false" />
            <span class="sd-caption">
              <span><strong>{{ previewStay.name }}</strong>
                <small>{{ [previewStay.city, previewStay.country].filter(Boolean).join(', ') }}</small>
              </span>
              <span class="sd-arrow" aria-hidden="true">↗</span>
            </span>
          </RouterLink>
        </div>

        <div class="sd-tools">
          <form class="search-card" @submit.prevent="goSearch">
            <div class="search-grid search-grid-geo">
              <GeoPicker
                id-prefix="h-geo"
                v-model="search.geo"
                :levels="['country', 'region', 'city']"
                :allow-request="true"
                inline
              />
              <div class="field">
                <label for="h-in">{{ t('home.checkin') }}</label>
                <input id="h-in" v-model="search.checkIn" type="date" class="input" :min="today" />
              </div>
              <div class="field">
                <label for="h-out">{{ t('home.checkout') }}</label>
                <input id="h-out" v-model="search.checkOut" type="date" class="input" :min="addDaysISO(search.checkIn || today, 1)" />
              </div>
              <div class="field">
                <label for="h-guests">{{ t('home.guests') }}</label>
                <select id="h-guests" v-model.number="search.guests" class="select">
                  <option v-for="n in 12" :key="n" :value="n">{{ n }}</option>
                </select>
              </div>
              <button class="btn btn-primary" type="submit">{{ t('home.search') }}</button>
            </div>
            <p v-if="searchError" class="field-error" style="margin-top: 8px">{{ searchError }}</p>
            <div class="city-quick">
              <span class="small muted">{{ t('home.popular') }}</span>
              <RouterLink
                v-for="c in FEATURED_AFRICAN_CITIES"
                :key="c"
                :to="{ name: 'explore', query: { city: c } }"
                class="chip chip-link"
              >{{ c }}</RouterLink>
            </div>
          </form>

          <div class="hero-trust">
            <span v-for="key in TRUST" :key="key">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12.5 9.5 18 20 6.5" /></svg>
              {{ t(key) }}
            </span>
          </div>
        </div>

        <!-- Live booking preview -->
        <details v-if="previewStay.id" class="preview-wrap">
          <summary>{{ t('home.preview.title') }} · {{ previewStay.name }}</summary>
          <div class="preview-card">
            <div class="preview-top">
              <span class="eyebrow" style="color: var(--teal)">{{ t('home.preview.title') }}</span>
              <span class="badge" :class="typeBadge(previewStay.type)">{{ t('type.' + previewStay.type) === 'type.' + previewStay.type ? typeLabel(previewStay.type) : t('type.' + previewStay.type) }}</span>
            </div>

            <div class="preview-stay">
              <div>
                <div class="preview-name">{{ previewStay.name }}</div>
                <div class="small muted">
                  {{ previewStay.city }}<template v-if="previewStay.country">, {{ previewStay.country }}</template> · Up to {{ previewStay.maxGuests }} {{ t('bk.guestsPlural') }}
                </div>
                <div class="small muted" style="margin-top: 2px">
                  {{ t('home.preview.prices') }} <strong>{{ previewStay.currency }}</strong> — {{ t('home.preview.local') }}
                </div>
              </div>
              <GradeBadge :grade="previewStay.grade" size="sm" :show-pending="false" />
            </div>

            <div class="booking-dates" style="margin-top: 14px">
              <div class="field">
                <label for="pv-in">{{ t('home.checkin') }}</label>
                <input id="pv-in" v-model="preview.checkIn" type="date" class="input" :min="today" />
              </div>
              <div class="field">
                <label for="pv-out">{{ t('home.checkout') }}</label>
                <input id="pv-out" v-model="preview.checkOut" type="date" class="input" :min="addDaysISO(preview.checkIn || today, 1)" />
              </div>
            </div>

            <div class="field" style="margin-top: 12px">
              <label for="pv-guests">{{ t('home.guests') }}</label>
              <select id="pv-guests" v-model.number="preview.guests" class="select">
                <option v-for="n in previewStay.maxGuests" :key="n" :value="n">{{ n }} {{ n === 1 ? t('bk.guest') : t('bk.guestsPlural') }}</option>
              </select>
            </div>

            <div v-if="previewNights > 0" class="breakdown">
              <div class="breakdown-row">
                <span>{{ previewCur(previewStay.pricePerNight) }} × {{ previewNights }} {{ previewNights === 1 ? t('home.preview.night') : t('home.preview.nights') }}</span>
                <span>{{ moneyMinor(previewMinor(previewStay.pricePerNight) * previewNights, previewCurrency) }}</span>
              </div>
              <div v-if="previewStay.cleaningFee > 0" class="breakdown-row">
                <span>{{ t('home.preview.cleaning') }}</span>
                <span>{{ previewCur(previewStay.cleaningFee) }}</span>
              </div>
              <div v-for="tx in previewTax.lines" :key="tx.code" class="breakdown-row">
                <span>{{ tx.name }}</span>
                <span>{{ previewCur(tx.amount) }}</span>
              </div>
              <div class="breakdown-row">
                <span>{{ t('home.preview.serviceFee') }}</span>
                <span style="color: var(--teal); font-weight: 650">{{ previewCur(0) }}</span>
              </div>
              <div class="breakdown-row total">
                <span>{{ t('home.preview.youPay') }}</span>
                <span>{{ previewCur(previewTotal) }}</span>
              </div>
              <div v-if="previewTotalConverted" class="breakdown-row small muted">
                <span>{{ t('home.preview.inDisplay') }} {{ intl.displayCurrency }}</span>
                <span>≈ {{ previewTotalConverted }} <span class="muted">· {{ t('home.preview.indicative') }}</span></span>
              </div>
            </div>
            <div v-else class="alert alert-warn" style="margin: 14px 0">
              {{ t('home.preview.dateHint') }}
            </div>

            <RouterLink v-if="previewNights > 0" :to="previewLink" class="btn btn-primary btn-lg btn-block">
              {{ t('home.preview.reserve') }} · {{ previewCur(previewTotal) }}
            </RouterLink>
            <button v-else type="button" class="btn btn-primary btn-lg btn-block" disabled>{{ t('home.preview.pickDates') }}</button>

            <p class="small muted" style="margin-top: 10px; text-align: center">
              {{ t('home.preview.note') }}
            </p>
          </div>
        </details>
      </div>
    </section>

    <!-- Clickable stay-type cards -->
    <section class="section" style="padding-top: 10px; padding-bottom: 44px">
      <div class="container">
        <div class="section-head">
          <div>
            <h2 class="section-title">{{ t('home.types.title') }}</h2>
            <p class="section-sub">{{ t('home.types.sub') }}</p>
          </div>
          <RouterLink to="/explore" class="btn btn-outline">{{ t('home.types.all') }}</RouterLink>
        </div>
        <div class="type-grid">
          <RouterLink
            v-for="tc in typeCards"
            :key="tc.value"
            :to="{ name: 'explore', query: { type: tc.value } }"
            class="type-card"
            :data-type="tc.value"
          >
            <div class="type-card-art">
              <PropertyCover :property="tc.sample" :show-city="false" :show-badge="false" />
            </div>
            <div class="type-card-body">
              <div class="type-card-title">
                <span>{{ tc.label }}</span>
                <span class="type-card-count">{{ tc.count }} {{ tc.count === 1 ? t('home.types.stay') : t('home.types.stays') }}</span>
              </div>
              <div class="small muted">{{ tc.blurb }}</div>
              <div class="type-card-cta">{{ t('home.types.view') }} {{ tc.plural.toLowerCase() }} →</div>
            </div>
          </RouterLink>
        </div>
      </div>
    </section>

    <!-- Location-based recommendations -->
    <section v-if="reco.items.length" class="section" style="padding-top: 0" data-testid="home-reco">
      <div class="container">
        <div class="section-head">
          <div>
            <h2 class="section-title">{{ t('home.reco.title') }}</h2>
            <p class="section-sub">{{ t('home.reco.sub') }} <span v-if="reco.label" class="chip">{{ reco.label }}</span></p>
          </div>
          <RouterLink to="/explore" class="btn btn-outline">{{ t('home.types.all') }}</RouterLink>
        </div>
        <StayRail :items="reco.items" :label="t('home.reco.title')" />
      </div>
    </section>

    <!-- Featured stays -->
    <section class="section" style="padding-top: 12px">
      <div class="container">
        <div class="section-head">
          <div>
            <h2 class="section-title">{{ t('home.featured.title') }}</h2>
            <p class="section-sub">{{ t('home.featured.sub') }}</p>
          </div>
          <RouterLink to="/explore" class="btn btn-outline">{{ t('home.types.all') }}</RouterLink>
        </div>

        <div v-if="store.loading" class="loading-block">
          <div class="spinner" />
          <span>Loading stays…</span>
        </div>
        <div v-else-if="store.error" class="alert alert-error">
          {{ store.error }}
        </div>
        <div v-else-if="!featured.length" class="empty">
          <h3>No stays yet</h3>
          <p>New places are being added by hosts — check back soon or browse all destinations.</p>
          <RouterLink to="/explore" class="btn btn-primary">Explore stays</RouterLink>
        </div>
        <StayRail v-else :items="featured" :label="t('home.featured.title')" />
      </div>
    </section>

    <!-- What booking looks like for guests -->
    <section class="container" style="padding-bottom: 56px">
      <div class="section-head">
        <div>
          <h2 class="section-title">{{ t('home.steps.title') }}</h2>
          <p class="section-sub">{{ t('home.steps.sub') }}</p>
        </div>
      </div>
      <div class="steps-grid steps-grid-4">
        <div v-for="(s, i) in BOOKING_STEPS" :key="s.titleKey" class="step-card">
          <div class="step-num">{{ i + 1 }}</div>
          <h3>{{ t(s.titleKey) }}</h3>
          <p>{{ t(s.textKey) }}</p>
        </div>
      </div>
    </section>

    <!-- Compact host call-to-action (full host outlook lives on /hosts) -->
    <section class="container" style="padding-bottom: 64px">
      <div class="host-cta">
        <div>
          <span class="eyebrow" style="color: #ffb08f">{{ t('home.host.eyebrow') }}</span>
          <h2>{{ t('home.host.title') }}</h2>
          <p>{{ t('home.host.text') }}</p>
        </div>
        <div class="actions-row">
          <RouterLink :to="{ name: 'auth', query: { mode: 'register', role: 'abode' } }" class="btn btn-primary">{{ t('home.host.cta') }}</RouterLink>
          <RouterLink to="/hosts" class="btn host-cta-ghost">{{ t('home.host.more') }}</RouterLink>
        </div>
      </div>
    </section>
  </div>
</template>
