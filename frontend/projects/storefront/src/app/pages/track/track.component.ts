import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, ElementRef, inject, OnDestroy, OnInit, signal, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import * as L from 'leaflet';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { TagModule } from 'primeng/tag';
import { StorefrontApiService } from 'shared';

@Component({
  selector: 'app-track',
  imports: [CurrencyPipe, DatePipe, FormsModule, CardModule, ButtonModule, InputTextModule, TagModule, MessageModule],
  template: `
    <h2>Order Tracking & Receipt</h2>

    @if (!order()) {
      <p-card header="Look Up Your Order">
        <div class="lookup-form">
          @if (errorMsg()) {
            <p-message severity="error" [text]="errorMsg()!" />
          }
          <input pInputText [(ngModel)]="lookupOrderNumber" placeholder="Order Number (e.g., ORD-2026...)" fluid />
          <input pInputText [(ngModel)]="lookupPhone" placeholder="Mobile Number used at checkout" fluid />
          <p-button label="Track Order" icon="pi pi-search" (onClick)="lookup()" />
        </div>
      </p-card>
    } @else {
      @let o = order()!;
      <div class="track-stack">
        <p-card [header]="'Order ' + o.order_number" [subheader]="'Placed ' + (o.created_at | date: 'medium')">
          <div class="top-tags">
            <p-tag [value]="'STATUS: ' + o.status.toUpperCase()" severity="info" />
            <p-tag [value]="'PAYMENT: ' + o.payment_status.toUpperCase()" severity="success" />
            @if (o.can_cancel) {
              <p-button label="Cancel Order" icon="pi pi-times" severity="danger" [outlined]="true" size="small" (onClick)="cancelOrder()" />
            }
          </div>

          @if (o.status === 'out_for_delivery') {
            <div class="live-map-section">
              <h4>Live Delivery Map</h4>
              <p class="muted">
                @if (riderUpdatedAt()) {
                  Delivery rider location updated at {{ riderUpdatedAt() | date: 'mediumTime' }}
                } @else {
                  Waiting for delivery rider GPS signal...
                }
              </p>
              <div #liveMap class="live-map"></div>
            </div>
          }

          <div class="receipt-section">
            <h4>Order Receipt</h4>
            @for (item of o.items || []; track item.id) {
              <div class="row">
                <span>{{ item.quantity }}× {{ item.product_name_snapshot }} ({{ item.flavor_snapshot }})</span>
                <strong>{{ item.line_total | currency: 'PHP':'symbol':'1.2-2' }}</strong>
              </div>
            }
            <hr />
            <div class="row"><span>Subtotal</span><span>{{ o.subtotal | currency: 'PHP':'symbol':'1.2-2' }}</span></div>
            <div class="row"><span>Delivery Fee</span><span>{{ o.delivery_fee | currency: 'PHP':'symbol':'1.2-2' }}</span></div>
            <div class="row grand"><span>Total</span><span>{{ o.total | currency: 'PHP':'symbol':'1.2-2' }}</span></div>
          </div>

          <div class="history-section">
            <h4>Status Timeline</h4>
            @for (h of o.status_history || []; track h.id) {
              <div class="hist-row">
                <strong>{{ h.to_status }}</strong>
                <span class="muted">{{ h.created_at | date: 'short' }}</span>
                @if (h.note) { <span class="muted">— {{ h.note }}</span> }
              </div>
            }
          </div>
        </p-card>
      </div>
    }
  `,
  styles: `
    h2 { margin-top: 0; }
    .lookup-form { display: flex; flex-direction: column; gap: 0.75rem; max-width: 440px; }
    .track-stack { max-width: 720px; }
    .top-tags { display: flex; gap: 0.5rem; align-items: center; flex-wrap: wrap; margin-bottom: 1rem; }
    .live-map-section { margin: 1rem 0; h4 { margin: 0 0 0.25rem; } }
    .live-map { height: 280px; border-radius: 8px; border: 1px solid #cbd5e1; margin-top: 0.5rem; }
    .receipt-section, .history-section { margin-top: 1.25rem; h4 { margin: 0 0 0.5rem; } }
    .row { display: flex; justify-content: space-between; padding: 0.3rem 0; font-size: 0.92rem; &.grand { font-size: 1.05rem; font-weight: 700; } }
    .hist-row { display: flex; gap: 0.5rem; flex-wrap: wrap; padding: 0.3rem 0; font-size: 0.88rem; border-bottom: 1px solid #f1f5f9; }
    .muted { font-size: 0.82rem; color: #64748b; }
  `,
})
export class TrackComponent implements OnInit, OnDestroy {
  @ViewChild('liveMap') liveMapEl?: ElementRef<HTMLDivElement>;

  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(StorefrontApiService);
  private readonly toast = inject(MessageService);

