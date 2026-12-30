<script setup>
/**
 * Accessible, searchable combobox used by every geographical picker.
 *
 * - The parent owns the data (options / loading / hasMore) and listens to `search` and `more`;
 *   this component owns the interaction: typing, debouncing, keyboard navigation and ARIA.
 * - Follows the WAI-ARIA combobox + listbox pattern (role=combobox, aria-expanded,
 *   aria-controls, aria-activedescendant, role=option, aria-selected).
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';

const props = defineProps({
  modelValue: { type: [String, Number, null], default: null },
  options: { type: Array, default: () => [] },
  label: { type: String, default: '' },
  placeholder: { type: String, default: 'Search…' },
  id: { type: String, required: true },
  error: { type: String, default: '' },
  hint: { type: String, default: '' },
  disabled: { type: Boolean, default: false },
  loading: { type: Boolean, default: false },
  hasMore: { type: Boolean, default: false },
  loadingMore: { type: Boolean, default: false },
  emptyText: { type: String, default: 'No matches found.' },
  selectedLabel: { type: String, default: '' },
  clearable: { type: Boolean, default: true },
  required: { type: Boolean, default: false },
  optional: { type: Boolean, default: false },
  debounce: { type: Number, default: 220 },
});
const emit = defineEmits(['update:modelValue', 'search', 'more', 'select', 'open']);

const root = ref(null);
const input = ref(null);
const open = ref(false);
const query = ref('');
const activeIndex = ref(-1);
let timer = null;
let lastEmitted = '';

const listboxId = computed(() => `${props.id}-listbox`);
const selectedOption = computed(
  () => props.options.find((o) => String(o.value) === String(props.modelValue)) || null
);
const selectedText = computed(() => selectedOption.value?.label || props.selectedLabel || '');
const displayValue = computed(() => (open.value ? query.value : selectedText.value));
const optionId = (index) => `${props.id}-opt-${index}`;

function emitSearch(value) {
  const q = value.trim();
  if (q === lastEmitted) return;
  lastEmitted = q;
  emit('search', q);
}

function openList() {
  if (props.disabled || open.value) return;
  open.value = true;
  query.value = '';
  activeIndex.value = -1;
  lastEmitted = '__open__';
  emit('open');
  emitSearch('');
}

function closeList() {
  open.value = false;
  query.value = '';
  activeIndex.value = -1;
  if (timer) clearTimeout(timer);
}

function onFocus() {
  if (!open.value) openList();
}

function onInput(event) {
  const value = event.target.value;
  query.value = value;
  if (timer) clearTimeout(timer);
  if (!value.trim()) {
    emitSearch('');
    return;
  }
  timer = setTimeout(() => emitSearch(value), props.debounce);
}

function select(option) {
  emit('update:modelValue', option.value);
  emit('select', option);
  closeList();
  input.value?.blur();
}

function clear() {
  emit('update:modelValue', null);
  emit('select', null);
  query.value = '';
  lastEmitted = '';
  open.value = true;
  emit('search', '');
  activeIndex.value = -1;
  input.value?.focus();
}

function move(delta) {
  if (!open.value) {
    openList();
    return;
  }
  const n = props.options.length;
  if (!n) return;
  if (activeIndex.value < 0) activeIndex.value = delta > 0 ? 0 : n - 1;
  else activeIndex.value = (activeIndex.value + delta + n) % n;
  nextTick(() => {
    const el = root.value?.querySelector(`#${CSS.escape(optionId(activeIndex.value))}`);
    el?.scrollIntoView({ block: 'nearest' });
  });
}

function onKeydown(event) {
  if (event.key === 'ArrowDown') {
    event.preventDefault();
    move(1);
  } else if (event.key === 'ArrowUp') {
    event.preventDefault();
    move(-1);
  } else if (event.key === 'Enter') {
    if (open.value) {
      event.preventDefault();
      const option = props.options[activeIndex.value] || (props.options.length === 1 ? props.options[0] : null);
      if (option) select(option);
    }
  } else if (event.key === 'Escape') {
    if (open.value) {
      event.preventDefault();
      closeList();
    }
  } else if (event.key === 'Tab') {
    closeList();
  }
}

function onDocPointer(event) {
  if (open.value && root.value && !root.value.contains(event.target)) closeList();
}

onMounted(() => document.addEventListener('pointerdown', onDocPointer));
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocPointer);
  if (timer) clearTimeout(timer);
});

// If the parent changes the selection from outside (e.g. "Clear filters"), reset the search.
watch(
  () => props.modelValue,
  () => {
    if (!open.value) query.value = '';
  }
);
watch(
  () => props.disabled,
  (value) => {
    if (value) closeList();
  }
);
// When the option list changes while open, restart keyboard navigation from the top.
watch(
  () => props.options,
  () => {
    activeIndex.value = -1;
  }
);
</script>

<template>
  <div ref="root" class="field combobox-field">
    <label v-if="label" :for="id">{{ label }}<span v-if="optional" class="combobox-optional"> (optional)</span></label>
    <div class="combobox" :class="{ open, invalid: Boolean(error), disabled }">
      <input
        :id="id"
        ref="input"
        class="input combobox-input"
        :class="{ invalid: Boolean(error) }"
        type="text"
        role="combobox"
        autocomplete="off"
        autocapitalize="off"
        spellcheck="false"
        :value="displayValue"
        :placeholder="selectedText && !open ? selectedText : placeholder"
        :disabled="disabled"
        :required="required"
        :aria-expanded="open ? 'true' : 'false'"
        :aria-controls="listboxId"
        :aria-activedescendant="open && activeIndex >= 0 ? optionId(activeIndex) : undefined"
        aria-autocomplete="list"
        :aria-invalid="error ? 'true' : undefined"
        @focus="onFocus"
        @input="onInput"
        @keydown="onKeydown"
        @click="openList"
      />
      <button
        v-if="clearable && modelValue !== null && modelValue !== '' && !disabled"
        type="button"
        class="combobox-clear"
        :aria-label="`Clear ${label || 'selection'}`"
        tabindex="-1"
        @click="clear"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
      </button>
      <span class="combobox-caret" aria-hidden="true">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6" /></svg>
      </span>

      <div v-if="open" class="combobox-pop">
        <ul :id="listboxId" class="combobox-list" role="listbox" :aria-label="label || placeholder">
          <li
            v-for="(o, i) in options"
            :id="optionId(i)"
            :key="`${o.value}-${i}`"
            role="option"
            class="combobox-option"
            :class="{ active: i === activeIndex, selected: String(o.value) === String(modelValue) }"
            :aria-selected="String(o.value) === String(modelValue) ? 'true' : 'false'"
            @pointerdown.prevent="select(o)"
            @mouseenter="activeIndex = i"
          >
            <span class="combobox-option-label">{{ o.label }}</span>
            <span v-if="o.sublabel" class="combobox-option-sub">{{ o.sublabel }}</span>
            <svg
              v-if="String(o.value) === String(modelValue)"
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
          <li v-else-if="!loading && !options.length" class="combobox-empty" role="presentation">{{ emptyText }}</li>
        </ul>
        <div v-if="hasMore" class="combobox-more">
          <button type="button" class="btn btn-ghost btn-sm btn-block" :disabled="loadingMore" @pointerdown.prevent @click="emit('more')">
            {{ loadingMore ? 'Loading…' : 'Load more results' }}
          </button>
        </div>
        <div v-if="loading && options.length" class="combobox-status" role="status">Updating results…</div>
      </div>
    </div>
    <span v-if="error" class="field-error">{{ error }}</span>
    <span v-else-if="hint" class="field-hint">{{ hint }}</span>
  </div>
</template>
