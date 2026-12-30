<script setup>
/**
 * Live local clock for a stay's time zone (IANA name from the city record, e.g. "Africa/Nairobi").
 * Re-renders every 20 s; shows the UTC offset so guests know how far ahead/behind home it is.
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';

const props = defineProps({
  timezone: { type: String, default: '' },
  label: { type: String, default: 'Local time' },
  compact: { type: Boolean, default: false },
});

const now = ref(new Date());
let timer = null;

onMounted(() => {
  timer = setInterval(() => {
    now.value = new Date();
  }, 20000);
});
onBeforeUnmount(() => clearInterval(timer));

const tz = computed(() => {
  if (!props.timezone) return '';
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: props.timezone }).format(now.value);
    return props.timezone;
  } catch {
    return '';
  }
});

const timeText = computed(() => {
  if (!tz.value) return '';
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: tz.value,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(now.value);
  } catch {
    return '';
  }
});

const dateText = computed(() => {
  if (!tz.value) return '';
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: tz.value,
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    }).format(now.value);
  } catch {
    return '';
  }
});

/** "GMT+3" / "GMT-5" / "GMT+5:30" for the zone at the current instant. */
const offsetText = computed(() => {
  if (!tz.value) return '';
  try {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz.value, timeZoneName: 'shortOffset' }).formatToParts(now.value);
    const name = parts.find((p) => p.type === 'timeZoneName')?.value || '';
    return name.replace('GMT', 'UTC').replace('UTC', 'UTC') || '';
  } catch {
    return '';
  }
});

const cityLabel = computed(() => (tz.value ? tz.value.split('/').pop().replace(/_/g, ' ') : ''));
</script>

<template>
  <div v-if="tz" class="local-time" :class="{ compact }" :title="`IANA time zone: ${tz}`" data-testid="local-time">
    <span class="local-time-icon" aria-hidden="true">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3.2 2" />
      </svg>
    </span>
    <div>
      <div class="local-time-label">{{ label }}<template v-if="!compact"> · {{ cityLabel }}</template></div>
      <div class="local-time-value">
        <strong>{{ timeText }}</strong>
        <span class="local-time-date">{{ dateText }}</span>
        <span v-if="offsetText" class="local-time-offset">{{ offsetText }}</span>
      </div>
    </div>
  </div>
</template>
