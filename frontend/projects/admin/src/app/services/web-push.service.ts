import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AdminApiService, PushDeviceInfo } from 'shared';

@Injectable({ providedIn: 'root' })
export class WebPushClientService {
  private readonly api = inject(AdminApiService);

  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly testing = signal(false);

  readonly serverConfigured = signal(false);
  readonly vapidPublicKey = signal<string | null>(null);
  readonly totalDevices = signal(0);
  readonly myDevices = signal<PushDeviceInfo[]>([]);
  readonly isSubscribedHere = signal(false);
  readonly permission = signal<NotificationPermission | 'unsupported'>('default');

  readonly isIos = this.detectIos();
  readonly isStandalone = this.detectStandalone();
  readonly isSupported = this.detectSupport();

  get needsHomeScreenInstall(): boolean {
    return this.isIos && !this.isStandalone;
  }

  async refreshStatus(): Promise<void> {
    this.loading.set(true);
    try {
      this.clearAppBadge();

      if (typeof Notification !== 'undefined') {
        this.permission.set(Notification.permission);
      } else {
        this.permission.set('unsupported');
      }

      const status = await firstValueFrom(this.api.getPushStatus());
      this.serverConfigured.set(status.configured);
      this.vapidPublicKey.set(status.vapid_public_key);
      this.totalDevices.set(status.total_devices);
      this.myDevices.set(status.devices);

      if (this.isSupported && !this.needsHomeScreenInstall) {
        const reg = await this.ensureServiceWorker();
        const existing = await reg.pushManager.getSubscription();
        if (existing) {
          const matchesServer = status.devices.some((d) => d.endpoint === existing.endpoint);
          this.isSubscribedHere.set(matchesServer);
          // Re-sync existing browser subscription cleanly if server lost it (e.g. fresh DB)
          if (!matchesServer && Notification.permission === 'granted') {
            await this.syncSubscriptionToBackend(existing);
            const refreshed = await firstValueFrom(this.api.getPushStatus());
            this.totalDevices.set(refreshed.total_devices);
            this.myDevices.set(refreshed.devices);
            this.isSubscribedHere.set(true);
          }
        } else {
          this.isSubscribedHere.set(false);
        }
      } else {
        this.isSubscribedHere.set(false);
      }
    } finally {
      this.loading.set(false);
    }
  }

  async enable(): Promise<string> {
    if (this.needsHomeScreenInstall) {
      throw new Error('On iPhone, open AERON Admin from your Home Screen icon first (Safari → Share → Add to Home Screen).');
    }
    if (!this.isSupported) {
      throw new Error('Push notifications are not supported in this browser.');
    }

    this.busy.set(true);
    try {
      // Request notification permission IMMEDIATELY inside user tap gesture (strictly required by iOS Safari)
      const perm = await Notification.requestPermission();
      this.permission.set(perm);
      if (perm !== 'granted') {
        throw new Error(
          perm === 'denied'
            ? 'Notifications are blocked for this app. Re-enable them in iPhone Settings → Notifications → AERON Admin.'
            : 'Notification permission was dismissed.',
        );
      }

      let publicKey = this.vapidPublicKey();
      if (!publicKey) {
        const status = await firstValueFrom(this.api.getPushStatus());
        publicKey = status.vapid_public_key;
        this.vapidPublicKey.set(publicKey);
        this.serverConfigured.set(status.configured);
      }
      if (!publicKey) {
        throw new Error('Server push keys are not ready yet. Please try again in a moment.');
      }

      const reg = await this.ensureServiceWorker();
      const appServerKey = this.urlBase64ToUint8Array(publicKey);

      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        try {
          sub = await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: appServerKey as BufferSource,
          });
        } catch (err: any) {
          // If stale subscription existed with a different VAPID key, reset and re-subscribe
          const existing = await reg.pushManager.getSubscription();
          if (existing) {
            await existing.unsubscribe();
          }
          sub = await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: appServerKey as BufferSource,
          });
        }
      }

      await this.syncSubscriptionToBackend(sub);
      await this.refreshStatus();
      return 'Push notifications enabled on this device! Tap "Send Test Notification" to verify.';
    } finally {
      this.busy.set(false);
    }
  }

  async disable(): Promise<string> {
    this.busy.set(true);
    try {
      let endpoint: string | undefined;
      if (this.isSupported) {
        const reg = await navigator.serviceWorker.getRegistration('/');
        const existing = await reg?.pushManager.getSubscription();
        if (existing) {
          endpoint = existing.endpoint;
          await existing.unsubscribe();
        }
      }

      await firstValueFrom(this.api.unsubscribePush(endpoint));
      await this.refreshStatus();
      return 'Push notifications turned off on this device.';
    } finally {
      this.busy.set(false);
    }
  }

  async sendTest(): Promise<string> {
    this.testing.set(true);
    try {
      const res = await firstValueFrom(this.api.sendTestPush());
      return res.message;
    } finally {
      this.testing.set(false);
    }
  }

  private async ensureServiceWorker(): Promise<ServiceWorkerRegistration> {
    const existing = await navigator.serviceWorker.getRegistration('/');
    if (existing && existing.active?.scriptURL.includes('push-sw.js')) {
      return existing;
    }
    const reg = await navigator.serviceWorker.register('/push-sw.js', { scope: '/' });
    await navigator.serviceWorker.ready;
    return reg;
  }

  private async syncSubscriptionToBackend(sub: PushSubscription): Promise<void> {
    const json = sub.toJSON();
    const p256dh = json.keys?.['p256dh'];
    const auth = json.keys?.['auth'];
    if (!sub.endpoint || !p256dh || !auth) {
      throw new Error('Browser returned an incomplete push subscription.');
    }

    const supportedEncodings = (PushManager as unknown as { supportedContentEncodings?: string[] }).supportedContentEncodings;
    const encoding = supportedEncodings?.includes('aes128gcm') ? 'aes128gcm' : 'aes128gcm';

    await firstValueFrom(
      this.api.subscribePush({
        endpoint: sub.endpoint,
        keys: { p256dh, auth },
        content_encoding: encoding,
        device_label: this.buildDeviceLabel(),
      }),
    );
  }

  private buildDeviceLabel(): string {
    const ua = navigator.userAgent || '';
    if (/iPhone/i.test(ua)) return this.isStandalone ? 'iPhone Home Screen App' : 'iPhone Safari';
    if (/iPad/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) {
      return this.isStandalone ? 'iPad Home Screen App' : 'iPad Safari';
    }
    if (/Android/i.test(ua)) return this.isStandalone ? 'Android App' : 'Android Browser';
    if (/Mac/i.test(ua)) return 'Mac Browser';
    if (/Windows/i.test(ua)) return 'Windows Browser';
    return 'Admin Device';
  }

  private clearAppBadge(): void {
    try {
      const nav = navigator as Navigator & { clearAppBadge?: () => Promise<void> };
      if (typeof nav.clearAppBadge === 'function') {
        void nav.clearAppBadge();
      }
    } catch {
      // ignore
    }
  }

  private detectIos(): boolean {
    if (typeof navigator === 'undefined') return false;
    return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }

  private detectStandalone(): boolean {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
  }

  private detectSupport(): boolean {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
    return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  }

  private urlBase64ToUint8Array(base64String: string): Uint8Array {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = atob(base64);
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; i++) {
      outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
  }
}
