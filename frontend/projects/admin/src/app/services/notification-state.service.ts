import { inject, Injectable, signal } from '@angular/core';
import { MessageService } from 'primeng/api';
import { AdminApiService, AdminNotification } from 'shared';

const SOUND_KEY = 'aeron_admin_notif_sound';
const BASE_TITLE = 'Aeron — Admin & POS';

@Injectable({ providedIn: 'root' })
export class NotificationStateService {
  private readonly api = inject(AdminApiService);
  private readonly toast = inject(MessageService);

  readonly notifications = signal<AdminNotification[]>([]);
  readonly unreadCount = signal(0);
  readonly ordersAttentionCount = signal(0);
  readonly lowStockCount = signal(0);
  readonly soundEnabled = signal<boolean>(this.readSoundPref());
  readonly newOrderTick = signal(0);

  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private initialized = false;
  private maxSeenId = 0;
  private visibilityListener: (() => void) | null = null;

  start(): void {
    if (this.pollTimer !== null) return;
    this.refresh(true);
    this.pollTimer = setInterval(() => this.refresh(false), 15000);

    if (typeof document !== 'undefined') {
      this.visibilityListener = () => {
        if (document.visibilityState === 'visible') {
          this.refresh(false);
        }
      };
      document.addEventListener('visibilitychange', this.visibilityListener);
    }
  }

  stop(): void {
    if (this.pollTimer !== null) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    if (this.visibilityListener && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.visibilityListener);
      this.visibilityListener = null;
    }
    this.initialized = false;
    this.maxSeenId = 0;
    this.updateDocumentTitle(0);
  }

  refresh(isInitial = false): void {
    this.api.getNotifications(25).subscribe({
      next: (feed) => {
        const items = feed.data ?? [];
        const newestId = items.reduce((max, item) => (item.id > max ? item.id : max), 0);

        if (this.initialized && !isInitial && newestId > this.maxSeenId) {
          const fresh = items.filter((item) => item.id > this.maxSeenId && !item.read_at);
          if (fresh.length > 0) {
            this.handleIncoming(fresh);
          }
        }

        if (newestId > this.maxSeenId) {
          this.maxSeenId = newestId;
        }
        this.initialized = true;

        this.notifications.set(items);
        this.unreadCount.set(feed.unread_count ?? 0);
        this.ordersAttentionCount.set(feed.badges?.orders_attention ?? 0);
        this.lowStockCount.set(feed.badges?.low_stock ?? 0);

        const titleBadge = Math.max(feed.unread_count ?? 0, feed.badges?.orders_attention ?? 0);
        this.updateDocumentTitle(titleBadge);
      },
      error: () => {
        // Silently ignore transient network hiccups during background polling
      },
    });
  }

  markRead(item: AdminNotification): void {
    if (item.read_at) return;
    const nowIso = new Date().toISOString();
    this.notifications.update((list) => list.map((n) => (n.id === item.id ? { ...n, read_at: nowIso } : n)));
    this.unreadCount.update((c) => Math.max(0, c - 1));
    this.updateDocumentTitle(Math.max(this.unreadCount(), this.ordersAttentionCount()));

    this.api.markNotificationRead(item.id).subscribe({
      error: () => this.refresh(false),
    });
  }

  markAllRead(): void {
    const nowIso = new Date().toISOString();
    this.notifications.update((list) => list.map((n) => (n.read_at ? n : { ...n, read_at: nowIso })));
    this.unreadCount.set(0);
    this.updateDocumentTitle(this.ordersAttentionCount());

    this.api.markAllNotificationsRead().subscribe({
      error: () => this.refresh(false),
    });
  }

  dismiss(id: number): void {
    const target = this.notifications().find((n) => n.id === id);
    this.notifications.update((list) => list.filter((n) => n.id !== id));
    if (target && !target.read_at) {
      this.unreadCount.update((c) => Math.max(0, c - 1));
      this.updateDocumentTitle(Math.max(this.unreadCount(), this.ordersAttentionCount()));
    }

    this.api.deleteNotification(id).subscribe({
      error: () => this.refresh(false),
    });
  }

  clearRead(): void {
    this.notifications.update((list) => list.filter((n) => !n.read_at));
    this.api.clearReadNotifications().subscribe({
      error: () => this.refresh(false),
    });
  }

  toggleSound(): void {
    const next = !this.soundEnabled();
    this.soundEnabled.set(next);
    try {
      localStorage.setItem(SOUND_KEY, next ? '1' : '0');
    } catch {
      // ignore
    }
    if (next) {
      this.playChime();
    }
  }

  private handleIncoming(fresh: AdminNotification[]): void {
    const orderEvents = fresh.filter(
      (item) => item.type === 'new_order' || item.type === 'payment_proof' || item.type === 'order_cancelled',
    );

    if (orderEvents.length === 0) {
      return;
    }

    for (const item of orderEvents.slice(0, 2)) {
      this.toast.add({
        severity: item.severity === 'danger' ? 'error' : item.severity === 'warn' ? 'warn' : 'info',
        summary: item.title,
        detail: item.body,
        life: 6000,
      });
    }

    this.newOrderTick.update((n) => n + 1);

    if (this.soundEnabled()) {
      this.playChime();
    }
  }

  private playChime(): void {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;

      const playTone = (freq: number, start: number, duration: number, gainPeak: number) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(gainPeak, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + duration + 0.02);
      };

      // Pleasant subtle two-note store chime (C6 -> E6)
      playTone(1046.5, now, 0.16, 0.08);
      playTone(1318.5, now + 0.13, 0.24, 0.08);

      setTimeout(() => {
        void ctx.close();
      }, 600);
    } catch {
      // Browser autoplay policy may block audio until first user click
    }
  }

  private updateDocumentTitle(count: number): void {
    if (typeof document === 'undefined') return;
    document.title = count > 0 ? `(${count}) ${BASE_TITLE}` : BASE_TITLE;
  }

  private readSoundPref(): boolean {
    try {
      const stored = localStorage.getItem(SOUND_KEY);
      return stored === null ? true : stored === '1';
    } catch {
      return true;
    }
  }
}
