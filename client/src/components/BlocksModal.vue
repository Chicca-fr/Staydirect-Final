<script setup>
import { onMounted, reactive, ref } from 'vue';
import { usePartnerStore } from '../stores/partner.js';
import { ApiError } from '../api.js';
import { todayISO, prettyRange } from '../format.js';

const props = defineProps({
  property: { type: Object, required: true },
});
const emit = defineEmits(['close']);

const store = usePartnerStore();
const loading = ref(true);
const loadError = ref('');
const blockedDates = ref([]);
const bookedRanges = ref([]);
const form = reactive({ startDate: '', endDate: '', reason: '' });
const errors = ref({});
const formError = ref('');
const saving = ref(false);
const today = todayISO();

async function load() {
  loading.value = true;
  loadError.value = '';
  try {
    const data = await store.fetchBlocks(props.property.id);
    blockedDates.value = data.blockedDates;
    bookedRanges.value = data.bookedRanges;
  } catch (err) {
    loadError.value = err.message;
  } finally {
    loading.value = false;
  }
}

async function addBlock() {
  errors.value = {};
  formError.value = '';
  saving.value = true;
  try {
    await store.addBlock(props.property.id, {
      startDate: form.startDate,
      endDate: form.endDate,
      reason: form.reason,
    });
    form.startDate = '';
    form.endDate = '';
    form.reason = '';
    await load();
  } catch (err) {
    if (err instanceof ApiError) {
      errors.value = err.fields || {};
      formError.value = err.message;
    } else {
      formError.value = 'Could not block those dates. Please try again.';
    }
  } finally {
    saving.value = false;
  }
}

async function removeBlock(id) {
  try {
    await store.removeBlock(props.property.id, id);
    await load();
  } catch (err) {
    formError.value = err.message;
  }
}

onMounted(load);
</script>

<template>
  <div class="modal-backdrop" @click.self="emit('close')">
    <div class="modal" role="dialog" aria-modal="true" aria-label="Manage availability">
      <div class="modal-head">
        <h3>Availability · {{ property.name }}</h3>
        <button class="icon-btn" type="button" aria-label="Close" @click="emit('close')">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
        </button>
      </div>

      <div class="modal-body">
        <div v-if="loadError" class="alert alert-error">{{ loadError }}</div>
        <div v-else-if="loading" class="loading-block"><div class="spinner" /><span>Loading calendar…</span></div>
        <template v-else>
          <div class="detail-block" style="padding-top: 0">
            <h3 style="font-size: 18px">Block dates</h3>
            <p class="small muted" style="margin-bottom: 12px">
              Blocked dates are hidden from guests and cannot be booked. The end date is free for a new check-in.
            </p>
            <div v-if="formError" class="alert alert-error" style="margin-bottom: 12px">{{ formError }}</div>
            <div class="form-grid">
              <div class="field">
                <label for="bd-start">Start date</label>
                <input id="bd-start" v-model="form.startDate" type="date" class="input" :class="{ invalid: errors.startDate }" :min="today" />
                <span v-if="errors.startDate" class="field-error">{{ errors.startDate }}</span>
              </div>
              <div class="field">
                <label for="bd-end">End date</label>
                <input id="bd-end" v-model="form.endDate" type="date" class="input" :class="{ invalid: errors.endDate }" :min="form.startDate || today" />
                <span v-if="errors.endDate" class="field-error">{{ errors.endDate }}</span>
              </div>
              <div class="field span-2">
                <label for="bd-reason">Reason (optional)</label>
                <input id="bd-reason" v-model="form.reason" class="input" :class="{ invalid: errors.reason }" maxlength="120" placeholder="e.g. Annual maintenance" />
                <span v-if="errors.reason" class="field-error">{{ errors.reason }}</span>
              </div>
            </div>
            <button type="button" class="btn btn-primary" style="margin-top: 12px" :disabled="saving" @click="addBlock">
              {{ saving ? 'Blocking…' : 'Block these dates' }}
            </button>
          </div>

          <div class="detail-block">
            <h3 style="font-size: 18px">Blocked by you</h3>
            <div v-if="!blockedDates.length" class="small muted">No dates blocked.</div>
            <div v-for="b in blockedDates" :key="b.id" class="item-card" style="padding: 12px 14px; margin-top: 8px">
              <div class="item-card-head" style="align-items: center">
                <div>
                  <div class="strong">{{ prettyRange(b.startDate, b.endDate) }}</div>
                  <div class="small muted">{{ b.reason || 'No reason given' }}</div>
                </div>
                <button type="button" class="btn btn-danger btn-sm" @click="removeBlock(b.id)">Unblock</button>
              </div>
            </div>
          </div>

          <div class="detail-block">
            <h3 style="font-size: 18px">Confirmed bookings</h3>
            <div v-if="!bookedRanges.length" class="small muted">No upcoming confirmed bookings.</div>
            <div v-for="(r, i) in bookedRanges" :key="i" class="item-card" style="padding: 12px 14px; margin-top: 8px">
              <div class="item-card-head" style="align-items: center">
                <div class="strong">{{ prettyRange(r.checkIn, r.checkOut) }}</div>
                <span class="badge badge-confirmed">Booked</span>
              </div>
            </div>
          </div>
        </template>
      </div>

      <div class="modal-foot">
        <button type="button" class="btn btn-outline" @click="emit('close')">Done</button>
      </div>
    </div>
  </div>
</template>
