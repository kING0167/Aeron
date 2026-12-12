import { Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { ToastModule } from 'primeng/toast';
import { StorefrontApiService } from 'shared';
import { CartService } from './services/cart.service';

const AGE_KEY = 'vape_age_verified_18';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, ButtonModule, DialogModule, ToastModule],
  template: `
    <p-toast position="top-right" />

    <!-- RA 11900 18+ Age Verification Gate -->
    <p-dialog
      [visible]="!ageVerified()"
      [modal]="true"
      [closable]="false"
      [draggable]="false"
      [style]="{ width: '460px', maxWidth: '94vw' }"
      styleClass="age-gate-dialog"
    >
      <ng-template #header>
        <div class="age-header">
          <span class="age-badge">18+</span>
          <div>
            <div class="age-title">Age Verification</div>
            <div class="age-sub">Republic Act No. 11900 Compliance</div>
          </div>
        </div>
      </ng-template>
      <div class="age-gate-body">
        <p>
          This store offers vaporized nicotine and non-nicotine products restricted strictly to
          <strong>adults 18 years of age and older</strong> in the Philippines.
        </p>
        <p class="age-note">
          <i class="pi pi-id-card" aria-hidden="true"></i>
          <span>A valid government-issued ID will be inspected upon delivery.</span>
        </p>
        <div class="age-actions">
          <p-button
            label="I am 18 or older — Enter Store"
            icon="pi pi-check"
            (onClick)="confirmAge()"
            fluid
          />
          <p-button
            label="Leave Site"
            severity="secondary"
            [text]="true"
            (onClick)="exitSite()"
            fluid
          />
        </div>
      </div>
    </p-dialog>

    <!-- Fixed-height Announcement Strip (reserved from paint #1 -> zero CLS) -->
    <div class="announcement-bar" role="status">
      @if (cart.settings(); as st) {
        <span class="ann-item"><i class="pi pi-clock" aria-hidden="true"></i> {{ st.operating_hours }}</span>
        <span class="ann-sep" aria-hidden="true">|</span>
        <span class="ann-item tabular-nums">Min. Order PHP {{ st.min_order_amount }}</span>
        <span class="ann-sep hide-sm" aria-hidden="true">|</span>
        <span class="ann-item hide-sm tabular-nums">Free City Delivery above PHP {{ st.free_delivery_threshold }}</span>
      } @else {
        <span class="ann-placeholder" aria-hidden="true"></span>
      }
    </div>

    <!-- Sticky Glass Navigation (safe-area aware, never wraps) -->
    <header class="navbar">
      <div class="nav-inner">
        <a routerLink="/" class="brand">
          <span class="brand-mark">VH</span>
          <span class="brand-text">{{ cart.settings()?.store_name || 'Vape Hub PH' }}</span>
        </a>

        <nav class="nav-links" aria-label="Main navigation">
          <a routerLink="/" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }">
            Catalog
          </a>
          <a routerLink="/track" routerLinkActive="active">
            <span class="track-full">Track Order</span>
            <span class="track-short">Track</span>
          </a>
          <a routerLink="/checkout" class="bag-pill" aria-label="Shopping Bag">
            <i class="pi pi-shopping-bag" aria-hidden="true"></i>
            <span class="bag-label">Bag</span>
            <span class="bag-count tabular-nums">{{ cart.count() }}</span>
          </a>
        </nav>
      </div>
    </header>

    <main class="container">
      <router-outlet />
    </main>

    <footer class="footer" [class.has-floating-bag]="cart.count() > 0">
      <div class="footer-inner">
        <div class="footer-brand">{{ cart.settings()?.store_name || 'Vape Hub PH' }}</div>
        <p class="footer-copy">
          Adults 18+ Only · Valid government ID verified upon delivery · Operated in compliance with
          RA 11900 &amp; Data Privacy Act (RA 10173).
        </p>
      </div>
    </footer>
  `,
  styles: `
    .announcement-bar {
      background: #0c0a09;
      color: #d6d3d1;
      font-size: 0.74rem;
      letter-spacing: 0.02em;
      min-height: 34px;
      padding: calc(0.4rem + env(safe-area-inset-top, 0px)) 1rem 0.4rem;
      display: flex;
      justify-content: center;
      align-items: center;
      gap: 0.65rem;
      white-space: nowrap;
      overflow: hidden;
      i { color: #eab308; font-size: 0.72rem; margin-right: 0.2rem; }
    }

    .ann-item {
      display: inline-flex;
      align-items: center;
      white-space: nowrap;
    }

    .ann-sep {
      opacity: 0.28;
    }

    .ann-placeholder {
      display: inline-block;
      width: 240px;
      height: 12px;
      border-radius: 4px;
      background: rgba(255, 255, 255, 0.08);
    }

    .navbar {
      background: rgba(28, 25, 23, 0.94);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      border-bottom: 1px solid rgba(255, 255, 255, 0.08);
      position: sticky;
      top: 0;
      z-index: 50;
    }

    .nav-inner {
      max-width: 1180px;
      margin: 0 auto;
      padding: 0.7rem 1.25rem;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 0.75rem;
    }

    .brand {
      display: flex;
      align-items: center;
      gap: 0.6rem;
      text-decoration: none;
      color: #fafaf9;
      white-space: nowrap;
      flex-shrink: 0;
    }

    .brand-mark {
      width: 34px;
      height: 34px;
      border-radius: 9px;
      background: linear-gradient(135deg, #a16207 0%, #ca8a04 100%);
      color: #ffffff;
      font-family: var(--font-heading);
      font-weight: 700;
      font-size: 1.05rem;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }

    .brand-text {
      font-family: var(--font-heading);
      font-size: 1.4rem;
      font-weight: 700;
      line-height: 1;
      white-space: nowrap;
    }

    .nav-links {
      display: flex;
      align-items: center;
      gap: 1.2rem;
      flex-shrink: 0;

      a {
        color: #d6d3d1;
        text-decoration: none;
        font-size: 0.86rem;
        font-weight: 500;
        white-space: nowrap;
        transition: color 160ms ease;

        &.active {
          color: #ffffff;
          font-weight: 600;
        }
      }
    }

    @media (hover: hover) and (pointer: fine) {
      .nav-links a:hover {
        color: #ffffff;
      }
      .bag-pill:hover {
        background: rgba(161, 98, 7, 0.28);
        border-color: rgba(234, 179, 8, 0.5);
      }
    }

    .track-short { display: none; }

    .bag-pill {
      display: inline-flex;
      align-items: center;
      gap: 0.45rem;
      min-height: 40px;
      padding: 0.35rem 0.75rem;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.08);
      border: 1px solid rgba(255, 255, 255, 0.14);
      color: #fafaf9 !important;
      transition: background-color 160ms ease, border-color 160ms ease, transform 120ms var(--ease-out);

      &:active {
        transform: scale(0.96);
      }
    }

    .bag-count {
      min-width: 22px;
      height: 22px;
      padding: 0 6px;
      border-radius: 999px;
      background: #a16207;
      color: #ffffff;
      font-size: 0.74rem;
      font-weight: 700;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }

    .container {
      max-width: 1180px;
      margin: 0 auto;
      padding: 1.5rem 1.25rem 3.5rem;
      min-height: 74dvh;
    }

    .footer {
      border-top: 1px solid var(--color-border);
      background: #ffffff;
      padding: 1.75rem 1.25rem calc(1.75rem + env(safe-area-inset-bottom, 0px));

      &.has-floating-bag {
        padding-bottom: calc(6rem + env(safe-area-inset-bottom, 0px));
      }
    }

    .footer-inner {
      max-width: 1180px;
      margin: 0 auto;
      text-align: center;
    }

    .footer-brand {
      font-family: var(--font-heading);
      font-size: 1.25rem;
      font-weight: 700;
      color: var(--color-primary);
      margin-bottom: 0.3rem;
    }

    .footer-copy {
      margin: 0;
      font-size: 0.8rem;
      color: var(--color-muted-foreground);
    }

    .age-header { display: flex; align-items: center; gap: 0.85rem; }
    .age-badge {
      width: 44px; height: 44px; border-radius: 12px; background: #1c1917; color: #eab308;
      font-weight: 700; font-size: 1rem; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0;
    }
    .age-title { font-family: var(--font-heading); font-size: 1.4rem; font-weight: 700; line-height: 1.1; }
    .age-sub { font-size: 0.78rem; color: var(--color-muted-foreground); }
    .age-gate-body { display: flex; flex-direction: column; gap: 0.9rem; p { margin: 0; font-size: 0.9rem; color: #292524; } }
    .age-note {
      display: flex; align-items: center; gap: 0.6rem; padding: 0.7rem 0.85rem; border-radius: 10px;
      background: #fafaf9; border: 1px solid var(--color-border); font-size: 0.84rem !important;
      color: var(--color-muted-foreground) !important; i { color: #a16207; }
    }
    .age-actions { display: flex; flex-direction: column; gap: 0.45rem; margin-top: 0.25rem; }

    @media (max-width: 600px) {
      .hide-sm { display: none; }
      .nav-inner { padding: 0.65rem 1rem; }
      .brand-text { font-size: 1.2rem; }
      .nav-links { gap: 0.8rem; }
      .bag-label { display: none; }
      .track-full { display: none; }
      .track-short { display: inline; }
      .container { padding: 1rem 1rem 3rem; }
    }
  `,
})
export class App implements OnInit {
  private readonly api = inject(StorefrontApiService);
  readonly cart = inject(CartService);

  readonly ageVerified = signal<boolean>(this.readAgeFlag());

  ngOnInit(): void {
    this.api.getPublicSettings().subscribe({
      next: (res) => this.cart.settings.set(res.settings),
    });
  }

  confirmAge(): void {
    this.ageVerified.set(true);
    try {
      sessionStorage.setItem(AGE_KEY, '1');
    } catch {
      // ignore
    }
  }

  exitSite(): void {
    window.location.href = 'https://www.google.com';
  }

  private readAgeFlag(): boolean {
    try {
      return sessionStorage.getItem(AGE_KEY) === '1';
    } catch {
      return false;
    }
  }
}
