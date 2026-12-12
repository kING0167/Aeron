import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { AdminApiService, InventoryRecord, Order, PosShift } from 'shared';

interface CartLine {
  variant_id: number;
  label: string;
  price: number;
  max: number;
  quantity: number;
}

@Component({
  selector: 'app-pos',
  imports: [
    CurrencyPipe,
    DatePipe,
    FormsModule,
    CardModule,
    ButtonModule,
    InputTextModule,
    InputNumberModule,
    SelectModule,
    DialogModule,
    TagModule,
    TableModule,
  ],
  template: `
    <div class="pos-header">
      <div>
        <h2>In-Store POS</h2>
        @if (shift(); as s) {
          <div class="shift-meta">
            <p-tag value="SHIFT OPEN" severity="success" />
            <span>Opened: {{ s.opened_at | date: 'shortTime' }}</span>
            <span>Opening: {{ s.opening_cash | currency: 'PHP':'symbol':'1.2-2' }}</span>
            @if (shiftSummary(); as sum) {
              <span>Sales: <strong>{{ sum.total_sales | currency: 'PHP':'symbol':'1.2-2' }}</strong> ({{ sum.orders_count }})</span>
              <span>Expected Cash: <strong>{{ sum.expected_cash | currency: 'PHP':'symbol':'1.2-2' }}</strong></span>
            }
          </div>
        } @else {
          <p-tag value="NO ACTIVE SHIFT" severity="warn" />
        }
      </div>
      <div class="actions">
        @if (!shift()) {
          <p-button label="Open Shift" icon="pi pi-play" (onClick)="openShiftDialog = true" />
        } @else {
          <p-button label="Close Shift (EOD)" icon="pi pi-lock" severity="warn" (onClick)="prepareCloseShift()" />
        }
      </div>
    </div>

    @if (shift()) {
      <div class="pos-layout">
        <!-- Product picker -->
        <p-card header="Products & Flavors">
          <div class="search-bar">
            <input pInputText [(ngModel)]="search" (input)="filterItems()" placeholder="Search product, flavor, or SKU..." fluid />
          </div>
          <div class="product-grid">
            @for (row of filteredInventory(); track row.variant_id) {
              <button
                type="button"
                class="product-tile"
                [disabled]="row.available <= 0"
                (click)="addToCart(row)"
              >
                <div class="tile-name">{{ row.variant?.product?.name }}</div>
                <div class="tile-flavor">{{ row.variant?.flavor }}</div>
                <div class="tile-bottom">
                  <strong>{{ row.variant?.price | currency: 'PHP':'symbol':'1.2-2' }}</strong>
                  <span class="stock-pill" [class.empty]="row.available <= 0">{{ row.available }} avail</span>
                </div>
              </button>
            }
          </div>
        </p-card>

        <!-- Cart & Checkout -->
        <p-card header="Current Sale">
          @if (cart().length === 0) {
            <p class="empty-cart">Tap products on the left to add them to this sale.</p>
          } @else {
            <div class="cart-lines">
              @for (line of cart(); track line.variant_id) {
                <div class="cart-row">
                  <div class="cart-label">
                    <strong>{{ line.label }}</strong>
                    <div class="muted">{{ line.price | currency: 'PHP':'symbol':'1.2-2' }} each</div>
                  </div>
                  <div class="qty-controls">
                    <p-button icon="pi pi-minus" [text]="true" size="small" (onClick)="changeQty(line.variant_id, -1)" />
                    <span>{{ line.quantity }}</span>
                    <p-button icon="pi pi-plus" [text]="true" size="small" (onClick)="changeQty(line.variant_id, 1)" />
                  </div>
                  <strong>{{ line.price * line.quantity | currency: 'PHP':'symbol':'1.2-2' }}</strong>
                </div>
              }
            </div>

            <div class="section">
              <label>Manual Discount</label>
              <div class="discount-row">
                <p-select
                  [options]="discountOptions"
                  [(ngModel)]="discountType"
                  optionLabel="label"
                  optionValue="value"
                />
                @if (discountType) {
                  <p-inputnumber [(ngModel)]="discountValue" [min]="0" [placeholder]="discountType === 'percent' ? '%' : 'PHP'" />
                }
              </div>
            </div>

            <div class="totals-box">
              <div class="t-row"><span>Subtotal</span><span>{{ subtotal() | currency: 'PHP':'symbol':'1.2-2' }}</span></div>
              @if (discountAmount() > 0) {
                <div class="t-row"><span>Discount</span><span>-{{ discountAmount() | currency: 'PHP':'symbol':'1.2-2' }}</span></div>
              }
              <div class="t-row grand"><span>Total</span><span>{{ grandTotal() | currency: 'PHP':'symbol':'1.2-2' }}</span></div>
            </div>

            <div class="section">
              <div class="pay-header">
                <label>Payments (Split Allowed)</label>
                <p-button label="+ Split" size="small" [text]="true" (onClick)="addPaymentRow()" />
              </div>
              @for (p of payments; track $index) {
                <div class="pay-row">
                  <p-select [options]="paymentMethods" [(ngModel)]="p.method" optionLabel="label" optionValue="value" />
                  <p-inputnumber [(ngModel)]="p.amount" mode="currency" currency="PHP" />
                  @if (payments.length > 1) {
                    <p-button icon="pi pi-times" severity="danger" [text]="true" (onClick)="payments.splice($index, 1)" />
                  }
                </div>
              }
              <div class="pay-summary">
                <span>Paid: {{ totalPaid() | currency: 'PHP':'symbol':'1.2-2' }}</span>
                @if (changeDue() > 0) {
                  <strong>Change: {{ changeDue() | currency: 'PHP':'symbol':'1.2-2' }}</strong>
                }
              </div>
            </div>

            <div class="section grid-2">
              <input pInputText [(ngModel)]="customerName" placeholder="Customer name (optional)" />
              <input pInputText [(ngModel)]="customerPhone" placeholder="Phone (optional)" />
            </div>

            <div class="checkout-actions">
              <p-button label="Clear" severity="secondary" [outlined]="true" (onClick)="clearCart()" />
              <p-button
                label="Complete Sale"
                icon="pi pi-check"
                [loading]="submitting()"
                [disabled]="totalPaid() + 0.001 < grandTotal() || submitting()"
                (onClick)="completeSale()"
              />
            </div>
          }
        </p-card>
      </div>
    }

    <!-- Open Shift Dialog -->
    <p-dialog [(visible)]="openShiftDialog" header="Open POS Shift" [modal]="true" [style]="{ width: '400px' }">
      <div class="form-stack">
        <div class="field">
          <label>Opening Cash Drawer (PHP)</label>
          <p-inputnumber [(ngModel)]="openingCash" mode="currency" currency="PHP" [min]="0" fluid />
        </div>
        <div class="field">
          <label>Notes</label>
          <input pInputText [(ngModel)]="shiftNotes" fluid />
        </div>
      </div>
      <ng-template #footer>
        <p-button label="Cancel" severity="secondary" [text]="true" (onClick)="openShiftDialog = false" />
        <p-button label="Open Shift" icon="pi pi-play" (onClick)="openShift()" />
      </ng-template>
    </p-dialog>

    <!-- Close Shift Dialog -->
    <p-dialog [(visible)]="closeShiftDialog" header="End-of-Day Shift Closing" [modal]="true" [style]="{ width: '420px' }">
      <div class="form-stack">
        @if (shiftSummary(); as sum) {
          <div class="t-row"><span>Expected Cash in Drawer</span><strong>{{ sum.expected_cash | currency: 'PHP':'symbol':'1.2-2' }}</strong></div>
        }
        <div class="field">
          <label>Actual Counted Cash (PHP)</label>
          <p-inputnumber [(ngModel)]="countedCash" mode="currency" currency="PHP" [min]="0" fluid />
        </div>
        <div class="field">
          <label>Closing Notes</label>
          <input pInputText [(ngModel)]="shiftNotes" fluid />
        </div>
      </div>
      <ng-template #footer>
        <p-button label="Cancel" severity="secondary" [text]="true" (onClick)="closeShiftDialog = false" />
        <p-button label="Close Shift" severity="warn" icon="pi pi-lock" (onClick)="closeShift()" />
      </ng-template>
    </p-dialog>

    <!-- On-Screen Receipt Dialog -->
    <p-dialog [(visible)]="receiptDialog" header="Order Receipt" [modal]="true" [style]="{ width: '420px' }">
      @if (lastReceipt(); as r) {
        <div class="receipt">
          <div class="receipt-head">
            <strong>{{ r.order_number }}</strong>
            <div class="muted">{{ r.created_at | date: 'medium' }}</div>
          </div>
          @for (i of r.items || []; track i.id) {
            <div class="t-row">
              <span>{{ i.quantity }}× {{ i.product_name_snapshot }} ({{ i.flavor_snapshot }})</span>
              <span>{{ i.line_total | currency: 'PHP':'symbol':'1.2-2' }}</span>
            </div>
          }
          <hr />
          <div class="t-row"><span>Subtotal</span><span>{{ r.subtotal | currency: 'PHP':'symbol':'1.2-2' }}</span></div>
          @if (+r.discount > 0) {
            <div class="t-row"><span>Discount</span><span>-{{ r.discount | currency: 'PHP':'symbol':'1.2-2' }}</span></div>
          }
          <div class="t-row grand"><span>Total Paid</span><span>{{ r.total | currency: 'PHP':'symbol':'1.2-2' }}</span></div>
        </div>
      }
      <ng-template #footer>
        <p-button label="Done" icon="pi pi-check" (onClick)="receiptDialog = false" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .pos-header { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 1rem; margin-bottom: 1.25rem; h2 { margin: 0 0 0.35rem; } }
    .shift-meta { display: flex; gap: 0.9rem; align-items: center; flex-wrap: wrap; font-size: 0.88rem; color: var(--text-secondary); }
    .pos-layout { display: grid; grid-template-columns: 1.4fr 1fr; gap: 1.25rem; align-items: start; }
    @media (max-width: 960px) { .pos-layout { grid-template-columns: 1fr; } }
    .search-bar { margin-bottom: 0.85rem; }
    .product-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(165px, 1fr)); gap: 0.65rem; max-height: 62vh; overflow-y: auto; }
    .product-tile { border: 1px solid #e2e8f0; background: #fff; border-radius: 10px; padding: 0.75rem; text-align: left; cursor: pointer; display: flex; flex-direction: column; gap: 0.3rem; transition: border-color 0.15s; &:hover:not(:disabled) { border-color: #10b981; background: #f0fdf4; } &:disabled { opacity: 0.45; cursor: not-allowed; } }
    .tile-name { font-weight: 600; font-size: 0.9rem; color: #0f172a; }
    .tile-flavor { font-size: 0.82rem; color: #475569; }
    .tile-bottom { margin-top: auto; display: flex; justify-content: space-between; align-items: center; padding-top: 0.4rem; }
    .stock-pill { font-size: 0.75rem; padding: 0.1rem 0.4rem; border-radius: 999px; background: #e2e8f0; color: #334155; &.empty { background: #fee2e2; color: #b91c1c; } }
    .empty-cart { color: var(--text-secondary); text-align: center; padding: 2rem 0; }
    .cart-lines { display: flex; flex-direction: column; gap: 0.6rem; margin-bottom: 1rem; }
    .cart-row { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; padding-bottom: 0.5rem; border-bottom: 1px solid #f1f5f9; }
    .cart-label { flex: 1; font-size: 0.88rem; }
    .qty-controls { display: flex; align-items: center; gap: 0.25rem; }
    .section { margin-top: 0.85rem; display: flex; flex-direction: column; gap: 0.4rem; label { font-size: 0.82rem; font-weight: 600; } }
    .discount-row, .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 0.5rem; }
    .totals-box { margin-top: 0.85rem; padding: 0.75rem; background: #f8fafc; border-radius: 8px; display: flex; flex-direction: column; gap: 0.35rem; }
    .t-row { display: flex; justify-content: space-between; font-size: 0.9rem; &.grand { font-size: 1.05rem; font-weight: 700; padding-top: 0.35rem; border-top: 1px solid #e2e8f0; } }
    .pay-header, .pay-summary { display: flex; justify-content: space-between; align-items: center; font-size: 0.88rem; }
    .pay-row { display: grid; grid-template-columns: 1fr 1.2fr auto; gap: 0.4rem; align-items: center; }
    .checkout-actions { display: flex; justify-content: space-between; margin-top: 1rem; }
    .muted { font-size: 0.78rem; color: var(--text-secondary); }
    .form-stack { display: flex; flex-direction: column; gap: 0.85rem; }
    .field { display: flex; flex-direction: column; gap: 0.3rem; label { font-size: 0.85rem; font-weight: 600; } }
    .receipt { display: flex; flex-direction: column; gap: 0.45rem; }
    .receipt-head { text-align: center; margin-bottom: 0.5rem; }
  `,
})
export class PosComponent implements OnInit {
  private readonly api = inject(AdminApiService);
  private readonly toast = inject(MessageService);

