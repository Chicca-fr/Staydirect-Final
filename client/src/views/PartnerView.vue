<script setup>
import { computed, onMounted, ref } from 'vue';
import { useAuthStore } from '../stores/auth.js';
import { usePartnerStore } from '../stores/partner.js';
import PropertyCover from '../components/PropertyCover.vue';
import PropertyForm from '../components/PropertyForm.vue';
import BlocksModal from '../components/BlocksModal.vue';
import GradeBadge from '../components/GradeBadge.vue';
import {
  partnerLabel as partnerLabelFor,
  partnerBadge,
  typeLabel,
  typeBadge,
  gradeLabel,
  gradeName,
  gatewayInfo,
} from '../constants.js';
import { money, moneyBooking, prettyDate, prettyDateTime, todayISO, STATUS_LABELS } from '../format.js';

const auth = useAuthStore();
const store = usePartnerStore();
const today = todayISO();

const tab = ref('listings');
const formModal = ref(null); // { property: null | listing }
const blockProperty = ref(null);
const toast = ref('');
const actionError = ref('');
const busyId = ref(null);

const partnerType = computed(() => (auth.user?.partnerType === 'inn' ? 'inn' : 'abode'));
const userName = computed(() => auth.user?.name || 'Host');
const partnerLabel = computed(() => partnerLabelFor(partnerType.value));
const partnerBadgeClass = computed(() => partnerBadge(partnerType.value));
const listingScope = computed(() =>
  partnerType.value === 'inn' ? 'inn rooms' : 'abode, villa or casa'
);
const liveCount = computed(() => store.listings.filter((l) => l.status === 'approved').length);
const pendingCount = computed(() => store.listings.filter((l) => l.status === 'pending').length);

onMounted(() => store.fetchAll());

function flash(message) {
  toast.value = message;
  window.setTimeout(() => {
    if (toast.value === message) toast.value = '';
  }, 4500);
}

function openCreate() {
  formModal.value = { property: null };
}

function openEdit(listing) {
  formModal.value = { property: listing };
}

function onSaved({ property, isNew }) {
  formModal.value = null;
  flash(
    isNew
      ? `“${property.name}” was submitted for review and grading.`
      : `“${property.name}” was updated.`
  );
}

async function archive(listing) {
  if (!window.confirm(`Archive “${listing.name}”? It will be hidden from guests.`)) return;
  actionError.value = '';
  busyId.value = listing.id;
  try {
    await store.archiveProperty(listing.id);
    flash(`“${listing.name}” was archived.`);
  } catch (err) {
    actionError.value = err.message;
  } finally {
    busyId.value = null;
  }
}

async function cancelBooking(b) {
  if (!window.confirm(`Cancel ${b.guestName}'s booking for “${b.propertyName}” (${prettyDate(b.checkIn)} – ${prettyDate(b.checkOut)})? The guest will be refunded in full.`)) return;
  actionError.value = '';
  busyId.value = b.id;
  try {
    await store.cancelBooking(b.id, 'Cancelled by host');
    flash('Booking cancelled, the guest was refunded and the dates were released.');
  } catch (err) {
    actionError.value = err.message;
  } finally {
    busyId.value = null;
  }
}

/* ---------------- Two-sided check-in / check-out (host side) ---------------- */
function canHostCheckIn(b) {
  return b.status === 'confirmed' && !b.hostCheckedInAt && today >= b.checkIn;
}

function canHostCheckOut(b) {
  return b.status === 'checked_in' && !b.hostCheckedOutAt;
}

function canCancelBooking(b) {
  return b.status === 'confirmed' && !b.guestCheckedInAt && !b.hostCheckedInAt;
}

async function hostCheckIn(b) {
  actionError.value = '';
  busyId.value = b.id;
  try {
    const updated = await store.checkInBooking(b.id);
    flash(
      updated.status === 'checked_in'
        ? `${b.guestName} is checked in — both sides confirmed.`
        : `Host check-in confirmed for ${b.guestName}. Waiting for the guest to confirm on their side.`
    );
  } catch (err) {
    actionError.value = err.message;
  } finally {
    busyId.value = null;
  }
}

