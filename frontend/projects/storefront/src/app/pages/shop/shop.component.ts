import { CurrencyPipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { InputTextModule } from 'primeng/inputtext';
import { TagModule } from 'primeng/tag';
import { Category, Product, ProductVariant, StorefrontApiService } from 'shared';
import { CartService } from '../../services/cart.service';

@Component({
  selector: 'app-shop',
  imports: [CurrencyPipe, FormsModule, RouterLink, CardModule, ButtonModule, InputTextModule, TagModule],
  host: {
    '(window:focus)': 'loadCatalog()',
  },
  template: `
    <div class="shop-toolbar">
      <div class="cat-pills">
        <p-button label="All" size="small" [outlined]="selectedCategory() !== null" (onClick)="pickCategory(null)" />
        @for (c of categories(); track c.id) {
          <p-button [label]="c.name" size="small" [outlined]="selectedCategory() !== c.id" (onClick)="pickCategory(c.id)" />
        }
      </div>
      <div class="search-box">
        <input pInputText [(ngModel)]="search" (keyup.enter)="loadCatalog()" placeholder="Search flavor or product..." />
        <p-button icon="pi pi-search" (onClick)="loadCatalog()" />
      </div>
    </div>

    @if (products().length === 0) {
      <p-card>
        <p class="empty">No in-stock products match your filter right now.</p>
      </p-card>
    } @else {
      <div class="product-grid">
        @for (p of products(); track p.id) {
          <p-card styleClass="product-card">
            @if (p.image_url) {
              <img [src]="p.image_url" [alt]="p.name" class="product-img" />
            }
            <div class="card-top">
              <span class="cat-label">{{ p.category?.name }}</span>
              @if (p.brand) { <span class="brand-label">{{ p.brand }}</span> }
            </div>
            <h3>{{ p.name }}</h3>
            @if (p.description) {
              <p class="desc">{{ p.description }}</p>
            }

            <div class="flavors">
              @for (v of p.variants || []; track v.id) {
                <div class="flavor-row">
                  <div>
                    <strong>{{ v.flavor }}</strong>
                    <div class="price">{{ v.price | currency: 'PHP':'symbol':'1.2-2' }}</div>
                  </div>
                  <p-button label="Add" icon="pi pi-plus" size="small" (onClick)="addToCart(p, v)" />
                </div>
              }
            </div>
          </p-card>
        }
      </div>
    }

    @if (cart.count() > 0) {
      <div class="floating-cart">
        <span><strong>{{ cart.count() }} item(s)</strong> · {{ cart.subtotal() | currency: 'PHP':'symbol':'1.2-2' }}</span>
        <a routerLink="/checkout">
          <p-button label="Proceed to Checkout" icon="pi pi-arrow-right" iconPos="right" size="small" />
        </a>
      </div>
    }
  `,
  styles: `
    .shop-toolbar { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.75rem; margin-bottom: 1.5rem; }
    .cat-pills, .search-box { display: flex; gap: 0.45rem; flex-wrap: wrap; align-items: center; }
    .product-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 1.25rem; }
    .product-img { width: 100%; height: 180px; object-fit: cover; border-radius: 8px; margin-bottom: 0.75rem; }
    .card-top { display: flex; justify-content: space-between; font-size: 0.78rem; color: #64748b; margin-bottom: 0.25rem; }
    h3 { margin: 0 0 0.35rem; font-size: 1.05rem; }
    .desc { margin: 0 0 0.85rem; font-size: 0.85rem; color: #475569; }
    .flavors { display: flex; flex-direction: column; gap: 0.55rem; }
    .flavor-row { display: flex; justify-content: space-between; align-items: center; padding: 0.5rem 0.65rem; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; }
    .price { font-size: 0.85rem; color: #059669; font-weight: 600; }
    .empty { text-align: center; color: #64748b; padding: 2rem 0; margin: 0; }
    .floating-cart { position: fixed; bottom: 1.25rem; right: 1.25rem; background: #0f172a; color: #f8fafc; padding: 0.75rem 1rem; border-radius: 12px; display: flex; align-items: center; gap: 1rem; box-shadow: 0 10px 25px rgba(15, 23, 42, 0.25); z-index: 40; }
  `,
})
export class ShopComponent implements OnInit {
  private readonly api = inject(StorefrontApiService);
  private readonly toast = inject(MessageService);
  readonly cart = inject(CartService);

  readonly categories = signal<Category[]>([]);
  readonly products = signal<Product[]>([]);
  readonly selectedCategory = signal<number | null>(null);
  search = '';

  ngOnInit(): void {
    this.loadCatalog();
  }

  pickCategory(id: number | null): void {
    this.selectedCategory.set(id);
    this.loadCatalog();
  }

  loadCatalog(): void {
    this.api.getCatalog(this.selectedCategory() ?? undefined, this.search).subscribe((res) => {
      this.categories.set(res.categories);
      this.products.set(res.products);
    });
  }

  addToCart(p: Product, v: ProductVariant): void {
    const ok = this.cart.add(p, v);
    if (ok) {
      this.toast.add({ severity: 'success', summary: 'Added to Cart', detail: `${p.name} (${v.flavor})` });
    } else {
      this.toast.add({ severity: 'warn', summary: 'Limit Reached', detail: 'Reached available stock or max qty per order.' });
    }
  }
}