  readonly shift = signal<PosShift | null>(null);
  readonly shiftSummary = signal<any>(null);
  readonly inventory = signal<InventoryRecord[]>([]);
  readonly filteredInventory = signal<InventoryRecord[]>([]);
  readonly cart = signal<CartLine[]>([]);
  readonly submitting = signal(false);
  readonly lastReceipt = signal<Order | null>(null);

  search = '';
  discountType: 'fixed' | 'percent' | null = null;
  discountValue = 0;
  customerName = '';
  customerPhone = '';
  payments: Array<{ method: string; amount: number }> = [{ method: 'cash', amount: 0 }];

  openShiftDialog = false;
  closeShiftDialog = false;
  receiptDialog = false;
  openingCash = 1000;
  countedCash = 0;
  shiftNotes = '';

  readonly discountOptions = [
    { label: 'No Discount', value: null },
    { label: 'Fixed (PHP)', value: 'fixed' },
    { label: 'Percent (%)', value: 'percent' },
  ];

  readonly paymentMethods = [
    { label: 'Cash', value: 'cash' },
    { label: 'GCash', value: 'gcash' },
    { label: 'Maya', value: 'maya' },
    { label: 'Bank', value: 'bank_transfer' },
  ];

  readonly subtotal = computed(() =>
    this.cart().reduce((sum, l) => sum + l.price * l.quantity, 0),
  );

