import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, ElementRef, inject, OnDestroy, OnInit, signal, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import * as L from 'leaflet';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { TagModule } from 'primeng/tag';
import { StorefrontApiService } from 'shared';

@Component({
  selector: 'app-track',
  imports: [CurrencyPipe, DatePipe, FormsModule, RouterLink, ButtonModule, InputTextModule, TagModule, MessageModule],
  template: `
    <div class="track-wrap">
      <div class="track-head" [class.centered]="!order()">
        <a routerLink="/" class="back-link"><i class="pi pi-arrow-left" aria-hidden="true"></i> Back to Catalog</a>
        <h1>Order Tracking &amp; Receipt</h1>
      </div>

      @if (!order()) {
        <section class="lookup-card animate-enter">
          <h2>Look Up Your Order</h2>
          <p class="muted">Enter your order number to check live delivery status and receipt.</p>
          @if (errorMsg()) {
            <p-message severity="error" [text]="errorMsg()!" />
          }
          <div class="field">
            <label for="onum">Order Number</label>
            <input pInputText id="onum" [(ngModel)]="lookupOrderNumber" (keyup.enter)="lookup()" autocapitalize="characters" enterkeyhint="search" placeholder="ORD-2026..." fluid />
          </div>
          <p-button label="Track Order" icon="pi pi-search" (onClick)="lookup()" [disabled]="!lookupOrderNumber.trim()" fluid />
          <div class="lookup-tips">
            <span><i class="pi pi-info-circle" aria-hidden="true"></i> Copy and paste the order number sent to you via SMS when your order is out for delivery or ready for pickup.</span>
          </div>
        </section>
      } @else {
        @let o = order()!;
        <section class="order-card animate-enter">
          <div class="order-top">
            <div>
              <h2 class="order-num">{{ o.order_number }}</h2>
              <div class="muted">Placed {{ o.created_at | date: 'medium' }}</div>
            </div>
            <div class="order-badges">
              <p-tag [value]="fulfillmentLabel(o.fulfillment_type)" severity="info" />
              <p-tag [value]="o.status.replaceAll('_', ' ').toUpperCase()" [severity]="statusSeverity(o.status)" />
              <p-tag [value]="'PAYMENT: ' + o.payment_status.replaceAll('_', ' ').toUpperCase()" severity="secondary" />
            </div>
          </div>

          @if (o.status !== 'cancelled' && o.status !== 'failed_delivery') {
            <div class="stepper">
              @for (step of stepsForOrder(o); track step.key; let i = $index) {
                <div class="step" [class.done]="stepIndex(o) >= i" [class.current]="stepIndex(o) === i">
                  <div class="step-dot"><i [class]="step.icon" aria-hidden="true"></i></div>
                  <span>{{ step.label }}</span>
                </div>
              }
            </div>
          }

          @if (o.fulfillment_type === 'stall_pickup' && o.pickup_stall) {
            <div class="stall-track-card">
              <a [href]="resolveStallImageUrl(o.pickup_stall.image_url)" target="_blank" rel="noopener" class="stall-track-photo-wrap">
                <img [src]="resolveStallImageUrl(o.pickup_stall.image_url)" [alt]="o.pickup_stall.name" class="stall-track-photo" />
              </a>
              <div class="stall-track-info">
                <span class="stall-track-badge"><i class="pi pi-shop" aria-hidden="true"></i> Pickup Stall</span>
                <strong>{{ o.pickup_stall.name }}</strong>
                <p>{{ o.pickup_stall.address }}</p>
                <a
                  [href]="'https://www.google.com/maps?q=' + o.pickup_stall.latitude + ',' + o.pickup_stall.longitude"
                  target="_blank"
                  rel="noopener"
                  class="stall-maps-btn"
                >
                  <i class="pi pi-map-marker" aria-hidden="true"></i> Open Stall on Google Maps
                </a>
              </div>
            </div>
          }

          @if (o.status === 'ready_for_pickup') {
            <div class="pickup-ready-banner">
              <i class="pi pi-shop" aria-hidden="true"></i>
              <div>
                <strong>Dropped Off &amp; Ready for Pickup!</strong>
                <p>{{ o.delivery_address }} — Please bring a valid 18+ ID when claiming your order.</p>
              </div>
            </div>
          }

          @if (o.can_cancel) {
            <div class="cancel-banner">
              <span>Need to change your order? You can cancel before the store confirms it.</span>
              <p-button label="Cancel Order" icon="pi pi-times" severity="danger" [outlined]="true" size="small" (onClick)="cancelOrder()" />
            </div>
          }

          @if (o.status === 'confirmed' || o.status === 'out_for_delivery') {
            <div class="live-map-card">
              <div class="live-head">
                <div class="live-head-left">
                  <span class="live-pill" [class.waiting]="!riderLive()">
                    <span class="pulse" [class.idle]="!riderLive()"></span>
                    {{
                      riderLive()
                        ? o.fulfillment_type === 'stall_pickup'
                          ? 'HEADING TO STALL (LIVE)'
                          : 'SELLER LIVE LOCATION'
                        : o.fulfillment_type === 'stall_pickup'
                          ? 'STALL DROP-OFF MAP READY'
                          : 'DELIVERY MAP READY'
                    }}
                  </span>
                  @if (distanceLabel()) {
                    <span class="dist-chip">
                      <i class="pi pi-directions" aria-hidden="true"></i>
                      {{ distanceLabel() }}
                    </span>
                  }
                  @if (etaLabel()) {
                    <span class="eta-chip">
                      <i class="pi pi-clock" aria-hidden="true"></i>
                      {{ etaLabel() }}
                    </span>
                  }
                </div>
                <div class="live-head-right">
                  <span class="muted">
                    @if (riderUpdatedAt()) {
                      Updated {{ riderUpdatedAt() | date: 'mediumTime' }}
                    } @else {
                      {{
                        o.fulfillment_type === 'stall_pickup'
                          ? 'Waiting for seller to share live trip to the stall...'
                          : 'Waiting for seller to share live location...'
                      }}
                    }
                  </span>
                  <button
                    type="button"
                    class="recenter-btn"
                    [attr.aria-label]="mapTheme() === 'dark' ? 'Switch to light map' : 'Switch to dark map'"
                    (click)="toggleMapTheme()"
                  >
                    <i [class]="mapTheme() === 'dark' ? 'pi pi-sun' : 'pi pi-moon'" aria-hidden="true"></i>
                    {{ mapTheme() === 'dark' ? 'Light' : 'Dark' }}
                  </button>
                  @if (riderLive()) {
                    <button type="button" class="recenter-btn" (click)="fitBothPins()">Re-center</button>
                  }
                </div>
              </div>
              <div #liveMap class="live-map" [class.dark-tiles]="mapTheme() === 'dark'"></div>
              <div class="map-legend">
                <span><i class="legend-dot rider"></i> Seller / Rider (live)</span>
                <span>
                  <i class="legend-dot dest"></i>
                  {{ o.fulfillment_type === 'stall_pickup' ? (o.pickup_stall?.name || 'Drop-off Stall') : 'Your Delivery Pin' }}
                </span>
                @if (routeSource() === 'osrm') {
                  <span class="legend-route"><i class="legend-line"></i> Highway / Road Route</span>
                }
              </div>
            </div>
          }

          <div class="receipt-box">
            <h3>Order Receipt</h3>
            @for (item of o.items || []; track item.id) {
              <div class="r-row">
                <span>{{ item.quantity }}× {{ item.product_name_snapshot }} <span class="muted">({{ item.flavor_snapshot }})</span></span>
                <strong class="tabular-nums">{{ item.line_total | currency: 'PHP':'symbol':'1.2-2' }}</strong>
              </div>
            }
            <div class="r-divider"></div>
            <div class="r-row"><span>Subtotal</span><span class="tabular-nums">{{ o.subtotal | currency: 'PHP':'symbol':'1.2-2' }}</span></div>
            <div class="r-row"><span>Delivery Fee</span><span class="tabular-nums">{{ o.delivery_fee | currency: 'PHP':'symbol':'1.2-2' }}</span></div>
            <div class="r-row grand"><span>Total</span><span class="tabular-nums">{{ o.total | currency: 'PHP':'symbol':'1.2-2' }}</span></div>
          </div>

          <div class="timeline-box">
            <h3>Status History</h3>
            @for (h of o.status_history || []; track h.id) {
              <div class="tl-row">
                <span class="tl-dot"></span>
                <div>
                  <strong>{{ h.to_status.replace('_', ' ') }}</strong>
                  <span class="muted"> · {{ h.created_at | date: 'short' }}</span>
                  @if (h.note) {
                    <div class="muted">{{ h.note }}</div>
                  }
                </div>
              </div>
            }
          </div>
        </section>
      }
    </div>
  `,
  styles: `
    .track-wrap { max-width: 780px; margin: 0 auto; }
    .track-head {
      margin-bottom: 1.5rem;
      h1 { margin: 0.35rem 0 0; font-size: 2rem; color: #ffffff; }
      &.centered { text-align: center; }
    }
    .back-link { display: inline-flex; align-items: center; gap: 0.4rem; font-size: 0.84rem; font-weight: 600; color: var(--color-muted-foreground); text-decoration: none; }

    .lookup-card,
    .order-card {
      background: var(--color-surface);
      border: 1px solid var(--color-border);
      border-radius: var(--radius-md);
      padding: 1.75rem;
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }

    .lookup-card {
      max-width: 500px;
      margin: 0 auto;
      h2 { margin: 0; font-size: 1.45rem; color: #ffffff; }
    }

    .lookup-tips {
      padding-top: 0.75rem;
      border-top: 1px solid var(--color-border);
      font-size: 0.8rem;
      color: var(--color-muted-foreground);
      i { color: var(--color-accent); margin-right: 0.35rem; }
    }

    .field { display: flex; flex-direction: column; gap: 0.35rem; label { font-size: 0.82rem; font-weight: 600; color: var(--color-secondary); } }
    .muted { font-size: 0.82rem; color: var(--color-muted-foreground); }

    .order-top { display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 1rem; }
    .order-num { margin: 0 0 0.2rem; font-family: var(--font-mono); font-size: 1.25rem; font-weight: 700; color: #ffffff; }
    .order-badges { display: flex; gap: 0.45rem; flex-wrap: wrap; }

    .stepper {
      display: grid; grid-template-columns: repeat(4, 1fr); gap: 0.5rem;
      padding: 1rem; background: var(--color-surface-subtle); border: 1px solid var(--color-border); border-radius: 12px;
    }

    .step {
      display: flex; flex-direction: column; align-items: center; text-align: center; gap: 0.4rem;
      font-size: 0.76rem; color: var(--color-muted-foreground); font-weight: 600;
      &.done { color: #ffffff; .step-dot { background: var(--color-accent); color: #08080a; border-color: var(--color-accent); } }
      &.current .step-dot { box-shadow: 0 0 0 4px rgba(212, 175, 55, 0.25); }
    }

    .step-dot {
      width: 36px; height: 36px; border-radius: 999px; background: var(--color-surface); border: 2px solid var(--color-border-strong);
      display: inline-flex; align-items: center; justify-content: center; font-size: 0.9rem;
    }

    .cancel-banner {
      display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.75rem;
      padding: 0.85rem 1rem; background: rgba(239, 68, 68, 0.1); border: 1px solid rgba(239, 68, 68, 0.3); border-radius: 10px;
      font-size: 0.84rem; color: #fca5a5;
    }

    .pickup-ready-banner {
      display: flex; align-items: flex-start; gap: 0.75rem;
      padding: 0.95rem 1.05rem; border-radius: 10px;
      background: rgba(16, 185, 129, 0.12); border: 1px solid rgba(16, 185, 129, 0.35); color: #a7f3d0;
      i { font-size: 1.25rem; color: #34d399; margin-top: 0.1rem; }
      strong { display: block; color: #ffffff; font-size: 0.94rem; margin-bottom: 0.15rem; }
      p { margin: 0; font-size: 0.82rem; color: #d1fae5; }
    }

    .stall-track-card {
      display: grid; grid-template-columns: 120px minmax(0, 1fr); gap: 1rem; align-items: center;
      padding: 0.9rem; border-radius: 12px;
      background: rgba(212, 175, 55, 0.08); border: 1px solid rgba(212, 175, 55, 0.28);
    }
    @media (max-width: 520px) {
      .stall-track-card { grid-template-columns: 1fr; }
    }
    .stall-track-photo-wrap {
      display: block; border-radius: 8px; overflow: hidden; aspect-ratio: 3 / 4; max-height: 165px; width: 100%;
      border: 1px solid rgba(255, 255, 255, 0.14);
    }
    .stall-track-photo { width: 100%; height: 100%; object-fit: cover; display: block; }
    .stall-track-info {
      display: flex; flex-direction: column; gap: 0.3rem;
      strong { color: #ffffff; font-size: 0.98rem; }
      p { margin: 0; font-size: 0.82rem; color: var(--color-secondary); line-height: 1.4; }
    }
    .stall-track-badge {
      display: inline-flex; align-items: center; gap: 0.35rem; font-size: 0.72rem; font-weight: 700;
      text-transform: uppercase; letter-spacing: 0.06em; color: var(--color-accent);
    }
    .stall-maps-btn {
      display: inline-flex; align-items: center; gap: 0.35rem; margin-top: 0.25rem;
      font-size: 0.8rem; font-weight: 600; color: var(--color-accent); text-decoration: none;
    }

    .live-map-card { border: 1px solid var(--color-border-strong); border-radius: 12px; overflow: hidden; background: var(--color-surface-subtle); }
    .live-head { padding: 0.75rem 1rem; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.5rem; border-bottom: 1px solid var(--color-border); }
    .live-head-left, .live-head-right { display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; }
    .live-pill {
      display: inline-flex; align-items: center; gap: 0.45rem; font-size: 0.74rem; font-weight: 700; letter-spacing: 0.06em; color: #34d399;
      &.waiting { color: var(--color-accent); }
    }
    .dist-chip {
      display: inline-flex; align-items: center; gap: 0.3rem;
      font-size: 0.74rem; font-weight: 700; padding: 0.18rem 0.58rem; border-radius: 999px;
      background: rgba(59, 130, 246, 0.18); color: #93c5fd;
      i { font-size: 0.68rem; }
    }
    .eta-chip {
      display: inline-flex; align-items: center; gap: 0.3rem;
      font-size: 0.74rem; font-weight: 700; padding: 0.18rem 0.58rem; border-radius: 999px;
      background: rgba(212, 175, 55, 0.16); border: 1px solid rgba(212, 175, 55, 0.35); color: #facc15;
      i { font-size: 0.68rem; }
    }
    .recenter-btn {
      display: inline-flex; align-items: center; gap: 0.32rem;
      border: 1px solid var(--color-border-strong); background: var(--color-surface); color: #f4f4f6;
      border-radius: 6px; padding: 0.25rem 0.65rem; font-size: 0.75rem; font-weight: 600; min-height: 30px; cursor: pointer;
      i { font-size: 0.7rem; color: var(--color-accent); }
    }
    .pulse {
      width: 8px; height: 8px; border-radius: 999px; background: #10b981; box-shadow: 0 0 0 4px rgba(16, 185, 129, 0.25);
      &.idle { background: var(--color-accent); box-shadow: 0 0 0 4px rgba(212, 175, 55, 0.22); }
    }
    .live-map { height: 340px; background: #e8ecef; z-index: 1; &.dark-tiles { background: #14161a; } }
    :host ::ng-deep .live-map.dark-tiles .leaflet-tile-pane {
      filter: invert(100%) hue-rotate(180deg) brightness(92%) contrast(92%) saturate(85%);
    }
    :host ::ng-deep .live-map.dark-tiles .leaflet-control-zoom a {
      background: #18181d;
      color: #f4f4f6;
      border-color: rgba(255, 255, 255, 0.14);
    }
    :host ::ng-deep .live-map.dark-tiles .leaflet-control-attribution {
      background: rgba(14, 14, 18, 0.78);
      color: #9ca3af;
      a { color: #93c5fd; }
    }
    .map-legend {
      display: flex; align-items: center; gap: 1rem; flex-wrap: wrap;
      padding: 0.55rem 1rem; border-top: 1px solid var(--color-border); font-size: 0.76rem; color: var(--color-muted-foreground);
      span { display: inline-flex; align-items: center; gap: 0.38rem; }
    }
    .legend-dot {
      width: 10px; height: 10px; border-radius: 999px; display: inline-block;
      &.rider { background: #3b82f6; box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.26); }
      &.dest { background: var(--color-accent); border: 2px solid #08080a; }
    }
    .legend-line {
      width: 18px; height: 3px; border-radius: 999px; display: inline-block; background: #60a5fa;
    }
    :host ::ng-deep .rider-live-icon,
    :host ::ng-deep .dest-pin-icon { background: transparent; border: none; }
    :host ::ng-deep .rider-beacon-wrap {
      position: relative; width: 34px; height: 34px; display: flex; align-items: center; justify-content: center;
    }
    :host ::ng-deep .rider-halo {
      position: absolute; inset: 0; border-radius: 999px;
      background: rgba(59, 130, 246, 0.28);
      animation: rider-pulse 2s ease-out infinite;
    }
    :host ::ng-deep .rider-beacon {
      position: relative; width: 26px; height: 26px; border-radius: 999px;
      background: linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%);
      border: 2.5px solid #ffffff;
      box-shadow: 0 3px 10px rgba(0, 0, 0, 0.55);
      display: flex; align-items: center; justify-content: center;
      transition: transform 350ms ease;
    }
    @keyframes rider-pulse {
      0% { transform: scale(0.75); opacity: 0.85; }
      100% { transform: scale(1.65); opacity: 0; }
    }

    .receipt-box, .timeline-box { padding-top: 0.75rem; border-top: 1px solid var(--color-border); h3 { margin: 0 0 0.75rem; font-size: 1.2rem; color: #ffffff; } }
    .r-row { display: flex; justify-content: space-between; padding: 0.35rem 0; font-size: 0.9rem; color: var(--color-secondary); &.grand { font-size: 1.1rem; font-weight: 700; padding-top: 0.6rem; color: #ffffff; } }
    .r-divider { height: 1px; background: var(--color-border); margin: 0.5rem 0; }
    .tl-row { display: flex; align-items: flex-start; gap: 0.65rem; padding: 0.45rem 0; font-size: 0.86rem; color: var(--color-secondary); strong { color: #ffffff; } }
    .tl-dot { width: 9px; height: 9px; margin-top: 6px; border-radius: 999px; background: var(--color-accent); flex-shrink: 0; }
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
  readonly riderLive = signal(false);
  readonly distanceLabel = signal<string | null>(null);
  readonly etaLabel = signal<string | null>(null);
  readonly routeSource = signal<'none' | 'fallback' | 'osrm'>('none');
  readonly mapTheme = signal<'dark' | 'light'>('dark');

  readonly progressSteps = [
    { key: 'placed', label: 'Placed', icon: 'pi pi-shopping-bag' },
    { key: 'confirmed', label: 'Confirmed', icon: 'pi pi-check' },
    { key: 'out_for_delivery', label: 'On The Way', icon: 'pi pi-truck' },
    { key: 'delivered', label: 'Delivered', icon: 'pi pi-home' },
  ];

  readonly pickupSteps = [
    { key: 'placed', label: 'Placed', icon: 'pi pi-shopping-bag' },
    { key: 'confirmed', label: 'Confirmed', icon: 'pi pi-check' },
    { key: 'ready_for_pickup', label: 'At Stall', icon: 'pi pi-shop' },
    { key: 'delivered', label: 'Picked Up', icon: 'pi pi-check-circle' },
  ];

  lookupOrderNumber = '';

  private pollHandle?: ReturnType<typeof setInterval>;
  private map?: L.Map;
  private tileLayer?: L.TileLayer;
  private destMarker?: L.Marker;
  private riderMarker?: L.Marker;
  private routeCasing?: L.Polyline;
  private routeLine?: L.Polyline;
  private hasFittedBounds = false;
  private resizeObserver?: ResizeObserver;
  private routeAbort?: AbortController;
  private animFrameId?: number;
  private lastRiderCoord?: { lat: number; lng: number };
  private lastRoutedCoord?: { lat: number; lng: number };
  private lastRoutedAtMs = 0;
  private currentHeadingDeg = 0;
  private hasFittedRoute = false;
  private visibilityHandler?: () => void;

  ngOnInit(): void {
    const token = this.route.snapshot.paramMap.get('token');
    if (token) {
      this.loadByToken(token);
    }
  }

  ngOnDestroy(): void {
    if (this.pollHandle) clearInterval(this.pollHandle);
    if (this.visibilityHandler && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.visibilityHandler);
    }
    if (this.animFrameId !== undefined) cancelAnimationFrame(this.animFrameId);
    this.routeAbort?.abort();
    this.resizeObserver?.disconnect();
    this.map?.remove();
  }

  stepsForOrder(o: any) {
    return o?.fulfillment_type === 'stall_pickup' || o?.status === 'ready_for_pickup'
      ? this.pickupSteps
      : this.progressSteps;
  }

  fulfillmentLabel(type?: string): string {
    if (type === 'stall_pickup') return 'STALL PICKUP';
    if (type === 'meetup') return 'MEET-UP';
    return 'DELIVERY';
  }

  resolveStallImageUrl(url?: string | null): string {
    const clean = (url || '').trim();
    if (!clean || clean === '/storage/stall/dropline-stall-10.jpg') {
      return '/stall/dropline-stall-10.jpg';
    }
    return clean;
  }

  stepIndex(o: any): number {
    return this.stepsForOrder(o).findIndex((s) => s.key === o?.status);
  }

  statusSeverity(status: string): 'success' | 'info' | 'warn' | 'danger' | 'secondary' {
    switch (status) {
      case 'delivered':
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

  lookup(): void {
    if (!this.lookupOrderNumber.trim()) return;
    this.errorMsg.set(null);
    this.api.lookupOrder(this.lookupOrderNumber).subscribe({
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
      error: (err) =>
        this.toast.add({ severity: 'error', summary: 'Cannot Cancel', detail: err.error?.message || 'Failed.' }),
    });
  }

  fitBothPins(): void {
    if (!this.map) return;
    if (this.routeLine && this.routeLine.getLatLngs().length >= 2) {
      this.map.fitBounds(this.routeLine.getBounds(), { padding: [46, 46], maxZoom: 16 });
      return;
    }
    const points: L.LatLngExpression[] = [];
    if (this.riderMarker) points.push(this.riderMarker.getLatLng());
    if (this.destMarker) points.push(this.destMarker.getLatLng());
    if (points.length === 2) {
      this.map.fitBounds(L.latLngBounds(points), { padding: [46, 46], maxZoom: 16 });
    } else if (points.length === 1) {
      this.map.setView(points[0], 15);
    }
  }

  toggleMapTheme(): void {
    const next = this.mapTheme() === 'dark' ? 'light' : 'dark';
    this.mapTheme.set(next);
    if (this.map) {
      this.refreshRouteStyles();
    }
  }

  private applyTileLayer(): void {
    if (!this.map || this.tileLayer) return;
    this.tileLayer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
      crossOrigin: true,
    }).addTo(this.map);
  }

  private refreshRouteStyles(): void {
    const isDark = this.mapTheme() === 'dark';
    const isOsrm = this.routeSource() === 'osrm';
    if (this.routeCasing) {
      this.routeCasing.setStyle({
        color: isDark ? '#1d4ed8' : '#1e3a8a',
        opacity: isDark ? 0.42 : 0.24,
      });
    }
    if (this.routeLine) {
      this.routeLine.setStyle({
        color: isDark ? '#60a5fa' : '#2563eb',
        weight: isOsrm ? 4.5 : 3,
        dashArray: isOsrm ? undefined : '6 8',
        opacity: isOsrm ? 0.95 : 0.75,
      });
    }
  }

  private setupLivePolling(order: any): void {
    if (this.pollHandle) clearInterval(this.pollHandle);

    const activeStatuses = ['placed', 'confirmed', 'out_for_delivery'];
    if (!activeStatuses.includes(order.status)) {
      this.riderLive.set(false);
      this.riderUpdatedAt.set(null);
      this.distanceLabel.set(null);
      this.etaLabel.set(null);
      this.routeSource.set('none');
      return;
    }

    const canTrackMap = order.status === 'confirmed' || order.status === 'out_for_delivery';
    if (canTrackMap) {
      setTimeout(() => this.initLiveMap(order), 80);
    }

    const poll = () => {
      const current = this.order();
      if (!current?.tracking_token) return;

      this.api.getDeliveryLocation(current.tracking_token).subscribe({
        next: (loc) => {
          if (loc.order_status !== current.status) {
            this.loadByToken(current.tracking_token);
            return;
          }

          if (!canTrackMap) return;

          if (loc.rider) {
            if (!this.map) {
              this.initLiveMap(current);
            }
            if (this.map) {
              this.riderLive.set(true);
              this.riderUpdatedAt.set(loc.rider.recorded_at);
              this.updateRiderPin(Number(loc.rider.latitude), Number(loc.rider.longitude), current);
            }
          } else {
            this.riderLive.set(false);
            this.riderUpdatedAt.set(null);
            this.distanceLabel.set(null);
            this.etaLabel.set(null);
            this.routeSource.set('none');
            this.lastRiderCoord = undefined;
            this.lastRoutedCoord = undefined;
            this.hasFittedRoute = false;
            if (this.riderMarker) {
              this.riderMarker.remove();
              this.riderMarker = undefined;
            }
            if (this.routeCasing) {
              this.routeCasing.remove();
              this.routeCasing = undefined;
            }
            if (this.routeLine) {
              this.routeLine.remove();
              this.routeLine = undefined;
            }
          }
        },
      });
    };

    if (this.visibilityHandler && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.visibilityHandler);
    }
    if (typeof document !== 'undefined') {
      this.visibilityHandler = () => {
        if (document.visibilityState === 'visible') {
          poll();
        }
      };
      document.addEventListener('visibilitychange', this.visibilityHandler);
    }

    setTimeout(poll, 120);
    this.pollHandle = setInterval(poll, canTrackMap ? 2000 : 3000);
  }

  private initLiveMap(order: any): void {
    if (!this.liveMapEl || this.map) return;
    const el = this.liveMapEl.nativeElement;
    const lat = order.latitude ? Number(order.latitude) : 16.4023;
    const lng = order.longitude ? Number(order.longitude) : 120.596;
    this.map = L.map(el).setView([lat, lng], 14);
    this.applyTileLayer();

    if (order.latitude && order.longitude) {
      const destIcon = L.divIcon({
        className: 'dest-pin-icon',
        html: `<svg width="28" height="36" viewBox="0 0 32 42" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <path d="M16 1C7.716 1 1 7.716 1 16C1 26.8 16 41 16 41C16 41 31 26.8 31 16C31 7.716 24.284 1 16 1Z" fill="#1C1917" stroke="#EAB308" stroke-width="2.4"/>
          <circle cx="16" cy="15.5" r="5.5" fill="#EAB308"/>
        </svg>`,
        iconSize: [28, 36],
        iconAnchor: [14, 35],
      });
      const destLabel =
        order.fulfillment_type === 'stall_pickup'
          ? order.pickup_stall?.name || 'Dropline Stall #10 Mabini Shopping Center'
          : 'Your Delivery Pin';
      this.destMarker = L.marker([Number(order.latitude), Number(order.longitude)], { icon: destIcon })
        .bindPopup(destLabel)
        .addTo(this.map);
    }

    if (order.rider_location) {
      this.riderLive.set(true);
      this.riderUpdatedAt.set(order.rider_location.recorded_at);
      this.updateRiderPin(Number(order.rider_location.latitude), Number(order.rider_location.longitude), order);
    }

    setTimeout(() => this.map?.invalidateSize(), 250);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.map?.invalidateSize());
      this.resizeObserver.observe(el);
    }
  }

  private buildRiderIcon(headingDeg: number): L.DivIcon {
    return L.divIcon({
      className: 'rider-live-icon',
      html: `<div class="rider-beacon-wrap" aria-hidden="true">
        <span class="rider-halo"></span>
        <div class="rider-beacon" style="transform: rotate(${Math.round(headingDeg)}deg)">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none">
            <path d="M12 2L20 20L12 16L4 20L12 2Z" fill="#ffffff"/>
          </svg>
        </div>
      </div>`,
      iconSize: [34, 34],
      iconAnchor: [17, 17],
    });
  }

  private updateRiderPin(lat: number, lng: number, order: any): void {
    if (!this.map) return;

    const prev = this.lastRiderCoord;
    const movedMeters = prev ? this.haversineKm(prev.lat, prev.lng, lat, lng) * 1000 : 0;

    if (prev && movedMeters >= 5) {
      this.currentHeadingDeg = this.bearingDeg(prev.lat, prev.lng, lat, lng);
    } else if (!prev && order.latitude && order.longitude) {
      this.currentHeadingDeg = this.bearingDeg(lat, lng, Number(order.latitude), Number(order.longitude));
    }

    if (this.riderMarker) {
      this.riderMarker.setIcon(this.buildRiderIcon(this.currentHeadingDeg));
      if (prev && movedMeters >= 1 && movedMeters <= 5000) {
        this.animateMarkerTo(this.riderMarker, [prev.lat, prev.lng], [lat, lng], 850);
      } else {
        this.riderMarker.setLatLng([lat, lng]);
      }
    } else {
      this.riderMarker = L.marker([lat, lng], {
        icon: this.buildRiderIcon(this.currentHeadingDeg),
        zIndexOffset: 500,
      })
        .bindPopup('Seller / Delivery Rider (Live)')
        .addTo(this.map);
    }

    this.lastRiderCoord = { lat, lng };

    if (order.latitude && order.longitude) {
      const destLat = Number(order.latitude);
      const destLng = Number(order.longitude);

      // Draw immediate fallback line only if no route exists yet
      if (!this.routeLine) {
        this.drawRoutePolyline(
          [
            [lat, lng],
            [destLat, destLng],
          ],
          false,
        );
        const km = this.haversineKm(lat, lng, destLat, destLng);
        this.distanceLabel.set(this.formatDistance(km * 1000));
      }

      // Throttle OSRM highway/street route recalculation (only if never routed, moved >= 40m, or stale > 25s)
      const nowMs = Date.now();
      const movedSinceRouteM = this.lastRoutedCoord
        ? this.haversineKm(this.lastRoutedCoord.lat, this.lastRoutedCoord.lng, lat, lng) * 1000
        : Infinity;

      if (!this.lastRoutedCoord || movedSinceRouteM >= 40 || (movedMeters >= 5 && nowMs - this.lastRoutedAtMs >= 25000)) {
        this.lastRoutedCoord = { lat, lng };
        this.lastRoutedAtMs = nowMs;
        void this.fetchRoadRoute(lat, lng, destLat, destLng);
      }
    }

    if (!this.hasFittedBounds) {
      this.hasFittedBounds = true;
      this.fitBothPins();
    }
  }

  private async fetchRoadRoute(fromLat: number, fromLng: number, toLat: number, toLng: number): Promise<void> {
    this.routeAbort?.abort();
    const controller = new AbortController();
    this.routeAbort = controller;

    const url =
      `https://router.project-osrm.org/route/v1/driving/` +
      `${fromLng},${fromLat};${toLng},${toLat}?overview=full&geometries=geojson&steps=false`;

    try {
      const resp = await fetch(url, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
      if (!resp.ok) return;
      const data = (await resp.json()) as {
        code?: string;
        routes?: Array<{
          distance: number;
          duration: number;
          geometry?: { coordinates: Array<[number, number]> };
        }>;
      };
      if (controller.signal.aborted) return;

      const route = data.routes?.[0];
      const coords = route?.geometry?.coordinates;
      if (!route || !Array.isArray(coords) || coords.length < 2) return;

      // GeoJSON coordinates are [lng, lat] -> convert to Leaflet [lat, lng]
      const latLngs: Array<[number, number]> = coords.map(([lon, la]) => [la, lon]);
      this.drawRoutePolyline(latLngs, true);
      this.distanceLabel.set(this.formatDistance(route.distance));
      this.etaLabel.set(this.formatEta(route.duration));

      // Align rider heading arrow along the first road segment on initial route load
      if (latLngs.length >= 2 && this.riderMarker && !this.hasFittedRoute) {
        this.currentHeadingDeg = this.bearingDeg(latLngs[0][0], latLngs[0][1], latLngs[1][0], latLngs[1][1]);
        this.riderMarker.setIcon(this.buildRiderIcon(this.currentHeadingDeg));
      }

      if (!this.hasFittedRoute) {
        this.hasFittedRoute = true;
        this.fitBothPins();
      }
    } catch {
      // Fallback straight dashed line remains visible if OSRM is unreachable or aborted
    }
  }

  private drawRoutePolyline(coords: Array<[number, number]>, isRoadRoute: boolean): void {
    if (!this.map) return;
    const isDark = this.mapTheme() === 'dark';
    this.routeSource.set(isRoadRoute ? 'osrm' : 'fallback');

    if (isRoadRoute) {
      if (this.routeCasing) {
        this.routeCasing.setLatLngs(coords);
      } else {
        this.routeCasing = L.polyline(coords, {
          color: isDark ? '#1d4ed8' : '#1e3a8a',
          weight: 9,
          opacity: isDark ? 0.42 : 0.24,
          lineCap: 'round',
          lineJoin: 'round',
        }).addTo(this.map);
      }
    } else if (this.routeCasing) {
      this.routeCasing.remove();
      this.routeCasing = undefined;
    }

    if (this.routeLine) {
      this.routeLine.setLatLngs(coords);
      this.routeLine.setStyle({
        color: isDark ? '#60a5fa' : '#2563eb',
        weight: isRoadRoute ? 4.5 : 3,
        dashArray: isRoadRoute ? undefined : '6 8',
        opacity: isRoadRoute ? 0.95 : 0.75,
        lineCap: 'round',
        lineJoin: 'round',
      });
    } else {
      this.routeLine = L.polyline(coords, {
        color: isDark ? '#60a5fa' : '#2563eb',
        weight: isRoadRoute ? 4.5 : 3,
        dashArray: isRoadRoute ? undefined : '6 8',
        opacity: isRoadRoute ? 0.95 : 0.75,
        lineCap: 'round',
        lineJoin: 'round',
      }).addTo(this.map);
    }
  }

  private animateMarkerTo(marker: L.Marker, from: [number, number], to: [number, number], durationMs: number): void {
    if (this.animFrameId !== undefined) {
      cancelAnimationFrame(this.animFrameId);
    }
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      const curLat = from[0] + (to[0] - from[0]) * eased;
      const curLng = from[1] + (to[1] - from[1]) * eased;
      marker.setLatLng([curLat, curLng]);
      if (t < 1) {
        this.animFrameId = requestAnimationFrame(step);
      } else {
        this.animFrameId = undefined;
      }
    };
    this.animFrameId = requestAnimationFrame(step);
  }

  private formatDistance(meters: number): string {
    if (meters < 1000) {
      return `${Math.max(10, Math.round(meters))} m`;
    }
    const km = meters / 1000;
    return km >= 100 ? `${Math.round(km)} km` : `${km.toFixed(1)} km`;
  }

  private formatEta(seconds: number): string {
    const mins = Math.max(1, Math.round(seconds / 60));
    if (mins < 60) {
      return `~${mins} min ETA`;
    }
    const hrs = Math.floor(mins / 60);
    const rem = mins % 60;
    return rem > 0 ? `~${hrs}h ${rem}m ETA` : `~${hrs}h ETA`;
  }

  private bearingDeg(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const toDeg = (rad: number) => (rad * 180) / Math.PI;
    const phi1 = toRad(lat1);
    const phi2 = toRad(lat2);
    const dLon = toRad(lon2 - lon1);
    const y = Math.sin(dLon) * Math.cos(phi2);
    const x = Math.cos(phi1) * Math.sin(phi2) - Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLon);
    return (toDeg(Math.atan2(y, x)) + 360) % 360;
  }

  private haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const R = 6371;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
  }
}
