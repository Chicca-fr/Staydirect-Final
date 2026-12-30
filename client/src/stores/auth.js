import { defineStore } from 'pinia';
import { api, getToken, setToken } from '../api.js';

export const useAuthStore = defineStore('auth', {
  state: () => ({
    user: null,
    token: getToken(),
    ready: false,
  }),
  getters: {
    isLoggedIn: (s) => Boolean(s.user),
    isPartner: (s) => s.user?.role === 'partner',
    isAdmin: (s) => s.user?.role === 'admin',
    roleLabel: (s) => {
      if (!s.user) return '';
      if (s.user.role === 'partner') return s.user.partnerType === 'inn' ? 'Inn partner' : 'Abode host';
      return s.user.role === 'admin' ? 'Administrator' : 'Traveler';
    },
    initials: (s) => {
      if (!s.user?.name) return '?';
      return s.user.name
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0].toUpperCase())
        .join('');
    },
  },
  actions: {
    /** Restores the session from the saved token on first page load. */
    async init() {
      if (this.ready) return;
      if (!this.token) {
        this.ready = true;
        return;
      }
      try {
        const { user } = await api('/auth/me');
        this.user = user;
      } catch {
        this.clearSession();
      } finally {
        this.ready = true;
      }
    },
    async login(email, password) {
      const { token, user } = await api('/auth/login', { method: 'POST', body: { email, password } });
      this.token = token;
      setToken(token);
      this.user = user;
      return user;
    },
    async register(payload) {
      const { token, user } = await api('/auth/register', { method: 'POST', body: payload });
      this.token = token;
      setToken(token);
      this.user = user;
      return user;
    },
    /**
     * Signs out. The server increments the account's token version first, so the token is
     * revoked server-side and can no longer be replayed even if it was copied. If the API is
     * unreachable the local session is still cleared.
     */
    async logout() {
      const hadToken = Boolean(this.token);
      try {
        if (hadToken) await api('/auth/logout', { method: 'POST' });
      } catch {
        /* offline or token already invalid — clear locally anyway */
      }
      this.clearSession();
    },
    /** Clears local auth state only (used when the server already rejected the token). */
    clearSession() {
      this.token = null;
      this.user = null;
      setToken(null);
    },
  },
});