  readonly discountAmount = computed(() => {
    const sub = this.subtotal();
    if (!this.discountType || !this.discountValue) return 0;
    if (this.discountType === 'fixed') return Math.min(sub, Number(this.discountValue));
    return Math.round(sub * (Math.min(100, Number(this.discountValue)) / 100) * 100) / 100;
  });

  readonly grandTotal = computed(() => Math.max(0, Math.round((this.subtotal() - this.discountAmount()) * 100) / 100));

  totalPaid(): number {
    return this.payments.reduce((sum, p) => sum + Number(p.amount || 0), 0);
  }

  changeDue(): number {
    return Math.max(0, Math.round((this.totalPaid() - this.grandTotal()) * 100) / 100);
  }

  ngOnInit(): void {
    this.loadState();
  }

  loadState(): void {
    this.api.getCurrentShift().subscribe((res) => {
      this.shift.set(res.shift);
      this.shiftSummary.set(res.summary);
    });
    this.api.getInventory().subscribe((res) => {
      this.inventory.set(res.data);
      this.filterItems();
    });
  }

  filterItems(): void {
    const q = this.search.trim().toLowerCase();
    if (!q) {
      this.filteredInventory.set(this.inventory());
      return;
    }
    this.filteredInventory.set(
      this.inventory().filter((r) => {
        const text = `${r.variant?.product?.name ?? ''} ${r.variant?.flavor ?? ''} ${r.variant?.sku ?? ''}`.toLowerCase();
        return text.includes(q);
      }),
    );
  }

