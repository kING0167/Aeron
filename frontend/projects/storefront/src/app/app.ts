import { Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { ToastModule } from 'primeng/toast';
import { StorefrontApiService } from 'shared';
import { CartService } from './services/cart.service';

const AGE_KEY = 'aeron_age_verified_18';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, ButtonModule, DialogModule, ToastModule],
  template: `
    <p-toast position="top-right" [style]="{ top: '76px' }" />

    <!-- RA 11900 18+ Age Verification Gate (Dark Obsidian) -->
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
          <span class="age-badge mono">18+</span>
          <div>
            <div class="age-title">AERON Age Verification</div>
            <div class="age-sub">Republic Act No. 11900 Compliance</div>
          </div>
        </div>
      </ng-template>
      <div class="age-gate-body">
        <p>
          <strong>AERON</strong> offers vaporized nicotine and non-nicotine hardware restricted strictly to
          <strong>adults 18 years of age and older</strong> in the Philippines.
        </p>
        <p class="age-note">
          <i class="pi pi-id-card" aria-hidden="true"></i>
          <span>A valid government-issued ID is inspected upon delivery.</span>
        </p>
        <div class="age-actions">
          <p-button
            label="I am 18 or older — Enter AERON"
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

    <!-- Fixed-height Telemetry Strip (zero CLS) -->
    <div class="announcement-bar" role="status">
      @if (cart.settings(); as st) {
        <span class="ann-item"><i class="pi pi-clock" aria-hidden="true"></i> {{ st.operating_hours }}</span>
        <span class="ann-sep" aria-hidden="true">·</span>
        <span class="ann-item mono">Min. Order ₱{{ st.min_order_amount }}</span>
        <span class="ann-sep hide-sm" aria-hidden="true">·</span>
        <span class="ann-item hide-sm mono">Free Baguio Delivery above ₱{{ st.free_delivery_threshold }}</span>
      } @else {
        <span class="ann-placeholder" aria-hidden="true"></span>
      }
    </div>

    <!-- Frosted Obsidian Navigation -->
    <header class="navbar">
      <div class="nav-inner">
        <a routerLink="/" class="brand" aria-label="AERON Home">
          <span class="brand-mark" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
              <path d="M12 2.5L21 20.5H16.8L12 10.6L7.2 20.5H3L12 2.5Z" fill="currentColor" />
              <path d="M9.4 16.5H14.6L15.7 19H8.3L9.4 16.5Z" fill="#D4AF37" />
            </svg>
          </span>
          <span class="brand-text">{{ brandName() }}</span>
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
            <span class="bag-count mono">{{ cart.count() }}</span>
          </a>
        </nav>
      </div>
    </header>

    <main class="container">
      <router-outlet />
    </main>

    <footer class="footer" [class.has-floating-bag]="cart.count() > 0">
      <div class="footer-inner">
        <div class="footer-brand">{{ brandName() }}</div>
        <p class="footer-copy">
          Adults 18+ Only · Valid government ID verified upon delivery · Operated in compliance with
          RA 11900 &amp; Data Privacy Act (RA 10173).
        </p>
      </div>
    </footer>
  `,
  styles: `
    .announcement-bar {
      background: #050507;
      color: var(--color-muted-foreground);
      font-size: 0.72rem;
      letter-spacing: 0.03em;
      min-height: 34px;
      padding: calc(0.4rem + env(safe-area-inset-top, 0px)) 1rem 0.4rem;
      display: flex;
      justify-content: center;
      align-items: center;
      gap: 0.65rem;
      white-space: nowrap;
      overflow: hidden;
      border-bottom: 1px solid rgba(255, 255, 255, 0.05);
      i { color: var(--color-accent); font-size: 0.7rem; margin-right: 0.25rem; }
    }

    .ann-item { display: inline-flex; align-items: center; white-space: nowrap; }
    .ann-sep { opacity: 0.35; }
    .ann-placeholder {
      display: inline-block; width: 240px; height: 11px; border-radius: 4px; background: rgba(255, 255, 255, 0.06);
    }

    .navbar {
      background: rgba(8, 8, 10, 0.82);
      backdrop-filter: blur(18px);
      -webkit-backdrop-filter: blur(18px);
      border-bottom: 1px solid var(--color-border);
      position: sticky;
      top: 0;
      z-index: 50;
    }

    .nav-inner {
      max-width: 1220px;
      margin: 0 auto;
      padding: 0.75rem 1.25rem;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 0.75rem;
    }

    .brand {
      display: flex;
      align-items: center;
      gap: 0.65rem;
      text-decoration: none;
      color: #ffffff;
      white-space: nowrap;
      flex-shrink: 0;
    }

    .brand-mark {
      width: 34px;
      height: 34px;
      border-radius: 9px;
      background: #141418;
      border: 1px solid rgba(212, 175, 55, 0.35);
      color: #f4f4f6;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }

    .brand-text {
      font-family: var(--font-heading);
      font-size: 1.2rem;
      font-weight: 700;
      letter-spacing: 0.16em;
      text-transform: uppercase;
      line-height: 1;
      white-space: nowrap;
    }

    .nav-links {
      display: flex;
      align-items: center;
      gap: 1.35rem;
      flex-shrink: 0;

      a {
        color: var(--color-muted-foreground);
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
      .nav-links a:hover { color: #ffffff; }
      .bag-pill:hover {
        background: rgba(212, 175, 55, 0.14);
        border-color: rgba(212, 175, 55, 0.5);
      }
    }

    .track-short { display: none; }

    .bag-pill {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
      min-height: 40px;
      padding: 0.35rem 0.8rem;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.05);
      border: 1px solid var(--color-border-strong);
      color: #f4f4f6 !important;
      transition: background-color 160ms ease, border-color 160ms ease, transform 120ms var(--ease-out);

      &:active { transform: scale(0.96); }
    }

    .bag-count {
      min-width: 22px;
      height: 22px;
      padding: 0 6px;
      border-radius: 999px;
      background: var(--color-accent);
      color: #08080a;
      font-size: 0.72rem;
      font-weight: 700;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }

    .container {
      max-width: 1220px;
      margin: 0 auto;
      padding: 1.5rem 1.25rem 4rem;
      min-height: 76dvh;
    }

    .footer {
      border-top: 1px solid var(--color-border);
      background: #060608;
      padding: 2rem 1.25rem calc(2rem + env(safe-area-inset-bottom, 0px));

      &.has-floating-bag {
        padding-bottom: calc(6.25rem + env(safe-area-inset-bottom, 0px));
      }
    }

    .footer-inner { max-width: 1220px; margin: 0 auto; text-align: center; }

    .footer-brand {
      font-family: var(--font-heading);
      font-size: 1.05rem;
      font-weight: 700;
      letter-spacing: 0.2em;
      text-transform: uppercase;
      color: #f4f4f6;
      margin-bottom: 0.4rem;
    }

    .footer-copy {
      margin: 0;
      font-size: 0.78rem;
      color: var(--color-muted-foreground);
    }

    .age-header { display: flex; align-items: center; gap: 0.85rem; }
    .age-badge {
      width: 44px; height: 44px; border-radius: 12px; background: rgba(212, 175, 55, 0.14);
      border: 1px solid rgba(212, 175, 55, 0.35); color: var(--color-accent);
      font-weight: 700; font-size: 0.95rem; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0;
    }
    .age-title { font-family: var(--font-heading); font-size: 1.2rem; font-weight: 700; color: #f4f4f6; line-height: 1.15; }
    .age-sub { font-size: 0.76rem; color: var(--color-muted-foreground); }
    .age-gate-body { display: flex; flex-direction: column; gap: 0.95rem; p { margin: 0; font-size: 0.88rem; color: var(--color-secondary); line-height: 1.55; } }
    .age-note {
      display: flex; align-items: center; gap: 0.6rem; padding: 0.75rem 0.9rem; border-radius: 10px;
      background: var(--color-surface-subtle); border: 1px solid var(--color-border); font-size: 0.82rem !important;
      color: var(--color-muted-foreground) !important; i { color: var(--color-accent); }
    }
    .age-actions { display: flex; flex-direction: column; gap: 0.45rem; margin-top: 0.25rem; }

    @media (max-width: 600px) {
      .hide-sm { display: none; }
      .nav-inner { padding: 0.65rem 1rem; }
      .brand-text { font-size: 1.05rem; letter-spacing: 0.14em; }
      .nav-links { gap: 0.85rem; }
      .bag-label { display: none; }
      .track-full { display: none; }
      .track-short { display: inline; }
      .container { padding: 1rem 1rem 3.5rem; }
    }
  `,
})
export class App implements OnInit {
  private readonly api = inject(StorefrontApiService);
  readonly cart = inject(CartService);

  readonly ageVerified = signal<boolean>(this.readAgeFlag());

  brandName(): string {
    const configured = this.cart.settings()?.store_name?.trim();
    if (!configured || configured.toLowerCase() === 'vape hub ph') {
      return 'AERON';
    }
    return configured;
  }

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
