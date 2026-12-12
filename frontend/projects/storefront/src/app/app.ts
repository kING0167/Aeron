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
          <i class="pi pi-id-card"></i>
          <span>A valid government-issued ID will be inspected upon delivery.</span>
        </p>
        <div class="age-actions">
          <p-button
            label="I am 18 or older — Enter Store"
            icon="pi pi-check"
            (onClick)="confirmAge()"
            styleClass="age-confirm-btn"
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

    <!-- Announcement Strip -->
    @if (cart.settings(); as st) {
      <div class="announcement-bar">
        <span><i class="pi pi-clock"></i> {{ st.operating_hours }}</span>
        <span class="dot">·</span>
        <span>Min. Order PHP {{ st.min_order_amount }}</span>
        <span class="dot">·</span>
        <span>Free City Delivery above PHP {{ st.free_delivery_threshold }}</span>
      </div>
    }

    <!-- Sticky Glass Navigation -->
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
          <a routerLink="/track" routerLinkActive="active">Track Order</a>
          <a routerLink="/checkout" class="bag-pill" aria-label="Shopping Bag">
            <i class="pi pi-shopping-bag"></i>
            <span class="bag-label">Bag</span>
            <span class="bag-count tabular-nums">{{ cart.count() }}</span>
          </a>
        </nav>
      </div>
    </header>

    <main class="container">
      <router-outlet />
    </main>

    <footer class="footer">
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
      font-size: 0.76rem;
      letter-spacing: 0.03em;
      padding: 0.45rem 1rem;
      display: flex;
      justify-content: center;
      align-items: center;
      flex-wrap: wrap;
      gap: 0.45rem;
      i { color: #eab308; font-size: 0.75rem; margin-right: 0.2rem; }
      .dot { opacity: 0.4; }
    }

    .navbar {
      background: rgba(28, 25, 23, 0.92);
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
      padding: 0.85rem 1.25rem;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 1rem;
    }

    .brand {
      display: flex;
      align-items: center;
      gap: 0.7rem;
      text-decoration: none;
      color: #fafaf9;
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
      letter-spacing: 0.02em;
    }

    .brand-text {
      font-family: var(--font-heading);
      font-size: 1.45rem;
      font-weight: 700;
      letter-spacing: 0.01em;
    }

    .nav-links {
      display: flex;
      align-items: center;
      gap: 1.35rem;

      a {
        color: #d6d3d1;
        text-decoration: none;
        font-size: 0.88rem;
        font-weight: 500;
        transition: color 180ms ease;

        &:hover,
        &.active {
          color: #ffffff;
        }
      }
    }

    .bag-pill {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
      min-height: 40px;
      padding: 0.4rem 0.85rem;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.08);
      border: 1px solid rgba(255, 255, 255, 0.14);
      color: #fafaf9 !important;
      transition: background 180ms ease, border-color 180ms ease;

      &:hover {
        background: rgba(161, 98, 7, 0.28);
        border-color: rgba(234, 179, 8, 0.5);
      }
    }

    .bag-count {
      min-width: 22px;
      height: 22px;
      padding: 0 6px;
      border-radius: 999px;
      background: #a16207;
      color: #ffffff;
      font-size: 0.75rem;
      font-weight: 700;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }

    .container {
      max-width: 1180px;
      margin: 0 auto;
      padding: 1.75rem 1.25rem 4rem;
      min-height: 76vh;
    }

    .footer {
      border-top: 1px solid var(--color-border);
      background: #ffffff;
      padding: 2rem 1.25rem;
    }

    .footer-inner {
      max-width: 1180px;
      margin: 0 auto;
      text-align: center;
    }

    .footer-brand {
      font-family: var(--font-heading);
      font-size: 1.3rem;
      font-weight: 700;
      color: var(--color-primary);
      margin-bottom: 0.35rem;
    }

    .footer-copy {
      margin: 0;
      font-size: 0.8rem;
      color: var(--color-muted-foreground);
    }

    .age-header {
      display: flex;
      align-items: center;
      gap: 0.85rem;
    }

    .age-badge {
      width: 44px;
      height: 44px;
      border-radius: 12px;
      background: #1c1917;
      color: #eab308;
      font-weight: 700;
      font-size: 1rem;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }

    .age-title {
      font-family: var(--font-heading);
      font-size: 1.4rem;
      font-weight: 700;
      line-height: 1.1;
    }

    .age-sub {
      font-size: 0.78rem;
      color: var(--color-muted-foreground);
    }

    .age-gate-body {
      display: flex;
      flex-direction: column;
      gap: 0.9rem;
      p { margin: 0; font-size: 0.9rem; color: #292524; }
    }

    .age-note {
      display: flex;
      align-items: center;
      gap: 0.6rem;
      padding: 0.7rem 0.85rem;
      border-radius: 10px;
      background: #fafaf9;
      border: 1px solid var(--color-border);
      font-size: 0.84rem !important;
      color: var(--color-muted-foreground) !important;
      i { color: #a16207; }
    }

    .age-actions {
      display: flex;
      flex-direction: column;
      gap: 0.45rem;
      margin-top: 0.25rem;
    }

    @media (max-width: 560px) {
      .bag-label { display: none; }
      .nav-links { gap: 0.85rem; }
      .brand-text { font-size: 1.2rem; }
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
