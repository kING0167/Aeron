import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { AdminApiService, Order, Payment } from 'shared';

@Component({
  selector: 'app-orders',
  imports: [
    CurrencyPipe,
    DatePipe,
    FormsModule,
    TableModule,
    ButtonModule,
    DialogModule,
    InputTextModule,
    InputNumberModule,
    SelectModule,
    CheckboxModule,
    TagModule,
  ],
  template: `
    <div class="page-header">
      <div>
        <h1>Orders &amp; Delivery Fulfillment</h1>
        <p>Verify payment proofs, confirm online orders, share live GPS while delivering, verify 18+ ID, and process returns</p>
      </div>
      <p-button label="Refresh" icon="pi pi-refresh" [outlined]="true" (onClick)="loadOrders()" />
    </div>

    <div class="toolbar">
      <p-select [options]="channelOptions" [(ngModel)]="channelFilter" optionLabel="label" optionValue="value" (onChange)="loadOrders()" />
      <p-select [options]="statusOptions" [(ngModel)]="statusFilter" optionLabel="label" optionValue="value" (onChange)="loadOrders()" />
      <input pInputText [(ngModel)]="search" (keyup.enter)="loadOrders()" placeholder="Order #, customer name, phone..." class="search-input" aria-label="Search orders" />
      <p-button label="Filter" icon="pi pi-search" (onClick)="loadOrders()" />
    </div>

    <div class="desktop-table">
      <p-table [value]="orders()" styleClass="p-datatable-sm">
        <ng-template #header>
          <tr>
            <th>Order #</th>
            <th>Channel</th>
            <th>Customer</th>
            <th>Status</th>
            <th>Payment</th>
            <th>Total</th>
            <th>Date</th>
            <th>Action</th>
          </tr>
        </ng-template>
        <ng-template #body let-o>
          <tr>
            <td><code>{{ o.order_number }}</code></td>
            <td><p-tag [value]="o.channel.toUpperCase()" [severity]="o.channel === 'online' ? 'info' : 'secondary'" /></td>
            <td>
              <strong>{{ o.customer_name || 'Walk-in' }}</strong>
              <div class="muted">{{ o.customer_phone || '' }}</div>
            </td>
            <td><p-tag [value]="o.status" [severity]="statusSeverity(o.status)" /></td>
            <td><p-tag [value]="o.payment_status" [severity]="paymentSeverity(o.payment_status)" /></td>
            <td class="mono"><strong>{{ o.total | currency: 'PHP':'symbol':'1.2-2' }}</strong></td>
            <td>{{ o.created_at | date: 'short' }}</td>
            <td><p-button label="Manage" icon="pi pi-eye" size="small" [outlined]="true" (onClick)="openOrder(o.id)" /></td>
          </tr>
        </ng-template>
        <ng-template #emptymessage>
          <tr>
            <td colspan="8" class="empty-cell">No orders match the current filters. Online and POS orders will appear here.</td>
          </tr>
        </ng-template>
      </p-table>
    </div>

    <div class="mobile-cards">
      @for (o of orders(); track o.id) {
        <div class="m-card">
          <div class="m-card-head">
            <div>
              <code>{{ o.order_number }}</code>
              <div><strong>{{ o.customer_name || 'Walk-in' }}</strong> <span class="muted">{{ o.customer_phone || '' }}</span></div>
            </div>
            <strong class="mono">{{ o.total | currency: 'PHP':'symbol':'1.2-2' }}</strong>
          </div>
          <div class="m-card-meta">
            <div class="tag-row">
              <p-tag [value]="o.channel.toUpperCase()" [severity]="o.channel === 'online' ? 'info' : 'secondary'" />
              <p-tag [value]="o.status" [severity]="statusSeverity(o.status)" />
              <p-tag [value]="o.payment_status" [severity]="paymentSeverity(o.payment_status)" />
            </div>
            <span class="muted">{{ o.created_at | date: 'short' }}</span>
          </div>
          <div class="m-card-actions">
            <p-button label="Manage Order" icon="pi pi-eye" size="small" [outlined]="true" (onClick)="openOrder(o.id)" fluid />
          </div>
        </div>
      } @empty {
        <div class="empty-box">
          <i class="pi pi-shopping-bag" aria-hidden="true"></i>
          <strong>No orders found</strong>
          <p>Guest storefront orders and completed POS tickets will show up here.</p>
        </div>
      }
    </div>

    <!-- Order Detail Dialog -->
    <p-dialog [(visible)]="detailDialog" [header]="'Order ' + (selectedOrder()?.order_number ?? '')" [modal]="true" [style]="{ width: '740px', maxWidth: '95vw' }">
      @if (selectedOrder(); as o) {
        <div class="detail-stack">
          <div class="meta-grid">
            <div>
              <div class="muted">Customer</div>
              <strong>{{ o.customer_name }}</strong> ({{ o.customer_phone || 'N/A' }})
              @if (o.birthdate_declared) {
                <div class="muted">Declared DOB: {{ o.birthdate_declared | date: 'mediumDate' }}</div>
              }
            </div>
            <div>
              <div class="muted">Status / Payment</div>
              <div class="tag-row">
                <p-tag [value]="o.status" [severity]="statusSeverity(o.status)" />
                <p-tag [value]="o.payment_status" [severity]="paymentSeverity(o.payment_status)" />
              </div>
            </div>
          </div>

          @if (o.delivery_address) {
            <div class="address-box">
              <div>
                <div class="muted">Delivery Address</div>
                <strong>{{ o.delivery_address }}</strong>
              </div>
              @if (o.latitude && o.longitude) {
                <a [href]="'https://www.google.com/maps?q=' + o.latitude + ',' + o.longitude" target="_blank" rel="noopener" class="maps-link">
                  <i class="pi pi-map-marker" aria-hidden="true"></i> Open in Google Maps
                </a>
              }
            </div>
          }

          @if (o.status === 'out_for_delivery') {
            <div class="gps-banner">
              <div>
                <strong>Live Delivery Tracking</strong>
                <div class="muted">
                  {{ sharingGps() ? 'Broadcasting your GPS location to the customer tracking page...' : 'Toggle on when you leave to share live map location.' }}
                </div>
              </div>
              @if (!sharingGps()) {
                <p-button label="Start GPS Tracking" icon="pi pi-compass" severity="success" (onClick)="startGps(o.id)" />
              } @else {
                <p-button label="Stop GPS" icon="pi pi-stop" severity="danger" (onClick)="stopGps()" />
              }
            </div>
          }

          <div>
            <h4>Payments</h4>
            @for (p of o.payments || []; track p.id) {
              <div class="payment-card">
                <div>
                  <strong>{{ p.method.toUpperCase() }}</strong> — <span class="mono">{{ p.amount | currency: 'PHP':'symbol':'1.2-2' }}</span>
                  <p-tag [value]="p.status" [severity]="paymentSeverity(p.status)" />
                  @if (p.reference_number) { <span class="muted">Ref: {{ p.reference_number }}</span> }
                </div>
                @if (p.proof_image_url) {
                  <a [href]="p.proof_image_url" target="_blank" rel="noopener">
                    <img [src]="p.proof_image_url" alt="Payment Proof" class="proof-img" />
                  </a>
                }
                @if (p.status === 'for_verification') {
                  <div class="btn-row">
                    <p-button label="Approve Payment" icon="pi pi-check" size="small" severity="success" (onClick)="verifyPayment(p, true)" />
                    <p-button label="Reject Payment" icon="pi pi-times" size="small" severity="danger" [outlined]="true" (onClick)="verifyPayment(p, false)" />
                  </div>
                }
              </div>
            }
          </div>

          <div>
            <h4>Order Items</h4>
            @for (i of o.items || []; track i.id) {
              <div class="item-row">
                <span>{{ i.quantity }}× {{ i.product_name_snapshot }} ({{ i.flavor_snapshot }})</span>
                <strong class="mono">{{ i.line_total | currency: 'PHP':'symbol':'1.2-2' }}</strong>
              </div>
            }
            <div class="item-row total-row">
              <span>Total (Delivery: {{ o.delivery_fee | currency: 'PHP':'symbol':'1.2-2' }})</span>
              <strong class="mono">{{ o.total | currency: 'PHP':'symbol':'1.2-2' }}</strong>
            </div>
          </div>

          @if (o.channel === 'online') {
            <div class="workflow-box">
              @if (o.status === 'placed') {
                <p-button label="Confirm Order (Deduct Stock)" icon="pi pi-check" (onClick)="changeStatus(o.id, 'confirmed')" />
                <p-button label="Reject / Cancel" icon="pi pi-times" severity="danger" [outlined]="true" (onClick)="changeStatus(o.id, 'cancelled', 'Rejected by store owner')" />
              }
              @if (o.status === 'confirmed') {
                <p-button label="Out for Delivery (+SMS)" icon="pi pi-truck" (onClick)="changeStatus(o.id, 'out_for_delivery')" />
                <p-button label="Cancel & Restock" icon="pi pi-times" severity="danger" [outlined]="true" (onClick)="changeStatus(o.id, 'cancelled', 'Cancelled by owner')" />
              }
              @if (o.status === 'out_for_delivery') {
                <div class="deliver-row">
                  <div class="check-row">
                    <p-checkbox [(ngModel)]="idVerifiedCheck" [binary]="true" inputId="idVer" />
                    <label for="idVer"><strong>Customer 18+ Valid ID Verified at Delivery (RA 11900)</strong></label>
                  </div>
                  <div class="btn-row">
                    <p-button label="Mark Delivered" icon="pi pi-check-circle" severity="success" [disabled]="!idVerifiedCheck" (onClick)="changeStatus(o.id, 'delivered', 'Delivered & ID verified', true)" />
                    <p-button label="Failed Delivery (Restock)" icon="pi pi-ban" severity="warn" [outlined]="true" (onClick)="changeStatus(o.id, 'failed_delivery', 'No-show or underage')" />
                  </div>
                </div>
              }
            </div>
          }

          @if (o.status === 'delivered' || o.status === 'completed') {
            <div class="btn-row">
              <p-button label="Process Defective Return / Replacement" icon="pi pi-replay" severity="secondary" [outlined]="true" (onClick)="openReturnDialog(o)" />
            </div>
          }
        </div>
      }
    </p-dialog>

    <!-- Return / Replacement Dialog -->
    <p-dialog [(visible)]="returnDialog" header="Defective Device Return & Replacement" [modal]="true" [style]="{ width: '540px', maxWidth: '94vw' }">
      <div class="detail-stack">
        <div class="field">
          <label>Defect Reason *</label>
          <input pInputText [(ngModel)]="returnReason" placeholder="e.g., Auto-firing / dead battery" fluid />
        </div>
        @for (ri of returnItems; track ri.order_item_id) {
          <div class="return-row">
            <span>{{ ri.label }}</span>
            <p-inputnumber [(ngModel)]="ri.quantity" [min]="0" [max]="ri.max" [inputStyle]="{ width: '70px' }" />
            <p-select [options]="dispositionOptions" [(ngModel)]="ri.disposition" optionLabel="label" optionValue="value" />
          </div>
        }
        <div class="check-row">
          <p-checkbox [(ngModel)]="issueReplacement" [binary]="true" inputId="issueRep" />
          <label for="issueRep">Issue zero-price replacement order (deducts replacement stock)</label>
        </div>
      </div>
      <ng-template #footer>
        <p-button label="Cancel" severity="secondary" [text]="true" (onClick)="returnDialog = false" />
        <p-button label="Process Return" icon="pi pi-check" (onClick)="submitReturn()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .page-header { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 1rem; margin-bottom: 1.25rem; h1 { margin: 0; font-size: 1.5rem; font-weight: 700; } p { margin: 0.2rem 0 0; color: var(--text-secondary); font-size: 0.88rem; } }
    .toolbar { display: flex; gap: 0.55rem; flex-wrap: wrap; align-items: center; margin-bottom: 1rem; }
    .search-input { width: 260px; max-width: 100%; flex: 1 1 200px; }
    .muted { font-size: 0.78rem; color: var(--text-secondary); }
    .detail-stack { display: flex; flex-direction: column; gap: 1rem; h4 { margin: 0 0 0.5rem; } }
    .meta-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; }
    @media (max-width: 560px) { .meta-grid { grid-template-columns: 1fr; } }
    .tag-row, .btn-row, .workflow-box { display: flex; gap: 0.45rem; flex-wrap: wrap; align-items: center; }
    .address-box, .gps-banner { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.75rem; padding: 0.75rem; border-radius: 8px; background: #f8fafc; border: 1px solid var(--surface-border); }
    .gps-banner { background: #ecfdf5; border-color: #a7f3d0; }
    .maps-link { color: #1e40af; font-weight: 600; text-decoration: none; white-space: nowrap; }
    .payment-card { border: 1px solid var(--surface-border); border-radius: 8px; padding: 0.75rem; display: flex; flex-direction: column; gap: 0.6rem; margin-bottom: 0.5rem; }
    .proof-img { max-height: 180px; border-radius: 6px; border: 1px solid #cbd5e1; }
    .item-row { display: flex; justify-content: space-between; padding: 0.35rem 0; border-bottom: 1px solid #f1f5f9; font-size: 0.9rem; }
    .total-row { font-size: 1rem; border-bottom: none; padding-top: 0.5rem; }
    .deliver-row { display: flex; flex-direction: column; gap: 0.65rem; width: 100%; padding: 0.75rem; background: #fffbeb; border: 1px solid #fde68a; border-radius: 8px; }
    .check-row { display: flex; align-items: center; gap: 0.5rem; }
    .field { display: flex; flex-direction: column; gap: 0.3rem; label { font-size: 0.84rem; font-weight: 600; } }
    .return-row { display: grid; grid-template-columns: 1.5fr auto 1fr; gap: 0.5rem; align-items: center; }
  `,
})
export class OrdersComponent implements OnInit, OnDestroy {
  private readonly api = inject(AdminApiService);
  private readonly toast = inject(MessageService);

