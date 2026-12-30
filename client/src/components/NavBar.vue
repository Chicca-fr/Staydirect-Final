<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useAuthStore } from '../stores/auth.js';
import { useRewardsStore } from '../stores/rewards.js';
import { useIntlStore } from '../stores/intl.js';
import BrandLogo from './BrandLogo.vue';
import LanguageSwitcher from './LanguageSwitcher.vue';
import CurrencySwitcher from './CurrencySwitcher.vue';
import { coins as fmtCoins } from '../format.js';
import { t } from '../i18n/index.js';
const auth = useAuthStore();
const rewards = useRewardsStore();
const intl = useIntlStore();
const route = useRoute();
const router = useRouter();
const menuOpen = ref(false);
const accountOpen = ref(false);
const accountFlash = ref('');
const accountWrap = ref(null);
const accountBtn = ref(null);

onMounted(() => {
  intl.ensure();
  document.addEventListener('click', onDocClick);
  document.addEventListener('keydown', onDocKey);
});
onBeforeUnmount(() => {
  document.removeEventListener('click', onDocClick);
  document.removeEventListener('keydown', onDocKey);
});

function onDocClick(event) {
  if (accountOpen.value && accountWrap.value && !accountWrap.value.contains(event.target)) {
    accountOpen.value = false;
  }
}

function onDocKey(event) {
  if (event.key === 'Escape') {
    if (accountOpen.value) {
      accountOpen.value = false;
      accountBtn.value?.focus?.();
    }
    menuOpen.value = false;
  }
}

// Apply the language / display currency saved on the profile once the session is known.
watch(
  () => auth.user,
  (user) => {
    if (user) intl.applyUserPreferences(user);
    else accountOpen.value = false;
  },
  { immediate: true }
);

// Close the mobile menu and the account drop-down after every navigation.
watch(() => route.fullPath, () => {
  menuOpen.value = false;
  accountOpen.value = false;
});

// Keep the coin balance in the header fresh whenever a traveler signs in.
// Rewards (coins, coupons, awards) are a guest feature — hosts and admins don't see the chip.
const isGuest = computed(() => auth.isLoggedIn && auth.user?.role === 'guest');
watch(
  isGuest,
  (guest) => {
    if (guest) rewards.fetch();
    else rewards.reset();
  },
  { immediate: true }
);

const coinBalance = computed(() => (rewards.summary ? rewards.coins : auth.user?.coins ?? 0));

// Rewards redemption lives in the account drop-down for travelers only.
const tierList = computed(() => (rewards.summary?.redeemTiers || []).filter((tier) => tier && tier.id));
const canAfford = (tier) => Number(coinBalance.value || 0) >= Number(tier.coins || 0);
async function redeemTier(tier) {
  if (!tier || !tier.id || !canAfford(tier)) return;
  try {
    await rewards.redeem(tier.id);
    accountFlash.value = `Redeemed: ${tier.title || tier.label || 'reward'}`;
    setTimeout(() => { accountFlash.value = ''; }, 2500);
  } catch (err) {
    accountFlash.value = err?.message || 'Could not redeem that reward.';
  }
}

const accountLinks = computed(() => {
  const links = [];
  if (auth.isAdmin) links.push({ to: '/admin', label: t('nav.admin'), icon: '🛠' });
  if (auth.isPartner) links.push({ to: '/partner', label: t('nav.partner'), icon: '🏠' });
  if (auth.isLoggedIn && !auth.isAdmin) links.push({ to: '/trips', label: t('nav.trips'), icon: '🧳' });
  if (isGuest.value) links.push({ to: '/rewards', label: t('nav.rewards'), icon: '🎁' });
  links.push({ to: '/profile', label: t('nav.profile'), icon: '👤' });
  return links;
});

async function logout() {
  accountOpen.value = false;
  menuOpen.value = false;
  await auth.logout();
  rewards.reset();
  router.push({ name: 'home' });
}
</script>

