<script setup>
import { computed } from 'vue';
import { gradeName } from '../constants.js';

/**
 * Shows a listing's official StayDirect grade (1-5). The grade is assigned by the
 * platform's grading team only — hosts can merely suggest one.
 */
const props = defineProps({
  grade: { type: Number, default: null },
  suggested: { type: Number, default: null },
  size: { type: String, default: 'md' }, // 'sm' | 'md'
  showPending: { type: Boolean, default: true },
});

const name = computed(() => gradeName(props.grade));
</script>

<template>
  <span
    v-if="grade"
    class="grade-badge"
    :class="[`grade-badge-${size}`, `grade-level-${grade}`]"
    :title="`Official StayDirect grade: ${grade} of 5 (${name})`"
  >
    <span class="grade-stars" aria-hidden="true">
      <span v-for="n in 5" :key="n" :class="{ on: n <= grade }">★</span>
    </span>
    <span class="grade-text">Grade {{ grade }} · {{ name }}</span>
  </span>
  <span v-else-if="showPending" class="grade-badge grade-badge-pending" :class="`grade-badge-${size}`">
    <span class="grade-text">Not yet graded</span>
    <span v-if="suggested" class="grade-suggest">host suggested {{ suggested }}/5</span>
  </span>
</template>
