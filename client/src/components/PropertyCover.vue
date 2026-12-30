<script setup>
import { computed, ref, watch } from 'vue';
import { typeInfo } from '../constants.js';

/**
 * Cover image for a stay.
 *  - Uses the listing's own photos (property.photos, first photo = cover).
 *  - When a host has not added photos yet, falls back to a built-in photo for the stay type.
 *  - If the image fails to load, falls back to the decorative local SVG art so a card never breaks.
 */
const props = defineProps({
  property: { type: Object, required: true },
  showCity: { type: Boolean, default: true },
  showBadge: { type: Boolean, default: true },
  showCount: { type: Boolean, default: false },
  index: { type: Number, default: 0 },
});

const FALLBACK_PHOTOS = {
  abode: '/stays/fallback-abode.jpg',
  villa: '/stays/fallback-villa.jpg',
  casa: '/stays/fallback-casa.jpg',
  inn: '/stays/fallback-inn.jpg',
};

const PALETTES = {
  abode: [
    ['#f7c59f', '#d96c3d'],
    ['#f3c4b4', '#b4566f'],
    ['#d7e6b8', '#5f8f4e'],
  ],
  villa: [
    ['#8fd3c8', '#1f7a72'],
    ['#9fc6e8', '#2b5f8f'],
    ['#bfe0b0', '#3f7d4e'],
  ],
  casa: [
    ['#f2b880', '#b85c38'],
    ['#e9b7c4', '#9c4463'],
    ['#f4d28c', '#b47a1e'],
  ],
  inn: [
    ['#33526e', '#16283a'],
    ['#4b3a68', '#241a3a'],
    ['#2c5a55', '#122e2b'],
    ['#6b4230', '#2f1a11'],
  ],
};

const type = computed(() => typeInfo(props.property.type));
const photos = computed(() =>
  Array.isArray(props.property.photos) ? props.property.photos.filter((p) => typeof p === 'string' && p) : []
);
const photoSrc = computed(() => {
  if (photos.value.length) {
    const i = Math.min(Math.max(props.index, 0), photos.value.length - 1);
    return photos.value[i];
  }
  return FALLBACK_PHOTOS[props.property.type] || FALLBACK_PHOTOS.abode;
});

const imgError = ref(false);
watch(photoSrc, () => {
  imgError.value = false;
});
const showPhoto = computed(() => Boolean(photoSrc.value) && !imgError.value);

const palette = computed(() => {
  const list = PALETTES[props.property.type] || PALETTES.abode;
  return list[Number(props.property.id || 0) % list.length];
});
const gradientId = computed(() => `cover-grad-${props.property.id || 'x'}`);
</script>

<template>
  <div class="cover">
    <img
      v-if="showPhoto"
      class="cover-img"
      :src="photoSrc"
      :alt="`${property.name} — ${property.city}`"
      loading="lazy"
      draggable="false"
      @error="imgError = true"
    />

    <!-- Fallback: decorative local art (only if the photo is missing or fails to load) -->
    <svg v-else class="cover-art" viewBox="0 0 400 250" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient :id="gradientId" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" :stop-color="palette[0]" />
          <stop offset="1" :stop-color="palette[1]" />
        </linearGradient>
      </defs>
      <rect width="400" height="250" :fill="`url(#${gradientId})`" />
      <circle cx="316" cy="58" r="52" fill="#ffffff" opacity="0.13" />
      <circle cx="316" cy="58" r="28" fill="#ffffff" opacity="0.17" />
      <path d="M0 200 Q 90 158 180 190 T 400 176 V250 H0 Z" fill="#000000" opacity="0.10" />
      <path d="M0 222 Q 120 186 230 214 T 400 206 V250 H0 Z" fill="#000000" opacity="0.14" />

      <!-- Abode: family house line art -->
      <g v-if="property.type === 'abode'" transform="translate(244 112)" fill="none" stroke="#ffffff" stroke-width="4" stroke-linejoin="round" stroke-linecap="round" opacity="0.9">
        <path d="M0 46 L44 8 L88 46 V100 H0 Z" />
        <path d="M32 100 V66 H56 V100" />
        <path d="M70 24 V4 H82 V32" />
      </g>

      <!-- Villa: modern flat-roof villa with palm tree -->
      <g v-else-if="property.type === 'villa'" transform="translate(206 108)" fill="none" stroke="#ffffff" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round" opacity="0.9">
        <path d="M0 52 H118 V104 H0 Z" />
        <path d="M0 52 L16 32 H102 L118 52" />
        <rect x="14" y="64" width="30" height="24" rx="2" />
        <rect x="52" y="64" width="22" height="40" rx="2" />
        <rect x="84" y="64" width="22" height="24" rx="2" />
        <path d="M136 104 V62" />
        <path d="M136 62 C124 48 112 48 104 54 M136 62 C148 48 160 48 168 54 M136 62 C130 46 120 40 110 40 M136 62 C142 46 152 40 162 40" />
        <path d="M-8 104 H176" />
      </g>

      <!-- Casa: courtyard facade with arched doorway -->
      <g v-else-if="property.type === 'casa'" transform="translate(238 106)" fill="none" stroke="#ffffff" stroke-width="3.8" stroke-linejoin="round" stroke-linecap="round" opacity="0.9">
        <path d="M0 94 V24 H104 V94" />
        <path d="M18 24 V12 H86 V24" />
        <path d="M26 94 V52 a18 18 0 0 1 36 0 V94" />
        <path d="M74 94 V72 a8 8 0 0 1 16 0 V94" />
        <path d="M-12 94 H116" />
        <path d="M44 36 v10 M39 41 h10" />
      </g>

      <!-- Inn: hotel building line art -->
      <g v-else transform="translate(236 96)" fill="none" stroke="#ffffff" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round" opacity="0.88">
        <rect x="0" y="26" width="46" height="90" rx="3" />
        <rect x="54" y="6" width="44" height="110" rx="3" />
        <rect x="106" y="44" width="38" height="72" rx="3" />
        <path d="M12 44h10M24 44h10M12 62h10M24 62h10M12 80h10M24 80h10M66 26h8M82 26h8M66 46h8M82 46h8M66 66h8M82 66h8M118 62h14M118 80h14" />
      </g>
    </svg>

    <span v-if="showBadge" class="badge cover-badge" :class="type.badge">{{ type.label }}</span>
    <span v-if="showCity" class="cover-city">{{ property.city }}</span>
    <span v-if="showCount && photos.length > 1" class="cover-count">{{ photos.length }} photos</span>
  </div>
</template>
