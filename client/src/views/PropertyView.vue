<script setup>
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { usePropertiesStore } from '../stores/properties.js';
import { useIntlStore } from '../stores/intl.js';
import { api } from '../api.js';
import PropertyCover from '../components/PropertyCover.vue';
import BookingWidget from '../components/BookingWidget.vue';
import GradeBadge from '../components/GradeBadge.vue';
import StayRail from '../components/StayRail.vue';
import LocalTime from '../components/LocalTime.vue';
import { typeLabel, typeBadge, partnerLabel } from '../constants.js';
import { money, prettyRange, prettyDate } from '../format.js';
import { t } from '../i18n/index.js';

const route = useRoute();
const store = usePropertiesStore();
const intl = useIntlStore();
const property = computed(() => store.current);

/** Local currency of the stay's country (falls back to base CNY). */
const cur = (value) => money(value, property.value?.currency || 'CNY');

/** Full structured address line formatted with the country's address format. */
const locationLine = computed(() => {
  const p = property.value;
  if (!p) return '';
  if (p.formattedAddress) return p.formattedAddress;
  const parts = [];
  for (const part of [p.address, p.districtName, p.cityName || p.city, p.regionName, p.country]) {
    const text = String(part || '').trim();
    if (!text) continue;
    if (parts.some((x) => x.toLowerCase() === text.toLowerCase())) continue;
    if (parts.some((x) => x.toLowerCase().split(', ').includes(text.toLowerCase()))) continue;
    parts.push(text);
  }
  return parts.join(', ');
});
const hasCoords = computed(() => property.value?.latitude != null && property.value?.longitude != null);

/** Country-specific address labels (e.g. "Prefecture", "Postcode", "Canton"). */
const addrFormat = computed(() => property.value?.addressFormat || intl.addressFormatFor(property.value?.countryCode));

/* ---------------- Distances, taxes, payments, recommendations ---------------- */
const distances = computed(() => property.value?.distances || null);
const taxRules = computed(() => property.value?.taxes?.rules || []);
const regulations = computed(() => property.value?.taxes?.regulations || null);

const paymentMethods = computed(() => {
  const p = property.value;
  if (!p) return { global: [], local: [] };
  const list = Array.isArray(p.paymentMethods) && p.paymentMethods.length
    ? p.paymentMethods
    : intl.methodsForCountry(p.countryCode);
  return {
    global: list.filter((g) => g.countries === 'global'),
    local: list.filter((g) => g.countries !== 'global'),
  };
});
const joinNames = (list) => list.map((g) => g.name).join(', ');

const recommended = ref([]);
const recoLoading = ref(false);
const recoLabel = ref('');

async function loadRecommendations(id) {
  recoLoading.value = true;
  try {
    const data = await api(`/properties/${id}/recommendations`, { query: { limit: 8 } });
    recommended.value = data.items || [];
    recoLabel.value = data.label || 'Recommended for you';
  } catch {
    recommended.value = [];
  } finally {
    recoLoading.value = false;
  }
}

/* ---------------- Nearby stays (geographical proximity) ---------------- */
const nearby = ref([]);
const nearbyLoading = ref(false);
const nearbyRadius = 25;

async function loadNearby() {
  const p = property.value;
  if (!p || p.latitude == null || p.longitude == null) {
    nearby.value = [];
    return;
  }
  nearbyLoading.value = true;
  try {
    const data = await api('/properties', {
      query: { near: `${p.latitude},${p.longitude}`, radius: nearbyRadius, sort: 'distance', limit: 9 },
    });
    nearby.value = data.items.filter((x) => x.id !== p.id).slice(0, 8);
  } catch {
    nearby.value = [];
  } finally {
    nearbyLoading.value = false;
  }
}

/* ---------------- Photo gallery ---------------- */
const activePhoto = ref(0);
const photos = computed(() =>
  Array.isArray(property.value?.photos) ? property.value.photos.filter(Boolean) : []
);
function setPhoto(i) {
  activePhoto.value = i;
}
function prevPhoto() {
  activePhoto.value = (activePhoto.value - 1 + photos.value.length) % photos.value.length;
}
function nextPhoto() {
  activePhoto.value = (activePhoto.value + 1) % photos.value.length;
}

