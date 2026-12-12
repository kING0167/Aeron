import { CurrencyPipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { Category, Product, ProductVariant, StorefrontApiService } from 'shared';
import { CartService } from '../../services/cart.service';

@Component({
  selector: 'app-shop',
  imports: [CurrencyPipe, FormsModule, RouterLink, ButtonModule, InputTextModule],
  host: {
    '(window:focus)': 'loadCatalog()',
  },
  template: `
    <!-- Editorial Hero Banner -->
    <section class="hero animate-in">
      <div class="hero-content">
        <div class="hero-eyebrow">18+ ADULT CATALOG · SAME-DAY CITY DISPATCH</div>
        <h1>Curated Vapor Essentials, Delivered Direct.</h1>
        <p class="hero-sub">
          Live inventory synchronized with our physical shop. Pin your delivery location, choose COD
          or GCash/Maya, and track your rider in real time.
        </p>
        <div class="hero-meta">
          <span class="meta-item"><i class="pi pi-map-marker"></i> Live Delivery Pin</span>
          <span class="meta-item"><i class="pi pi-wallet"></i> COD · GCash · Maya</span>
          <span class="meta-item"><i class="pi pi-verified"></i> Live Stock Only</span>
        </div>
      </div>
      <div class="hero-cta">
        <a routerLink="/track" class="track-btn">
          <i class="pi pi-compass"></i>
          <span>Track an Order</span>
        </a>
      </div>
    </section>

    <!-- Category & Search Bar -->
    <section class="filter-bar">
      <div class="cat-pills" role="tablist" aria-label="Product categories">
        <button
          type="button"
          class="cat-pill"
          [class.active]="selectedCategory() === null"
          (click)="pickCategory(null)"
        >
          All Products
        </button>
        @for (c of categories(); track c.id) {
          <button
            type="button"
            class="cat-pill"
            [class.active]="selectedCategory() === c.id"
            (click)="pickCategory(c.id)"
          >
            {{ c.name }}
          </button>
        }
      </div>

      <div class="search-wrap">
        <i class="pi pi-search search-icon"></i>
        <input
          pInputText
          [(ngModel)]="search"
          (keyup.enter)="loadCatalog()"
          placeholder="Search product, brand, or flavor..."
          class="search-input"
          aria-label="Search catalog"
        />
        @if (search) {
          <button type="button" class="clear-btn" (click)="search = ''; loadCatalog()" aria-label="Clear search">
            <i class="pi pi-times"></i>
          </button>
        }
      </div>
    </section>

    <!-- Product Grid -->
    @if (loading()) {
      <div class="product-grid">
        @for (s of [1, 2, 3]; track s) {
          <div class="skeleton-card"></div>
        }
      </div>
    } @else if (products().length === 0) {
      <div class="empty-state">
        <div class="empty-icon"><i class="pi pi-box"></i></div>
        <h3>No In-Stock Products Found</h3>
        <p>Items currently out of stock are hidden automatically. Try another category or check back soon.</p>
        @if (search || selectedCategory() !== null) {
          <p-button label="Show All Products" [outlined]="true" (onClick)="search = ''; pickCategory(null)" />
        }
      </div>
    } @else {
      <div class="product-grid">
        @for (p of products(); track p.id) {
          @let activeVar = getSelectedVariant(p);
          <article class="product-card animate-in">
            <div class="media-frame">
              @if (p.image_url) {
                <img [src]="p.image_url" [alt]="p.name" loading="lazy" />
              } @else {
                <div class="media-placeholder">
                  <span class="placeholder-brand">{{ p.brand || p.category?.name || 'VAPE HUB' }}</span>
                  <span class="placeholder-name">{{ p.name }}</span>
                </div>
              }
              <span class="cat-tag">{{ p.category?.name }}</span>
            </div>

            <div class="card-body">
              <div class="card-head">
                @if (p.brand) {
                  <span class="brand-overline">{{ p.brand }}</span>
                }
                <h2 class="product-title">{{ p.name }}</h2>
                @if (p.description) {
                  <p class="product-desc">{{ p.description }}</p>
                }
              </div>

              <!-- Flavor Selector Pills -->
              <div class="flavor-block">
                <div class="flavor-label">
                  <span>Flavor / Option</span>
                  @if (activeVar) {
                    <span class="stock-note tabular-nums">{{ activeVar.inventory?.available ?? 0 }} in stock</span>
                  }
                </div>
                <div class="flavor-pills">
                  @for (v of p.variants || []; track v.id) {
                    <button
                      type="button"
                      class="flavor-pill"
                      [class.selected]="activeVar?.id === v.id"
                      (click)="selectVariant(p.id, v.id)"
                    >
                      {{ v.flavor }}
                    </button>
                  }
                </div>
              </div>

              <!-- Price + CTA Footer -->
              @if (activeVar) {
                <div class="card-footer">
                  <div class="price-block">
                    <span class="price-label">Price</span>
                    <span class="price-val tabular-nums">
                      {{ activeVar.price | currency: 'PHP':'symbol':'1.2-2' }}
                    </span>
                  </div>
                  <p-button
                    label="Add to Bag"
                    icon="pi pi-shopping-bag"
                    styleClass="add-cta"
                    (onClick)="addToCart(p, activeVar)"
                  />
                </div>
              }
            </div>
          </article>
        }
      </div>
    }

    <!-- Floating Bag Bar -->
    @if (cart.count() > 0) {
      <div class="floating-bag animate-in">
        <div class="floating-bag-info">
          <span class="floating-count tabular-nums">{{ cart.count() }} item(s)</span>
          <strong class="floating-total tabular-nums">{{ cart.subtotal() | currency: 'PHP':'symbol':'1.2-2' }}</strong>
        </div>
        <a routerLink="/checkout" class="checkout-link">
          <span>Checkout</span>
          <i class="pi pi-arrow-right"></i>
        </a>
      </div>
    }
  `,
  styles: `
    .hero {
      background: linear-gradient(135deg, #1c1917 0%, #292524 65%, #3b2610 100%);
      color: #fafaf9;
      border-radius: var(--radius-lg);
      padding: 2.25rem 2.5rem;
      margin-bottom: 1.75rem;
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 2rem;
      flex-wrap: wrap;
      border: 1px solid rgba(234, 179, 8, 0.2);
      box-shadow: var(--shadow-lg);
    }

    .hero-content { max-width: 660px; }

    .hero-eyebrow {
      font-size: 0.72rem;
      font-weight: 700;
      letter-spacing: 0.14em;
      color: #eab308;
      margin-bottom: 0.55rem;
    }

    .hero h1 {
      margin: 0 0 0.6rem;
      font-size: clamp(2rem, 4vw, 2.9rem);
      line-height: 1.08;
      font-weight: 600;
      color: #ffffff;
    }

    .hero-sub {
      margin: 0 0 1.25rem;
      color: #d6d3d1;
      font-size: 0.92rem;
      line-height: 1.6;
    }

    .hero-meta {
      display: flex;
      flex-wrap: wrap;
      gap: 1.1rem;
      font-size: 0.8rem;
      color: #e7e5e4;

      i { color: #eab308; margin-right: 0.3rem; }
    }

    .track-btn {
      display: inline-flex;
      align-items: center;
      gap: 0.55rem;
      min-height: 44px;
      padding: 0.65rem 1.2rem;
      border-radius: 10px;
      border: 1px solid rgba(255, 255, 255, 0.25);
      background: rgba(255, 255, 255, 0.08);
      color: #ffffff;
      text-decoration: none;
      font-size: 0.86rem;
      font-weight: 600;
      transition: background 180ms ease, border-color 180ms ease;

      &:hover {
        background: rgba(161, 98, 7, 0.35);
        border-color: #eab308;
      }
    }

    .filter-bar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 1rem;
      margin-bottom: 1.75rem;
    }

    .cat-pills {
      display: flex;
      gap: 0.5rem;
      flex-wrap: wrap;
    }

    .cat-pill {
      min-height: 40px;
      padding: 0.45rem 1rem;
      border-radius: 999px;
      border: 1px solid var(--color-border-strong);
      background: #ffffff;
      color: #292524;
      font-family: var(--font-body);
      font-size: 0.84rem;
      font-weight: 600;
      transition: all 180ms ease;

      &:hover {
        border-color: #1c1917;
      }

      &.active {
        background: #1c1917;
        border-color: #1c1917;
        color: #ffffff;
      }
    }

    .search-wrap {
      position: relative;
      display: flex;
      align-items: center;
      width: 300px;
      max-width: 100%;
    }

    .search-icon {
      position: absolute;
      left: 0.85rem;
      color: #78716c;
      font-size: 0.88rem;
      pointer-events: none;
    }

    .search-input {
      width: 100%;
      padding-left: 2.4rem !important;
      padding-right: 2.2rem !important;
      min-height: 42px;
      border-radius: 999px !important;
    }

    .clear-btn {
      position: absolute;
      right: 0.6rem;
      background: none;
      border: none;
      color: #78716c;
      padding: 0.3rem;
    }

    .product-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
      gap: 1.5rem;
    }

    .product-card {
      background: #ffffff;
      border: 1px solid var(--color-border);
      border-radius: var(--radius-md);
      overflow: hidden;
      display: flex;
      flex-direction: column;
      box-shadow: var(--shadow-sm);
      transition: box-shadow 220ms ease, border-color 220ms ease;

      &:hover {
        border-color: var(--color-border-strong);
        box-shadow: var(--shadow-md);
      }
    }

    .media-frame {
      position: relative;
      aspect-ratio: 4 / 3;
      background: #1c1917;
      overflow: hidden;

      img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        display: block;
      }
    }

    .media-placeholder {
      width: 100%;
      height: 100%;
      background: radial-gradient(circle at 20% 20%, #3b2f26 0%, #1c1917 70%);
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 1.5rem;
      text-align: center;
      gap: 0.35rem;
    }

    .placeholder-brand {
      font-size: 0.7rem;
      letter-spacing: 0.18em;
      text-transform: uppercase;
      color: #eab308;
      font-weight: 700;
    }

    .placeholder-name {
      font-family: var(--font-heading);
      font-size: 1.75rem;
      font-weight: 600;
      color: #fafaf9;
      line-height: 1.15;
    }

    .cat-tag {
      position: absolute;
      top: 0.75rem;
      left: 0.75rem;
      padding: 0.25rem 0.65rem;
      border-radius: 999px;
      background: rgba(12, 10, 9, 0.72);
      backdrop-filter: blur(6px);
      color: #fafaf9;
      font-size: 0.7rem;
      font-weight: 600;
      letter-spacing: 0.04em;
    }

    .card-body {
      padding: 1.2rem;
      display: flex;
      flex-direction: column;
      gap: 1rem;
      flex: 1;
    }

    .brand-overline {
      display: block;
      font-size: 0.72rem;
      font-weight: 700;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      color: #a16207;
      margin-bottom: 0.15rem;
    }

    .product-title {
      margin: 0;
      font-size: 1.45rem;
      font-weight: 700;
      line-height: 1.2;
      color: var(--color-foreground);
    }

    .product-desc {
      margin: 0.35rem 0 0;
      font-size: 0.84rem;
      color: var(--color-muted-foreground);
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }

    .flavor-block {
      display: flex;
      flex-direction: column;
      gap: 0.45rem;
    }

    .flavor-label {
      display: flex;
      justify-content: space-between;
      font-size: 0.76rem;
      font-weight: 600;
      color: var(--color-muted-foreground);
    }

    .stock-note {
      color: #059669;
      font-weight: 600;
    }

    .flavor-pills {
      display: flex;
      flex-wrap: wrap;
      gap: 0.4rem;
    }

    .flavor-pill {
      min-height: 34px;
      padding: 0.3rem 0.7rem;
      border-radius: 8px;
      border: 1px solid var(--color-border-strong);
      background: var(--color-surface-subtle);
      color: #292524;
      font-family: var(--font-body);
      font-size: 0.8rem;
      font-weight: 500;
      transition: all 160ms ease;

      &:hover {
        border-color: #1c1917;
      }

      &.selected {
        background: #1c1917;
        border-color: #1c1917;
        color: #ffffff;
        font-weight: 600;
      }
    }

    .card-footer {
      margin-top: auto;
      padding-top: 0.9rem;
      border-top: 1px solid var(--color-border);
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 0.75rem;
    }

    .price-block {
      display: flex;
      flex-direction: column;
    }

    .price-label {
      font-size: 0.7rem;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: var(--color-muted-foreground);
    }

    .price-val {
      font-size: 1.2rem;
      font-weight: 700;
      color: #0c0a09;
    }

    .empty-state {
      background: #ffffff;
      border: 1px solid var(--color-border);
      border-radius: var(--radius-md);
      padding: 3.5rem 1.5rem;
      text-align: center;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0.65rem;

      h3 { margin: 0; font-size: 1.6rem; }
      p { margin: 0; max-width: 420px; color: var(--color-muted-foreground); font-size: 0.9rem; }
    }

    .empty-icon {
      width: 56px;
      height: 56px;
      border-radius: 14px;
      background: var(--color-surface-subtle);
      color: #a16207;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 1.4rem;
    }

    .skeleton-card {
      height: 380px;
      border-radius: var(--radius-md);
      background: linear-gradient(90deg, #f5f5f4 25%, #e7e5e4 50%, #f5f5f4 75%);
    }

    .floating-bag {
      position: fixed;
      bottom: 1.25rem;
      right: 1.25rem;
      background: #1c1917;
      color: #fafaf9;
      padding: 0.65rem 0.8rem 0.65rem 1.15rem;
      border-radius: 999px;
      border: 1px solid rgba(234, 179, 8, 0.35);
      display: flex;
      align-items: center;
      gap: 1.1rem;
      box-shadow: var(--shadow-lg);
      z-index: 45;
    }

    .floating-bag-info {
      display: flex;
      flex-direction: column;
      line-height: 1.2;
    }

    .floating-count {
      font-size: 0.72rem;
      color: #a8a29e;
    }

    .floating-total {
      font-size: 0.98rem;
      color: #ffffff;
    }

    .checkout-link {
      display: inline-flex;
      align-items: center;
      gap: 0.45rem;
      min-height: 40px;
      padding: 0.5rem 1.1rem;
      border-radius: 999px;
      background: #a16207;
      color: #ffffff;
      text-decoration: none;
      font-size: 0.85rem;
      font-weight: 600;
      transition: background 180ms ease;

      &:hover {
        background: #854d0e;
      }
    }

    @media (max-width: 640px) {
      .hero { padding: 1.5rem; }
      .search-wrap { width: 100%; }
      .floating-bag { left: 1rem; right: 1rem; justify-content: space-between; }
    }
  `,
})
export class ShopComponent implements OnInit {
  private readonly api = inject(StorefrontApiService);
  private readonly toast = inject(MessageService);
  readonly cart = inject(CartService);

  readonly categories = signal<Category[]>([]);
  readonly products = signal<Product[]>([]);
  readonly selectedCategory = signal<number | null>(null);
  readonly selectedVariantMap = signal<Record<number, number>>({});
  readonly loading = signal(true);
  search = '';

  ngOnInit(): void {
    this.loadCatalog();
  }

  pickCategory(id: number | null): void {
    this.selectedCategory.set(id);
    this.loadCatalog();
  }

  loadCatalog(): void {
    this.api.getCatalog(this.selectedCategory() ?? undefined, this.search).subscribe({
      next: (res) => {
        this.categories.set(res.categories);
        this.products.set(res.products);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  selectVariant(productId: number, variantId: number): void {
    this.selectedVariantMap.update((m) => ({ ...m, [productId]: variantId }));
  }

  getSelectedVariant(product: Product): ProductVariant | null {
    const variants = product.variants || [];
    if (variants.length === 0) return null;
    const chosenId = this.selectedVariantMap()[product.id];
    return variants.find((v) => v.id === chosenId) ?? variants[0];
  }

  addToCart(p: Product, v: ProductVariant): void {
    const ok = this.cart.add(p, v);
    if (ok) {
      this.toast.add({
        severity: 'success',
        summary: 'Added to Bag',
        detail: `${p.name} — ${v.flavor}`,
      });
    } else {
      this.toast.add({
        severity: 'warn',
        summary: 'Quantity Limit',
        detail: 'Reached available stock or maximum quantity per item.',
      });
    }
  }
}
