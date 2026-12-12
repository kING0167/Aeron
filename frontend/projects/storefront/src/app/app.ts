import { Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { StorefrontApiService } from 'shared';
import { CartService } from './services/cart.service';

const AGE_KEY = 'vape_age_verified_18';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, ButtonModule, DialogModule, TagModule, ToastModule],
  template: `
    <p-toast />

    <!-- RA 11900 18+ Age Gate -->
    <p-dialog
      [visible]="!ageVerified()"
      header="Age Verification Required (18+)"
      [modal]="true"
      [closable]="false"
      [draggable]="false"
      [style]="{ width: '440px' }"
    >
      <div class="age-gate-body">
        <p>
          This store sells vaporized nicotine and non-nicotine products regulated under
          <strong>Philippine Republic Act No. 11900</strong>.
        </p>
        <p>
          You must be <strong>18 years of age or older</strong> to browse or order. A valid
          government-issued ID will also be inspected upon delivery.
        </p>
        <div class="age-actions">
          <p-button label="I am 18 or older — Enter" icon="pi pi-check" (onClick)="confirmAge()" fluid />
          <p-button label="Exit" severity="secondary" [outlined]="true" (onClick)="exitSite()" fluid />
        </div>
      </div>
    </p-dialog>

    <header class="navbar">
      <div class="nav-inner">
        <a routerLink="/" class="brand">
          <i class="pi pi-bolt"></i>
          <span>{{ cart.settings()?.store_name || 'Vape Storefront' }}</span>
        </a>

        <div class="nav-links">
          <a routerLink="/" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }">Shop</a>
          <a routerLink="/track" routerLinkActive="active">Track Order</a>
          <a routerLink="/checkout" class="cart-btn">
            <i class="pi pi-shopping-cart"></i>
            <span>Cart</span>
            <p-tag [value]="'' + cart.count()" severity="success" />
          </a>
        </div>
      </div>
      @if (cart.settings(); as st) {
        <div class="hours-bar">
          Hours: {{ st.operating_hours }} · Min. Order: PHP {{ st.min_order_amount }} · Free delivery above PHP {{ st.free_delivery_threshold }}
        </div>
      }
    </header>

    <main class="container">
      <router-outlet />
    </main>

    <footer class="footer">
      <p>18+ Only · Valid ID checked upon delivery · Compliant with RA 11900 &amp; Data Privacy Act (RA 10173)</p>
    </footer>
  `,
  styles: `
    .navbar { background: #0f172a; color: #f8fafc; position: sticky; top: 0; z-index: 50; }
    .nav-inner { max-width: 1120px; margin: 0 auto; padding: 0.85rem 1.25rem; display: flex; justify-content: space-between; align-items: center; gap: 1rem; }
    .brand { display: flex; align-items: center; gap: 0.5rem; color: #f8fafc; text-decoration: none; font-weight: 700; font-size: 1.15rem; i { color: #34d399; } }
    .nav-links { display: flex; align-items: center; gap: 1.25rem; a { color: #cbd5e1; text-decoration: none; font-size: 0.92rem; font-weight: 500; &.active, &:hover { color: #ffffff; } } }
    .cart-btn { display: inline-flex; align-items: center; gap: 0.45rem; background: #1e293b; padding: 0.4rem 0.75rem; border-radius: 8px; }
    .hours-bar { background: #1e293b; color: #94a3b8; font-size: 0.8rem; text-align: center; padding: 0.35rem 1rem; }
    .container { max-width: 1120px; margin: 0 auto; padding: 1.5rem 1.25rem 3rem; min-height: 75vh; }
    .footer { text-align: center; color: #64748b; font-size: 0.8rem; padding: 1.5rem 1rem; border-top: 1px solid #e2e8f0; }
    .age-gate-body { display: flex; flex-direction: column; gap: 0.75rem; line-height: 1.5; p { margin: 0; font-size: 0.92rem; } }
    .age-actions { display: flex; flex-direction: column; gap: 0.5rem; margin-top: 0.5rem; }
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