/** Other stays for the "More stays to consider" scroll rail. */
const otherStays = computed(() =>
  store.items.filter((p) => p.id !== property.value?.id).slice(0, 10)
);

function load() {
  activePhoto.value = 0;
  store.fetchOne(route.params.id);
  store.search({ sort: 'recommended' });
  loadRecommendations(route.params.id);
  intl.ensure();
}

onMounted(load);
watch(
  () => route.params.id,
  (id) => {
    if (id) load();
  }
);

function onBooked() {
  if (property.value) store.refreshUnavailable(property.value.id);
}

watch(property, (p) => {
  if (p) loadNearby();
});

/** "1.2 km · 15 min walk" or "38 km · 45 min drive". */
function travelText(item) {
  if (!item) return '';
  const mode = item.mode === 'walk' ? t('prop.walk') : t('prop.drive');
  return `${item.km} ${t('prop.km')} · ${item.minutes} ${t('prop.min')} ${mode}`;
}
</script>

<template>
  <div class="page">
    <div class="container">
      <RouterLink to="/explore" class="back-link">← Back to all stays</RouterLink>

      <div v-if="store.currentLoading" class="loading-block">
        <div class="spinner" />
        <span>Loading listing…</span>
      </div>

      <div v-else-if="store.currentError" class="empty">
        <div class="empty-icon">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 8v5M12 17h.01" /><circle cx="12" cy="12" r="9" /></svg>
        </div>
        <h3>Listing not available</h3>
        <p>{{ store.currentError }}</p>
        <RouterLink to="/explore" class="btn btn-primary">Browse other stays</RouterLink>
      </div>

      <article v-else-if="property">
        <div class="detail-hero">
          <PropertyCover :property="property" :index="activePhoto" :show-badge="false" :show-city="false" />
          <span class="badge cover-badge gallery-badge" :class="typeBadge(property.type)">{{ typeLabel(property.type) }}</span>
          <span v-if="photos.length > 1" class="gallery-count">{{ activePhoto + 1 }} / {{ photos.length }} photos</span>
          <template v-if="photos.length > 1">
            <button type="button" class="gallery-nav prev" aria-label="Previous photo" @click="prevPhoto">‹</button>
            <button type="button" class="gallery-nav next" aria-label="Next photo" @click="nextPhoto">›</button>
            <div class="gallery-thumbs">
              <button
                v-for="(p, i) in photos"
                :key="p"
                type="button"
                class="gallery-thumb"
                :class="{ active: i === activePhoto }"
                :aria-label="`Show photo ${i + 1}`"
                :aria-current="i === activePhoto ? 'true' : undefined"
                @click="setPhoto(i)"
              >
                <img :src="p" alt="" loading="lazy" />
              </button>
            </div>
          </template>
        </div>

        <div class="detail-grid">
          <!-- Main column -->
          <div>
            <div class="detail-title">{{ property.name }}</div>
            <p class="detail-sub">
              {{ locationLine }}<template v-if="property.postalCode && !locationLine.includes(property.postalCode)"> · {{ property.postalCode }}</template> · Listed by {{ property.ownerName }}
              ({{ property.type === 'inn' ? partnerLabel('inn') : partnerLabel('abode') }})
            </p>
            <p v-if="property.rating?.count" class="rating-line">
              <span class="stars-static">{{ '★'.repeat(Math.round(property.rating.average)) }}<span class="muted">{{ '★'.repeat(5 - Math.round(property.rating.average)) }}</span></span>
              <strong>{{ property.rating.average }}</strong> · {{ property.rating.count }} guest {{ property.rating.count === 1 ? 'review' : 'reviews' }}
            </p>

            <div class="facts facts-4">
              <div class="fact">
                <div class="fact-label">Guests</div>
                <div class="fact-value">Up to {{ property.maxGuests }}</div>
              </div>
              <div class="fact">
                <div class="fact-label">Bedrooms</div>
                <div class="fact-value">{{ property.bedrooms }}</div>
              </div>
              <div class="fact">
                <div class="fact-label">Stay type</div>
                <div class="fact-value">{{ typeLabel(property.type) }}</div>
              </div>
              <div class="fact">
                <div class="fact-label">Official grade</div>
                <div class="fact-value">
                  <GradeBadge :grade="property.grade" size="sm" />
                </div>
              </div>
            </div>

            <p class="small muted" style="margin-top: 10px">
              Grades are awarded by the StayDirect grading team after review — hosts can only suggest a grade.
            </p>

            <div class="detail-block">
              <h3>Location</h3>
              <div class="location-facts">
                <div class="fact">
                  <div class="fact-label">Country</div>
                  <div class="fact-value">{{ property.country || '—' }}</div>
                </div>
                <div class="fact">
                  <div class="fact-label">{{ addrFormat.regionLabel }}</div>
                  <div class="fact-value">{{ property.regionName || '—' }}</div>
                </div>
                <div class="fact">
                  <div class="fact-label">{{ addrFormat.localityLabel }}</div>
                  <div class="fact-value">{{ property.cityName || property.city || '—' }}</div>
                </div>
                <div class="fact">
                  <div class="fact-label">{{ addrFormat.postalLabel }}</div>
                  <div class="fact-value">{{ property.postalCode || '—' }}</div>
                </div>
              </div>
              <p style="margin-top: 12px">
                <strong>Address:</strong> {{ locationLine }}
              </p>
              <p v-if="addrFormat.note" class="small muted" style="margin-top: 4px">{{ addrFormat.note }}</p>
              <p v-if="hasCoords" class="small muted" style="margin-top: 6px">
                Coordinates: {{ Number(property.latitude).toFixed(5) }}, {{ Number(property.longitude).toFixed(5) }} ·
                <RouterLink :to="{ name: 'explore', query: { near: `${property.latitude},${property.longitude}`, radius: '25', sort: 'distance' } }">
                  Find stays within 25 km →
                </RouterLink>
              </p>
              <div v-if="property.timezone" class="localtime-row">
                <LocalTime :timezone="property.timezone" :label="t('time.now')" />
                <span class="chip">{{ property.timezone }}</span>
              </div>
            </div>

            <!-- Distances & travel times -->
            <div v-if="distances && (distances.centre || distances.airports?.length || distances.attractions?.length)" class="detail-block" data-testid="distances-block">
              <h3>{{ t('prop.distances') }}</h3>
              <p class="small muted" style="margin-bottom: 12px">{{ t('prop.distancesSub') }}</p>
              <div class="dist-grid">
                <div v-if="distances.centre" class="dist-card">
                  <div class="dist-kind">{{ t('prop.cityCentre') }}</div>
                  <div class="dist-name">{{ distances.centre.name }}</div>
                  <div class="dist-meta">
                    <strong>{{ distances.centre.km }} {{ t('prop.km') }}</strong>
                    <span>· {{ distances.centre.minutes }} {{ t('prop.min') }} {{ distances.centre.mode === 'walk' ? t('prop.walk') : t('prop.drive') }}</span>
                  </div>
                </div>
                <div v-if="distances.nearestAirport" class="dist-card">
                  <div class="dist-kind">{{ t('prop.nearestAirport') }}</div>
                  <div class="dist-name">
                    {{ distances.nearestAirport.name }}
                    <span v-if="distances.nearestAirport.iata" class="badge badge-neutral">{{ distances.nearestAirport.iata }}</span>
                  </div>
                  <div class="dist-meta">
                    <strong>{{ distances.nearestAirport.km }} {{ t('prop.km') }}</strong>
                    <span>· {{ distances.nearestAirport.minutes }} {{ t('prop.min') }} {{ t('prop.drive') }}</span>
                  </div>
                </div>
              </div>

              <div v-if="distances.airports?.length" class="dist-list-wrap">
                <h4 class="dist-sub">{{ t('prop.airports') }}</h4>
                <div class="dist-list">
                  <div v-for="a in distances.airports" :key="'a' + a.name" class="dist-row">
                    <span class="dist-row-name">
                      {{ a.name }} <span v-if="a.iata" class="badge badge-neutral">{{ a.iata }}</span>
                    </span>
                    <span class="dist-row-val">{{ travelText(a) }}</span>
                  </div>
                </div>
              </div>

              <div v-if="distances.attractions?.length" class="dist-list-wrap">
                <h4 class="dist-sub">{{ t('prop.attractions') }}</h4>
                <div class="dist-list">
                  <div v-for="a in distances.attractions" :key="'t' + a.name" class="dist-row">
                    <span class="dist-row-name">{{ a.name }}</span>
                    <span class="dist-row-val">{{ travelText(a) }}</span>
                  </div>
                </div>
              </div>
            </div>

            <!-- Taxes & accommodation regulations -->
            <div v-if="taxRules.length || regulations" class="detail-block" data-testid="taxes-block">
              <h3>{{ t('prop.taxes') }}</h3>
              <p class="small muted" style="margin-bottom: 12px">
                {{ t('prop.taxesSub', { country: property.country || '' }) }}
              </p>
              <div v-if="taxRules.length" class="tax-table">
                <div v-for="r in taxRules" :key="r.code" class="tax-table-row">
                  <div>
                    <div class="strong">{{ r.name }}</div>
                    <div v-if="r.note" class="small muted">{{ r.note }}</div>
                  </div>
                  <div class="tax-table-val">
                    <template v-if="r.kind === 'percent'">{{ r.ratePercent }}%</template>
                    <template v-else-if="r.kind === 'per_guest_night'">{{ cur(r.perGuestNightCents) }} / guest / night</template>
                    <template v-else-if="r.kind === 'per_night'">{{ cur(r.perNightCents) }} / night</template>
                    <template v-else>Fixed</template>
                  </div>
                </div>
              </div>
              <div v-if="regulations" class="reg-grid">
                <div class="reg-head">{{ t('prop.regulations') }} <span class="chip">{{ regulations.countryCode }}</span></div>
                <p v-if="regulations.summary" class="small" style="color: var(--ink-soft)">{{ regulations.summary }}</p>
                <div v-if="regulations.idRequirement" class="reg-item">
                  <span class="reg-k">{{ t('prop.idRequired') }}</span>
                  <span class="reg-v">{{ regulations.idRequirement }}</span>
                </div>
                <div v-if="regulations.touristTaxNote" class="reg-item">
                  <span class="reg-k">{{ t('prop.touristTaxNote') }}</span>
                  <span class="reg-v">{{ regulations.touristTaxNote }}</span>
                </div>
                <div v-if="regulations.checkInNote" class="reg-item">
                  <span class="reg-k">{{ t('prop.checkinNote') }}</span>
                  <span class="reg-v">{{ regulations.checkInNote }}</span>
                </div>
              </div>
            </div>

            <div class="detail-block">
              <h3>About this stay</h3>
              <p>{{ property.description }}</p>
            </div>

            <div class="detail-block">
              <h3>Amenities</h3>
              <div v-if="property.amenities.length" class="amenities-grid">
                <div v-for="a in property.amenities" :key="a" class="amenity-item">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12.5 9.5 18 20 6.5" /></svg>
                  {{ a }}
                </div>
              </div>
              <p v-else class="muted">The host has not listed amenities yet.</p>
            </div>

            <div class="detail-block">
              <h3>Availability</h3>
              <p class="small muted" style="margin-bottom: 10px">
                Check-out day is free for the next check-in. Your booking is confirmed instantly if your dates
                are not in the list below.
              </p>
              <div v-if="!store.unavailable.bookedRanges.length && !store.unavailable.blockedRanges.length" class="alert alert-success">
                This calendar is wide open — no booked or blocked dates coming up.
              </div>
              <div v-else class="amenity-chips">
                <span v-for="(r, i) in store.unavailable.bookedRanges" :key="'b' + i" class="chip">
                  Booked · {{ prettyRange(r.start, r.end) }}
                </span>
                <span v-for="r in store.unavailable.blockedRanges" :key="'d' + r.id" class="chip">
                  Closed by host · {{ prettyRange(r.start, r.end) }}<template v-if="r.reason"> ({{ r.reason }})</template>
                </span>
              </div>
            </div>

            <div class="detail-block">
              <h3>Pricing &amp; the flat 3% fee</h3>
              <p>
                {{ cur(property.pricePerNight) }} per night<template v-if="property.cleaningFee > 0"> plus a
                one-time {{ cur(property.cleaningFee) }} cleaning fee</template>. Prices are shown in
                <strong>{{ property.currency }} — {{ property.currencyName }}</strong>, the local currency of
                {{ property.country }}. Guests pay exactly the total shown at checkout, including the local taxes
                listed above. On each booking StayDirect charges the host a flat <strong>3% commission</strong>, so
                this host receives <strong>97%</strong> of every reservation. Cancelled bookings are never charged.
                You can display prices in your own currency using the currency selector in the header or the booking
                form — the exchange rate is locked when you pay.
              </p>
            </div>

            <div class="detail-block">
              <h3>Payment, check-in &amp; feedback</h3>
              <p v-if="paymentMethods.global.length || paymentMethods.local.length">
                Pay securely at checkout with the global methods
                <template v-if="paymentMethods.global.length"><strong>{{ joinNames(paymentMethods.global) }}</strong></template>
                <template v-if="paymentMethods.local.length">
                  <template v-if="paymentMethods.global.length"> or </template>local methods for {{ property.country }}:
                  <strong>{{ joinNames(paymentMethods.local) }}</strong>
                </template>.
                Prices can be shown in your own currency and are converted at the locked exchange rate when you pay.
                Every booking is instantly confirmed by email with a full receipt. Check-in and check-out are
                <strong>confirmed by both you and the host</strong> from your own dashboards, so both sides see the same
                timestamps. After a completed stay you can leave a star rating and feedback to earn
                <strong>100 coins</strong>, and coins can be redeemed for coupons at checkout.
              </p>
              <p v-else>
                Pay securely at checkout by card, mobile money, bank transfer or local wallet — every booking is
                instantly confirmed by email with a full receipt.
              </p>
            </div>

            <div class="detail-block">
              <h3>Cancellation policy</h3>
              <p>
                Free cancellation any time before your check-in day from <em>My trips</em> — your payment is refunded
                to the same method and the dates are released. Once check-in has been confirmed by either side,
                bookings can no longer be cancelled online.
              </p>
            </div>

            <div class="detail-block">
              <h3>Guest feedback ({{ property.rating?.count || 0 }})</h3>
              <div v-if="!property.reviews?.length" class="alert alert-info">
                No feedback yet — be the first guest to stay here and share your experience.
              </div>
              <div v-else class="review-list">
                <div v-for="r in property.reviews" :key="r.id" class="review-card">
                  <div class="review-head">
                    <div>
                      <span class="strong">{{ r.guestName || 'Guest' }}</span>
                      <span class="small muted"> · stayed {{ prettyDate(r.createdAt) }}</span>
                    </div>
                    <div class="stars-static" :aria-label="`${r.rating} out of 5 stars`">
                      {{ '★'.repeat(r.rating) }}<span class="muted">{{ '★'.repeat(5 - r.rating) }}</span>
                    </div>
                  </div>
                  <p class="small" style="margin-top: 6px; color: var(--ink-soft)">{{ r.comment }}</p>
                </div>
              </div>
            </div>
          </div>

          <!-- Booking sidebar -->
          <aside>
            <BookingWidget :property="property" :commission-rate="store.commissionRate" @booked="onBooked" />
          </aside>
        </div>

        <!-- Location-based recommendations for this stay -->
        <section v-if="recommended.length" class="detail-more" data-testid="reco-section">
          <div class="section-head" style="margin-bottom: 12px">
            <div>
              <h2 class="section-title" style="font-size: 26px">{{ t('prop.reco') }}</h2>
              <p class="section-sub">{{ t('prop.recoSub') }}</p>
            </div>
          </div>
          <StayRail :items="recommended" :label="t('prop.reco')" />
        </section>

        <!-- Scrollable rail of nearby stays (by distance) or other stays -->
        <section v-if="nearby.length" class="detail-more">
          <div class="section-head" style="margin-bottom: 12px">
            <div>
              <h2 class="section-title" style="font-size: 26px">Nearby stays</h2>
              <p class="section-sub">Within {{ nearbyRadius }} km of this address, closest first — scroll sideways to compare.</p>
            </div>
          </div>
          <StayRail :items="nearby" label="Nearby stays" />
        </section>
        <section v-else-if="otherStays.length && !recommended.length" class="detail-more">
          <div class="section-head" style="margin-bottom: 12px">
            <div>
              <h2 class="section-title" style="font-size: 26px">More stays to consider</h2>
              <p class="section-sub">Scroll through other places on StayDirect without leaving this page — open one only if it catches your eye.</p>
            </div>
          </div>
          <StayRail :items="otherStays" label="More stays to consider" />
        </section>
      </article>
    </div>
  </div>
</template>
