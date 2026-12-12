import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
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
    ButtonModule,
    InputTextModule,
    InputNumberModule,
    SelectModule,
    DialogModule,
    TagModule,
    TableModule,
  ],
  template: `
    <!-- Shift Status Bar -->
    <section class="shift-banner" [class.open]="!!shift()">
      <div class="shift-left">
        <div class="shift-title-row">
          <h1>In-Store POS Terminal</h1>
          @if (shift()) {
            <span class="shift-badge open"><span class="dot"></span> SHIFT OPEN</span>
          } @else {
            <span class="shift-badge closed">SHIFT CLOSED</span>
          }
        </div>
        @if (shift(); as s) {
          <div class="shift-metrics">
            <span>Opened {{ s.opened_at | date: 'shortTime' }}</span>
            <span>Opening <strong class="mono">{{ s.opening_cash | currency: 'PHP':'symbol':'1.2-2' }}</strong></span>
            @if (shiftSummary(); as sum) {
              <span>Sales <strong class="mono">{{ sum.total_sales | currency: 'PHP':'symbol':'1.2-2' }}</strong> ({{ sum.orders_count }})</span>
              <span>Expected Drawer <strong class="mono">{{ sum.expected_cash | currency: 'PHP':'symbol':'1.2-2' }}</strong></span>
            }
          </div>
        } @else {
          <p class="shift-sub">Open a cash-drawer shift to start ringing up counter sales.</p>
        }
      </div>

      <div>
        @if (!shift()) {
          <p-button label="Open Shift" icon="pi pi-play" (onClick)="openShiftDialog = true" />
        } @else {
          <p-button label="Close Shift (EOD)" icon="pi pi-lock" severity="warn" (onClick)="prepareCloseShift()" />
        }
      </div>
    </section>

    @if (!shift()) {
      <!-- Purposeful Closed-Shift Workspace (no blank canvas!) -->
      <div class="closed-grid">
        <section class="ops-panel start-card">
          <div class="start-icon"><i class="pi pi-calculator" aria-hidden="true"></i></div>
          <h2>Ready for Counter Sales</h2>
          <p>
            Opening a shift records your starting cash drawer, enables split payments (Cash, GCash,
            Maya, Bank), manual discounts, and automatically calculates your end-of-day cash variance.
          </p>
          <p-button label="Open Shift & Start Selling" icon="pi pi-play" (onClick)="openShiftDialog = true" />
        </section>

        <section class="ops-panel">
          <div class="panel-head">
            <h2>Recent Shifts &amp; EOD Closings</h2>
          </div>
          @if (pastShifts().length === 0) {
            <div class="empty-box">
              <i class="pi pi-clock" aria-hidden="true"></i>
              <strong>No previous shifts yet</strong>
              <p>Closed shift summaries and cash drawer variance logs will appear here.</p>
            </div>
          } @else {
            <div class="desktop-table">
              <p-table [value]="pastShifts()" styleClass="p-datatable-sm">
                <ng-template #header>
                  <tr><th>Opened</th><th>Closed</th><th>Opening</th><th>Expected</th><th>Counted</th><th>Variance</th><th style="width: 72px">Action</th></tr>
                </ng-template>
                <ng-template #body let-sh>
                  <tr>
                    <td>{{ sh.opened_at | date: 'short' }}</td>
                    <td>{{ sh.closed_at ? (sh.closed_at | date: 'short') : 'Open' }}</td>
                    <td class="mono">{{ sh.opening_cash | currency: 'PHP':'symbol':'1.2-2' }}</td>
                    <td class="mono">{{ sh.expected_cash != null ? (sh.expected_cash | currency: 'PHP':'symbol':'1.2-2') : '—' }}</td>
                    <td class="mono">{{ sh.counted_cash != null ? (sh.counted_cash | currency: 'PHP':'symbol':'1.2-2') : '—' }}</td>
                    <td>
                      @if (sh.variance != null) {
                        <p-tag
                          [value]="'₱' + sh.variance"
                          [severity]="+sh.variance === 0 ? 'success' : +sh.variance > 0 ? 'info' : 'danger'"
                        />
                      } @else { — }
                    </td>
                    <td>
                      <p-button
                        icon="pi pi-trash"
                        severity="danger"
                        [text]="true"
                        size="small"
                        [disabled]="!sh.closed_at"
                        [ariaLabel]="'Delete shift ' + sh.id"
                        (onClick)="deleteShift(sh)"
                      />
                    </td>
                  </tr>
                </ng-template>
              </p-table>
            </div>

            <div class="mobile-cards">
              @for (sh of pastShifts(); track sh.id) {
                <div class="shift-card">
                  <div class="shift-card-top">
                    <div class="shift-times">
                      <strong>{{ sh.opened_at | date: 'short' }}</strong>
                      <span class="muted">Closed: {{ sh.closed_at ? (sh.closed_at | date: 'shortTime') : 'Open' }}</span>
                    </div>
                    @if (sh.variance != null) {
                      <p-tag
                        [value]="'Var ₱' + sh.variance"
                        [severity]="+sh.variance === 0 ? 'success' : +sh.variance > 0 ? 'info' : 'danger'"
                      />
                    } @else {
                      <p-tag value="Open" severity="info" />
                    }
                  </div>
                  <div class="shift-nums">
                    <div>
                      <span class="muted">Opening</span>
                      <strong class="mono">{{ sh.opening_cash | currency: 'PHP':'symbol':'1.2-2' }}</strong>
                    </div>
                    <div>
                      <span class="muted">Expected</span>
                      <strong class="mono">{{ sh.expected_cash != null ? (sh.expected_cash | currency: 'PHP':'symbol':'1.2-2') : '—' }}</strong>
                    </div>
                    <div>
                      <span class="muted">Counted</span>
                      <strong class="mono">{{ sh.counted_cash != null ? (sh.counted_cash | currency: 'PHP':'symbol':'1.2-2') : '—' }}</strong>
                    </div>
                  </div>
                  @if (sh.closed_at) {
                    <div class="m-card-actions">
                      <p-button label="Delete Shift" icon="pi pi-trash" size="small" severity="danger" [text]="true" (onClick)="deleteShift(sh)" />
                    </div>
                  }
                </div>
              }
            </div>
          }
        </section>
      </div>
    } @else {
      <div class="pos-layout">
        <!-- Product Picker -->
        <section class="ops-panel picker-panel">
          <div class="search-wrap">
            <i class="pi pi-search" aria-hidden="true"></i>
            <input
              pInputText
              [(ngModel)]="search"
              (input)="filterItems()"
              placeholder="Search product, flavor, or SKU..."
              fluid
            />
          </div>

          <div class="product-grid">
            @for (row of filteredInventory(); track row.variant_id) {
              <button
                type="button"
                class="product-tile"
                [class.low]="row.available > 0 && row.available <= (row.variant?.low_stock_threshold ?? 5)"
                [disabled]="row.available <= 0"
                (click)="addToCart(row)"
              >
                <div class="tile-top">
                  <span class="tile-sku mono">{{ row.variant?.sku }}</span>
                  <span class="stock-pill mono" [class.empty]="row.available <= 0" [class.low-pill]="row.available > 0 && row.available <= (row.variant?.low_stock_threshold ?? 5)">
                    {{ row.available }}
                  </span>
                </div>
                <div class="tile-name">{{ row.variant?.product?.name }}</div>
                <div class="tile-flavor">{{ row.variant?.flavor }}</div>
                <div class="tile-price mono">{{ row.variant?.price | currency: 'PHP':'symbol':'1.2-2' }}</div>
              </button>
            } @empty {
              <p class="empty-msg">No matching products found.</p>
            }
          </div>
        </section>

        <!-- Sale Cart Rail -->
        <aside class="ops-panel cart-panel">
          <div class="cart-head">
            <h2>Current Sale</h2>
            @if (cart().length > 0) {
              <button type="button" class="clear-link" (click)="clearCart()">Clear</button>
            }
          </div>

          @if (cart().length === 0) {
            <div class="empty-cart">
              <i class="pi pi-shopping-cart" aria-hidden="true"></i>
              <p>Tap items on the left to add them to the counter ticket.</p>
            </div>
          } @else {
            <div class="cart-lines">
              @for (line of cart(); track line.variant_id) {
                <div class="cart-row">
                  <div class="cart-label">
                    <strong>{{ line.label }}</strong>
                    <div class="muted mono">{{ line.price | currency: 'PHP':'symbol':'1.2-2' }} ea</div>
                  </div>
                  <div class="qty-stepper">
                    <button type="button" (click)="changeQty(line.variant_id, -1)" aria-label="Decrease quantity">
                      <i class="pi pi-minus" aria-hidden="true"></i>
                    </button>
                    <span class="mono">{{ line.quantity }}</span>
                    <button type="button" (click)="changeQty(line.variant_id, 1)" aria-label="Increase quantity">
                      <i class="pi pi-plus" aria-hidden="true"></i>
                    </button>
                  </div>
                  <strong class="mono line-sub">{{ line.price * line.quantity | currency: 'PHP':'symbol':'1.2-2' }}</strong>
                </div>
              }
            </div>

            <div class="section">
              <label>Manual Discount</label>
              <div class="grid-2">
                <p-select [options]="discountOptions" [(ngModel)]="discountType" optionLabel="label" optionValue="value" fluid />
                @if (discountType) {
                  <p-inputnumber [(ngModel)]="discountValue" [min]="0" [placeholder]="discountType === 'percent' ? '%' : 'PHP'" fluid />
                }
              </div>
            </div>

            <div class="totals-box">
              <div class="t-row"><span>Subtotal</span><span class="mono">{{ subtotal() | currency: 'PHP':'symbol':'1.2-2' }}</span></div>
              @if (discountAmount() > 0) {
                <div class="t-row disc"><span>Discount</span><span class="mono">-{{ discountAmount() | currency: 'PHP':'symbol':'1.2-2' }}</span></div>
              }
              <div class="t-row grand"><span>Total Due</span><span class="mono">{{ grandTotal() | currency: 'PHP':'symbol':'1.2-2' }}</span></div>
            </div>

            <div class="section">
              <div class="pay-head">
                <label>Tendered Payments (Split Allowed)</label>
                <p-button label="+ Split" size="small" [text]="true" (onClick)="addPaymentRow()" />
              </div>
              @for (p of payments; track $index) {
                <div class="pay-row">
                  <p-select [options]="paymentMethods" [(ngModel)]="p.method" optionLabel="label" optionValue="value" fluid />
                  <p-inputnumber [(ngModel)]="p.amount" mode="currency" currency="PHP" fluid />
                  @if (payments.length > 1) {
                    <p-button icon="pi pi-times" severity="danger" [text]="true" ariaLabel="Remove payment row" (onClick)="payments.splice($index, 1)" />
                  }
                </div>
              }
              @if (changeDue() > 0) {
                <div class="change-banner">
                  <span>Change Due</span>
                  <strong class="mono">{{ changeDue() | currency: 'PHP':'symbol':'1.2-2' }}</strong>
                </div>
              }
            </div>

            <div class="section grid-2">
              <input pInputText [(ngModel)]="customerName" placeholder="Customer (optional)" fluid />
              <input pInputText type="tel" inputmode="tel" [(ngModel)]="customerPhone" placeholder="Phone (optional)" fluid />
            </div>

            <p-button
              label="Complete Sale & Print Receipt"
              icon="pi pi-check"
              [loading]="submitting()"
              [disabled]="totalPaid() + 0.001 < grandTotal() || submitting()"
              (onClick)="completeSale()"
              fluid
            />
          }
        </aside>
      </div>
    }

    <!-- Open Shift Dialog -->
    <p-dialog [(visible)]="openShiftDialog" header="Open POS Shift" [modal]="true" [style]="{ width: '400px', maxWidth: '94vw' }">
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
    <p-dialog [(visible)]="closeShiftDialog" header="End-of-Day Cash Count" [modal]="true" [style]="{ width: '420px', maxWidth: '94vw' }">
      <div class="form-stack">
        @if (shiftSummary(); as sum) {
          <div class="expected-box">
            <span>Expected Cash in Drawer</span>
            <strong class="mono">{{ sum.expected_cash | currency: 'PHP':'symbol':'1.2-2' }}</strong>
          </div>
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

    <!-- Thermal-Style Receipt Modal -->
    <p-dialog [(visible)]="receiptDialog" header="Counter Receipt" [modal]="true" [style]="{ width: '400px', maxWidth: '94vw' }">
      @if (lastReceipt(); as r) {
        <div class="receipt mono">
          <div class="receipt-head">
            <strong>VAPE HUB PH</strong>
            <div>{{ r.order_number }}</div>
            <div class="muted">{{ r.created_at | date: 'medium' }}</div>
          </div>
          <div class="r-dash"></div>
          @for (i of r.items || []; track i.id) {
            <div class="t-row">
              <span>{{ i.quantity }}× {{ i.product_name_snapshot }} ({{ i.flavor_snapshot }})</span>
              <span>{{ i.line_total | currency: 'PHP':'symbol':'1.2-2' }}</span>
            </div>
          }
          <div class="r-dash"></div>
          <div class="t-row"><span>Subtotal</span><span>{{ r.subtotal | currency: 'PHP':'symbol':'1.2-2' }}</span></div>
          @if (+r.discount > 0) {
            <div class="t-row"><span>Discount</span><span>-{{ r.discount | currency: 'PHP':'symbol':'1.2-2' }}</span></div>
          }
          <div class="t-row grand"><span>TOTAL PAID</span><span>{{ r.total | currency: 'PHP':'symbol':'1.2-2' }}</span></div>
        </div>
      }
      <ng-template #footer>
        <p-button label="New Sale" icon="pi pi-check" (onClick)="receiptDialog = false" fluid />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .shift-banner {
      background: #0b1120; color: #f8fafc; border-radius: var(--radius-md); padding: 1.15rem 1.35rem;
      margin-bottom: 1.25rem; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 1rem;
      h1 { margin: 0; font-size: 1.35rem; }
    }

    .shift-title-row { display: flex; align-items: center; gap: 0.75rem; flex-wrap: wrap; }
    .shift-badge {
      display: inline-flex; align-items: center; gap: 0.4rem; padding: 0.22rem 0.65rem; border-radius: 999px;
      font-size: 0.72rem; font-weight: 700; letter-spacing: 0.05em;
      &.open { background: rgba(16, 185, 129, 0.18); color: #34d399; .dot { width: 6px; height: 6px; border-radius: 999px; background: #10b981; } }
      &.closed { background: rgba(245, 158, 11, 0.2); color: #fbbf24; }
    }

    .shift-metrics { display: flex; gap: 1.15rem; flex-wrap: wrap; margin-top: 0.4rem; font-size: 0.84rem; color: #cbd5e1; strong { color: #ffffff; } }
    .shift-sub { margin: 0.3rem 0 0; font-size: 0.84rem; color: #94a3b8; }

    .closed-grid { display: grid; grid-template-columns: 360px minmax(0, 1fr); gap: 1.25rem; align-items: start; }
    @media (max-width: 960px) { .closed-grid { grid-template-columns: minmax(0, 1fr); } }

    .ops-panel { min-width: 0; max-width: 100%; overflow: hidden; }
    .desktop-table { overflow-x: auto; }

    .shift-card {
      padding: 0.75rem; border: 1px solid var(--surface-border); border-radius: 9px; background: #f8fafc;
      display: flex; flex-direction: column; gap: 0.55rem;
    }
    .shift-card-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 0.5rem; flex-wrap: wrap; }
    .shift-times { display: flex; flex-direction: column; gap: 0.1rem; strong { font-size: 0.88rem; } }
    .shift-nums {
      display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.45rem;
      padding-top: 0.5rem; border-top: 1px solid var(--surface-border);
      div { display: flex; flex-direction: column; gap: 0.15rem; strong { font-size: 0.82rem; } }
    }

    .start-card {
      display: flex; flex-direction: column; align-items: flex-start; gap: 0.75rem; padding: 1.5rem;
      h2 { margin: 0; font-size: 1.15rem; }
      p { margin: 0; font-size: 0.86rem; color: var(--text-secondary); line-height: 1.55; }
    }

    .start-icon {
      width: 44px; height: 44px; border-radius: 11px; background: #eff6ff; color: #1e40af;
      display: inline-flex; align-items: center; justify-content: center; font-size: 1.2rem;
    }

    .panel-head { margin-bottom: 0.85rem; h2 { margin: 0; font-size: 1rem; } }

    .pos-layout { display: grid; grid-template-columns: minmax(0, 1.45fr) minmax(0, 1fr); gap: 1.25rem; align-items: start; }
    @media (max-width: 1020px) { .pos-layout { grid-template-columns: minmax(0, 1fr); } }

    .search-wrap { position: relative; display: flex; align-items: center; margin-bottom: 1rem; i { position: absolute; left: 0.85rem; color: #64748b; z-index: 1; } input { padding-left: 2.35rem !important; } }

    .product-grid {
      display: grid; grid-template-columns: repeat(auto-fill, minmax(175px, 1fr)); gap: 0.7rem;
      max-height: 66dvh; overflow-y: auto; overscroll-behavior: contain; padding-right: 0.2rem;
    }

    .product-tile {
      border: 1px solid var(--surface-border); background: #ffffff; border-radius: 10px; padding: 0.8rem;
      text-align: left; display: flex; flex-direction: column; gap: 0.25rem;
      &.low { border-color: #fcd34d; background: #fffdf5; }
      &:disabled { opacity: 0.42; cursor: not-allowed; }
    }

    @media (hover: hover) and (pointer: fine) {
      .product-tile:hover:not(:disabled) { border-color: #3b82f6; background: #eff6ff; }
    }

    .tile-top { display: flex; justify-content: space-between; align-items: center; gap: 0.35rem; margin-bottom: 0.2rem; }
    .tile-sku { font-size: 0.68rem; color: #64748b; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .stock-pill { font-size: 0.72rem; font-weight: 700; padding: 0.1rem 0.45rem; border-radius: 999px; background: #ecfdf5; color: #065f46; &.low-pill { background: #fef3c7; color: #92400e; } &.empty { background: #fee2e2; color: #991b1b; } }
    .tile-name { font-weight: 700; font-size: 0.9rem; color: #0f172a; line-height: 1.25; }
    .tile-flavor { font-size: 0.8rem; color: #475569; }
    .tile-price { margin-top: auto; padding-top: 0.45rem; font-size: 0.96rem; font-weight: 700; color: #1e40af; }

    .cart-panel { position: sticky; top: 80px; display: flex; flex-direction: column; gap: 0.85rem; }
    .cart-head { display: flex; justify-content: space-between; align-items: center; h2 { margin: 0; font-size: 1.05rem; } }
    .clear-link { background: none; border: none; color: #dc2626; font-size: 0.82rem; font-weight: 600; min-height: 36px; padding: 0 0.5rem; }

    .empty-cart { text-align: center; padding: 2.5rem 1rem; color: var(--text-secondary); i { font-size: 1.8rem; color: #94a3b8; margin-bottom: 0.5rem; } p { margin: 0; font-size: 0.86rem; } }
    .cart-lines { display: flex; flex-direction: column; gap: 0.6rem; }
    .cart-row { display: flex; align-items: center; gap: 0.5rem; padding-bottom: 0.6rem; border-bottom: 1px solid #f1f5f9; }
    .cart-label { flex: 1; font-size: 0.86rem; }
    .line-sub { min-width: 78px; text-align: right; font-size: 0.88rem; }

    .qty-stepper {
      display: inline-flex; align-items: center; border: 1px solid var(--surface-border); border-radius: 7px; overflow: hidden;
      button { width: 34px; height: 34px; border: none; background: #f8fafc; }
      span { min-width: 26px; text-align: center; font-size: 0.84rem; font-weight: 700; }
    }

    .section { display: flex; flex-direction: column; gap: 0.4rem; label { font-size: 0.76rem; font-weight: 700; color: var(--text-secondary); text-transform: uppercase; letter-spacing: 0.04em; } }
    .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 0.5rem; }
    .totals-box { background: #f8fafc; border: 1px solid var(--surface-border); border-radius: 10px; padding: 0.85rem; display: flex; flex-direction: column; gap: 0.35rem; }
    .t-row { display: flex; justify-content: space-between; font-size: 0.88rem; &.disc { color: #d97706; } &.grand { font-size: 1.15rem; font-weight: 700; padding-top: 0.45rem; border-top: 1px solid #cbd5e1; color: #0f172a; } }
    .pay-head { display: flex; justify-content: space-between; align-items: center; }
    .pay-row { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.25fr) auto; gap: 0.4rem; align-items: center; }
    .change-banner { display: flex; justify-content: space-between; align-items: center; padding: 0.55rem 0.75rem; border-radius: 8px; background: #ecfdf5; border: 1px solid #a7f3d0; color: #065f46; font-size: 0.9rem; }
    .expected-box { display: flex; justify-content: space-between; padding: 0.75rem; border-radius: 8px; background: #eff6ff; color: #1e3a8a; }
    .form-stack { display: flex; flex-direction: column; gap: 0.85rem; }
    .field { display: flex; flex-direction: column; gap: 0.3rem; label { font-size: 0.84rem; font-weight: 600; } }
    .muted { font-size: 0.76rem; color: var(--text-secondary); }
    .empty-msg { color: var(--text-secondary); grid-column: 1 / -1; text-align: center; padding: 2rem; }
    .receipt { background: #fafaf9; border: 1px dashed #94a3b8; border-radius: 8px; padding: 1rem; display: flex; flex-direction: column; gap: 0.4rem; font-size: 0.82rem; }
    .receipt-head { text-align: center; }
    .r-dash { border-top: 1px dashed #cbd5e1; margin: 0.35rem 0; }
  `,
})
export class PosComponent implements OnInit {
  private readonly api = inject(AdminApiService);
  private readonly toast = inject(MessageService);
  private readonly confirm = inject(ConfirmationService);

