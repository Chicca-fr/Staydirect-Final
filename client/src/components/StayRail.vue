<script setup>
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import PropertyCard from './PropertyCard.vue';

/**
 * Horizontally scrollable rail of stay cards.
 * Guests can browse the options by swiping, dragging, scrolling or using the arrows —
 * without opening any stay. A stay only opens when a card is actually clicked.
 */
const props = defineProps({
  items: { type: Array, required: true },
  label: { type: String, default: 'Stays' },
  hint: { type: String, default: '' },
});

const track = ref(null);
const canPrev = ref(false);
const canNext = ref(false);
const progress = ref(0); // 0..1 scroll position
const thumb = ref(0.3); // visible fraction of the track
const dragging = ref(false);

let dragStartX = 0;
let dragStartScroll = 0;
let pressed = false;
let moved = false;

function update() {
  const el = track.value;
  if (!el) return;
  const max = el.scrollWidth - el.clientWidth;
  canPrev.value = el.scrollLeft > 4;
  canNext.value = el.scrollLeft < max - 4;
  progress.value = max > 0 ? Math.min(1, Math.max(0, el.scrollLeft / max)) : 0;
  thumb.value = el.scrollWidth > 0 ? Math.min(1, el.clientWidth / el.scrollWidth) : 1;
}

/** Scrolls by roughly one card (or 80% of the visible width). */
function step(dir) {
  const el = track.value;
  if (!el) return;
  const card = el.querySelector('.stay-rail-card');
  const gap = 16;
  const amount = card ? card.offsetWidth + gap : el.clientWidth * 0.8;
  el.scrollBy({ left: dir * amount, behavior: 'smooth' });
}

/* ---------------- Mouse drag to scroll ----------------
 * Drag is handled with window-level listeners (no pointer capture on pointerdown),
 * so a plain click still reaches the card's link and opens the stay.
 * Touch devices scroll the rail natively via overflow-x + scroll-snap. */
function onPointerDown(e) {
  if (e.pointerType !== 'mouse' || e.button !== 0) return;
  const el = track.value;
  if (!el) return;
  pressed = true;
  moved = false;
  dragStartX = e.clientX;
  dragStartScroll = el.scrollLeft;
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);
}

function onPointerMove(e) {
  if (!pressed) return;
  const el = track.value;
  if (!el) return;
  const dx = e.clientX - dragStartX;
  if (!moved && Math.abs(dx) > 6) {
    moved = true;
    dragging.value = true;
  }
  if (!moved) return;
  el.scrollLeft = dragStartScroll - dx;
}

function onPointerUp() {
  if (!pressed) return;
  pressed = false;
  dragging.value = false;
  window.removeEventListener('pointermove', onPointerMove);
  window.removeEventListener('pointerup', onPointerUp);
  window.removeEventListener('pointercancel', onPointerUp);
  // Let the click that follows a real drag be swallowed, then reset for the next interaction.
  window.setTimeout(() => {
    moved = false;
  }, 60);
}

function onClickCapture(e) {
  // Finishing a drag over a card must not open the stay by accident.
  if (moved) {
    e.preventDefault();
    e.stopPropagation();
  }
}

function onKeydown(e) {
  if (e.key === 'ArrowRight') {
    e.preventDefault();
    step(1);
  } else if (e.key === 'ArrowLeft') {
    e.preventDefault();
    step(-1);
  }
}

onMounted(() => {
  update();
  window.addEventListener('resize', update);
});
onBeforeUnmount(() => {
  window.removeEventListener('resize', update);
  window.removeEventListener('pointermove', onPointerMove);
  window.removeEventListener('pointerup', onPointerUp);
  window.removeEventListener('pointercancel', onPointerUp);
});
watch(
  () => props.items,
  () => nextTick(update)
);
</script>

<template>
  <div class="stay-rail" role="region" :aria-label="label">
    <div class="stay-rail-head">
      <span class="rail-hint">
        {{ hint || `↔ Swipe, drag or use the arrows to scroll through ${items.length} ${items.length === 1 ? 'stay' : 'stays'} — open one only when you want to book.` }}
      </span>
      <div class="rail-btns">
        <button type="button" class="rail-btn" :disabled="!canPrev" aria-label="Scroll stays left" @click="step(-1)">‹</button>
        <button type="button" class="rail-btn" :disabled="!canNext" aria-label="Scroll stays right" @click="step(1)">›</button>
      </div>
    </div>

    <div
      ref="track"
      class="stay-rail-track"
      :class="{ dragging }"
      role="list"
      tabindex="0"
      aria-label="Scrollable stay options"
      @scroll.passive="update"
      @pointerdown="onPointerDown"
      @keydown="onKeydown"
      @click.capture="onClickCapture"
      @dragstart.prevent
    >
      <div v-for="p in items" :key="p.id" class="stay-rail-card" role="listitem">
        <PropertyCard :property="p" />
      </div>
    </div>

    <div class="rail-progress" aria-hidden="true">
      <div
        class="rail-progress-thumb"
        :style="{
          width: `${Math.max(10, thumb * 100)}%`,
          left: `${progress * (100 - Math.max(10, thumb * 100))}%`,
        }"
      ></div>
    </div>
  </div>
</template>
