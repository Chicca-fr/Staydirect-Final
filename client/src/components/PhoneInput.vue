<script setup>
/**
 * International phone input: country dial-code picker (248 countries, searchable) + national
 * number. Emits `update:modelValue` with { countryCode, national, e164 } — the shape the API
 * stores (e.g. { countryCode: 'KE', national: '712345678', e164: '+254712345678' }).
 */
import { computed, onMounted, ref, watch } from 'vue';
import { useIntlStore } from '../stores/intl.js';

const props = defineProps({
  modelValue: { type: Object, default: () => ({ countryCode: '', national: '', e164: '' }) },
  id: { type: String, default: 'phone' },
  label: { type: String, default: 'Phone number' },
  hint: { type: String, default: '' },
  error: { type: String, default: '' },
  errorCode: { type: String, default: '' },
  optional: { type: Boolean, default: false },
  defaultCountry: { type: String, default: '' },
  autocomplete: { type: String, default: 'tel-national' },
});
const emit = defineEmits(['update:modelValue']);

const intl = useIntlStore();
onMounted(() => intl.ensure());

const countryCode = ref(props.modelValue?.countryCode || props.defaultCountry || '');
const national = ref(props.modelValue?.national || '');
const open = ref(false);
const query = ref('');
const listEl = ref(null);

watch(
  () => props.modelValue,
  (v) => {
    const nextCode = v?.countryCode || '';
    const nextNational = v?.national || '';
    if (nextCode !== countryCode.value) countryCode.value = nextCode;
    if (nextNational !== national.value) national.value = nextNational;
  }
);

watch(
  () => props.defaultCountry,
  (c) => {
    if (c && !countryCode.value) countryCode.value = c;
  }
);

const selected = computed(() => intl.phoneCodes.find((p) => p.code === countryCode.value) || null);
const dial = computed(() => selected.value?.dialCode || '');

const filtered = computed(() => {
  const q = query.value.trim().toLowerCase();
  if (!q) return intl.phoneCodes;
  return intl.phoneCodes.filter(
    (p) => p.name.toLowerCase().includes(q) || p.code.toLowerCase() === q || p.dialCode.includes(q)
  );
});

function emitValue() {
  const nat = national.value.replace(/[^\d]/g, '');
  emit('update:modelValue', {
    countryCode: countryCode.value || '',
    national: nat,
    e164: countryCode.value && nat ? `${dial.value}${nat}` : '',
  });
}

function onNationalInput(event) {
  // Keep digits and spaces only.
  const cleaned = event.target.value.replace(/[^\d\s]/g, '').slice(0, 15);
  national.value = cleaned;
  emitValue();
}

function pick(p) {
  countryCode.value = p.code;
  open.value = false;
  query.value = '';
  emitValue();
}

function onSearchKey(event) {
  if (event.key === 'Enter') {
    event.preventDefault();
    if (filtered.value.length) pick(filtered.value[0]);
  } else if (event.key === 'Escape') {
    open.value = false;
  }
}
</script>

<template>
  <div class="field phone-field">
    <label v-if="label" :for="id">
      {{ label }} <span v-if="optional" class="combobox-optional">(optional)</span>
    </label>
    <div class="phone-row">
      <div class="phone-code-wrap">
        <button
          :id="`${id}-code-btn`"
          type="button"
          class="input phone-code-btn"
          :class="{ invalid: errorCode }"
          aria-haspopup="listbox"
          :aria-expanded="open"
          :aria-label="`Country dial code — ${selected ? selected.name : 'choose a country'}`"
          data-testid="phone-code-button"
          @click="open = !open"
        >
          <span class="phone-flag">{{ selected ? selected.code : '🌍' }}</span>
          <span class="phone-dial">{{ dial || '+…' }}</span>
          <span class="phone-caret" aria-hidden="true">▾</span>
        </button>
        <div v-if="open" class="phone-pop" role="listbox" :aria-label="'Country dial codes'">
          <input
            v-model="query"
            class="input phone-search"
            type="search"
            placeholder="Search country or code…"
            aria-label="Search country dial code"
            autofocus
            @keydown="onSearchKey"
          />
          <div ref="listEl" class="phone-list">
            <button
              v-for="p in filtered.slice(0, 120)"
              :key="p.code"
              type="button"
              class="phone-option"
              :class="{ active: p.code === countryCode }"
              role="option"
              :aria-selected="p.code === countryCode"
              @click="pick(p)"
            >
              <span class="phone-flag">{{ p.code }}</span>
              <span class="phone-opt-name">{{ p.name }}</span>
              <span class="phone-opt-dial">{{ p.dialCode }}</span>
            </button>
            <p v-if="!filtered.length" class="small muted" style="padding: 8px 10px">No country matches “{{ query }}”.</p>
          </div>
        </div>
      </div>
      <input
        :id="id"
        class="input phone-national"
        :class="{ invalid: error }"
        :value="national"
        inputmode="tel"
        :autocomplete="autocomplete"
        placeholder="712 345 678"
        @input="onNationalInput"
      />
    </div>
    <span v-if="error" class="field-error">{{ error }}</span>
    <span v-else-if="errorCode" class="field-error">{{ errorCode }}</span>
    <span v-else-if="hint" class="field-hint">{{ hint }}</span>
    <span v-else-if="countryCode && national" class="field-hint">
      International format: <strong>{{ dial }} {{ national.replace(/\s+/g, '') }}</strong>
    </span>
  </div>
</template>