  readonly shift = signal<PosShift | null>(null);
  readonly shiftSummary = signal<any>(null);
  readonly pastShifts = signal<PosShift[]>([]);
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

  readonly grandTotal = computed(() =>
    Math.max(0, Math.round((this.subtotal() - this.discountAmount()) * 100) / 100),
  );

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
    this.api.getShifts().subscribe((res) => this.pastShifts.set(res.data));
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
        this.toast.add({ severity: 'info', summary: 'Shift Closed', detail: `Variance: PHP ${res.data.variance}` });
        this.loadState();
      },
      error: (err) => this.toast.add({ severity: 'error', summary: 'Error', detail: err.error?.message || 'Failed.' }),
    });
  }

  deleteShift(sh: PosShift): void {
    this.confirm.confirm({
      header: 'Delete Shift Record',
      message: 'Permanently delete this closed shift record? Linked POS sales receipts will be preserved.',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Delete',
      rejectLabel: 'Cancel',
      acceptButtonStyleClass: 'p-button-danger',
      rejectButtonStyleClass: 'p-button-text p-button-secondary',
      accept: () => {
        this.api.deleteShift(sh.id).subscribe({
          next: (res) => {
            this.toast.add({ severity: 'info', summary: 'Shift Deleted', detail: res.message });
            this.loadState();
          },
          error: (err) => this.toast.add({ severity: 'error', summary: 'Error', detail: err.error?.message || 'Could not delete shift.' }),
        });
      },
    });
  }
}
