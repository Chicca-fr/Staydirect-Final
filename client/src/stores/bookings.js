import { defineStore } from 'pinia';
import { api } from '../api.js';

export const useBookingsStore = defineStore('bookings', {
  state: () => ({
    items: [],
    loading: false,
    error: null,
  }),
  actions: {
    async fetchMine() {
      this.loading = true;
      this.error = null;
      try {
        const data = await api('/bookings/me');
        this.items = data.items;
      } catch (err) {
        this.error = err.message;
      } finally {
        this.loading = false;
      }
    },
    /**
     * Creates a paid booking. Returns { booking, payment, emails, coinsEarned, newAwards };
     * throws ApiError so the caller can show field errors (including payment fields).
     */
    async create(payload) {
      return api('/bookings', { method: 'POST', body: payload });
    },
    _replace(booking) {
      const index = this.items.findIndex((b) => b.id === booking.id);
      if (index !== -1) this.items[index] = booking;
      return booking;
    },
    async cancel(id) {
      const data = await api(`/bookings/${id}/cancel`, { method: 'POST' });
      return this._replace(data.booking);
    },
    /** Guest side of the two-sided check-in handshake. */
    async checkIn(id) {
      const data = await api(`/bookings/${id}/check-in`, { method: 'POST' });
      return this._replace(data.booking);
    },
    /** Guest side of the two-sided check-out handshake. */
    async checkOut(id) {
      const data = await api(`/bookings/${id}/check-out`, { method: 'POST' });
      return this._replace(data.booking);
    },
    /** Feedback for a completed stay (1-5 stars + comment). */
    async review(id, payload) {
      const data = await api(`/bookings/${id}/review`, { method: 'POST', body: payload });
      this._replace(data.booking);
      return data;
    },
  },
});
