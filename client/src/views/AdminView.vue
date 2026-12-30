<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import { useAdminStore } from '../stores/admin.js';
import { useGeoStore } from '../stores/geo.js';
import { useIntlStore } from '../stores/intl.js';
import GradeBadge from '../components/GradeBadge.vue';
import GeoSearchSelect from '../components/GeoSearchSelect.vue';
import { GRADES, gradeName, gradeLabel, typeLabel, typeBadge, partnerLabel, gatewayInfo } from '../constants.js';
import { money, moneyBooking, prettyDate, prettyDateTime, prettyRange, STATUS_LABELS } from '../format.js';
import { ApiError } from '../api.js';

const store = useAdminStore();
const geo = useGeoStore();
const intl = useIntlStore();
const toast = ref('');
const actionError = ref('');
const busyId = ref(null);
const rejectId = ref(null);
const rejectReason = ref('');
const rejectError = ref('');
// Per-listing draft of the grade <select>; defaults to the official grade, then the host's suggestion.
const gradeDrafts = reactive({});

/* ---------------- Business intelligence (v9) ---------------- */
const kpiRange = reactive({ from: '', to: '' });
const analyticsLoading = ref(false);
const analyticsError = ref('');

function loadAnalytics() {
  analyticsError.value = '';
  analyticsLoading.value = true;
  store
    .fetchAnalytics({ from: kpiRange.from || undefined, to: kpiRange.to || undefined })
    .catch((err) => {
      analyticsError.value = err.message;
    })
    .finally(() => {
      analyticsLoading.value = false;
    });
}
function resetAnalytics() {
  kpiRange.from = '';
  kpiRange.to = '';
  loadAnalytics();
}

const kpi = computed(() => store.analytics?.kpis || null);
const kpiEmpty = computed(() => !store.analytics || store.analytics.empty);
const kpiDestinations = computed(() => store.analytics?.destinations || []);
const kpiProperties = computed(() => store.analytics?.topProperties || []);
const kpiMonthly = computed(() => store.analytics?.monthly || []);
const kpiPeriodLabel = computed(() => {
  const p = kpi.value?.period;
  if (!p) return '';
  return `${prettyDate(p.from)} – ${prettyDate(p.to)}`;
});
const maxDestBookings = computed(() => Math.max(1, ...kpiDestinations.value.map((d) => d.bookings)));
const maxMonthlyBookings = computed(() => Math.max(1, ...kpiMonthly.value.map((m) => m.bookings)));
const pct = (v) => (v === null || v === undefined ? '—' : `${v}%`);
const avgText = (v, suffix = '') => (v === null || v === undefined ? '—' : `${v}${suffix}`);

onMounted(() => {
  store.fetchAll('');
  intl.ensure();
});

/* ---------------- International data coverage ---------------- */
const intlSummary = computed(() => intl.summary || null);
const intlCounts = computed(() => intlSummary.value?.counts || null);
const fxInfo = computed(() => intlSummary.value?.exchangeRates || intl.fx || null);
const intlLocales = computed(() => intlSummary.value?.locales || intl.locales.map((l) => l.code) || []);

/* ---------------- Geo coverage (anonymous aggregates only) ---------------- */
const geoStats = computed(() => store.stats?.geo || null);
const fmtNum = (n) => Number(n || 0).toLocaleString('en-US');
const maxNatCount = computed(() => Math.max(1, ...(geoStats.value?.topNationalities || []).map((n) => n.count)));
const maxResCount = computed(() => Math.max(1, ...(geoStats.value?.topResidenceCountries || []).map((n) => n.count)));

