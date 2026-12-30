<script setup>
/**
 * Multi-select nationality picker.
 * Nationality is deliberately separate from country of residence: a person can hold several
 * citizenships and can also select a status such as Stateless, Refugee, Asylum seeker or
 * Prefer not to say. Selections are stored as nationality ids.
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useGeoStore } from '../stores/geo.js';

const props = defineProps({
  modelValue: { type: Array, default: () => [] },
  initialSelected: { type: Array, default: () => [] },
  id: { type: String, default: 'nationality' },
  label: { type: String, default: 'Nationality' },
  hint: { type: String, default: '' },
  error: { type: String, default: '' },
  optionalLabels: { type: Boolean, default: false },
  disabled: { type: Boolean, default: false },
  max: { type: Number, default: 8 },
});
const emit = defineEmits(['update:modelValue', 'change']);

const geo = useGeoStore();
const root = ref(null);
const input = ref(null);
const open = ref(false);
const q = ref('');
const options = ref([]);
const loading = ref(false);
const loadingMore = ref(false);
const hasMore = ref(false);
const page = ref(1);
const activeIndex = ref(-1);
const known = ref({}); // id -> nationality object (for chip labels)
const statuses = ref([]);
let timer = null;

const listboxId = computed(() => `${props.id}-listbox`);
const selectedIds = computed(() => props.modelValue.map(String));
const selected = computed(() =>
  selectedIds.value.map((id) => known.value[id] || { id: Number(id), name: `Nationality #${id}`, kind: 'national' })
);
const optionId = (i) => `${props.id}-opt-${i}`;

function remember(items) {
  const next = { ...known.value };
  for (const it of items) next[String(it.id)] = it;
  known.value = next;
}

function emitSelection(ids) {
  emit('update:modelValue', ids);
  emit('change', ids.map((id) => known.value[String(id)]).filter(Boolean));
}

async function loadStatuses() {
  if (statuses.value.length) return;
  try {
    const data = await geo.searchNationalities('', { kind: 'status' });
    statuses.value = data.items;
    remember(data.items);
  } catch {
    /* quick status chips are optional */
  }
}

async function load(qValue = q.value, pageNum = 1, append = false) {
  if (append) loadingMore.value = true;
  else loading.value = true;
  try {
    const data = await geo.searchNationalities(qValue, {}, { page: pageNum, append });
    options.value = data.items;
    hasMore.value = data.hasMore;
    page.value = data.page;
    remember(data.items);
    activeIndex.value = -1;
  } finally {
    loading.value = false;
    loadingMore.value = false;
  }
}

function onOpen() {
  loadStatuses();
  load('', 1, false);
}

function onInput(event) {
  q.value = event.target.value;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => load(q.value, 1, false), 220);
}

function toggle(item) {
  if (!item) return;
  const id = String(item.id);
  remember([item]);
  if (selectedIds.value.includes(id)) {
    emitSelection(selectedIds.value.filter((x) => x !== id));
    return;
  }
  if (selectedIds.value.length >= props.max) return;
  emitSelection([...selectedIds.value, id]);
}

function remove(id) {
  emitSelection(selectedIds.value.filter((x) => x !== String(id)));
}

function onKeydown(event) {
  if (event.key === 'ArrowDown') {
    event.preventDefault();
    if (!open.value) {
      openList();
      return;
    }
    const n = options.value.length;
    if (n) activeIndex.value = activeIndex.value < 0 ? 0 : (activeIndex.value + 1) % n;
  } else if (event.key === 'ArrowUp') {
    event.preventDefault();
    const n = options.value.length;
    if (open.value && n) activeIndex.value = activeIndex.value <= 0 ? n - 1 : activeIndex.value - 1;
  } else if (event.key === 'Enter') {
    if (open.value) {
      event.preventDefault();
      const item = options.value[activeIndex.value];
      if (item) toggle(item);
    }
  } else if (event.key === 'Escape') {
    if (open.value) {
      event.preventDefault();
      closeList();
    }
  } else if (event.key === 'Tab') {
    closeList();
  } else if (event.key === 'Backspace' && !q.value && selectedIds.value.length) {
    remove(selectedIds.value[selectedIds.value.length - 1]);
  }
}

function openList() {
  if (props.disabled) return;
  open.value = true;
  q.value = '';
  input.value?.focus();
  onOpen();
}

function closeList() {
  open.value = false;
  q.value = '';
  activeIndex.value = -1;
}

function onDocPointer(event) {
  if (open.value && root.value && !root.value.contains(event.target)) closeList();
}

