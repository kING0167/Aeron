import { computed, Injectable, signal } from '@angular/core';
import { Product, ProductVariant, StoreSettings } from 'shared';

export interface StoreCartItem {
  variant_id: number;
  product_name: string;
  flavor: string;
  price: number;
  max_stock: number;
  quantity: number;
}

const CART_KEY = 'vape_storefront_cart';

@Injectable({ providedIn: 'root' })
export class CartService {
  private readonly _items = signal<StoreCartItem[]>(this.load());
  readonly settings = signal<StoreSettings | null>(null);

  readonly items = this._items.asReadonly();
  readonly count = computed(() => this._items().reduce((s, i) => s + i.quantity, 0));
  readonly subtotal = computed(() =>
    Math.round(this._items().reduce((s, i) => s + i.price * i.quantity, 0) * 100) / 100,
  );

  readonly deliveryFee = computed(() => {
    const st = this.settings();
    const sub = this.subtotal();
    if (!st || sub <= 0) return 0;
    if (st.free_delivery_threshold > 0 && sub >= st.free_delivery_threshold) return 0;
    return Number(st.delivery_fee || 0);
  });

  readonly total = computed(() => Math.round((this.subtotal() + this.deliveryFee()) * 100) / 100);

  readonly meetsMinOrder = computed(() => {
    const min = Number(this.settings()?.min_order_amount ?? 0);
    return this.subtotal() >= min;
  });

  add(product: Product, variant: ProductVariant): boolean {
    const maxPerItem = Number(this.settings()?.max_qty_per_item ?? 10);
    const avail = Number(variant.inventory?.available ?? 0);
    const cap = Math.min(maxPerItem, avail);
    if (cap <= 0) return false;

    const current = [...this._items()];
    const found = current.find((i) => i.variant_id === variant.id);
    if (found) {
      if (found.quantity >= cap) return false;
      found.quantity++;
      found.max_stock = cap;
    } else {
      current.push({
        variant_id: variant.id,
        product_name: product.name,
        flavor: variant.flavor,
        price: Number(variant.price),
        max_stock: cap,
        quantity: 1,
      });
    }
    this.save(current);
    return true;
  }

  updateQty(variantId: number, delta: number): void {
    const maxPerItem = Number(this.settings()?.max_qty_per_item ?? 10);
    const next = this._items()
      .map((i) =>
        i.variant_id === variantId
          ? { ...i, quantity: Math.min(Math.min(i.max_stock, maxPerItem), i.quantity + delta) }
          : i,
      )
      .filter((i) => i.quantity > 0);
    this.save(next);
  }

  clear(): void {
    this.save([]);
  }

  private save(items: StoreCartItem[]): void {
    this._items.set(items);
    try {
      localStorage.setItem(CART_KEY, JSON.stringify(items));
    } catch {
      // ignore
    }
  }

  private load(): StoreCartItem[] {
    try {
      const raw = localStorage.getItem(CART_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }
}
