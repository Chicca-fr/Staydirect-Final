import { defineStore } from 'pinia';
import { api } from '../api.js';

export const useEmailsStore = defineStore('emails', {
  state: () => ({
    items: [],
    unread: 0,
    loading: false,
    error: null,
  }),
  actions: {
    async fetch() {
      this.loading = true;
      this.error = null;
      try {
        const data = await api('/emails');
        this.items = data.items;
        this.unread = data.unread;
      } catch (err) {
        this.error = err.message;
      } finally {
        this.loading = false;
      }
    },
    async markRead(id) {
      const data = await api(`/emails/${id}/read`, { method: 'POST' });
      const index = this.items.findIndex((e) => e.id === id);
      if (index !== -1) this.items[index] = data.email;
      this.unread = this.items.filter((e) => !e.readAt).length;
      return data.email;
    },
    reset() {
      this.items = [];
      this.unread = 0;
      this.error = null;
    },
  },
});