  addToCart(row: InventoryRecord): void {
    const current = [...this.cart()];
    const existing = current.find((c) => c.variant_id === row.variant_id);
    if (existing) {
      if (existing.quantity < row.available) existing.quantity++;
    } else {
      current.push({
        variant_id: row.variant_id,
        label: `${row.variant?.product?.name} (${row.variant?.flavor})`,
        price: Number(row.variant?.price ?? 0),
        max: row.available,
        quantity: 1,
      });
    }
    this.cart.set(current);
    if (this.payments.length === 1) {
      this.payments[0].amount = this.grandTotal();
    }
  }

  changeQty(variantId: number, delta: number): void {
    const updated = this.cart()
      .map((l) => (l.variant_id === variantId ? { ...l, quantity: Math.min(l.max, l.quantity + delta) } : l))
      .filter((l) => l.quantity > 0);
    this.cart.set(updated);
    if (this.payments.length === 1) {
      this.payments[0].amount = this.grandTotal();
    }
  }

  addPaymentRow(): void {
    const remaining = Math.max(0, this.grandTotal() - this.totalPaid());
    this.payments.push({ method: 'gcash', amount: remaining });
  }

  clearCart(): void {
    this.cart.set([]);
    this.discountType = null;
    this.discountValue = 0;
    this.customerName = '';
    this.customerPhone = '';
    this.payments = [{ method: 'cash', amount: 0 }];
  }