onMounted(() => {
  document.addEventListener('pointerdown', onDocPointer);
  if (props.initialSelected?.length) remember(props.initialSelected);
  loadStatuses();
});
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocPointer);
  if (timer) clearTimeout(timer);
});

watch(
  () => props.initialSelected,
  (items) => {
    if (items?.length) remember(items);
  }
);
watch(
  () => props.modelValue,
  (ids) => {
    if (!ids?.length) return;
    const missing = ids.filter((id) => !known.value[String(id)]);
    if (missing.length) {
      // Names for preselected ids come from the first page of nationalities if not supplied.
      geo
        .searchNationalities('', {}, {})
        .then((data) => remember(data.items))
        .catch(() => {});
    }
  },
  { immediate: true }
);
</script>

<template>
  <div ref="root" class="field nationality-field">
    <label :for="`${id}-input`">
      {{ label }}
      <span v-if="optionalLabels" class="combobox-optional"> (optional)</span>
    </label>

    <div class="nationality-box" :class="{ invalid: Boolean(error), disabled }">
      <div v-if="selected.length" class="nationality-chips">
        <span v-for="n in selected" :key="n.id" class="chip nationality-chip" :class="{ status: n.kind === 'status' }">
          {{ n.name }}
          <button
            type="button"
            class="chip-remove"
            :aria-label="`Remove ${n.name}`"
            :disabled="disabled"
            @click="remove(n.id)"
          >×</button>
        </span>
      </div>

      <div class="nationality-input-row">
        <input
          :id="`${id}-input`"
          ref="input"
          class="input combobox-input"
          :class="{ invalid: Boolean(error) }"
          type="text"
          role="combobox"
          autocomplete="off"
          spellcheck="false"
          :value="q"
          :placeholder="selected.length ? 'Add another nationality or status…' : 'Search nationalities…'"
          :disabled="disabled || selected.length >= max"
          :aria-expanded="open ? 'true' : 'false'"
          :aria-controls="listboxId"
          :aria-activedescendant="open && activeIndex >= 0 ? optionId(activeIndex) : undefined"
          aria-autocomplete="list"
          :aria-invalid="error ? 'true' : undefined"
          @focus="openList"
          @input="onInput"
          @keydown="onKeydown"
          @click="openList"
        />
        <span v-if="selected.length >= max" class="small muted">Up to {{ max }} selected</span>
      </div>

      <div v-if="open" class="combobox-pop nationality-pop">
        <ul :id="listboxId" class="combobox-list" role="listbox" aria-multiselectable="true" :aria-label="label">
          <li
            v-for="(o, i) in options"
            :id="optionId(i)"
            :key="o.id"
            role="option"
            class="combobox-option"
            :class="{ active: i === activeIndex, selected: selectedIds.includes(String(o.id)) }"
            :aria-selected="selectedIds.includes(String(o.id)) ? 'true' : 'false'"
            @pointerdown.prevent="toggle(o)"
            @mouseenter="activeIndex = i"
          >
            <span class="combobox-option-label">{{ o.name }}</span>
            <span class="combobox-option-sub">{{ o.kind === 'status' ? 'Status' : o.countryName || o.code }}</span>
            <svg
              v-if="selectedIds.includes(String(o.id))"
              class="combobox-check"
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2.8"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            ><path d="M4 12.5 9.5 18 20 6.5" /></svg>
          </li>
          <li v-if="loading && !options.length" class="combobox-empty" role="presentation">Searching…</li>
          <li v-else-if="!loading && !options.length" class="combobox-empty" role="presentation">
            No nationality matches that search. You can pick a status below.
          </li>
        </ul>
        <div v-if="hasMore" class="combobox-more">
          <button
            type="button"
            class="btn btn-ghost btn-sm btn-block"
            :disabled="loadingMore"
            @pointerdown.prevent
            @click="load(q, page + 1, true)"
          >{{ loadingMore ? 'Loading…' : 'Load more results' }}</button>
        </div>
      </div>
    </div>

    <div v-if="statuses.length" class="nationality-statuses">
      <span class="small muted">Or select a status:</span>
      <button
        v-for="s in statuses"
        :key="s.id"
        type="button"
        class="chip chip-btn"
        :class="{ active: selectedIds.includes(String(s.id)) }"
        :aria-pressed="selectedIds.includes(String(s.id))"
        :disabled="disabled || (!selectedIds.includes(String(s.id)) && selected.length >= max)"
        @click="toggle(s)"
      >{{ s.name }}</button>
    </div>

    <span v-if="error" class="field-error">{{ error }}</span>
    <span v-else-if="hint" class="field-hint">{{ hint }}</span>
  </div>
</template>