async function hostCheckOut(b) {
  actionError.value = '';
  busyId.value = b.id;
  try {
    const updated = await store.checkOutBooking(b.id);
    flash(
      updated.status === 'completed'
        ? `${b.guestName}'s stay is completed — both sides confirmed check-out.`
        : `Host check-out confirmed for ${b.guestName}. Waiting for the guest to confirm on their side.`
    );
  } catch (err) {
    actionError.value = err.message;
  } finally {
    busyId.value = null;
  }
}
</script>

<template>
  <div class="page">
    <div class="container">
      <div class="page-head">
        <div>
          <div class="amenity-chips" style="margin-bottom: 8px">
            <span class="badge" :class="partnerBadgeClass">{{ partnerLabel }}</span>
            <span class="badge badge-neutral">Flat 3% commission</span>
          </div>
          <h1 class="page-title">Host dashboard</h1>
          <p class="page-sub">
            {{ userName }} — list your {{ listingScope }}, manage availability and
            track what you keep after the flat 3% platform fee.
          </p>
        </div>
        <button type="button" class="btn btn-primary" @click="openCreate">+ New listing</button>
      </div>

      <div v-if="toast" class="alert alert-success" style="margin-bottom: 16px" role="status">{{ toast }}</div>
      <div v-if="actionError" class="alert alert-error" style="margin-bottom: 16px" role="alert">{{ actionError }}</div>

      <div v-if="store.loading" class="loading-block">
        <div class="spinner" />
        <span>Loading dashboard…</span>
      </div>

      <template v-else>
        <div v-if="store.error" class="alert alert-error" style="margin-bottom: 16px">{{ store.error }}</div>

        <!-- Earnings summary -->
        <div v-if="store.summary" class="stats-grid-4" style="margin-bottom: 28px">
          <div class="stat-card">
            <div class="stat-label">Gross bookings</div>
            <div class="stat-value">{{ money(store.summary.grossRevenue) }}</div>
            <div class="stat-sub">{{ store.summary.bookings.confirmed }} confirmed · {{ store.summary.bookings.checkedIn }} checked in · {{ store.summary.bookings.completed }} completed</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">Platform fee (3%)</div>
            <div class="stat-value accent">− {{ money(store.summary.commissionPaid) }}</div>
            <div class="stat-sub">Only charged on confirmed and completed bookings</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">Net payout to you</div>
            <div class="stat-value teal">{{ money(store.summary.netPayout) }}</div>
            <div class="stat-sub">{{ store.summary.bookings.cancelled }} cancelled · fee voided</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">Listings</div>
            <div class="stat-value">{{ liveCount }} <span style="font-size: 16px; color: var(--muted)">live</span></div>
            <div class="stat-sub">{{ pendingCount }} waiting for review</div>
          </div>
        </div>

        <!-- Tabs -->
        <div class="tabs">
          <button type="button" class="tab" :class="{ active: tab === 'listings' }" @click="tab = 'listings'">
            My listings ({{ store.listings.length }})
          </button>
          <button type="button" class="tab" :class="{ active: tab === 'bookings' }" @click="tab = 'bookings'">
            Bookings ({{ store.bookings.length }})
          </button>
        </div>

        <!-- Listings -->
        <template v-if="tab === 'listings'">
          <div v-if="!store.listings.length" class="empty">
            <div class="empty-icon">
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1Z" /></svg>
            </div>
            <h3>No listings yet</h3>
            <p>Create your first {{ partnerType === 'inn' ? 'Inn' : 'Abode, Villa or Casa' }} listing. It is free to list — you only pay 3% when a guest books.</p>
            <button type="button" class="btn btn-primary" @click="openCreate">+ New listing</button>
          </div>

          <div v-else class="stack">
            <div v-for="l in store.listings" :key="l.id" class="card listing-card">
              <PropertyCover :property="l" :show-badge="false" />
              <div class="listing-body">
                <div class="item-card-head">
                  <div>
                    <div class="amenity-chips" style="margin-bottom: 6px">
                      <span class="badge" :class="typeBadge(l.type)">{{ typeLabel(l.type) }}</span>
                      <span class="badge" :class="'badge-' + l.status">{{ STATUS_LABELS[l.status] || l.status }}</span>
                      <GradeBadge :grade="l.grade" :suggested="l.suggestedGrade" size="sm" />
                    </div>
                    <div class="item-title">{{ l.name }}</div>
                    <div class="small muted" style="margin-top: 2px">
                      {{ l.cityName || l.city }}<template v-if="l.regionName">, {{ l.regionName }}</template><template v-if="l.country">, {{ l.country }}</template>
                      · {{ money(l.pricePerNight, l.currency) }} / night<template v-if="l.cleaningFee > 0"> + {{ money(l.cleaningFee, l.currency) }} cleaning</template>
                      · Up to {{ l.maxGuests }} guests · {{ l.bedrooms }} {{ l.bedrooms === 1 ? 'bedroom' : 'bedrooms' }}
                    </div>
                    <div v-if="l.postalCode || l.latitude != null" class="small muted" style="margin-top: 2px">
                      {{ l.address }}<template v-if="l.postalCode"> · {{ l.postalCode }}</template>
                      <template v-if="l.latitude != null && l.longitude != null"> · {{ Number(l.latitude).toFixed(4) }}, {{ Number(l.longitude).toFixed(4) }}</template>
                    </div>
                    <div v-if="l.suggestedGrade && l.suggestedGrade !== l.grade" class="small muted" style="margin-top: 2px">
                      Your suggested grade: Grade {{ l.suggestedGrade }} · {{ gradeName(l.suggestedGrade) }}
                      <template v-if="l.grade">· Official grade: {{ gradeLabel(l.grade) }}</template>
                    </div>
                  </div>
                </div>

                <div v-if="l.status === 'pending'" class="alert alert-info">
                  Waiting for admin review and grading. It becomes bookable as soon as it is approved.
                </div>
                <div v-else-if="l.status === 'rejected'" class="alert alert-error">
                  Rejected: {{ l.rejectionReason || 'No reason given.' }} — edit the listing to resubmit it.
                </div>
                <div v-else-if="l.status === 'archived'" class="alert alert-warn">
                  This listing is archived and hidden from guests.
                </div>

                <div class="item-grid">
                  <div class="mini-stat">
                    <div class="k">Gross revenue</div>
                    <div class="v">{{ money(l.stats.grossRevenue) }}</div>
                  </div>
                  <div class="mini-stat">
                    <div class="k">Platform fee (3%)</div>
                    <div class="v" style="color: var(--primary-dark)">− {{ money(l.stats.commissionPaid) }}</div>
                  </div>
                  <div class="mini-stat">
                    <div class="k">Net payout</div>
                    <div class="v" style="color: var(--teal)">{{ money(l.stats.netPayout) }}</div>
                  </div>
                </div>

                <div class="actions-row">
                  <button v-if="l.status !== 'archived'" type="button" class="btn btn-outline btn-sm" @click="openEdit(l)">Edit listing</button>
                  <button v-if="l.status === 'approved'" type="button" class="btn btn-outline btn-sm" @click="blockProperty = l">Manage availability</button>
                  <button v-if="l.status !== 'archived'" type="button" class="btn btn-danger btn-sm" :disabled="busyId === l.id" @click="archive(l)">
                    {{ busyId === l.id ? 'Archiving…' : 'Archive' }}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </template>

        <!-- Bookings on my listings -->
        <template v-else>
          <div v-if="!store.bookings.length" class="empty">
            <h3>No bookings yet</h3>
            <p>Once your listing is live and a guest books, it will show up here with the fee breakdown.</p>
          </div>
          <div v-else class="table-wrap">
            <table class="table">
              <thead>
                <tr>
                  <th>Guest</th>
                  <th>Listing</th>
                  <th>Stay</th>
                  <th class="num">Total</th>
                  <th class="num">Fee (3%)</th>
                  <th class="num">Your payout</th>
                  <th>Status &amp; check-in / out</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="b in store.bookings" :key="b.id">
                  <td>
                    <div class="strong">{{ b.guestName }}</div>
                    <div class="sub">Booking #{{ b.id }}</div>
                    <div class="sub" :title="b.paymentRef || ''">
                      {{ gatewayInfo(b.paymentGateway).badge }} · {{ b.paymentMethod || '—' }}
                    </div>
                  </td>
                  <td>
                    <div>{{ b.propertyName }}</div>
                    <div class="sub">{{ b.propertyCity }} · {{ typeLabel(b.propertyType) }}</div>
                  </td>
                  <td>
                    <div>{{ prettyDate(b.checkIn) }} → {{ prettyDate(b.checkOut) }}</div>
                    <div class="sub">{{ b.nights }} {{ b.nights === 1 ? 'night' : 'nights' }} · {{ b.guests }} {{ b.guests === 1 ? 'guest' : 'guests' }}</div>
                  </td>
                  <td class="num">
                    {{ moneyBooking(b.subtotal, b) }}
                    <div class="sub">{{ b.currency }}</div>
                  </td>
                  <td class="num" style="color: var(--primary-dark)">− {{ moneyBooking(b.commissionAmount, b) }}</td>
                  <td class="num strong" style="color: var(--teal)">{{ moneyBooking(b.payoutAmount, b) }}</td>
                  <td>
                    <span class="badge" :class="'badge-' + b.status">{{ STATUS_LABELS[b.status] || b.status }}</span>
                    <template v-if="b.status !== 'cancelled'">
                      <div class="sub" :title="`Guest check-in: ${b.guestCheckedInAt ? prettyDateTime(b.guestCheckedInAt) : 'pending'} · Host check-in: ${b.hostCheckedInAt ? prettyDateTime(b.hostCheckedInAt) : 'pending'}`">
                        In · guest {{ b.guestCheckedInAt ? '✓' : '…' }} · host {{ b.hostCheckedInAt ? '✓' : '…' }}
                      </div>
                      <div v-if="b.guestCheckedInAt || b.hostCheckedInAt" class="sub">
                        {{ b.guestCheckedInAt ? prettyDateTime(b.guestCheckedInAt) : '—' }} / {{ b.hostCheckedInAt ? prettyDateTime(b.hostCheckedInAt) : '—' }}
                      </div>
                      <div class="sub" :title="`Guest check-out: ${b.guestCheckedOutAt ? prettyDateTime(b.guestCheckedOutAt) : 'pending'} · Host check-out: ${b.hostCheckedOutAt ? prettyDateTime(b.hostCheckedOutAt) : 'pending'}`">
                        Out · guest {{ b.guestCheckedOutAt ? '✓' : '…' }} · host {{ b.hostCheckedOutAt ? '✓' : '…' }}
                      </div>
                    </template>
                    <div v-if="b.status === 'cancelled'" class="sub">by {{ b.cancelledBy }}<template v-if="b.cancelReason">: {{ b.cancelReason }}</template><template v-if="b.refundRef"> · refund {{ b.refundRef }}</template></div>
                  </td>
                  <td>
                    <div class="actions-row" style="gap: 6px">
                      <button
                        v-if="canHostCheckIn(b)"
                        type="button"
                        class="btn btn-primary btn-sm"
                        :disabled="busyId === b.id"
                        @click="hostCheckIn(b)"
                      >{{ busyId === b.id ? '…' : 'Confirm check-in' }}</button>
                      <span v-else-if="b.status === 'confirmed' && b.hostCheckedInAt" class="small muted">Waiting for guest</span>
                      <span v-else-if="b.status === 'confirmed' && !b.hostCheckedInAt" class="small muted">Opens {{ prettyDate(b.checkIn) }}</span>

                      <button
                        v-if="canHostCheckOut(b)"
                        type="button"
                        class="btn btn-primary btn-sm"
                        :disabled="busyId === b.id"
                        @click="hostCheckOut(b)"
                      >{{ busyId === b.id ? '…' : 'Confirm check-out' }}</button>
                      <span v-else-if="b.status === 'checked_in' && b.hostCheckedOutAt" class="small muted">Waiting for guest</span>

                      <button
                        v-if="canCancelBooking(b)"
                        type="button"
                        class="btn btn-danger btn-sm"
                        :disabled="busyId === b.id"
                        @click="cancelBooking(b)"
                      >Cancel</button>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </template>
      </template>
    </div>

    <!-- Modals -->
    <PropertyForm
      v-if="formModal"
      :property="formModal.property"
      :partner-type="partnerType"
      @close="formModal = null"
      @saved="onSaved"
    />
    <BlocksModal v-if="blockProperty" :property="blockProperty" @close="blockProperty = null" />
  </div>
</template>