  readonly orders = signal<Order[]>([]);
  readonly selectedOrder = signal<Order | null>(null);
  readonly sharingGps = signal(false);

  channelFilter = '';
  statusFilter = '';
  search = '';
  detailDialog = false;
  idVerifiedCheck = false;

  returnDialog = false;
  returnReason = '';
  issueReplacement = true;
  returnItems: Array<{ order_item_id: number; label: string; max: number; quantity: number; disposition: 'restock' | 'damaged' }> = [];

  private gpsWatchId: number | null = null;

  readonly channelOptions = [
    { label: 'All Channels', value: '' },
    { label: 'Online', value: 'online' },
    { label: 'POS', value: 'pos' },
  ];

  readonly statusOptions = [
    { label: 'All Statuses', value: '' },
    { label: 'Placed', value: 'placed' },
    { label: 'Confirmed', value: 'confirmed' },
    { label: 'Out for Delivery', value: 'out_for_delivery' },
    { label: 'Delivered', value: 'delivered' },
    { label: 'Completed (POS)', value: 'completed' },
    { label: 'Cancelled', value: 'cancelled' },
    { label: 'Failed Delivery', value: 'failed_delivery' },
  ];

  readonly dispositionOptions = [
    { label: 'Write Off (Damaged)', value: 'damaged' },
    { label: 'Return to Sellable Stock', value: 'restock' },
  ];

