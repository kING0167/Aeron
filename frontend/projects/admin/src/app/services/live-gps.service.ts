import { computed, inject, Injectable, signal } from '@angular/core';
import { MessageService } from 'primeng/api';
import { AdminApiService, Order } from 'shared';

const ACTIVE_GPS_KEY = 'aeron_live_gps_order_ids';

@Injectable({ providedIn: 'root' })
export class LiveGpsService {
  private readonly api = inject(AdminApiService);
  private readonly toast = inject(MessageService);

  readonly sharingOrders = signal<Order[]>([]);
  readonly sharingCount = computed(() => this.sharingOrders().length);
  readonly gpsPings = signal(0);
  readonly lastPingAt = signal<string | null>(null);
  readonly lastAccuracy = signal<number | null>(null);
  readonly gpsFallbackNote = signal<string | null>(null);
  readonly sendingManualPin = signal(false);

  private gpsWatchId: number | null = null;
  private lastSentAtMs = 0;
  private lastKnownCoord: { lat: number; lng: number; accuracy?: number; atMs: number } | null = null;
  private lastManualCoord: { lat: number; lng: number } | null = null;
  private restoredOnce = false;

  isSharingFor(orderId: number): boolean {
    return this.sharingOrders().some((o) => o.id === orderId);
  }

  restoreIfActive(): void {
    if (this.restoredOnce || this.sharingOrders().length > 0) return;
    this.restoredOnce = true;

    const savedIds = this.readSavedOrderIds();
    if (savedIds.length === 0) return;

    for (const id of savedIds) {
      this.api.getOrder(id).subscribe({
        next: (res) => {
          const order = res.data;
          if (order && (order.status === 'confirmed' || order.status === 'out_for_delivery')) {
            this.startGps(order, true);
          } else {
            this.removeSavedOrderId(id);
          }
        },
        error: () => {
          this.removeSavedOrderId(id);
        },
      });
    }
  }

  startGps(order: Order, silentRestore = false): void {
    this.gpsFallbackNote.set(null);

    if (!window.isSecureContext) {
      this.gpsFallbackNote.set(
        'Automatic phone GPS requires HTTPS (works on localhost or your deployed HTTPS domain). On HTTP LAN, open "Manual / Test Location Update" below to move your pin live on the customer map.',
      );
      if (silentRestore) this.removeSavedOrderId(order.id);
      return;
    }

    if (!navigator.geolocation) {
      this.gpsFallbackNote.set('Browser geolocation is unavailable on this device. Use Manual Location Update below.');
      if (silentRestore) this.removeSavedOrderId(order.id);
      return;
    }

    // Add order to active broadcast list if not already present
    if (!this.isSharingFor(order.id)) {
      this.sharingOrders.update((list) => [...list, order]);
      this.saveOrderIds();
    }

    // If we already have a fresh GPS coordinate (< 60s old), immediately push it to this newly added order!
    if (this.lastKnownCoord && Date.now() - this.lastKnownCoord.atMs < 60000) {
      this.pushLocationPing(order.id, this.lastKnownCoord.lat, this.lastKnownCoord.lng, this.lastKnownCoord.accuracy);
    }

    // Start the single shared GPS stream if not already running
    if (this.gpsWatchId === null) {
      this.ensureWatcherRunning();
    } else if (!this.lastKnownCoord) {
      // Watcher is running but still waiting on first lock — trigger a fast cached fix too
      this.requestFastFix();
    }
  }

  stopGpsForOrder(orderId: number, clearRemote = true): void {
    const existed = this.isSharingFor(orderId);
    this.sharingOrders.update((list) => list.filter((o) => o.id !== orderId));
    this.saveOrderIds();

    if (this.sharingOrders().length === 0) {
      this.teardownWatcher();
    }

    if (clearRemote && existed) {
      this.api.stopDeliveryLocation(orderId).subscribe({
        next: () => {
          this.toast.add({
            severity: 'info',
            summary: 'Live Sharing Stopped',
            detail: 'Your location pin has been removed from this customer\'s map.',
          });
        },
      });
    }
  }

  stopAll(clearRemote = true): void {
    const active = [...this.sharingOrders()];
    this.sharingOrders.set([]);
    this.saveOrderIds();
    this.teardownWatcher();

    if (clearRemote && active.length > 0) {
      for (const order of active) {
        this.api.stopDeliveryLocation(order.id).subscribe();
      }
      this.toast.add({
        severity: 'info',
        summary: 'All Live Sharing Stopped',
        detail: `Stopped broadcasting to ${active.length} order(s).`,
      });
    }
  }

