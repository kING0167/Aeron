import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { Category, Product, ProductVariant, StorefrontApiService } from 'shared';
import { ProductStageHeroComponent } from '../../components/product-stage-hero/product-stage-hero.component';
import { CartService } from '../../services/cart.service';

@Component({
  selector: 'app-shop',
  imports: [CurrencyPipe, FormsModule, RouterLink, ButtonModule, InputTextModule, ProductStageHeroComponent],
  host: {
    '(window:focus)': 'loadCatalog()',
  },
  template: `
    <!-- Depth-Layered Transparent Product Showcase Carousel -->
    <app-product-stage-hero
      [products]="heroProducts()"
      [selectedVariantMap]="selectedVariantMap()"
      (selectVariant)="selectVariant($event.productId, $event.variantId)"
      (addToBag)="addToCart($event.product, $event.variant)"
    />

    <!-- Catalog Header + Filter Bar -->
    <section id="catalog-section" class="catalog-head">
      <div>
        <h2>Live Catalog</h2>
        <p>Only in-stock flavors are shown — synced directly with our counter inventory.</p>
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

    <!-- Product Grid -->
    @if (loading()) {
      <div class="product-grid">
        @for (s of [1, 2, 3]; track s) {
          <div class="skeleton-card" aria-hidden="true"></div>
        }
      </div>
    } @else if (products().length === 0) {
      <div class="empty-state">
        <div class="empty-icon"><i class="pi pi-box" aria-hidden="true"></i></div>
        <h3>No In-Stock Products Found</h3>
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
                  <span class="placeholder-cat mono">{{ p.category?.name || 'AERON CRAFT' }}</span>
                </div>
              }
              <span class="cat-tag">{{ p.category?.name }}</span>
            </div>

            <div class="card-body">
              <div class="card-head">
                <div class="title-row">
                  <h3 class="product-title">{{ p.name }}</h3>
                  @if (p.brand) {
                    <span class="brand-chip mono">{{ p.brand }}</span>
                  }
                </div>
                @if (p.description) {
                  <p class="product-desc">{{ p.description }}</p>
                }
              </div>

              <div class="flavor-block">
                @let singleStandardDevice = p.is_device && (p.variants?.length ?? 0) === 1 && (!activeVar?.flavor || activeVar?.flavor?.toLowerCase() === 'standard' || activeVar?.flavor?.toLowerCase() === 'default');
                <div class="flavor-label">
                  <span>{{ p.is_device ? (singleStandardDevice ? 'Hardware / Device' : 'Select Color / Option') : 'Select Flavor' }}</span>
                  @if (activeVar) {
                    <span class="stock-note mono">{{ activeVar.inventory?.available ?? 0 }} in stock</span>
                  }
                </div>
                @if (!singleStandardDevice) {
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
                }
              </div>

              @if (activeVar) {
                <div class="card-footer">
                  <div class="price-block">
                    <span class="price-label">Price</span>
                    <span class="price-val mono">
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

    <!-- Floating Obsidian Bag Bar -->
    @if (cart.count() > 0) {
      <div class="floating-bag animate-enter">
        <div class="floating-bag-info">
          <span class="floating-count mono">{{ cart.count() }} item(s)</span>
          <strong class="floating-total mono">{{ cart.subtotal() | currency: 'PHP':'symbol':'1.2-2' }}</strong>
        </div>
        <a routerLink="/checkout" class="checkout-link">
          <span>Checkout</span>
          <i class="pi pi-arrow-right" aria-hidden="true"></i>
        </a>
      </div>
    }
  `,
  styles: `
    .catalog-head {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      flex-wrap: wrap;
      gap: 1rem;
      margin-bottom: 1rem;

      h2 {
        margin: 0;
        font-size: 1.55rem;
        font-weight: 700;
        color: #ffffff;
      }
      p {
        margin: 0.2rem 0 0;
        font-size: 0.84rem;
        color: var(--color-muted-foreground);
      }
    }

    .cat-pills {
      display: flex;
      gap: 0.45rem;
      flex-wrap: wrap;
      margin-bottom: 1.35rem;
    }

    .cat-pill {
      min-height: 40px;
      padding: 0.4rem 1rem;
      border-radius: 999px;
      border: 1px solid var(--color-border-strong);
      background: var(--color-surface);
      color: var(--color-secondary);
      font-family: var(--font-body);
      font-size: 0.82rem;
      font-weight: 600;

      &.active {
        background: var(--color-accent);
        border-color: var(--color-accent);
        color: #08080a;
      }
    }

    .search-wrap {
      position: relative;
      display: flex;
      align-items: center;
      width: 320px;
      max-width: 100%;
    }

    .search-icon {
      position: absolute;
      left: 0.9rem;
      color: var(--color-muted-foreground);
      font-size: 0.86rem;
      pointer-events: none;
      z-index: 1;
    }

    .search-input {
      width: 100%;
      padding-left: 2.45rem !important;
      padding-right: 2.35rem !important;
      min-height: 44px;
      border-radius: 999px !important;
      background: var(--color-surface) !important;
      border-color: var(--color-border-strong) !important;
      color: #f4f4f6 !important;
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
      color: var(--color-muted-foreground);
    }

    .product-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(310px, 100%), 1fr));
      gap: 1.35rem;

      &.single-item {
        grid-template-columns: minmax(0, 440px);
      }
    }

    .product-card {
      background: var(--color-surface);
      border: 1px solid var(--color-border);
      border-radius: var(--radius-md);
      overflow: hidden;
      display: flex;
      flex-direction: column;
      transition: border-color 180ms ease, transform 180ms var(--ease-out);
    }

    @media (hover: hover) and (pointer: fine) {
      .cat-pill:hover:not(.active) { border-color: rgba(255, 255, 255, 0.34); color: #ffffff; }
      .flavor-pill:hover:not(.selected) { border-color: rgba(255, 255, 255, 0.34); color: #ffffff; }
      .product-card:hover { border-color: rgba(212, 175, 55, 0.38); transform: translateY(-2px); }
      .product-card:hover .media-frame img { transform: scale(1.05) translateY(-2px); }
      .checkout-link:hover { background: var(--color-accent-hover); }
    }

    .media-frame {
      position: relative;
      aspect-ratio: 4 / 3;
      background: radial-gradient(circle at 50% 48%, #1e1e26 0%, #111116 62%, #0a0a0d 100%);
      overflow: hidden;
      border-bottom: 1px solid var(--color-border);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 1.35rem 1.25rem 1.1rem;

      img {
        width: 100%;
        height: 100%;
        object-fit: contain;
        display: block;
        filter: drop-shadow(0 18px 26px rgba(0, 0, 0, 0.72));
        transition: transform 280ms var(--ease-out);
      }
    }

    .media-placeholder {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      background: radial-gradient(circle at 30% 25%, rgba(212, 175, 55, 0.14) 0%, #111116 62%, #0a0a0d 100%);
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 1.25rem;
      gap: 0.5rem;
    }

    .emblem-ring {
      width: 48px;
      height: 48px;
      border-radius: 999px;
      border: 1px solid rgba(212, 175, 55, 0.42);
      background: rgba(212, 175, 55, 0.1);
      color: var(--color-accent);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 1.1rem;
    }

    .placeholder-flavor {
      font-family: var(--font-heading);
      font-size: 1.35rem;
      font-weight: 700;
      color: #f4f4f6;
      line-height: 1.15;
    }

    .placeholder-cat {
      font-size: 0.7rem;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: var(--color-muted-foreground);
      font-weight: 600;
    }

    .cat-tag {
      position: absolute;
      top: 0.75rem;
      left: 0.75rem;
      padding: 0.22rem 0.65rem;
      border-radius: 999px;
      background: rgba(8, 8, 10, 0.78);
      border: 1px solid var(--color-border-strong);
      color: #f4f4f6;
      font-size: 0.7rem;
      font-weight: 600;
    }

    .card-body {
      padding: 1.25rem;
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
      font-size: 1.3rem;
      font-weight: 700;
      line-height: 1.15;
      color: #ffffff;
    }

    .brand-chip {
      font-size: 0.68rem;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--color-accent);
      background: var(--color-accent-soft);
      border: 1px solid rgba(212, 175, 55, 0.25);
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
    .flavor-label { display: flex; justify-content: space-between; font-size: 0.75rem; font-weight: 600; color: var(--color-muted-foreground); }
    .stock-note { color: #34d399; font-weight: 600; }

    .flavor-pills { display: flex; flex-wrap: wrap; gap: 0.45rem; }
    .flavor-pill {
      min-height: 38px;
      padding: 0.35rem 0.78rem;
      border-radius: 8px;
      border: 1px solid var(--color-border-strong);
      background: var(--color-surface-subtle);
      color: var(--color-secondary);
      font-family: var(--font-body);
      font-size: 0.82rem;
      font-weight: 500;

      &.selected {
        background: var(--color-accent-soft);
        border-color: var(--color-accent);
        color: #ffffff;
        font-weight: 600;
      }
    }

    .card-footer {
      margin-top: auto;
      padding-top: 0.95rem;
      border-top: 1px solid var(--color-border);
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 0.75rem;
    }

    .price-block { display: flex; flex-direction: column; }
    .price-label { font-size: 0.68rem; text-transform: uppercase; letter-spacing: 0.07em; color: var(--color-muted-foreground); }
    .price-val { font-size: 1.22rem; font-weight: 700; color: #ffffff; }

    ::ng-deep .add-cta {
      min-height: 44px !important;
      padding-inline: 1.1rem !important;
      background: var(--color-accent) !important;
      border-color: var(--color-accent) !important;
      color: #08080a !important;
      font-weight: 700 !important;
      border-radius: 10px !important;
    }

    .empty-state {
      background: var(--color-surface);
      border: 1px solid var(--color-border);
      border-radius: var(--radius-md);
      padding: 3rem 1.5rem;
      text-align: center;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0.65rem;
      h3 { margin: 0; font-size: 1.45rem; color: #ffffff; }
      p { margin: 0; max-width: 420px; color: var(--color-muted-foreground); font-size: 0.88rem; }
    }

    .empty-icon {
      width: 54px; height: 54px; border-radius: 14px; background: var(--color-surface-subtle);
      border: 1px solid var(--color-border); color: var(--color-accent);
      display: inline-flex; align-items: center; justify-content: center; font-size: 1.35rem;
    }

    .skeleton-card {
      height: 360px;
      border-radius: var(--radius-md);
      background: var(--color-surface);
      border: 1px solid var(--color-border);
    }

    .floating-bag {
      position: fixed;
      bottom: calc(1rem + env(safe-area-inset-bottom, 0px));
      right: 1.25rem;
      background: rgba(17, 17, 20, 0.94);
      backdrop-filter: blur(16px);
      -webkit-backdrop-filter: blur(16px);
      color: #f4f4f6;
      padding: 0.55rem 0.65rem 0.55rem 1.1rem;
      border-radius: 999px;
      border: 1px solid rgba(212, 175, 55, 0.42);
      display: flex;
      align-items: center;
      gap: 1.1rem;
      box-shadow: var(--shadow-float);
      z-index: 45;
    }

    .floating-bag-info { display: flex; flex-direction: column; line-height: 1.2; }
    .floating-count { font-size: 0.72rem; color: var(--color-muted-foreground); }
    .floating-total { font-size: 0.98rem; color: #ffffff; }

    .checkout-link {
      display: inline-flex;
      align-items: center;
      gap: 0.45rem;
      min-height: 44px;
      padding: 0.5rem 1.15rem;
      border-radius: 999px;
      background: var(--color-accent);
      color: #08080a;
      text-decoration: none;
      font-size: 0.86rem;
      font-weight: 700;
      transition: background-color 160ms ease, transform 120ms var(--ease-out);

      &:active { transform: scale(0.96); }
    }

    @media (max-width: 640px) {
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
  readonly allInStockProducts = signal<Product[]>([]);
  readonly selectedCategory = signal<number | null>(null);
  readonly selectedVariantMap = signal<Record<number, number>>({});
  readonly loading = signal(true);
  search = '';

  readonly heroProducts = computed(() => {
    const all = this.allInStockProducts();
    return all.length > 0 ? all : this.products();
  });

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
        if (this.selectedCategory() === null && !this.search.trim()) {
          this.allInStockProducts.set(res.products);
        }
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