  ngOnInit(): void {
    this.loadOrders();
  }

  ngOnDestroy(): void {
    this.stopGps();
  }

  loadOrders(): void {
    this.api
      .getOrders({
        channel: this.channelFilter || undefined,
        status: this.statusFilter || undefined,
        search: this.search || undefined,
      })
      .subscribe((res) => this.orders.set(res.data));
  }

  openOrder(id: number): void {
    this.idVerifiedCheck = false;
    this.api.getOrder(id).subscribe((res) => {
      this.selectedOrder.set(res.data);
      this.detailDialog = true;
    });
  }

  verifyPayment(p: Payment, approved: boolean): void {
    this.api.verifyPayment(p.id, approved).subscribe({
      next: () => {
        this.toast.add({ severity: approved ? 'success' : 'warn', summary: 'Payment Updated', detail: approved ? 'Marked paid.' : 'Rejected.' });
        this.openOrder(this.selectedOrder()!.id);
        this.loadOrders();
      },
      error: (err) => this.toast.add({ severity: 'error', summary: 'Error', detail: err.error?.message || 'Failed.' }),
    });
  }

  changeStatus(orderId: number, status: string, note?: string, idVerified = false): void {
    this.api.updateOrderStatus(orderId, { status, note, id_verified: idVerified }).subscribe({
      next: (res) => {
        if (status === 'delivered' || status === 'failed_delivery') this.stopGps();
        this.selectedOrder.set(res.data);
        this.loadOrders();
        this.toast.add({ severity: 'success', summary: 'Order Updated', detail: `Status is now ${status}.` });
      },
      error: (err) => this.toast.add({ severity: 'error', summary: 'Error', detail: err.error?.message || 'Transition not allowed.' }),
    });
  }