  completeSale(): void {
    this.submitting.set(true);
    this.api
      .createPosSale({
        items: this.cart().map((l) => ({ variant_id: l.variant_id, quantity: l.quantity })),
        payments: this.payments.filter((p) => Number(p.amount) > 0),
        discount_type: this.discountType,
        discount_value: this.discountType ? this.discountValue : null,
        customer_name: this.customerName || undefined,
        customer_phone: this.customerPhone || undefined,
      })
      .subscribe({
        next: (res) => {
          this.submitting.set(false);
          this.lastReceipt.set(res.data);
          this.receiptDialog = true;
          this.clearCart();
          this.loadState();
          this.toast.add({ severity: 'success', summary: 'Sale Complete', detail: `Receipt ${res.data.order_number}` });
        },
        error: (err) => {
          this.submitting.set(false);
          this.toast.add({ severity: 'error', summary: 'Sale Failed', detail: err.error?.message || 'Check stock and payments.' });
        },
      });
  }

  openShift(): void {
    this.api.openShift(this.openingCash, this.shiftNotes || undefined).subscribe({
      next: () => {
        this.openShiftDialog = false;
        this.shiftNotes = '';
        this.toast.add({ severity: 'success', summary: 'Shift Opened', detail: 'POS is ready for sales.' });
        this.loadState();
      },
      error: (err) => this.toast.add({ severity: 'error', summary: 'Error', detail: err.error?.message || 'Unable to open shift.' }),
    });
  }

  prepareCloseShift(): void {
    this.countedCash = Number(this.shiftSummary()?.expected_cash ?? 0);
    this.closeShiftDialog = true;
  }

  closeShift(): void {
    const s = this.shift();
    if (!s) return;
    this.api.closeShift(s.id, this.countedCash, this.shiftNotes || undefined).subscribe({
      next: (res) => {
        this.closeShiftDialog = false;
        this.toast.add({
          severity: 'info',
          summary: 'Shift Closed',
          detail: `Variance: PHP ${res.data.variance}`,
        });
        this.loadState();
      },
      error: (err) => this.toast.add({ severity: 'error', summary: 'Error', detail: err.error?.message || 'Failed.' }),
    });
  }
}
