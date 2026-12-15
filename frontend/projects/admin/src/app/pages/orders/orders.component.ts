import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, effect, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { AdminApiService, Order, Payment, resolveRuntimeStorefrontUrl } from 'shared';
import { LiveGpsService } from '../../services/live-gps.service';
import { NotificationStateService } from '../../services/notification-state.service';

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
        <p>Verify payment proofs, accept orders, share live GPS dynamically, verify 18+ ID, and process returns</p>
      </div>
      <p-button label="Refresh" icon="pi pi-refresh" [outlined]="true" (onClick)="loadOrders()" />
    </div>

    @if (sharingOrders().length > 0) {
      <div class="active-gps-bar" role="status">
        <div class="active-gps-left">
          <span class="live-dot-pulse" aria-hidden="true"></span>
          <div class="active-gps-info">
            <div>
              <strong>Live Tracking Active ({{ sharingOrders().length }})</strong>
              <span class="muted">
                · {{ gpsPings() }} ping(s)
                @if (lastPingAt()) { · Last: {{ lastPingAt() | date: 'mediumTime' }} }
                @if (lastAccuracy()) { · ±{{ lastAccuracy() }}m }
              </span>
            </div>
            <div class="gps-order-chips">
              @for (active of sharingOrders(); track active.id) {
                <span class="gps-chip">
                  <button type="button" class="gps-chip-open" (click)="openOrder(active.id)">
                    <code>{{ active.order_number }}</code>
                  </button>
                  <button
                    type="button"
                    class="gps-chip-stop"
                    [attr.aria-label]="'Stop sharing to ' + active.order_number"
                    (click)="stopGps(active.id, true)"
                  >
                    <i class="pi pi-times" aria-hidden="true"></i>
                  </button>
                </span>
              }
            </div>
          </div>
        </div>
        <div class="btn-row">
          <p-button
            [label]="sharingOrders().length > 1 ? 'Stop All' : 'Stop Sharing'"
            icon="pi pi-stop"
            size="small"
            severity="danger"
            (onClick)="stopAllGps(true)"
          />
        </div>
      </div>
    }

    <div class="fulfill-quick-bar ops-panel" role="group" aria-label="Quick fulfillment availability">
      <div class="fulfill-quick-label">
        <i class="pi pi-sliders-h" aria-hidden="true"></i>
        <span>Storefront Checkout:</span>
      </div>
      <div class="fulfill-quick-pills">
        <button
          type="button"
          class="fulfill-pill"
          [class.is-on]="fulfillmentFlags().enable_delivery"
          [disabled]="togglingFulfillment() === 'enable_delivery'"
          (click)="toggleFulfillment('enable_delivery', 'Delivery')"
        >
          <span class="pill-dot" aria-hidden="true"></span>
          <i class="pi pi-truck" aria-hidden="true"></i>
          <span>Delivery</span>
          <strong>{{ fulfillmentFlags().enable_delivery ? 'ON' : 'OFF' }}</strong>
        </button>

        <button
          type="button"
          class="fulfill-pill"
          [class.is-on]="fulfillmentFlags().enable_meetup"
          [disabled]="togglingFulfillment() === 'enable_meetup'"
          (click)="toggleFulfillment('enable_meetup', 'Meet-up')"
        >
          <span class="pill-dot" aria-hidden="true"></span>
          <i class="pi pi-directions" aria-hidden="true"></i>
          <span>Meet-up</span>
          <strong>{{ fulfillmentFlags().enable_meetup ? 'ON' : 'OFF' }}</strong>
        </button>

        <button
          type="button"
          class="fulfill-pill"
          [class.is-on]="fulfillmentFlags().enable_stall_dropoff"
          [disabled]="togglingFulfillment() === 'enable_stall_dropoff'"
          (click)="toggleFulfillment('enable_stall_dropoff', 'Stall Drop-off')"
        >
          <span class="pill-dot" aria-hidden="true"></span>
          <i class="pi pi-shop" aria-hidden="true"></i>
          <span>Stall Drop-off</span>
          <strong>{{ fulfillmentFlags().enable_stall_dropoff ? 'ON' : 'OFF' }}</strong>
        </button>
      </div>
      @if (!fulfillmentFlags().enable_delivery && !fulfillmentFlags().enable_meetup && !fulfillmentFlags().enable_stall_dropoff) {
        <span class="fulfill-paused-tag"><i class="pi pi-pause-circle" aria-hidden="true"></i> Checkout Paused</span>
      }
    </div>

    <div class="toolbar ops-panel">
      <div class="filter-selects">
        <p-select [options]="channelOptions" [(ngModel)]="channelFilter" optionLabel="label" optionValue="value" (onChange)="loadOrders()" styleClass="order-select" />
        <p-select [options]="statusOptions" [(ngModel)]="statusFilter" optionLabel="label" optionValue="value" (onChange)="loadOrders()" styleClass="order-select" />
      </div>
      <div class="search-action-row">
        <input pInputText [(ngModel)]="search" (keyup.enter)="loadOrders()" placeholder="Order #, customer name, phone..." class="search-input" aria-label="Search orders" fluid />
        <p-button label="Filter" icon="pi pi-search" (onClick)="loadOrders()" styleClass="filter-btn" />
      </div>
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
            <td>
              <div class="tag-row">
                <p-tag [value]="o.channel.toUpperCase()" [severity]="o.channel === 'online' ? 'info' : 'secondary'" />
                @if (o.channel === 'online' && o.fulfillment_type && o.fulfillment_type !== 'delivery') {
                  <p-tag [value]="fulfillmentLabel(o.fulfillment_type)" severity="warn" />
                }
              </div>
            </td>
            <td>
              <strong>{{ o.customer_name || 'Walk-in' }}</strong>
              <div class="muted">{{ o.customer_phone || '' }}</div>
            </td>
            <td><p-tag [value]="o.status" [severity]="statusSeverity(o.status)" /></td>
            <td><p-tag [value]="o.payment_status" [severity]="paymentSeverity(o.payment_status)" /></td>
            <td class="mono"><strong>{{ o.total | currency: 'PHP':'symbol':'1.2-2' }}</strong></td>
            <td>{{ o.created_at | date: 'short' }}</td>
            <td>
              <div class="btn-row">
                <p-button label="Manage" icon="pi pi-eye" size="small" [outlined]="true" (onClick)="openOrder(o.id)" />
                <p-button
                  icon="pi pi-trash"
                  severity="danger"
                  [text]="true"
                  size="small"
                  [ariaLabel]="'Delete order ' + o.order_number"
                  (onClick)="deleteOrder(o)"
                />
              </div>
            </td>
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
              <div>
                <strong>{{ o.customer_name || 'Walk-in' }}</strong>
                @if (o.customer_phone) {
                  <span class="muted"> · {{ o.customer_phone }}</span>
                }
              </div>
            </div>
            <strong class="mono">{{ o.total | currency: 'PHP':'symbol':'1.2-2' }}</strong>
          </div>
          <div class="m-card-meta">
            <div class="tag-row">
              <p-tag [value]="o.channel.toUpperCase()" [severity]="o.channel === 'online' ? 'info' : 'secondary'" />
              @if (o.channel === 'online' && o.fulfillment_type && o.fulfillment_type !== 'delivery') {
                <p-tag [value]="fulfillmentLabel(o.fulfillment_type)" severity="warn" />
              }
              <p-tag [value]="o.status" [severity]="statusSeverity(o.status)" />
              <p-tag [value]="o.payment_status" [severity]="paymentSeverity(o.payment_status)" />
            </div>
            <span class="muted">{{ o.created_at | date: 'short' }}</span>
          </div>
          <div class="m-card-actions">
            <p-button label="Manage Order" icon="pi pi-eye" size="small" [outlined]="true" (onClick)="openOrder(o.id)" />
            <p-button label="Delete" icon="pi pi-trash" size="small" severity="danger" [text]="true" (onClick)="deleteOrder(o)" />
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
              <div class="muted">Fulfillment / Status / Payment</div>
              <div class="tag-row">
                @if (o.channel === 'online') {
                  <p-tag [value]="fulfillmentLabel(o.fulfillment_type)" severity="warn" />
                }
                <p-tag [value]="o.status.replaceAll('_', ' ')" [severity]="statusSeverity(o.status)" />
                <p-tag [value]="o.payment_status.replaceAll('_', ' ')" [severity]="paymentSeverity(o.payment_status)" />
              </div>
            </div>
          </div>

          @if (o.delivery_address) {
            <div class="address-box">
              <div>
                <div class="muted">
                  {{
                    o.fulfillment_type === 'stall_pickup'
                      ? 'Stall Drop-off Location'
                      : o.fulfillment_type === 'meetup'
                        ? 'Meet-up Landmark & Time'
                        : 'Delivery Address'
                  }}
                </div>
                <strong>{{ o.delivery_address }}</strong>
              </div>
              @if (o.latitude && o.longitude) {
                <a [href]="'https://www.google.com/maps?q=' + o.latitude + ',' + o.longitude" target="_blank" rel="noopener" class="maps-link">
                  <i class="pi pi-map-marker" aria-hidden="true"></i> Open in Google Maps
                </a>
              }
            </div>
          }

          @if (o.channel === 'online' && (o.status === 'confirmed' || o.status === 'out_for_delivery')) {
            <div class="gps-banner" [class.broadcasting]="isSharingFor(o.id)">
              <div class="gps-top">
                <div>
                  <div class="gps-title-row">
                    @if (isSharingFor(o.id)) {
                      <span class="live-dot-pulse" aria-hidden="true"></span>
                    }
                    <strong>Live Delivery Tracking</strong>
                  </div>
                  <div class="muted">
                    @if (isSharingFor(o.id)) {
                      Sharing your live location to the customer's tracking map
                      ({{ gpsPings() }} update(s)@if (lastPingAt()) { · {{ lastPingAt() | date: 'mediumTime' }} })
                    } @else {
                      Start sharing your live GPS so the customer can see your real-time location while tracking.
                    }
                  </div>
                </div>
                <div class="btn-row">
                  @if (o.latitude && o.longitude) {
                    <a
                      [href]="'https://www.google.com/maps/dir/?api=1&destination=' + o.latitude + ',' + o.longitude + '&travelmode=driving'"
                      target="_blank"
                      rel="noopener"
                      class="nav-maps-btn"
                    >
                      <i class="pi pi-directions" aria-hidden="true"></i> Navigate
                    </a>
                  }
                  @if (o.tracking_token) {
                    <p-button
                      label="Copy Tracking Link"
                      icon="pi pi-copy"
                      size="small"
                      severity="secondary"
                      [outlined]="true"
                      (onClick)="copyTrackingLink(o)"
                    />
                  }
                  @if (!isSharingFor(o.id)) {
                    <p-button label="Start Live GPS" icon="pi pi-compass" size="small" severity="success" (onClick)="startGps(o)" />
                  } @else {
                    <p-button label="Stop Sharing" icon="pi pi-stop" size="small" severity="danger" (onClick)="stopGps(o.id, true)" />
                  }
                </div>
              </div>

              @if (gpsFallbackNote()) {
                <div class="gps-note">
                  <i class="pi pi-info-circle" aria-hidden="true"></i>
                  <span>{{ gpsFallbackNote() }}</span>
                </div>
              }

              <details class="manual-gps">
                <summary>Manual / Test Location Update (works over HTTP LAN without GPS)</summary>
                <div class="manual-gps-row">
                  <input
                    pInputText
                    [(ngModel)]="manualLandmark"
                    placeholder="Type Baguio landmark (e.g., Session Road, Burnham Park)"
                    (keyup.enter)="sendLandmarkLocation(o)"
                  />
                  <p-button
                    label="Send Landmark"
                    icon="pi pi-send"
                    size="small"
                    [outlined]="true"
                    [loading]="sendingManualPin()"
                    (onClick)="sendLandmarkLocation(o)"
                  />
                  @if (o.latitude && o.longitude) {
                    <p-button
                      label="Nudge Closer"
                      icon="pi pi-directions"
                      size="small"
                      severity="secondary"
                      [outlined]="true"
                      (onClick)="nudgeTowardCustomer(o)"
                    />
                  }
                </div>
              </details>
            </div>
          }

          <div>
            <h4>Payments</h4>
            @for (p of o.payments || []; track p.id) {
              <div class="payment-card">
                <div>
                  <strong>{{ p.method.replaceAll('_', ' ').toUpperCase() }}</strong> — <span class="mono">{{ p.amount | currency: 'PHP':'symbol':'1.2-2' }}</span>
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
              <div class="fee-total-meta">
                <span>Total (Delivery: {{ +o.delivery_fee === 0 ? 'FREE' : (o.delivery_fee | currency: 'PHP':'symbol':'1.2-2') }})</span>
                @if (o.channel === 'online' && +o.delivery_fee > 0 && (o.status === 'placed' || o.status === 'confirmed' || o.status === 'out_for_delivery' || o.status === 'ready_for_pickup')) {
                  <p-button
                    label="Waive Fee (₱0)"
                    icon="pi pi-tag"
                    size="small"
                    severity="success"
                    [outlined]="true"
                    (onClick)="waiveDeliveryFee(o)"
                  />
                }
              </div>
              <strong class="mono">{{ o.total | currency: 'PHP':'symbol':'1.2-2' }}</strong>
            </div>
          </div>

          @if (o.channel === 'online') {
            <div class="workflow-box">
              @if (o.status === 'placed') {
                <p-button label="Accept & Confirm Order" icon="pi pi-check" [loading]="updatingStatus()" [disabled]="updatingStatus()" (onClick)="changeStatus(o.id, 'confirmed')" />
                <p-button
                  label="Accept & Share Live Location"
                  icon="pi pi-compass"
                  severity="success"
                  [outlined]="true"
                  [loading]="updatingStatus()"
                  [disabled]="updatingStatus()"
                  (onClick)="acceptAndShareLocation(o.id)"
                />
                <p-button label="Reject / Cancel" icon="pi pi-times" severity="danger" [outlined]="true" [disabled]="updatingStatus()" (onClick)="changeStatus(o.id, 'cancelled', 'Rejected by store owner')" />
              }
              @if (o.status === 'confirmed') {
                @if (o.fulfillment_type === 'stall_pickup') {
                  <p-button label="Dropped at Stall — Ready for Pickup (+SMS)" icon="pi pi-shop" [loading]="updatingStatus()" [disabled]="updatingStatus()" (onClick)="changeStatus(o.id, 'ready_for_pickup', 'Dropped at stall, ready for pickup')" />
                  <p-button label="Out for Delivery" icon="pi pi-truck" severity="secondary" [outlined]="true" [disabled]="updatingStatus()" (onClick)="changeStatus(o.id, 'out_for_delivery')" />
                } @else {
                  <p-button label="Out for Delivery (+SMS)" icon="pi pi-truck" [loading]="updatingStatus()" [disabled]="updatingStatus()" (onClick)="changeStatus(o.id, 'out_for_delivery')" />
                  <p-button label="Dropped at Stall (Pickup)" icon="pi pi-shop" severity="secondary" [outlined]="true" [disabled]="updatingStatus()" (onClick)="changeStatus(o.id, 'ready_for_pickup', 'Dropped at stall, ready for pickup')" />
                }
                <p-button label="Cancel & Restock" icon="pi pi-times" severity="danger" [outlined]="true" [disabled]="updatingStatus()" (onClick)="changeStatus(o.id, 'cancelled', 'Cancelled by owner')" />
              }
              @if (o.status === 'out_for_delivery' || o.status === 'ready_for_pickup') {
                <div class="deliver-row">
                  <div class="check-row">
                    <p-checkbox [(ngModel)]="idVerifiedCheck" [binary]="true" inputId="idVer" />
                    <label for="idVer">
                      <strong>Customer 18+ Valid ID Verified at {{ o.status === 'ready_for_pickup' ? 'Stall Pickup' : 'Delivery / Handoff' }} (RA 11900)</strong>
                    </label>
                  </div>
                  <div class="btn-row">
                    <p-button
                      [label]="o.status === 'ready_for_pickup' ? 'Mark Picked Up' : 'Mark Delivered'"
                      icon="pi pi-check-circle"
                      severity="success"
                      [loading]="updatingStatus()"
                      [disabled]="!idVerifiedCheck || updatingStatus()"
                      (onClick)="changeStatus(o.id, 'delivered', o.status === 'ready_for_pickup' ? 'Picked up at stall & ID verified' : 'Delivered & ID verified', true)"
                    />
                    <p-button
                      [label]="o.status === 'ready_for_pickup' ? 'Unclaimed (Restock)' : 'Failed Delivery (Restock)'"
                      icon="pi pi-ban"
                      severity="warn"
                      [outlined]="true"
                      [disabled]="updatingStatus()"
                      (onClick)="changeStatus(o.id, 'failed_delivery', 'No-show or underage')"
                    />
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
    .toolbar { display: flex; gap: 0.65rem; flex-wrap: wrap; align-items: center; padding: 0.75rem 1rem; margin-bottom: 1rem; }
    .filter-selects { display: flex; gap: 0.55rem; flex-wrap: wrap; align-items: center; }
    .search-action-row { display: flex; gap: 0.55rem; align-items: center; flex: 1 1 260px; min-width: 0; }
    .search-input { flex: 1 1 200px; min-width: 0; }
    @media (max-width: 680px) {
      .toolbar { flex-direction: column; align-items: stretch; gap: 0.65rem; padding: 0.8rem; }
      .filter-selects { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.55rem; width: 100%; }
      :host ::ng-deep .order-select { width: 100%; }
      .search-action-row { flex: none; width: 100%; }
      :host ::ng-deep .filter-btn { min-height: 44px; flex-shrink: 0; }
    }
    .muted { font-size: 0.78rem; color: var(--text-secondary); }
    .detail-stack { display: flex; flex-direction: column; gap: 1rem; h4 { margin: 0 0 0.5rem; } }
    .meta-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; }
    @media (max-width: 560px) { .meta-grid { grid-template-columns: 1fr; } }
    .tag-row, .btn-row, .workflow-box { display: flex; gap: 0.45rem; flex-wrap: wrap; align-items: center; }
    .active-gps-bar {
      display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.75rem;
      padding: 0.75rem 1rem; margin-bottom: 1rem; border-radius: 10px;
      background: #ecfdf5; border: 1px solid #6ee7b7; font-size: 0.86rem;
    }
    .active-gps-left { display: flex; align-items: flex-start; gap: 0.65rem; flex-wrap: wrap; color: #065f46; }
    .active-gps-info { display: flex; flex-direction: column; gap: 0.45rem; }
    .gps-order-chips { display: flex; flex-wrap: wrap; gap: 0.4rem; }
    .gps-chip {
      display: inline-flex; align-items: center; border-radius: 999px;
      background: #ffffff; border: 1px solid #6ee7b7; overflow: hidden;
    }
    .gps-chip-open {
      border: none; background: transparent; padding: 0.22rem 0.55rem; color: #065f46; font-size: 0.76rem; font-weight: 600; cursor: pointer;
      &:hover { background: #d1fae5; }
    }
    .gps-chip-stop {
      border: none; border-left: 1px solid #a7f3d0; background: transparent; padding: 0.22rem 0.45rem; color: #dc2626; font-size: 0.68rem; cursor: pointer;
      display: inline-flex; align-items: center; justify-content: center;
      &:hover { background: #fee2e2; }
    }
    .live-dot-pulse {
      width: 9px; height: 9px; border-radius: 999px; background: #10b981;
      box-shadow: 0 0 0 4px rgba(16, 185, 129, 0.25); flex-shrink: 0;
    }
    .address-box { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.75rem; padding: 0.75rem; border-radius: 8px; background: #f8fafc; border: 1px solid var(--surface-border); }
    .gps-banner {
      display: flex; flex-direction: column; gap: 0.7rem; padding: 0.9rem; border-radius: 10px;
      background: #f0fdf4; border: 1px solid #bbf7d0;
      &.broadcasting { background: #ecfdf5; border-color: #34d399; }
    }
    .gps-top { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.75rem; }
    .gps-title-row { display: flex; align-items: center; gap: 0.5rem; margin-bottom: 0.15rem; }
    .gps-note {
      display: flex; align-items: flex-start; gap: 0.45rem; font-size: 0.8rem; color: #92400e;
      background: #fffbeb; border: 1px solid #fde68a; border-radius: 8px; padding: 0.55rem 0.7rem;
      i { margin-top: 0.15rem; flex-shrink: 0; }
    }
    .manual-gps {
      border-top: 1px solid rgba(16, 185, 129, 0.2); padding-top: 0.55rem;
      summary { cursor: pointer; font-size: 0.78rem; font-weight: 600; color: #065f46; }
    }
    .manual-gps-row {
      display: flex; gap: 0.45rem; flex-wrap: wrap; align-items: center; margin-top: 0.5rem;
      input { flex: 1 1 200px; }
    }
    .maps-link { color: #1e40af; font-weight: 600; text-decoration: none; white-space: nowrap; }
    .nav-maps-btn {
      display: inline-flex; align-items: center; gap: 0.35rem; padding: 0.42rem 0.72rem;
      border-radius: 6px; border: 1px solid #1d4ed8; background: #eff6ff; color: #1e40af;
      font-size: 0.82rem; font-weight: 600; text-decoration: none; white-space: nowrap;
      &:hover { background: #dbeafe; }
    }
    .payment-card { border: 1px solid var(--surface-border); border-radius: 8px; padding: 0.75rem; display: flex; flex-direction: column; gap: 0.6rem; margin-bottom: 0.5rem; }
    .proof-img { max-height: 180px; border-radius: 6px; border: 1px solid #cbd5e1; }
    .item-row { display: flex; justify-content: space-between; align-items: center; gap: 0.65rem; padding: 0.35rem 0; border-bottom: 1px solid #f1f5f9; font-size: 0.9rem; }
    .total-row { font-size: 1rem; border-bottom: none; padding-top: 0.5rem; }
    .fee-total-meta { display: flex; align-items: center; flex-wrap: wrap; gap: 0.55rem; }
    .deliver-row { display: flex; flex-direction: column; gap: 0.65rem; width: 100%; padding: 0.75rem; background: #fffbeb; border: 1px solid #fde68a; border-radius: 8px; }
    .check-row { display: flex; align-items: center; gap: 0.5rem; }
    .field { display: flex; flex-direction: column; gap: 0.3rem; label { font-size: 0.84rem; font-weight: 600; } }
    .return-row { display: grid; grid-template-columns: 1.5fr auto 1fr; gap: 0.5rem; align-items: center; }
    .fulfill-quick-bar {
      display: flex; align-items: center; flex-wrap: wrap; gap: 0.65rem;
      padding: 0.65rem 0.9rem; margin-bottom: 0.85rem;
    }
    .fulfill-quick-label {
      display: inline-flex; align-items: center; gap: 0.4rem;
      font-size: 0.8rem; font-weight: 700; color: var(--text-secondary); white-space: nowrap;
      i { color: #1e40af; }
    }
    .fulfill-quick-pills { display: flex; align-items: center; flex-wrap: wrap; gap: 0.45rem; }
    .fulfill-pill {
      display: inline-flex; align-items: center; gap: 0.4rem;
      min-height: 36px; padding: 0.35rem 0.72rem; border-radius: 999px;
      border: 1px solid #cbd5e1; background: #f8fafc; color: #475569;
      font-family: inherit; font-size: 0.8rem; font-weight: 600; cursor: pointer;
      transition: background-color 140ms ease, border-color 140ms ease, color 140ms ease;
      strong { font-size: 0.72rem; letter-spacing: 0.04em; opacity: 0.85; }
      &:disabled { opacity: 0.6; cursor: wait; }
      &.is-on {
        background: #ecfdf5; border-color: #34d399; color: #065f46;
        .pill-dot { background: #10b981; box-shadow: 0 0 0 3px rgba(16, 185, 129, 0.2); }
      }
    }
    .pill-dot {
      width: 7px; height: 7px; border-radius: 50%; background: #94a3b8; flex-shrink: 0;
    }
    .fulfill-paused-tag {
      display: inline-flex; align-items: center; gap: 0.35rem; margin-left: auto;
      padding: 0.25rem 0.65rem; border-radius: 999px;
      background: #fef3c7; border: 1px solid #fcd34d; color: #92400e;
      font-size: 0.76rem; font-weight: 700;
    }
  `,
})
export class OrdersComponent implements OnInit, OnDestroy {
  private readonly api = inject(AdminApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(MessageService);
  private readonly confirm = inject(ConfirmationService);
  private readonly liveGps = inject(LiveGpsService);
  private readonly notifState = inject(NotificationStateService);

  readonly orders = signal<Order[]>([]);
  readonly selectedOrder = signal<Order | null>(null);
  readonly updatingStatus = signal(false);
  readonly fulfillmentFlags = signal({
    enable_delivery: true,
    enable_meetup: true,
    enable_stall_dropoff: true,
  });
  readonly togglingFulfillment = signal<'enable_delivery' | 'enable_meetup' | 'enable_stall_dropoff' | null>(null);
  readonly sharingOrders = this.liveGps.sharingOrders;
  readonly gpsPings = this.liveGps.gpsPings;
  readonly lastPingAt = this.liveGps.lastPingAt;
  readonly lastAccuracy = this.liveGps.lastAccuracy;
  readonly gpsFallbackNote = this.liveGps.gpsFallbackNote;
  readonly sendingManualPin = this.liveGps.sendingManualPin;

  channelFilter = '';
  statusFilter = '';
  search = '';
  detailDialog = false;
  idVerifiedCheck = false;
  manualLandmark = '';

  returnDialog = false;
  returnReason = '';
  issueReplacement = true;
  returnItems: Array<{ order_item_id: number; label: string; max: number; quantity: number; disposition: 'restock' | 'damaged' }> = [];

  private querySub?: Subscription;
  private lastSeenOrderTick = this.notifState.newOrderTick();

  constructor() {
    effect(() => {
      const tick = this.notifState.newOrderTick();
      if (tick > this.lastSeenOrderTick) {
        this.lastSeenOrderTick = tick;
        this.loadOrders();
      }
    });
  }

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
    { label: 'Ready at Stall', value: 'ready_for_pickup' },
    { label: 'Delivered / Picked Up', value: 'delivered' },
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
    this.loadFulfillmentFlags();
    this.querySub = this.route.queryParamMap.subscribe((params) => {
      const orderIdParam = params.get('orderId');
      if (orderIdParam) {
        const parsed = Number(orderIdParam);
        if (!Number.isNaN(parsed) && parsed > 0) {
          this.openOrder(parsed);
          void this.router.navigate([], { relativeTo: this.route, queryParams: { orderId: null }, queryParamsHandling: 'merge', replaceUrl: true });
        }
      }
    });
  }

  ngOnDestroy(): void {
    this.querySub?.unsubscribe();
    // Live GPS stays active in LiveGpsService even when navigating away from Orders
  }

  isSharingFor(orderId: number): boolean {
    return this.liveGps.isSharingFor(orderId);
  }

  loadFulfillmentFlags(): void {
    this.api.getSettings().subscribe({
      next: (res) => {
        this.fulfillmentFlags.set({
          enable_delivery: res.settings.enable_delivery ?? true,
          enable_meetup: res.settings.enable_meetup ?? true,
          enable_stall_dropoff: res.settings.enable_stall_dropoff ?? true,
        });
      },
      error: () => {
        // ignore
      },
    });
  }

  toggleFulfillment(key: 'enable_delivery' | 'enable_meetup' | 'enable_stall_dropoff', label: string): void {
    const nextValue = !this.fulfillmentFlags()[key];
    this.togglingFulfillment.set(key);
    this.api.updateSettings({ [key]: nextValue }).subscribe({
      next: (res) => {
        this.fulfillmentFlags.set({
          enable_delivery: res.settings.enable_delivery ?? true,
          enable_meetup: res.settings.enable_meetup ?? true,
          enable_stall_dropoff: res.settings.enable_stall_dropoff ?? true,
        });
        this.togglingFulfillment.set(null);
        this.toast.add({
          severity: nextValue ? 'success' : 'warn',
          summary: `${label} ${nextValue ? 'Enabled' : 'Disabled'}`,
          detail: nextValue
            ? `${label} is now visible on Storefront checkout.`
            : `${label} is now hidden on Storefront checkout.`,
        });
      },
      error: (err) => {
        this.togglingFulfillment.set(null);
        this.toast.add({ severity: 'error', summary: 'Error', detail: err.error?.message || 'Could not update setting.' });
      },
    });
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

  deleteOrder(order: Order): void {
    let stockNote = 'This permanently removes the order and its payment records.';
    if (order.status === 'placed') {
      stockNote = 'Reserved stock for this order will be released back to available inventory.';
    } else if (order.status === 'confirmed' || order.status === 'out_for_delivery') {
      stockNote = 'Items from this in-flight order will be returned to stock automatically.';
    }

    this.confirm.confirm({
      header: 'Delete Order',
      message: `Permanently delete order "${order.order_number}"? ${stockNote}`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Delete',
      rejectLabel: 'Cancel',
      acceptButtonStyleClass: 'p-button-danger',
      rejectButtonStyleClass: 'p-button-text p-button-secondary',
      accept: () => {
        this.api.deleteOrder(order.id).subscribe({
          next: (res) => {
            if (this.isSharingFor(order.id)) {
              this.stopGps(order.id, false);
            }
            if (this.selectedOrder()?.id === order.id) {
              this.detailDialog = false;
              this.selectedOrder.set(null);
            }
            this.toast.add({ severity: 'info', summary: 'Order Deleted', detail: res.message });
            this.loadOrders();
            this.notifState.refresh(false);
          },
          error: (err) => this.toast.add({ severity: 'error', summary: 'Error', detail: err.error?.message || 'Could not delete order.' }),
        });
      },
    });
  }

  verifyPayment(p: Payment, approved: boolean): void {
    this.api.verifyPayment(p.id, approved).subscribe({
      next: () => {
        this.toast.add({ severity: approved ? 'success' : 'warn', summary: 'Payment Updated', detail: approved ? 'Marked paid.' : 'Rejected.' });
        this.openOrder(this.selectedOrder()!.id);
        this.loadOrders();
        this.notifState.refresh(false);
      },
      error: (err) => this.toast.add({ severity: 'error', summary: 'Error', detail: err.error?.message || 'Failed.' }),
    });
  }

  changeStatus(orderId: number, status: string, note?: string, idVerified = false, startTrackingAfter = false): void {
    if (this.updatingStatus()) return;
    this.updatingStatus.set(true);
    this.api.updateOrderStatus(orderId, { status, note, id_verified: idVerified }).subscribe({
      next: (res) => {
        this.updatingStatus.set(false);
        if (
          (status === 'delivered' || status === 'ready_for_pickup' || status === 'failed_delivery' || status === 'cancelled') &&
          this.isSharingFor(orderId)
        ) {
          this.stopGps(orderId, false);
        }
        this.selectedOrder.set(res.data);
        this.loadOrders();
        this.notifState.refresh(false);
        this.toast.add({ severity: 'success', summary: 'Order Updated', detail: `Status is now ${status.replace('_', ' ')}.` });
        if (startTrackingAfter) {
          this.startGps(res.data);
        }
      },
      error: (err) => {
        this.updatingStatus.set(false);
        this.toast.add({ severity: 'error', summary: 'Error', detail: err.error?.message || 'Transition not allowed.' });
      },
    });
  }

  acceptAndShareLocation(orderId: number): void {
    this.changeStatus(orderId, 'confirmed', 'Accepted & live tracking started', false, true);
  }

  fulfillmentLabel(type?: string): string {
    if (type === 'stall_pickup') return 'STALL PICKUP';
    if (type === 'meetup') return 'MEET-UP';
    return 'DELIVERY';
  }

  waiveDeliveryFee(order: Order): void {
    this.confirm.confirm({
      header: 'Waive Delivery Fee',
      message: `Waive the ₱${Number(order.delivery_fee).toFixed(2)} delivery fee for ${order.order_number}? Order total will update to ₱${(Number(order.subtotal) - Number(order.discount || 0)).toFixed(2)}.`,
      icon: 'pi pi-tag',
      acceptLabel: 'Waive Fee (₱0)',
      rejectLabel: 'Cancel',
      acceptButtonStyleClass: 'p-button-success',
      rejectButtonStyleClass: 'p-button-text p-button-secondary',
      accept: () => {
        this.api.waiveDeliveryFee(order.id).subscribe({
          next: (res) => {
            this.selectedOrder.set(res.data);
            this.loadOrders();
            this.toast.add({ severity: 'success', summary: 'Fee Waived', detail: res.message });
          },
          error: (err) => this.toast.add({ severity: 'error', summary: 'Error', detail: err.error?.message || 'Could not waive delivery fee.' }),
        });
      },
    });
  }

  copyTrackingLink(order: Order): void {
    if (!order.tracking_token) return;
    const base = resolveRuntimeStorefrontUrl();
    const url = `${base}/track/${order.tracking_token}`;
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(url).then(() => {
        this.toast.add({
          severity: 'info',
          summary: 'Tracking Link Copied',
          detail: url,
        });
      });
    } else {
      this.toast.add({ severity: 'info', summary: 'Customer Tracking URL', detail: url });
    }
  }

  startGps(order: Order): void {
    this.liveGps.startGps(order);
  }

  stopGps(orderId: number, clearRemote = true): void {
    this.liveGps.stopGpsForOrder(orderId, clearRemote);
  }

  stopAllGps(clearRemote = true): void {
    this.liveGps.stopAll(clearRemote);
  }

  async sendLandmarkLocation(order: Order): Promise<void> {
    await this.liveGps.sendLandmarkLocation(order, this.manualLandmark);
  }

  nudgeTowardCustomer(order: Order): void {
    this.liveGps.nudgeTowardCustomer(order);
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
      case 'ready_for_pickup':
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