  async sendLandmarkLocation(order: Order, rawLandmark: string): Promise<void> {
    const q = rawLandmark.trim();
    if (q.length < 2) return;
    this.sendingManualPin.set(true);
    try {
      const hasArea = /\b(baguio|la trinidad|benguet)\b/i.test(q);
      const query = hasArea ? q : `${q}, Baguio City`;
      const url =
        'https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=ph&viewbox=120.52,16.47,120.66,16.34&limit=1&q=' +
        encodeURIComponent(query);
      const resp = await fetch(url, { headers: { Accept: 'application/json' } });
      const data = (await resp.json()) as Array<{ lat: string; lon: string; display_name: string }>;
      if (!Array.isArray(data) || data.length === 0) {
        this.toast.add({ severity: 'warn', summary: 'Not Found', detail: `Could not locate "${q}" in Baguio City.` });
        return;
      }
      const lat = Number(data[0].lat);
      const lng = Number(data[0].lon);
      this.lastManualCoord = { lat, lng };
      if (!this.isSharingFor(order.id)) {
        this.sharingOrders.update((list) => [...list, order]);
        this.saveOrderIds();
      }
      this.pushLocationPing(order.id, lat, lng, 15);
      this.toast.add({ severity: 'success', summary: 'Location Sent', detail: `Customer map updated to ${q}.` });
    } catch {
      this.toast.add({ severity: 'error', summary: 'Lookup Failed', detail: 'Could not reach map search service.' });
    } finally {
      this.sendingManualPin.set(false);
    }
  }

  nudgeTowardCustomer(order: Order): void {
    if (!order.latitude || !order.longitude) return;
    const start = this.lastManualCoord ?? { lat: 16.4023, lng: 120.596 };
    const nextLat = start.lat + (Number(order.latitude) - start.lat) * 0.35;
    const nextLng = start.lng + (Number(order.longitude) - start.lng) * 0.35;
    this.lastManualCoord = { lat: nextLat, lng: nextLng };
    if (!this.isSharingFor(order.id)) {
      this.sharingOrders.update((list) => [...list, order]);
      this.saveOrderIds();
    }
    this.pushLocationPing(order.id, nextLat, nextLng, 10);
    this.toast.add({ severity: 'info', summary: 'Pin Moved Closer', detail: 'Customer tracking map updated.' });
  }

  private ensureWatcherRunning(): void {
    this.requestFastFix();

    this.gpsWatchId = navigator.geolocation.watchPosition(
      (pos) => {
        const now = Date.now();
        this.lastKnownCoord = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          atMs: now,
        };
        if (this.lastSentAtMs > 0 && now - this.lastSentAtMs < 2500) {
          return;
        }
        this.lastSentAtMs = now;
        this.broadcastToAll(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy);
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          this.gpsFallbackNote.set(
            'Location access was denied. Allow Location for this site in your browser bar, or use Manual Location Update below.',
          );
          this.stopAll(false);
        } else if (this.gpsPings() === 0) {
          this.gpsFallbackNote.set('Still locking onto GPS signal... You can also use Manual Location Update below.');
        }
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 },
    );
  }

  private requestFastFix(): void {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (this.sharingOrders().length === 0) return;
        const now = Date.now();
        this.lastKnownCoord = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          atMs: now,
        };
        if (this.lastSentAtMs === 0 || now - this.lastSentAtMs >= 2000) {
          this.lastSentAtMs = now;
          this.broadcastToAll(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy);
        }
      },
      () => {
        // Ignore fast-fix miss; watchPosition will deliver the lock
      },
      { enableHighAccuracy: false, maximumAge: 60000, timeout: 4000 },
    );
  }

  private broadcastToAll(lat: number, lng: number, accuracy?: number): void {
    const targets = this.sharingOrders();
    if (targets.length === 0) return;

    for (const order of targets) {
      this.pushLocationPing(order.id, lat, lng, accuracy);
    }
  }

  private pushLocationPing(orderId: number, lat: number, lng: number, accuracy?: number): void {
    this.api.sendDeliveryLocation(orderId, lat, lng, accuracy).subscribe({
      next: () => {
        this.gpsPings.update((n) => n + 1);
        this.lastPingAt.set(new Date().toISOString());
        this.lastAccuracy.set(accuracy ? Math.round(accuracy) : null);
      },
      error: (err) => {
        // If order was delivered/cancelled externally (422/404), auto-remove from broadcast list
        if (err.status === 422 || err.status === 404) {
          this.stopGpsForOrder(orderId, false);
        }
      },
    });
  }

  private teardownWatcher(): void {
    if (this.gpsWatchId !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(this.gpsWatchId);
      this.gpsWatchId = null;
    }
    this.gpsPings.set(0);
    this.lastPingAt.set(null);
    this.lastAccuracy.set(null);
    this.lastManualCoord = null;
    this.lastSentAtMs = 0;
  }

  private saveOrderIds(): void {
    try {
      const ids = this.sharingOrders().map((o) => o.id);
      if (ids.length === 0) {
        localStorage.removeItem(ACTIVE_GPS_KEY);
      } else {
        localStorage.setItem(ACTIVE_GPS_KEY, JSON.stringify(ids));
      }
    } catch {
      // ignore
    }
  }

  private readSavedOrderIds(): number[] {
    try {
      const raw = localStorage.getItem(ACTIVE_GPS_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.map(Number).filter((n) => Number.isInteger(n) && n > 0);
    } catch {
      return [];
    }
  }

  private removeSavedOrderId(orderId: number): void {
    const remaining = this.readSavedOrderIds().filter((id) => id !== orderId);
    try {
      if (remaining.length === 0) {
        localStorage.removeItem(ACTIVE_GPS_KEY);
      } else {
        localStorage.setItem(ACTIVE_GPS_KEY, JSON.stringify(remaining));
      }
    } catch {
      // ignore
    }
  }
}
