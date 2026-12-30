<script setup>
import { computed, reactive } from 'vue';
import { money } from '../format.js';

/* Host earnings calculator — makes the flat 3% tangible. */
const calc = reactive({ rate: 680, nights: 10 });
const gross = computed(() => Math.max(0, Number(calc.rate || 0) * Number(calc.nights || 0)));
const fee = computed(() => gross.value * 0.03);
const net = computed(() => gross.value - fee.value);
const otaExtra = computed(() => gross.value * 0.17); // what a 20% OTA would take instead of 3%

const HOST_STEPS = [
  {
    title: 'Create your listing',
    text: 'Register as an Abode host (list an Abode, Villa or Casa) or an Inn partner (list an Inn), add your place and suggest a grade. Listing is free.',
  },
  {
    title: 'Get reviewed and graded',
    text: 'Our team checks the listing, assigns the official grade and publishes it. You can edit details and block dates at any time.',
  },
  {
    title: 'Get booked, keep 97%',
    text: 'Guests pay by card, M-Pesa, MTN MoMo or PayPal in their local currency, with no guest fees. On every booking we record a 3% fee and you keep 97%. You confirm check-in and check-out from your dashboard, so both sides see the same timestamps. Cancel a stay and the fee is voided.',
  },
];
</script>

<template>
  <div>
    <section class="hero">
      <div class="container hero-grid">
        <div>
          <span class="eyebrow">For hosts · Flat 3% per booking</span>
          <h1 class="hero-title">Host with StayDirect.<br /><em>Keep 97%</em> of every booking.</h1>
          <p class="hero-sub">
            Abode hosts list Abodes, Villas and Casas; Inn partners list Inns. Listing is free, you keep 97% of every
            booking, and guests book direct with no hidden charges.
          </p>

          <div class="actions-row" style="margin-top: 22px">
            <RouterLink :to="{ name: 'auth', query: { mode: 'register', role: 'abode' } }" class="btn btn-primary btn-lg">List your abode</RouterLink>
            <RouterLink :to="{ name: 'auth', query: { mode: 'register', role: 'inn' } }" class="btn btn-outline btn-lg">List your inn</RouterLink>
          </div>

          <div class="hero-trust">
            <span>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12.5 9.5 18 20 6.5" /></svg>
              Flat 3% commission on every booking
            </span>
            <span>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12.5 9.5 18 20 6.5" /></svg>
              No listing fees
            </span>
            <span>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12.5 9.5 18 20 6.5" /></svg>
              Official grade assigned by our team
            </span>
            <span>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12.5 9.5 18 20 6.5" /></svg>
              Two-sided check-in &amp; check-out
            </span>
            <span>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12.5 9.5 18 20 6.5" /></svg>
              Guests see prices in their local currency
            </span>
          </div>
        </div>

        <!-- Sample payout receipt -->
        <div class="receipt-wrap">
          <div class="receipt">
            <span class="receipt-stamp">FLAT 3% FEE</span>
            <div class="receipt-head">
              <span class="receipt-title">Booking payout</span>
              <span class="badge badge-abode">3 nights · Abode</span>
            </div>
            <div class="receipt-row">
              <span>Guest pays (3 × ¥680 + ¥120 cleaning)</span>
              <strong>¥2,160</strong>
            </div>
            <div class="receipt-row fee">
              <span>StayDirect platform fee (3%)</span>
              <strong>− ¥64.80</strong>
            </div>
            <div class="receipt-row total">
              <span>Host receives</span>
              <strong>¥2,095.20</strong>
            </div>
            <p class="small muted" style="margin-top: 10px">
              No listing fee. No guest service fee. Every booking shows the same transparent breakdown.
            </p>
          </div>
        </div>
      </div>
    </section>

    <!-- Value strip -->
    <section class="container" style="padding-bottom: 8px">
      <div class="stats-strip">
        <div class="stat-card">
          <div class="stat-label">Platform commission</div>
          <div class="stat-value accent">3%</div>
          <div class="stat-sub">Flat fee on each booking — abodes, villas, casas and inns pay the same.</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">To list your place</div>
          <div class="stat-value">¥0</div>
          <div class="stat-sub">No sign-up fee, no monthly fee, no per-listing charge.</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Paid out to hosts</div>
          <div class="stat-value teal">97%</div>
          <div class="stat-sub">Every booking shows the fee and the payout side by side.</div>
        </div>
      </div>
    </section>

    <!-- How hosting works -->
    <section class="section">
      <div class="container">
        <div class="section-head">
          <div>
            <h2 class="section-title">How hosting works</h2>
            <p class="section-sub">Three steps, one flat fee, no surprises for either side.</p>
          </div>
        </div>
        <div class="steps-grid">
          <div v-for="(s, i) in HOST_STEPS" :key="s.title" class="step-card">
            <div class="step-num">{{ i + 1 }}</div>
            <h3>{{ s.title }}</h3>
            <p>{{ s.text }}</p>
          </div>
        </div>
      </div>
    </section>

    <!-- Earnings calculator -->
    <section class="container" style="padding-bottom: 64px">
      <div class="calc">
        <div>
          <span class="eyebrow" style="color: #ffb08f">For abode hosts &amp; inn partners</span>
          <h2 style="margin-top: 10px">See what 3% leaves in your pocket.</h2>
          <p class="lead">
            Most booking sites take 15–25% per reservation. StayDirect takes a flat 3% — the same rate for a casa,
            a villa or an inn. Move the numbers to see your monthly payout.
          </p>
          <div class="actions-row" style="margin-top: 20px">
            <RouterLink :to="{ name: 'auth', query: { mode: 'register', role: 'abode' } }" class="btn btn-primary">List your abode</RouterLink>
            <RouterLink :to="{ name: 'auth', query: { mode: 'register', role: 'inn' } }" class="btn" style="background: rgba(255,255,255,.12); color: #fff">List your inn</RouterLink>
          </div>
        </div>

        <div class="calc-panel">
          <div class="form-grid">
            <div class="field">
              <label for="calc-rate">Average nightly rate (¥)</label>
              <input id="calc-rate" v-model.number="calc.rate" class="input" type="number" min="0" step="10" />
            </div>
            <div class="field">
              <label for="calc-nights">Booked nights / month</label>
              <input id="calc-nights" v-model.number="calc.nights" class="input" type="number" min="0" step="1" />
            </div>
          </div>
          <div class="calc-out">
            <div class="calc-line"><span>Monthly booking value</span><strong>{{ money(gross) }}</strong></div>
            <div class="calc-line fee"><span>StayDirect fee (3%)</span><strong>− {{ money(fee) }}</strong></div>
            <div class="calc-line big"><span>You keep (97%)</span><strong>{{ money(net) }}</strong></div>
            <div class="calc-line" style="font-size: 12.5px; color: #9fb0c0">
              <span>A 20% commission site would take {{ money(gross * 0.2) }} — you keep {{ money(otaExtra) }} more every month.</span>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="container" style="padding-bottom: 48px">
      <div class="alert alert-info" style="justify-content: space-between; align-items: center; flex-wrap: wrap">
        <span>Looking to book a stay instead of hosting?</span>
        <RouterLink to="/explore" class="btn btn-outline btn-sm">Explore stays →</RouterLink>
      </div>
    </section>
  </div>
</template>