<template>
  <header class="nav">
    <a class="skip-link" href="#main">Skip to main content</a>
    <div class="container nav-inner">
      <BrandLogo />

      <nav id="main-nav-links" class="nav-links" :class="{ open: menuOpen }" aria-label="Main navigation">
        <RouterLink to="/explore" class="nav-link">{{ t('nav.explore') }}</RouterLink>
        <RouterLink v-if="auth.isPartner" to="/partner" class="nav-link">{{ t('nav.partner') }}</RouterLink>
        <RouterLink v-else to="/hosts" class="nav-link">{{ t('nav.hosts') }}</RouterLink>
        <RouterLink v-if="auth.isAdmin" to="/admin" class="nav-link sd-compact-only">{{ t('nav.admin') }}</RouterLink>
        <RouterLink v-if="auth.isLoggedIn && !auth.isAdmin" to="/trips" class="nav-link">{{ t('nav.trips') }}</RouterLink>
        <RouterLink v-if="isGuest" to="/rewards" class="nav-link sd-compact-only">{{ t('nav.rewards') }}</RouterLink>
        <RouterLink v-if="auth.isLoggedIn" to="/profile" class="nav-link sd-compact-only">{{ t('nav.profile') }}</RouterLink>
        <div class="nav-intl-mobile">
          <LanguageSwitcher />
          <CurrencySwitcher />
        </div>
      </nav>

      <div class="nav-spacer" />

      <div class="nav-intl">
        <LanguageSwitcher />
        <CurrencySwitcher />
      </div>

      <div class="nav-account">
        <template v-if="auth.isLoggedIn">
          <RouterLink
            v-if="isGuest"
            to="/rewards"
            class="coin-chip"
            :title="`${fmtCoins(coinBalance)} coins — redeem them for coupons`"
          >
            <span class="coin-dot" aria-hidden="true">●</span>{{ fmtCoins(coinBalance) }}
          </RouterLink>

          <div ref="accountWrap" class="account-wrap">
            <button
              ref="accountBtn"
              type="button"
              class="account-btn"
              data-testid="account-menu-button"
              aria-haspopup="menu"
              :aria-expanded="accountOpen ? 'true' : 'false'"
              aria-controls="account-menu"
              :aria-label="`${auth.user.name} — account menu`"
              @click="menuOpen = false; accountOpen = !accountOpen"
            >
              <span class="avatar" aria-hidden="true" :title="auth.user.name">{{ auth.initials }}</span>
              <span class="nav-user-text">
                <span class="nav-user-name">{{ auth.user.name }}</span>
                <span class="nav-user-role">{{ auth.roleLabel }}</span>
              </span>
              <svg class="account-caret" :class="{ open: accountOpen }" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M6 9l6 6 6-6" />
              </svg>
            </button>

            <div
              v-show="accountOpen"
              id="account-menu"
              class="account-menu"
              role="menu"
              data-testid="account-menu"
              :aria-label="`${auth.user.name} — account menu`"
            >
              <div class="account-menu-head">
                <div class="account-menu-name">{{ auth.user.name }}</div>
                <div class="account-menu-email">{{ auth.user.email }}</div>
                <div class="account-menu-role">{{ auth.roleLabel }}</div>
              </div>
              <RouterLink
                v-for="link in accountLinks"
                :key="link.to"
                :to="link.to"
                class="account-menu-item"
                role="menuitem"
                @click="accountOpen = false"
              >
                <span aria-hidden="true">{{ link.icon }}</span>{{ link.label }}
              </RouterLink>
              <div v-if="isGuest && tierList.length" class="account-redeem" role="group" aria-label="Redeem rewards">
                <div class="account-redeem-title">Redeem rewards</div>
                <button
                  v-for="tier in tierList"
                  :key="tier.id"
                  type="button"
                  class="account-redeem-item"
                  :disabled="!canAfford(tier)"
                  :title="canAfford(tier) ? (tier.title || tier.label) : `${tier.coins} coins needed`"
                  @click="redeemTier(tier)"
                >
                  <span>{{ tier.title || tier.label }}</span>
                  <span class="account-redeem-cost">{{ tier.coins }} ★</span>
                </button>
                <div v-if="accountFlash" class="small muted" role="status">{{ accountFlash }}</div>
              </div>
              <button type="button" class="account-menu-item account-menu-signout" role="menuitem" @click="logout">
                <span aria-hidden="true">↩</span>{{ t('nav.signout') }}
              </button>
            </div>
          </div>
        </template>
        <template v-else>
          <RouterLink :to="{ name: 'auth', query: { mode: 'signin' } }" class="btn btn-ghost btn-sm">{{ t('nav.signin') }}</RouterLink>
          <RouterLink :to="{ name: 'auth', query: { mode: 'register' } }" class="btn btn-primary btn-sm">{{ t('nav.signup') }}</RouterLink>
        </template>
      </div>

      <button
        class="nav-toggle"
        type="button"
        :aria-label="menuOpen ? 'Close menu' : 'Open menu'"
        :aria-expanded="menuOpen ? 'true' : 'false'"
        aria-controls="main-nav-links"
        data-testid="nav-toggle"
        @click="accountOpen = false; menuOpen = !menuOpen"
      >
        <svg v-if="!menuOpen" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
          <path d="M4 7h16M4 12h16M4 17h16" />
        </svg>
        <svg v-else width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>
    </div>
  </header>
</template>
