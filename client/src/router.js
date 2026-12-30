import { createRouter, createWebHistory } from 'vue-router';
import { useAuthStore } from './stores/auth.js';

const routes = [
  { path: '/', name: 'home', component: () => import('./views/HomeView.vue') },
  { path: '/hosts', name: 'hosts', component: () => import('./views/HostsView.vue') },
  { path: '/explore', name: 'explore', component: () => import('./views/ExploreView.vue') },
  { path: '/properties/:id', name: 'property', component: () => import('./views/PropertyView.vue') },
  { path: '/auth', name: 'auth', component: () => import('./views/AuthView.vue'), meta: { guestOnly: true } },
  { path: '/trips', name: 'trips', component: () => import('./views/TripsView.vue'), meta: { requiresAuth: true } },
  { path: '/profile', name: 'profile', component: () => import('./views/ProfileView.vue'), meta: { requiresAuth: true } },
  { path: '/rewards', name: 'rewards', component: () => import('./views/RewardsView.vue'), meta: { requiresAuth: true } },
  { path: '/partner', name: 'partner', component: () => import('./views/PartnerView.vue'), meta: { requiresAuth: true, role: 'partner' } },
  { path: '/admin', name: 'admin', component: () => import('./views/AdminView.vue'), meta: { requiresAuth: true, role: 'admin' } },
  { path: '/:pathMatch(.*)*', redirect: '/' },
];

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior(to, from, savedPosition) {
    if (savedPosition) return savedPosition;
    if (to.hash) return { el: to.hash, behavior: 'smooth' };
    return { top: 0 };
  },
});

/** Landing page for a signed-in user, based on role. */
export function homeForRole(user) {
  if (user?.role === 'admin') return { name: 'admin' };
  if (user?.role === 'partner') return { name: 'partner' };
  return { name: 'explore' };
}

router.beforeEach(async (to) => {
  const auth = useAuthStore();
  await auth.init();

  if (to.meta.requiresAuth && !auth.isLoggedIn) {
    return { name: 'auth', query: { redirect: to.fullPath } };
  }
  if (to.meta.role && auth.user?.role !== to.meta.role) {
    return auth.isLoggedIn ? homeForRole(auth.user) : { name: 'auth' };
  }
  if (to.meta.guestOnly && auth.isLoggedIn) {
    return homeForRole(auth.user);
  }
  return true;
});

export default router;
