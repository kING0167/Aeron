import { Component, OnInit } from '@angular/core';
import { RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  template: `<router-outlet />`,
})
export class App implements OnInit {
  ngOnInit(): void {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') return;

    // Keep push Service Worker registered and clear Home Screen badge when opened
    if ('serviceWorker' in navigator) {
      void navigator.serviceWorker.register('/push-sw.js', { scope: '/' }).catch(() => {
        // ignore if unsupported or insecure context
      });
    }

    const clearBadge = (): void => {
      const nav = navigator as Navigator & { clearAppBadge?: () => Promise<void> };
      if (typeof nav.clearAppBadge === 'function') {
        void nav.clearAppBadge().catch(() => {});
      }
    };

    clearBadge();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        clearBadge();
      }
    });
  }
}