  startGps(orderId: number): void {
    if (!navigator.geolocation) {
      this.toast.add({ severity: 'error', summary: 'No GPS', detail: 'Browser geolocation is unavailable.' });
      return;
    }
    this.sharingGps.set(true);
    this.gpsWatchId = navigator.geolocation.watchPosition(
      (pos) => {
        this.api
          .sendDeliveryLocation(orderId, pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy)
          .subscribe();
      },
      () => {
        this.toast.add({ severity: 'warn', summary: 'GPS Permission', detail: 'Enable location permission to share live tracking.' });
        this.stopGps();
      },
      { enableHighAccuracy: true, maximumAge: 5000 },
    );
  }

  stopGps(): void {
    if (this.gpsWatchId !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(this.gpsWatchId);
      this.gpsWatchId = null;
    }
    this.sharingGps.set(false);
  }

  openReturnDialog(o: Order): void {
    this.returnReason = '';
    this.issueReplacement = true;
    this.returnItems = (o.items || []).map((i) => ({
      order_item_id: i.id,
      label: `${i.product_name_snapshot} (${i.flavor_snapshot})`,
      max: i.quantity,
      quantity: 1,
      disposition: 'damaged',
    }));
    this.returnDialog = true;
  }

  submitReturn(): void {
    const o = this.selectedOrder();
    if (!o) return;
    const chosen = this.returnItems.filter((i) => i.quantity > 0).map((i) => ({
      order_item_id: i.order_item_id,
      quantity: i.quantity,
      disposition: i.disposition,
    }));
    this.api
      .processReturn(o.id, { reason: this.returnReason, issue_replacement: this.issueReplacement, items: chosen })
      .subscribe({
        next: () => {
          this.returnDialog = false;
          this.toast.add({ severity: 'success', summary: 'Return Processed', detail: 'Stock and replacement updated.' });
          this.openOrder(o.id);
        },
        error: (err) => this.toast.add({ severity: 'error', summary: 'Error', detail: err.error?.message || 'Return failed.' }),
      });
  }

  statusSeverity(status: string): 'success' | 'info' | 'warn' | 'danger' | 'secondary' {
    switch (status) {
      case 'delivered':
      case 'completed':
        return 'success';
      case 'confirmed':
      case 'out_for_delivery':
        return 'info';
      case 'placed':
        return 'warn';
      case 'cancelled':
      case 'failed_delivery':
        return 'danger';
      default:
        return 'secondary';
    }
  }

  paymentSeverity(status: string): 'success' | 'warn' | 'danger' | 'secondary' {
    switch (status) {
      case 'paid':
        return 'success';
      case 'for_verification':
      case 'unpaid':
        return 'warn';
      case 'rejected':
        return 'danger';
      default:
        return 'secondary';
    }
  }
}
