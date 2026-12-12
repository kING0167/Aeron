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
    <!-- Compact Editorial Hero (no banned eyebrow; product grid visible above fold on mobile) -->
    <section class="hero animate-enter">
      <div class="hero-content">
        <h1>Curated Vapor Essentials, Delivered Direct.</h1>
        <p class="hero-sub">
          Live stock synced with our physical counter. Pin your delivery address, pay via COD or
          GCash/Maya, and follow your rider on a live map.
        </p>
        <div class="hero-meta">
          <span><i class="pi pi-map-marker" aria-hidden="true"></i> Live Delivery Pin</span>
          <span><i class="pi pi-wallet" aria-hidden="true"></i> COD · GCash · Maya</span>
          <span><i class="pi pi-verified" aria-hidden="true"></i> Adults 18+ · In-Stock Only</span>
        </div>
      </div>
      <div class="hero-cta">
        <a routerLink="/track" class="track-btn">
          <i class="pi pi-compass" aria-hidden="true"></i>
          <span>Track an Order</span>
        </a>
      </div>
    </section>

    <!-- Category Pills + Search -->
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
        <i class="pi pi-search search-icon" aria-hidden="true"></i>
        <input
          pInputText
          [(ngModel)]="search"
          (keyup.enter)="loadCatalog()"
          placeholder="Search flavor or product..."
          enterkeyhint="search"
          class="search-input"
          aria-label="Search catalog"
        />
        @if (search) {
          <button type="button" class="clear-btn" (click)="search = ''; loadCatalog()" aria-label="Clear search">
            <i class="pi pi-times" aria-hidden="true"></i>
          </button>
        }
      </div>
    </section>

    <!-- Catalog Grid -->
    @if (loading()) {
      <div class="product-grid">
        @for (s of [1, 2, 3]; track s) {
          <div class="skeleton-card" aria-hidden="true"></div>
        }
      </div>
    } @else if (products().length === 0) {
      <div class="empty-state">
        <div class="empty-icon"><i class="pi pi-box" aria-hidden="true"></i></div>
        <h2>No In-Stock Products Found</h2>
        <p>Out-of-stock flavors are hidden automatically. Try another category or check back soon.</p>
        @if (search || selectedCategory() !== null) {
          <p-button label="Show All Products" [outlined]="true" (onClick)="search = ''; pickCategory(null)" />
        }
      </div>
    } @else {
      <div class="product-grid" [class.single-item]="products().length === 1">
        @for (p of products(); track p.id) {
          @let activeVar = getSelectedVariant(p);
          <article class="product-card">
            <div class="media-frame">
              @if (p.image_url) {
                <img [src]="p.image_url" [alt]="p.name" loading="lazy" />
              } @else {
                <div class="media-placeholder">
                  <div class="emblem-ring">
                    <i [class]="p.is_device ? 'pi pi-bolt' : 'pi pi-sparkles'" aria-hidden="true"></i>
                  </div>
                  @if (activeVar) {
                    <span class="placeholder-flavor">{{ activeVar.flavor }}</span>
                  }
                  <span class="placeholder-cat">{{ p.category?.name || 'Vapor Craft' }}</span>
                </div>
              }
              <span class="cat-tag">{{ p.category?.name }}</span>
            </div>

            <div class="card-body">
              <div class="card-head">
                <div class="title-row">
                  <h2 class="product-title">{{ p.name }}</h2>
                  @if (p.brand) {
                    <span class="brand-chip">{{ p.brand }}</span>
                  }
                </div>
                @if (p.description) {
                  <p class="product-desc">{{ p.description }}</p>
                }
              </div>

              <div class="flavor-block">
                <div class="flavor-label">
                  <span>Select Flavor</span>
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

    <!-- Floating Bag Pill (safe-area aware) -->
    @if (cart.count() > 0) {
      <div class="floating-bag animate-enter">
        <div class="floating-bag-info">
          <span class="floating-count tabular-nums">{{ cart.count() }} item(s)</span>
          <strong class="floating-total tabular-nums">{{ cart.subtotal() | currency: 'PHP':'symbol':'1.2-2' }}</strong>
        </div>
        <a routerLink="/checkout" class="checkout-link">
          <span>Checkout</span>
          <i class="pi pi-arrow-right" aria-hidden="true"></i>
        </a>
      </div>
    }
  `,
  styles: `
    .hero {
      background: linear-gradient(135deg, #1c1917 0%, #292524 62%, #3b2610 100%);
      color: #fafaf9;
      border-radius: var(--radius-lg);
      padding: 2rem 2.25rem;
      margin-bottom: 1.5rem;
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 1.5rem;
      flex-wrap: wrap;
      border: 1px solid rgba(234, 179, 8, 0.22);
    }

    .hero-content { max-width: 650px; }

    .hero h1 {
      margin: 0 0 0.55rem;
      font-size: clamp(1.8rem, 3.6vw, 2.75rem);
      line-height: 1.08;
      font-weight: 600;
      color: #ffffff;
    }

    .hero-sub {
      margin: 0 0 1.1rem;
      color: #d6d3d1;
      font-size: 0.9rem;
      line-height: 1.55;
      max-width: 62ch;
    }

    .hero-meta {
      display: flex;
      flex-wrap: wrap;
      gap: 0.9rem 1.25rem;
      font-size: 0.8rem;
      color: #e7e5e4;
      i { color: #eab308; margin-right: 0.3rem; }
    }

    .track-btn {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
      min-height: 44px;
      padding: 0.6rem 1.15rem;
      border-radius: 10px;
      border: 1px solid rgba(255, 255, 255, 0.24);
      background: rgba(255, 255, 255, 0.08);
      color: #ffffff;
      text-decoration: none;
      font-size: 0.85rem;
      font-weight: 600;
      transition: background-color 160ms ease, border-color 160ms ease, transform 120ms var(--ease-out);

      &:active { transform: scale(0.97); }
    }

    @media (hover: hover) and (pointer: fine) {
      .track-btn:hover {
        background: rgba(161, 98, 7, 0.35);
        border-color: #eab308;
      }
      .cat-pill:hover { border-color: #1c1917; }
      .flavor-pill:hover { border-color: #1c1917; }
      .product-card:hover { border-color: #a8a29e; }
      .product-card:hover .media-frame img { transform: scale(1.03); }
      .checkout-link:hover { background: #854d0e; }
    }

    .filter-bar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 0.85rem;
      margin-bottom: 1.5rem;
    }

    .cat-pills {
      display: flex;
      gap: 0.45rem;
      flex-wrap: wrap;
    }

    .cat-pill {
      min-height: 42px;
      padding: 0.45rem 1rem;
      border-radius: 999px;
      border: 1px solid var(--color-border-strong);
      background: #ffffff;
      color: #292524;
      font-family: var(--font-body);
      font-size: 0.84rem;
      font-weight: 600;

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
      width: 340px;
      max-width: 100%;
    }

    .search-icon {
      position: absolute;
      left: 0.9rem;
      color: #78716c;
      font-size: 0.88rem;
      pointer-events: none;
    }

    .search-input {
      width: 100%;
      padding-left: 2.45rem !important;
      padding-right: 2.35rem !important;
      min-height: 44px;
      border-radius: 999px !important;
    }

    .clear-btn {
      position: absolute;
      right: 0.45rem;
      width: 34px;
      height: 34px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      background: none;
      border: none;
      color: #78716c;
    }

    .product-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(310px, 1fr));
      gap: 1.35rem;

      &.single-item {
        grid-template-columns: minmax(300px, 440px);
      }
    }

    .product-card {
      background: #ffffff;
      border: 1px solid var(--color-border);
      border-radius: var(--radius-md);
      overflow: hidden;
      display: flex;
      flex-direction: column;
      transition: border-color 180ms ease;
    }

    .media-frame {
      position: relative;
      aspect-ratio: 16 / 10;
      background: #1c1917;
      overflow: hidden;

      img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        display: block;
        transition: transform 280ms var(--ease-out);
      }
    }

    .media-placeholder {
      width: 100%;
      height: 100%;
      background: radial-gradient(circle at 25% 20%, #3b2f26 0%, #1c1917 72%);
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 1.25rem;
      gap: 0.45rem;
    }

    .emblem-ring {
      width: 48px;
      height: 48px;
      border-radius: 999px;
      border: 1px solid rgba(234, 179, 8, 0.45);
      background: rgba(161, 98, 7, 0.16);
      color: #eab308;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 1.15rem;
    }

    .placeholder-flavor {
      font-family: var(--font-heading);
      font-size: 1.55rem;
      font-weight: 600;
      color: #fafaf9;
      line-height: 1.15;
    }

    .placeholder-cat {
      font-size: 0.72rem;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: #a8a29e;
      font-weight: 600;
    }

    .cat-tag {
      position: absolute;
      top: 0.75rem;
      left: 0.75rem;
      padding: 0.22rem 0.65rem;
      border-radius: 999px;
      background: rgba(12, 10, 9, 0.76);
      color: #fafaf9;
      font-size: 0.72rem;
      font-weight: 600;
    }

    .card-body {
      padding: 1.2rem;
      display: flex;
      flex-direction: column;
      gap: 1rem;
      flex: 1;
    }

    .title-row {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 0.5rem;
    }

    .product-title {
      margin: 0;
      font-size: 1.5rem;
      font-weight: 700;
      line-height: 1.15;
      color: var(--color-foreground);
    }

    .brand-chip {
      font-size: 0.7rem;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: #854d0e;
      background: #fef9c3;
      padding: 0.15rem 0.5rem;
      border-radius: 6px;
      white-space: nowrap;
    }

    .product-desc {
      margin: 0.35rem 0 0;
      font-size: 0.84rem;
      color: var(--color-muted-foreground);
    }

    .flavor-block { display: flex; flex-direction: column; gap: 0.45rem; }
    .flavor-label { display: flex; justify-content: space-between; font-size: 0.76rem; font-weight: 600; color: var(--color-muted-foreground); }
    .stock-note { color: #059669; font-weight: 600; }

    .flavor-pills { display: flex; flex-wrap: wrap; gap: 0.45rem; }
    .flavor-pill {
      min-height: 38px;
      padding: 0.35rem 0.75rem;
      border-radius: 8px;
      border: 1px solid var(--color-border-strong);
      background: var(--color-surface-subtle);
      color: #292524;
      font-family: var(--font-body);
      font-size: 0.82rem;
      font-weight: 500;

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

    .price-block { display: flex; flex-direction: column; }
    .price-label { font-size: 0.7rem; text-transform: uppercase; letter-spacing: 0.06em; color: var(--color-muted-foreground); }
    .price-val { font-size: 1.25rem; font-weight: 700; color: #0c0a09; }

    ::ng-deep .add-cta {
      min-height: 44px !important;
      padding-inline: 1.1rem !important;
    }

    .empty-state {
      background: #ffffff;
      border: 1px solid var(--color-border);
      border-radius: var(--radius-md);
      padding: 3rem 1.5rem;
      text-align: center;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0.65rem;
      h2 { margin: 0; font-size: 1.65rem; }
      p { margin: 0; max-width: 420px; color: var(--color-muted-foreground); font-size: 0.9rem; }
    }

    .empty-icon {
      width: 54px; height: 54px; border-radius: 14px; background: var(--color-surface-subtle);
      color: #a16207; display: inline-flex; align-items: center; justify-content: center; font-size: 1.35rem;
    }

    .skeleton-card {
      height: 360px;
      border-radius: var(--radius-md);
      background: #eceae7;
    }

    .floating-bag {
      position: fixed;
      bottom: calc(1rem + env(safe-area-inset-bottom, 0px));
      right: 1.25rem;
      background: #1c1917;
      color: #fafaf9;
      padding: 0.55rem 0.65rem 0.55rem 1.1rem;
      border-radius: 999px;
      border: 1px solid rgba(234, 179, 8, 0.35);
      display: flex;
      align-items: center;
      gap: 1.1rem;
      box-shadow: var(--shadow-float);
      z-index: 45;
    }

    .floating-bag-info { display: flex; flex-direction: column; line-height: 1.2; }
    .floating-count { font-size: 0.72rem; color: #a8a29e; }
    .floating-total { font-size: 0.98rem; color: #ffffff; }

    .checkout-link {
      display: inline-flex;
      align-items: center;
      gap: 0.45rem;
      min-height: 44px;
      padding: 0.5rem 1.15rem;
      border-radius: 999px;
      background: #a16207;
      color: #ffffff;
      text-decoration: none;
      font-size: 0.86rem;
      font-weight: 600;
      transition: background-color 160ms ease, transform 120ms var(--ease-out);

      &:active { transform: scale(0.96); }
    }

    @media (max-width: 640px) {
      .hero { padding: 1.25rem 1.25rem; margin-bottom: 1.1rem; gap: 0.9rem; }
      .hero h1 { font-size: 1.7rem; }
      .hero-sub { font-size: 0.84rem; margin-bottom: 0.75rem; }
      .hero-cta { width: 100%; }
      .track-btn { width: 100%; justify-content: center; }
      .search-wrap { width: 100%; }
      .product-grid, .product-grid.single-item { grid-template-columns: 1fr; }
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