/* ---------------- Missing location requests ---------------- */
const REQUEST_TABS = [
  { value: 'pending', label: 'Pending' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
  { value: '', label: 'All' },
];
const reqDrafts = reactive({});

function setReqTab(value) {
  actionError.value = '';
  store.fetchLocationRequests(value).catch((err) => {
    actionError.value = err.message;
  });
}

function draftFor(r) {
  if (!reqDrafts[r.id]) {
    reqDrafts[r.id] = {
      open: false,
      rejecting: false,
      regionId: r.regionId || null,
      regionName: r.regionName || '',
      regionQuery: '',
      regions: [],
      regionsLoaded: false,
      loadingRegions: false,
      hasRegions: false,
      latitude: r.latitude != null ? String(r.latitude) : '',
      longitude: r.longitude != null ? String(r.longitude) : '',
      note: '',
      reason: '',
      error: '',
    };
  }
  return reqDrafts[r.id];
}

const regionOptionsFor = (r) => {
  const d = draftFor(r);
  return d.regions.map((x) => ({ value: x.id, label: x.name }));
};

async function startApprove(r) {
  const d = draftFor(r);
  d.open = true;
  d.rejecting = false;
  d.error = '';
  if (d.regionsLoaded || d.loadingRegions) return;
  d.loadingRegions = true;
  try {
    const detail = await geo.loadCountry(r.countryCode);
    d.hasRegions = detail?.hasRegions !== false;
    if (d.hasRegions) {
      const data = await geo.searchRegions(r.countryCode, '', {});
      d.regions = data.items;
      if (!d.regionId && r.regionName) {
        const match = data.items.find((x) => x.name.toLowerCase() === String(r.regionName).toLowerCase());
        if (match) {
          d.regionId = match.id;
          d.regionName = match.name;
        }
      }
    }
    d.regionsLoaded = true;
  } catch {
    d.error = 'Could not load the regions for this country. Try again.';
  } finally {
    d.loadingRegions = false;
  }
}

function searchRegionsFor(r) {
  const d = draftFor(r);
  geo
    .searchRegions(r.countryCode, d.regionQuery, {})
    .then((data) => {
      d.regions = data.items;
    })
    .catch(() => {});
}

async function confirmApprove(r) {
  const d = draftFor(r);
  d.error = '';
  busyId.value = `req-${r.id}`;
  try {
    const data = await store.approveLocationRequest(r.id, {
      regionId: d.regionId || undefined,
      latitude: d.latitude === '' ? undefined : Number(d.latitude),
      longitude: d.longitude === '' ? undefined : Number(d.longitude),
      note: d.note || undefined,
    });
    delete reqDrafts[r.id];
    flash(
      data.existed
        ? `“${data.city.name}” already existed in ${data.city.countryName} — the request was approved and linked to it.`
        : `“${data.city.name}” was added to ${data.city.countryName}${data.city.regionName ? `, ${data.city.regionName}` : ''} and is now selectable everywhere.`
    );
  } catch (err) {
    d.error = err instanceof ApiError ? err.fields.regionId || err.fields.latitude || err.fields.longitude || err.message : 'Could not approve the request.';
  } finally {
    busyId.value = null;
  }
}

function startRejectRequest(r) {
  const d = draftFor(r);
  d.rejecting = true;
  d.open = false;
  d.error = '';
  d.reason = '';
}

async function confirmRejectRequest(r) {
  const d = draftFor(r);
  d.error = '';
  if (d.reason.trim().length < 3) {
    d.error = 'Please give a short reason (at least 3 characters).';
    return;
  }
  busyId.value = `req-${r.id}`;
  try {
    await store.rejectLocationRequest(r.id, d.reason.trim());
    delete reqDrafts[r.id];
    flash(`The suggestion for “${r.cityName}” was rejected.`);
  } catch (err) {
    d.error = err instanceof ApiError ? err.fields?.reason || err.message : 'Could not reject the request.';
  } finally {
    busyId.value = null;
  }
}

function flash(message) {
  toast.value = message;
  window.setTimeout(() => {
    if (toast.value === message) toast.value = '';
  }, 6000);
}

function setFilter(status) {
  actionError.value = '';
  rejectId.value = null;
  store.fetchProperties(status);
}

function gradeDraft(p) {
  if (gradeDrafts[p.id] !== undefined) return gradeDrafts[p.id];
  return String(p.grade ?? p.suggestedGrade ?? '');
}

function setGradeDraft(id, value) {
  gradeDrafts[id] = value;
}

function draftToGrade(p) {
  const raw = gradeDraft(p);
  return raw === '' || raw === null || raw === undefined ? null : Number(raw);
}

async function approve(p) {
  actionError.value = '';
  busyId.value = p.id;
  try {
    const grade = draftToGrade(p);
    await store.approve(p.id, grade);
    delete gradeDrafts[p.id];
    flash(
      grade
        ? `“${p.name}” is now live with Grade ${grade} · ${gradeName(grade)}.`
        : `“${p.name}” is now live — not yet graded.`
    );
  } catch (err) {
    actionError.value = err.message;
  } finally {
    busyId.value = null;
  }
}

async function saveGrade(p) {
  actionError.value = '';
  busyId.value = p.id;
  try {
    const grade = draftToGrade(p);
    await store.setGrade(p.id, grade);
    delete gradeDrafts[p.id];
    flash(
      grade
        ? `Official grade for “${p.name}” set to Grade ${grade} · ${gradeName(grade)}.`
        : `Official grade removed from “${p.name}”.`
    );
  } catch (err) {
    actionError.value = err.message;
  } finally {
    busyId.value = null;
  }
}

function startReject(p) {
  rejectId.value = p.id;
  rejectReason.value = '';
  rejectError.value = '';
}

async function confirmReject(p) {
  rejectError.value = '';
  if (rejectReason.value.trim().length < 3) {
    rejectError.value = 'Please give a short reason (at least 3 characters).';
    return;
  }
  busyId.value = p.id;
  try {
    await store.reject(p.id, rejectReason.value.trim());
    rejectId.value = null;
    flash(`“${p.name}” was rejected. The host can edit and resubmit it.`);
  } catch (err) {
    rejectError.value = err.message;
  } finally {
    busyId.value = null;
  }
}

const TABS = [
  { value: '', label: 'All listings' },
  { value: 'pending', label: 'Pending review' },
  { value: 'approved', label: 'Live' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'archived', label: 'Archived' },
];

function tabCount(value) {
  const p = store.stats?.properties;
  if (!p) return '';
  if (value === '') return p.total;
  return p[value] ?? 0;
}
</script>

<template>
  <div class="page">
    <div class="container">
      <div class="page-head">
        <div>
          <span class="eyebrow">Platform administration</span>
          <h1 class="page-title" style="margin-top: 6px">Admin dashboard</h1>
          <p class="page-sub">
            Review listings, assign official grades, follow bookings, and see the platform's 3% commission revenue.
          </p>
        </div>
      </div>

      <div v-if="toast" class="alert alert-success" style="margin-bottom: 16px" role="status">{{ toast }}</div>
      <div v-if="actionError" class="alert alert-error" style="margin-bottom: 16px" role="alert">{{ actionError }}</div>

      <div v-if="store.loading" class="loading-block">
        <div class="spinner" />
        <span>Loading platform data…</span>
      </div>

      <template v-else-if="store.stats">
        <!-- Business intelligence (v9) -->
        <div class="card bi-card" data-testid="bi-panel">
          <div class="section-head" style="margin-bottom: 12px">
            <div>
              <h2 class="section-title" style="font-size: 22px">Business intelligence</h2>
              <p class="section-sub" style="margin-top: 4px">
                Key performance indicators computed from live booking records. Reporting currency: CNY (flat 3% commission, zero guest fee).
              </p>
            </div>
            <form class="bi-filter" @submit.prevent="loadAnalytics">
              <label class="bi-field">
                <span class="bi-label">From</span>
                <input v-model="kpiRange.from" type="date" class="input" style="padding: 7px 10px; font-size: 13px" data-testid="bi-from" />
              </label>
              <label class="bi-field">
                <span class="bi-label">To</span>
                <input v-model="kpiRange.to" type="date" class="input" style="padding: 7px 10px; font-size: 13px" data-testid="bi-to" />
              </label>
              <button type="submit" class="btn btn-primary btn-sm" :disabled="analyticsLoading">Apply</button>
              <button type="button" class="btn btn-outline btn-sm" @click="resetAnalytics">Last 12 months</button>
            </form>
          </div>

          <div v-if="analyticsError" class="alert alert-error" style="margin-bottom: 12px" role="alert">{{ analyticsError }}</div>
          <div v-if="analyticsLoading" class="small muted">Loading business intelligence…</div>
          <template v-else-if="kpi">
            <p class="small muted" style="margin-bottom: 12px">
              Period: <strong>{{ kpiPeriodLabel }}</strong> · {{ kpi.period.days }} days ·
              eligible statuses: {{ kpi.eligibleStatuses.join(', ') }} · cancelled bookings excluded from revenue.
            </p>

            <div v-if="kpiEmpty" class="empty" style="margin-bottom: 8px">
              <h3>No bookings in this period</h3>
              <p>Choose a wider date range to see KPIs.</p>
            </div>

            <div class="bi-kpis">
              <div class="stat-card">
                <div class="stat-label">Gross booking value</div>
                <div class="stat-value">{{ money(kpi.grossBookingValue) }}</div>
                <div class="stat-sub">{{ kpi.eligibleStatuses.length }}-status eligible · cancelled excluded</div>
              </div>
              <div class="stat-card">
                <div class="stat-label">Eligible commission (3%)</div>
                <div class="stat-value accent">{{ money(kpi.eligibleCommissionRevenue) }}</div>
                <div class="stat-sub">3% of host subtotal only</div>
              </div>
              <div class="stat-card">
                <div class="stat-label">Total reservations</div>
                <div class="stat-value">{{ kpi.totalReservations }}</div>
                <div class="stat-sub">{{ kpi.confirmedReservations }} confirmed · {{ kpi.completedReservations }} completed</div>
              </div>
              <div class="stat-card">
                <div class="stat-label">Cancelled reservations</div>
                <div class="stat-value">{{ kpi.cancelledReservations }}</div>
                <div class="stat-sub">Cancellation rate {{ pct(kpi.cancellationRate) }}</div>
              </div>
              <div class="stat-card">
                <div class="stat-label">Average booking value</div>
                <div class="stat-value">{{ avgText(kpi.averageBookingValue) }}</div>
                <div class="stat-sub">CNY per eligible booking</div>
              </div>
              <div class="stat-card">
                <div class="stat-label">Average length of stay</div>
                <div class="stat-value">{{ avgText(kpi.averageLengthOfStay, ' nights') }}</div>
                <div class="stat-sub">Across eligible bookings</div>
              </div>
              <div class="stat-card">
                <div class="stat-label">Occupancy rate</div>
                <div class="stat-value teal">{{ pct(kpi.occupancyRate) }}</div>
                <div class="stat-sub">{{ kpi.reservedNights }} reserved nights / {{ kpi.capacityNights }} available</div>
              </div>
              <div class="stat-card">
                <div class="stat-label">Community</div>
                <div class="stat-value">{{ kpi.totalGuests }} / {{ kpi.totalHosts }}</div>
                <div class="stat-sub">registered guests / hosts · {{ kpi.totalActiveProperties }} live listings</div>
              </div>
            </div>

            <div class="bi-grid">
              <div>
                <h3 class="bi-sub">Most booked destinations</h3>
                <div v-if="!kpiDestinations.length" class="small muted">No eligible bookings in this period.</div>
                <div v-for="d in kpiDestinations" :key="d.destination" class="bi-dest-row">
                  <span class="bi-dest-label">{{ d.destination }}</span>
                  <span class="bi-dest-bar"><span class="bi-dest-fill" :style="{ width: `${(d.bookings / maxDestBookings) * 100}%` }" /></span>
                  <span class="bi-dest-count">{{ d.bookings }} · {{ money(d.gmv) }}</span>
                </div>
              </div>
              <div>
                <h3 class="bi-sub">Highest performing properties</h3>
                <div v-if="!kpiProperties.length" class="small muted">No eligible bookings in this period.</div>
                <table v-else class="table">
                  <thead>
                    <tr><th>Listing</th><th class="num">Bookings</th><th class="num">Gross</th></tr>
                  </thead>
                  <tbody>
                    <tr v-for="p in kpiProperties" :key="p.id">
                      <td><span class="strong">{{ p.name }}</span><div class="sub">{{ p.city }}<template v-if="p.grade"> · grade {{ p.grade }}</template></div></td>
                      <td class="num">{{ p.bookings }}</td>
                      <td class="num">{{ money(p.gmv) }}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            <div class="bi-trend">
              <h3 class="bi-sub">Monthly booking trend</h3>
              <div v-if="!kpiMonthly.length" class="small muted">No data in this period.</div>
              <div v-else class="bi-bars">
                <div v-for="m in kpiMonthly" :key="m.month" class="bi-bar-col" :title="`${m.month}: ${m.bookings} bookings, ${money(m.gmv)}`">
                  <span class="bi-bar-val">{{ m.bookings }}</span>
                  <span class="bi-bar" :style="{ height: `${Math.max(6, (m.bookings / maxMonthlyBookings) * 100)}%` }" />
                  <span class="bi-bar-label">{{ m.month.slice(2) }}</span>
                </div>
              </div>
            </div>
          </template>
        </div>

        <!-- Revenue stats -->
        <div class="stats-grid-4" style="margin-bottom: 16px">
          <div class="stat-card">
            <div class="stat-label">Gross booking value</div>
            <div class="stat-value">{{ money(store.stats.gmv) }}</div>
            <div class="stat-sub">{{ store.stats.bookings.confirmed }} confirmed · {{ store.stats.bookings.checkedIn }} checked in · {{ store.stats.bookings.completed }} completed</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">Platform revenue (3%)</div>
            <div class="stat-value accent">{{ money(store.stats.commissionRevenue) }}</div>
            <div class="stat-sub">Flat 3% of every active booking</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">Host payouts (97%)</div>
            <div class="stat-value teal">{{ money(store.stats.partnerPayouts) }}</div>
            <div class="stat-sub">Paid to abode hosts and inn partners</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">Bookings</div>
            <div class="stat-value">{{ store.stats.bookings.total }}</div>
            <div class="stat-sub">{{ store.stats.bookings.cancelled }} cancelled · fee voided</div>
          </div>
        </div>

        <!-- Community stats -->
        <div class="card" style="padding: 16px 20px; margin-bottom: 28px; display: flex; gap: 28px; flex-wrap: wrap; font-size: 14px">
          <span><strong>{{ store.stats.users.total }}</strong> members</span>
          <span class="muted">{{ store.stats.users.guests }} travelers</span>
          <span class="muted">{{ store.stats.users.abodePartners }} abode hosts</span>
          <span class="muted">{{ store.stats.users.innPartners }} inn partners</span>
          <span style="margin-left: auto">
            <strong>{{ store.stats.properties.approved }}</strong> live listings ·
            <strong style="color: var(--gold)">{{ store.stats.properties.pending }}</strong> pending ·
            {{ store.stats.properties.rejected }} rejected
          </span>
        </div>

        <div class="card" style="padding: 16px 20px; margin: -12px 0 28px; display: flex; gap: 28px; flex-wrap: wrap; font-size: 14px">
          <span><strong>{{ store.stats.community.reviews }}</strong> guest reviews<template v-if="store.stats.community.averageRating"> · avg <strong>{{ store.stats.community.averageRating }}★</strong></template></span>
          <span class="muted"><strong>{{ store.stats.community.couponsActive }}</strong> active coupons · {{ store.stats.community.couponsUsed }} used</span>
          <span class="muted"><strong>{{ store.stats.community.emailsSent }}</strong> emails sent</span>
          <span class="muted"><strong>{{ store.stats.community.paymentsPaid }}</strong> payments · {{ money(store.stats.community.paymentVolume) }} collected</span>
          <span class="muted"><strong>{{ store.stats.community.paymentsRefunded }}</strong> refunded</span>
        </div>

        <!-- International reference data -->
        <div v-if="intlCounts" class="card geo-admin-card" data-testid="intl-admin-card">
          <div class="section-head" style="margin-bottom: 12px">
            <div>
              <h2 class="section-title" style="font-size: 22px">International data coverage</h2>
              <p class="section-sub" style="margin-top: 4px">
                Currencies, languages, phone codes, address formats, payment methods, taxes and landmarks powering the
                global booking experience.
              </p>
            </div>
            <span class="badge badge-neutral">Base currency {{ fxInfo?.base || 'CNY' }}</span>
          </div>
          <div class="geo-counts">
            <div class="mini-stat"><div class="k">Currencies &amp; FX rates</div><div class="v">{{ fmtNum(intlCounts.currencies) }}</div></div>
            <div class="mini-stat"><div class="k">Interface languages</div><div class="v">{{ intlLocales.length }} <span class="small muted">{{ intlLocales.join(' · ') }}</span></div></div>
            <div class="mini-stat"><div class="k">Phone dial codes</div><div class="v">{{ fmtNum(intlSummary?.phoneCodes || intl.phoneCodes.length) }}</div></div>
            <div class="mini-stat"><div class="k">Address formats</div><div class="v">{{ fmtNum(intlCounts.addressFormats) }}</div></div>
            <div class="mini-stat"><div class="k">Payment methods</div><div class="v">{{ fmtNum(intlSummary?.paymentMethods || intl.paymentMethods.length) }}</div></div>
            <div class="mini-stat"><div class="k">Tax rules · countries</div><div class="v">{{ fmtNum(intlCounts.rules) }} <span class="small muted">· {{ fmtNum(intlCounts.countries) }}</span></div></div>
            <div class="mini-stat"><div class="k">Accommodation regulations</div><div class="v">{{ fmtNum(intlCounts.regulations) }}</div></div>
            <div class="mini-stat"><div class="k">Landmarks · cities</div><div class="v">{{ fmtNum(intlCounts.landmarks) }} <span class="small muted">· {{ fmtNum(intlCounts.landmarkCities) }}</span></div></div>
          </div>
          <p class="small muted" style="margin-top: 10px">
            Exchange rates source: <strong>{{ fxInfo?.source || 'open.er-api.com' }}</strong><template v-if="fxInfo?.updatedAt"> · snapshot {{ fxInfo.updatedAt }}</template>.
            <template v-if="fxInfo?.note"> {{ fxInfo.note }}</template>
            Prices are stored in CNY and converted for display and at checkout at the locked rate.
          </p>
        </div>

        <!-- Global location coverage & provenance -->
        <div v-if="geoStats" class="card geo-admin-card">
          <div class="section-head" style="margin-bottom: 12px">
            <div>
              <h2 class="section-title" style="font-size: 22px">Global location coverage</h2>
              <p class="section-sub" style="margin-top: 4px">
                Reference data stored in SQLite and used by every country, region and city picker on the platform.
              </p>
            </div>
            <span class="badge badge-neutral">GeoNames · CC BY 4.0</span>
          </div>

          <div class="geo-counts">
            <div class="mini-stat"><div class="k">Countries &amp; territories</div><div class="v">{{ fmtNum(geoStats.countries) }}</div></div>
            <div class="mini-stat"><div class="k">Nationalities &amp; statuses</div><div class="v">{{ fmtNum(geoStats.nationalities) }}</div></div>
            <div class="mini-stat"><div class="k">States / regions</div><div class="v">{{ fmtNum(geoStats.regions) }}</div></div>
            <div class="mini-stat"><div class="k">Districts / counties</div><div class="v">{{ fmtNum(geoStats.districts) }}</div></div>
            <div class="mini-stat"><div class="k">Cities</div><div class="v">{{ fmtNum(geoStats.cities) }}</div></div>
            <div class="mini-stat"><div class="k">Member-suggested cities</div><div class="v">{{ fmtNum(geoStats.userCities) }}</div></div>
            <div class="mini-stat"><div class="k">Pending location requests</div><div class="v" :style="geoStats.pendingLocationRequests ? 'color: var(--gold)' : ''">{{ geoStats.pendingLocationRequests }}</div></div>
          </div>

          <div class="geo-admin-grid">
            <div>
              <h3 class="geo-admin-sub">Top nationalities <span class="small muted">(anonymous counts)</span></h3>
              <div v-if="!geoStats.topNationalities.length" class="small muted">No nationality data yet.</div>
              <div v-for="n in geoStats.topNationalities" :key="n.name" class="geo-bar-row">
                <span class="geo-bar-label">{{ n.name }}</span>
                <span class="geo-bar"><span class="geo-bar-fill" :style="{ width: `${(n.count / maxNatCount) * 100}%` }" /></span>
                <span class="geo-bar-count">{{ n.count }}</span>
              </div>
              <p class="small muted" style="margin-top: 8px">
                Aggregated totals only — administrators never see which member holds which nationality.
              </p>
            </div>
            <div>
              <h3 class="geo-admin-sub">Members by country of residence <span class="small muted">(anonymous counts)</span></h3>
              <div v-if="!geoStats.topResidenceCountries.length" class="small muted">No residence data yet.</div>
              <div v-for="c in geoStats.topResidenceCountries" :key="c.code" class="geo-bar-row">
                <span class="geo-bar-label">{{ c.name }}</span>
                <span class="geo-bar"><span class="geo-bar-fill teal" :style="{ width: `${(c.count / maxResCount) * 100}%` }" /></span>
                <span class="geo-bar-count">{{ c.count }}</span>
              </div>
              <p class="small muted" style="margin-top: 8px">
                Residence is kept separate from nationality and is only shown to the member themselves.
              </p>
            </div>
          </div>

          <details class="geo-provenance">
            <summary>Dataset sources, licences &amp; attribution</summary>
            <div v-if="geoStats.imports.length" class="table-wrap" style="margin-top: 10px">
              <table class="table">
                <thead>
                  <tr>
                    <th>Dataset</th>
                    <th>Source</th>
                    <th>Licence</th>
                    <th>Attribution</th>
                    <th>Imported</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="imp in geoStats.imports" :key="`${imp.dataset}-${imp.name}-${imp.imported_at}`">
                    <td>
                      <div class="strong">{{ imp.name }}</div>
                      <div class="sub">{{ imp.dataset }}<template v-if="imp.version"> · {{ imp.version }}</template></div>
                    </td>
                    <td><span class="small" style="word-break: break-all">{{ imp.source_url }}</span></td>
                    <td>{{ imp.licence }}</td>
                    <td><span class="small muted">{{ imp.attribution }}</span></td>
                    <td><span class="small">{{ prettyDateTime(imp.imported_at) }}</span></td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p v-else class="small muted" style="margin-top: 10px">No dataset imports recorded yet.</p>
            <p class="small muted" style="margin-top: 8px">
              Full details, licence texts and the update procedure are documented in <code>docs/GEO_DATA.md</code>
              (<code>npm run geo:update</code> then <code>npm run geo:import -- --force</code>).
            </p>
          </details>
        </div>

        <!-- Missing location requests -->
        <div class="section-head" style="margin-bottom: 14px">
          <div>
            <h2 class="section-title" style="font-size: 26px">Missing location requests</h2>
            <p class="section-sub">
              Suggestions sent by members and visitors. Approving a request adds the city to the global database so
              it becomes selectable everywhere; rejecting it requires a reason.
            </p>
          </div>
        </div>

        <div class="tabs">
          <button
            v-for="t in REQUEST_TABS"
            :key="t.value"
            type="button"
            class="tab"
            :class="{ active: store.locationStatus === t.value }"
            @click="setReqTab(t.value)"
          >
            {{ t.label }}
            <template v-if="t.value === 'pending' && geoStats"> ({{ geoStats.pendingLocationRequests }})</template>
          </button>
        </div>

        <div v-if="!store.locationRequests.length" class="empty" style="margin-bottom: 32px">
          <h3>No location requests</h3>
          <p>There are no suggestions with this status right now.</p>
        </div>

        <div v-else class="stack" style="margin-bottom: 36px">
          <div v-for="r in store.locationRequests" :key="r.id" class="item-card request-card">
            <div class="item-card-head">
              <div>
                <div class="amenity-chips" style="margin-bottom: 8px">
                  <span class="badge" :class="'badge-' + r.status">{{ STATUS_LABELS[r.status] || r.status }}</span>
                  <span class="badge badge-neutral">#{{ r.id }}</span>
                </div>
                <div class="item-title">{{ r.cityName }}</div>
                <div class="small muted" style="margin-top: 3px">
                  {{ [r.districtName, r.regionName, r.countryName].filter(Boolean).join(' · ') || r.countryName }}
                  <template v-if="r.latitude != null && r.longitude != null"> · {{ r.latitude }}, {{ r.longitude }}</template>
                </div>
                <div v-if="r.note" class="small" style="margin-top: 6px; color: var(--ink-soft)">“{{ r.note }}”</div>
              </div>
              <div class="small muted" style="text-align: right">
                <div>Suggested {{ prettyDate(r.createdAt) }}</div>
                <div v-if="r.submittedBy">Member #{{ r.submittedBy }}</div>
                <div v-else>Anonymous visitor</div>
              </div>
            </div>

            <div v-if="r.status !== 'pending'" class="small muted" style="margin-top: 10px">
              <template v-if="r.status === 'approved'">
                Approved — city #{{ r.createdCityId }} is now in the database.
              </template>
              <template v-else>Rejected</template>
              <template v-if="r.adminNote"> · Reviewer note: “{{ r.adminNote }}”</template>
              <template v-if="r.reviewedAt"> · {{ prettyDateTime(r.reviewedAt) }}</template>
            </div>

            <template v-else>
              <div v-if="reqDrafts[r.id]?.open" class="request-review" style="margin-top: 14px">
                <div v-if="reqDrafts[r.id].error" class="alert alert-error" style="margin-bottom: 12px" role="alert">{{ reqDrafts[r.id].error }}</div>
                <div class="form-grid">
                  <div v-if="reqDrafts[r.id].hasRegions || reqDrafts[r.id].loadingRegions" class="span-2">
                    <GeoSearchSelect
                      :id="`req-region-${r.id}`"
                      :model-value="reqDrafts[r.id].regionId"
                      :options="regionOptionsFor(r)"
                      :label="`State / province / region in ${r.countryName}`"
                      :placeholder="reqDrafts[r.id].loadingRegions ? 'Loading regions…' : 'Search regions…'"
                      :selected-label="reqDrafts[r.id].regionName"
                      :loading="reqDrafts[r.id].loadingRegions"
                      :error="reqDrafts[r.id].error && !reqDrafts[r.id].regionId ? 'Choose the region this city belongs to.' : ''"
                      :required="true"
                      :clearable="false"
                      empty-text="No region matches that search."
                      @search="(q) => { reqDrafts[r.id].regionQuery = q; searchRegionsFor(r); }"
                      @select="(opt) => { reqDrafts[r.id].regionId = opt ? opt.value : null; reqDrafts[r.id].regionName = opt ? opt.label : ''; reqDrafts[r.id].error = ''; }"
                    />
                  </div>
                  <div v-else-if="reqDrafts[r.id].regionsLoaded" class="span-2">
                    <span class="small muted">{{ r.countryName }} has no state/province level — the city will be added directly under the country.</span>
                  </div>
                  <div class="field">
                    <label :for="`req-lat-${r.id}`">Latitude <span class="combobox-optional">(optional)</span></label>
                    <input :id="`req-lat-${r.id}`" v-model="reqDrafts[r.id].latitude" class="input" type="number" step="any" min="-90" max="90" />
                  </div>
                  <div class="field">
                    <label :for="`req-lng-${r.id}`">Longitude <span class="combobox-optional">(optional)</span></label>
                    <input :id="`req-lng-${r.id}`" v-model="reqDrafts[r.id].longitude" class="input" type="number" step="any" min="-180" max="180" />
                  </div>
                  <div class="field span-2">
                    <label :for="`req-note-${r.id}`">Reviewer note <span class="combobox-optional">(optional, shown in the request history)</span></label>
                    <input :id="`req-note-${r.id}`" v-model="reqDrafts[r.id].note" class="input" maxlength="300" />
                  </div>
                </div>
                <div class="actions-row" style="margin-top: 12px">
                  <button type="button" class="btn btn-primary btn-sm" :disabled="busyId === `req-${r.id}`" @click="confirmApprove(r)">
                    {{ busyId === `req-${r.id}` ? 'Approving…' : 'Approve & add city' }}
                  </button>
                  <button type="button" class="btn btn-ghost btn-sm" @click="reqDrafts[r.id].open = false">Cancel</button>
                </div>
              </div>

              <div v-else-if="reqDrafts[r.id]?.rejecting" style="margin-top: 14px">
                <div v-if="reqDrafts[r.id].error" class="alert alert-error" style="margin-bottom: 12px" role="alert">{{ reqDrafts[r.id].error }}</div>
                <div class="field">
                  <label :for="`req-reason-${r.id}`">Reason for rejecting (recorded with the request)</label>
                  <textarea :id="`req-reason-${r.id}`" v-model="reqDrafts[r.id].reason" class="textarea" maxlength="300" placeholder="e.g. This city already exists under a different spelling."></textarea>
                </div>
                <div class="actions-row" style="margin-top: 10px">
                  <button type="button" class="btn btn-danger btn-sm" :disabled="busyId === `req-${r.id}`" @click="confirmRejectRequest(r)">
                    {{ busyId === `req-${r.id}` ? 'Rejecting…' : 'Confirm rejection' }}
                  </button>
                  <button type="button" class="btn btn-ghost btn-sm" @click="reqDrafts[r.id].rejecting = false">Cancel</button>
                </div>
              </div>

              <div v-else class="actions-row" style="margin-top: 14px">
                <button type="button" class="btn btn-primary btn-sm" @click="startApprove(r)">Approve…</button>
                <button type="button" class="btn btn-danger btn-sm" @click="startRejectRequest(r)">Reject…</button>
              </div>
            </template>
          </div>
        </div>

        <!-- Listing moderation -->
        <div class="section-head" style="margin-bottom: 14px">
          <div>
            <h2 class="section-title" style="font-size: 26px">Listing moderation &amp; grading</h2>
            <p class="section-sub">
              Approve genuine abodes, villas, casas and inns, assign the official grade, and reject incomplete or
              misleading listings. Hosts can only suggest a grade — the final grade is set here.
            </p>
          </div>
        </div>

        <div class="tabs">
          <button
            v-for="t in TABS"
            :key="t.value"
            type="button"
            class="tab"
            :class="{ active: store.statusFilter === t.value }"
            @click="setFilter(t.value)"
          >
            {{ t.label }} ({{ tabCount(t.value) }})
          </button>
        </div>

        <div v-if="!store.properties.length" class="empty" style="margin-bottom: 32px">
          <h3>Nothing here</h3>
          <p>There are no listings with this status right now.</p>
        </div>

        <div v-else class="stack" style="margin-bottom: 36px">
          <div v-for="p in store.properties" :key="p.id" class="item-card">
            <div class="item-card-head">
              <div>
                <div class="amenity-chips" style="margin-bottom: 8px">
                  <span class="badge" :class="typeBadge(p.type)">{{ typeLabel(p.type) }}</span>
                  <span class="badge" :class="'badge-' + p.status">{{ STATUS_LABELS[p.status] || p.status }}</span>
                  <span v-if="p.status === 'pending'" class="badge badge-pending">Needs review</span>
                  <GradeBadge v-if="p.grade" :grade="p.grade" size="sm" />
                </div>
                <div class="item-title">{{ p.name }}</div>
                <div class="small muted" style="margin-top: 3px">
                  {{ [p.cityName || p.city, p.regionName, p.country].filter(Boolean).join(', ') }} · {{ p.address }}<template v-if="p.postalCode"> ({{ p.postalCode }})</template> · {{ money(p.pricePerNight, p.currency) }} / night ({{ p.currency }}) · Up to {{ p.maxGuests }} guests ·
                  {{ p.bedrooms }} {{ p.bedrooms === 1 ? 'bedroom' : 'bedrooms' }}
                </div>
                <div v-if="p.latitude != null && p.longitude != null" class="small muted" style="margin-top: 2px">
                  Coordinates: {{ Number(p.latitude).toFixed(4) }}, {{ Number(p.longitude).toFixed(4) }}<template v-if="p.districtName"> · {{ p.districtName }}</template>
                </div>
                <div class="small muted" style="margin-top: 2px">
                  Host: {{ p.ownerName }} ({{ p.ownerEmail }}) · {{ partnerLabel(p.ownerPartnerType) }}
                </div>
              </div>
              <div class="small muted">Submitted {{ prettyDate(p.createdAt) }}</div>
            </div>

            <p class="small" style="margin-top: 12px; color: var(--ink-soft)">{{ p.description }}</p>

            <div v-if="p.amenities.length" class="amenity-chips" style="margin-top: 10px">
              <span v-for="a in p.amenities" :key="a" class="chip">{{ a }}</span>
            </div>

            <div v-if="p.status === 'rejected' && p.rejectionReason" class="alert alert-error" style="margin-top: 12px">
              Rejection reason: {{ p.rejectionReason }}
            </div>

            <!-- Official grading (platform only) -->
            <div class="grade-editor">
              <div>
                <div class="grade-editor-title">
                  Official grade
                  <span class="badge badge-neutral">StayDirect grading team only</span>
                </div>
                <div class="small muted" style="margin-top: 4px">
                  Host's suggestion:
                  <template v-if="p.suggestedGrade"><strong>Grade {{ p.suggestedGrade }} · {{ gradeName(p.suggestedGrade) }}</strong></template>
                  <template v-else>none</template>
                  · Official grade:
                  <template v-if="p.grade"><strong>{{ gradeLabel(p.grade) }}</strong></template>
                  <template v-else><em>not graded</em></template>
                </div>
              </div>
              <div v-if="p.status === 'pending' || p.status === 'approved'" class="grade-editor-controls">
                <select
                  class="select"
                  :aria-label="`Official grade for ${p.name}`"
                  :value="gradeDraft(p)"
                  @change="setGradeDraft(p.id, $event.target.value)"
                >
                  <option value="">Not graded</option>
                  <option v-for="g in GRADES" :key="g.value" :value="String(g.value)">Grade {{ g.value }} · {{ g.name }}</option>
                </select>
                <button
                  v-if="p.status === 'approved'"
                  type="button"
                  class="btn btn-outline btn-sm"
                  :disabled="busyId === p.id"
                  @click="saveGrade(p)"
                >Save grade</button>
                <span v-else class="small muted">Applied when you approve</span>
              </div>
            </div>

            <template v-if="p.status === 'pending'">
              <div v-if="rejectId === p.id" style="margin-top: 14px">
                <div class="field">
                  <label :for="'rej-' + p.id">Reason for rejection (shown to the host)</label>
                  <textarea
                    :id="'rej-' + p.id"
                    v-model="rejectReason"
                    class="textarea"
                    :class="{ invalid: rejectError }"
                    maxlength="300"
                    placeholder="e.g. Description is too vague and the address is incomplete."
                  ></textarea>
                  <span v-if="rejectError" class="field-error">{{ rejectError }}</span>
                </div>
                <div class="actions-row" style="margin-top: 10px">
                  <button type="button" class="btn btn-danger btn-sm" :disabled="busyId === p.id" @click="confirmReject(p)">
                    {{ busyId === p.id ? 'Rejecting…' : 'Confirm rejection' }}
                  </button>
                  <button type="button" class="btn btn-ghost btn-sm" @click="rejectId = null">Cancel</button>
                </div>
              </div>
              <div v-else class="actions-row" style="margin-top: 14px">
                <button type="button" class="btn btn-primary btn-sm" :disabled="busyId === p.id" @click="approve(p)">
                  {{ busyId === p.id ? 'Approving…' : 'Approve & publish' }}
                </button>
                <button type="button" class="btn btn-danger btn-sm" @click="startReject(p)">Reject…</button>
              </div>
            </template>
          </div>
        </div>

        <!-- Recent bookings -->
        <div class="section-head" style="margin-bottom: 14px">
          <div>
            <h2 class="section-title" style="font-size: 26px">Recent bookings</h2>
            <p class="section-sub">The newest reservations and the 3% fee collected on each.</p>
          </div>
        </div>

        <div v-if="!store.stats.recentBookings.length" class="empty">
          <h3>No bookings yet</h3>
          <p>Bookings made by guests will appear here.</p>
        </div>
        <div v-else class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th>Guest</th>
                <th>Listing</th>
                <th>Stay</th>
                <th class="num">Total</th>
                <th class="num">Platform fee (3%)</th>
                <th class="num">Host payout</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="b in store.stats.recentBookings" :key="b.id">
                <td>
                  <div class="strong">{{ b.guestName }}</div>
                  <div class="sub">Booking #{{ b.id }}</div>
                </td>
                <td>
                  <div>{{ b.propertyName }}</div>
                  <div class="sub">{{ b.propertyCity }} · {{ typeLabel(b.propertyType) }}</div>
                </td>
                <td>{{ prettyRange(b.checkIn, b.checkOut) }}</td>
                <td class="num">
                  {{ moneyBooking(b.subtotal, b) }}
                  <div class="sub">{{ b.currency }}</div>
                </td>
                <td class="num" style="color: var(--primary-dark)">{{ moneyBooking(b.commissionAmount, b) }}</td>
                <td class="num" style="color: var(--teal)">{{ moneyBooking(b.payoutAmount, b) }}</td>
                <td>
                  <span class="badge" :class="'badge-' + b.status">{{ STATUS_LABELS[b.status] || b.status }}</span>
                  <div v-if="b.paymentRef" class="sub">{{ gatewayInfo(b.paymentGateway).badge }} · {{ b.paymentMethod }}</div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>

      <div v-else-if="store.error" class="alert alert-error">{{ store.error }}</div>
    </div>
  </div>
</template>