  readonly order = signal<any | null>(null);
  readonly errorMsg = signal<string | null>(null);
  readonly riderUpdatedAt = signal<string | null>(null);

  lookupOrderNumber = '';
  lookupPhone = '';

  private pollHandle?: ReturnType<typeof setInterval>;
  private map?: L.Map;
  private destMarker?: L.CircleMarker;
  private riderMarker?: L.CircleMarker;

  ngOnInit(): void {
    const token = this.route.snapshot.paramMap.get('token');
    if (token) {
      this.loadByToken(token);
    }
  }

  ngOnDestroy(): void {
    if (this.pollHandle) clearInterval(this.pollHandle);
    this.map?.remove();
  }

  lookup(): void {
    this.errorMsg.set(null);
    this.api.lookupOrder(this.lookupOrderNumber, this.lookupPhone).subscribe({
      next: (res) => {
        this.order.set(res.data);
        this.setupLivePolling(res.data);
      },
      error: (err) => this.errorMsg.set(err.error?.message || 'Order not found.'),
    });
  }

  loadByToken(token: string): void {
    this.api.trackByToken(token).subscribe({
      next: (res) => {
        this.order.set(res.data);
        this.setupLivePolling(res.data);
      },
      error: () => this.errorMsg.set('Order tracking link is invalid.'),
    });
  }

  cancelOrder(): void {
    const token = this.order()?.tracking_token;
    if (!token) return;
    this.api.cancelOrder(token, 'Cancelled by customer').subscribe({
      next: (res) => {
        this.order.set(res.data);
        this.toast.add({ severity: 'info', summary: 'Cancelled', detail: 'Your order has been cancelled.' });
      },
      error: (err) => this.toast.add({ severity: 'error', summary: 'Cannot Cancel', detail: err.error?.message || 'Failed.' }),
    });
  }

  private setupLivePolling(order: any): void {
    if (this.pollHandle) clearInterval(this.pollHandle);
    if (order.status !== 'out_for_delivery') return;

    setTimeout(() => this.initLiveMap(order), 150);

    const poll = () => {
      this.api.getDeliveryLocation(order.tracking_token).subscribe((loc) => {
        if (loc.order_status !== 'out_for_delivery') {
          this.loadByToken(order.tracking_token);
          if (this.pollHandle) clearInterval(this.pollHandle);
          return;
        }
        if (loc.rider && this.map) {
          this.riderUpdatedAt.set(loc.rider.recorded_at);
          if (this.riderMarker) this.riderMarker.remove();
          this.riderMarker = L.circleMarker([loc.rider.latitude, loc.rider.longitude], {
            radius: 10,
            color: '#0284c7',
            fillColor: '#38bdf8',
            fillOpacity: 0.9,
          })
            .bindPopup('Delivery Rider')
            .addTo(this.map);
          this.map.setView([loc.rider.latitude, loc.rider.longitude], 15);
        }
      });
    };

    setTimeout(poll, 300);
    this.pollHandle = setInterval(poll, 8000);
  }

  private initLiveMap(order: any): void {
    if (!this.liveMapEl || this.map) return;
    const lat = order.latitude ?? 14.5995;
    const lng = order.longitude ?? 120.9842;
    this.map = L.map(this.liveMapEl.nativeElement).setView([lat, lng], 14);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
    }).addTo(this.map);

    if (order.latitude && order.longitude) {
      this.destMarker = L.circleMarker([order.latitude, order.longitude], {
        radius: 9,
        color: '#059669',
        fillColor: '#10b981',
        fillOpacity: 0.85,
      })
        .bindPopup('Your Delivery Pin')
        .addTo(this.map);
    }
  }
}
