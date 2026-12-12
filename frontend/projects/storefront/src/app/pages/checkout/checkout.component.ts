import { CurrencyPipe } from '@angular/common';
import { AfterViewInit, Component, ElementRef, inject, OnDestroy, signal, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import * as L from 'leaflet';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';
import { StorefrontApiService } from 'shared';
import { CartService } from '../../services/cart.service';

@Component({
  selector: 'app-checkout',
  imports: [
    CurrencyPipe,
    FormsModule,
    RouterLink,
    ButtonModule,
    InputTextModule,
    TextareaModule,
    SelectModule,
    CheckboxModule,
    MessageModule,
  ],
  template: `
    <div class="checkout-head">
      <a routerLink="/" class="back-link"><i class="pi pi-arrow-left" aria-hidden="true"></i> Continue Shopping</a>
      <h1>Guest Checkout</h1>
    </div>

    @if (cart.items().length === 0) {
      <div class="empty-card">
        <div class="empty-icon"><i class="pi pi-shopping-bag" aria-hidden="true"></i></div>
        <h2>Your bag is empty</h2>
        <p>Add in-stock items from the catalog to proceed with delivery checkout.</p>
        <a routerLink="/"><p-button label="Browse Catalog" icon="pi pi-arrow-left" /></a>
      </div>
    } @else {
      <div class="checkout-grid">
        <div class="steps-col">
          @if (errorMsg()) {
            <p-message severity="error" [text]="errorMsg()!" />
          }

          <section class="step-card">
            <div class="step-title">
              <span class="step-icon"><i class="pi pi-user" aria-hidden="true"></i></span>
              <div>
                <h2>Customer &amp; 18+ Verification</h2>
                <p>No account required — we will call to confirm your order before dispatch.</p>
              </div>
            </div>

            <div class="grid-2">
              <div class="field">
                <label for="cname">Full Name *</label>
                <input pInputText id="cname" [(ngModel)]="form.customer_name" autocomplete="name" enterkeyhint="next" placeholder="Juan Dela Cruz" fluid />
              </div>
              <div class="field">
                <label for="cphone">Mobile Number *</label>
                <input pInputText id="cphone" type="tel" inputmode="tel" [(ngModel)]="form.customer_phone" autocomplete="tel" enterkeyhint="next" placeholder="0917XXXXXXX" fluid />
              </div>
            </div>

            <div class="field">
              <label for="cdob">Date of Birth (18+ Required under RA 11900) *</label>
              <input id="cdob" type="date" [(ngModel)]="form.birthdate_declared" class="date-input" />
            </div>
          </section>

          <section class="step-card">
            <div class="step-title">
              <span class="step-icon"><i class="pi pi-map-marker" aria-hidden="true"></i></span>
              <div>
                <h2>Delivery Address &amp; Map Pin</h2>
                <p>Tap the map or share your current GPS location for accurate rider drop-off.</p>
              </div>
            </div>

            <div class="field">
              <label for="caddr">Complete Address &amp; Landmarks *</label>
              <textarea
                pTextarea
                id="caddr"
                [(ngModel)]="form.delivery_address"
                rows="2"
                placeholder="House/Unit, Street, Barangay, City, Landmark"
                fluid
              ></textarea>
            </div>

            <div class="map-toolbar">
              <span class="pin-status">
                @if (form.latitude && form.longitude) {
                  <i class="pi pi-check-circle ok" aria-hidden="true"></i>
                  <span class="tabular-nums">Pinned: {{ form.latitude.toFixed(5) }}, {{ form.longitude.toFixed(5) }}</span>
                } @else {
                  <i class="pi pi-map-marker" aria-hidden="true"></i>
                  <span>Tap on the map to drop your pin</span>
                }
              </span>
              <p-button
                label="Use My Current Location"
                icon="pi pi-compass"
                size="small"
                [outlined]="true"
                (onClick)="useMyLocation()"
              />
            </div>

            <div #mapEl class="map-box"></div>
          </section>

          <section class="step-card">
            <div class="step-title">
              <span class="step-icon"><i class="pi pi-wallet" aria-hidden="true"></i></span>
              <div>
                <h2>Payment Method</h2>
                <p>Pay cash on delivery or upload a GCash, Maya, or bank transfer screenshot.</p>
              </div>
            </div>

            <div class="field">
              <label for="pmethod">Select Payment Method *</label>
              <p-select
                inputId="pmethod"
                [options]="paymentOptions"
                [(ngModel)]="form.payment_method"
                optionLabel="label"
                optionValue="value"
                fluid
              />
            </div>

            @if (form.payment_method !== 'cod') {
              <div class="transfer-box">
                <div class="transfer-label">Transfer Account Details</div>
                @if (cart.settings(); as st) {
                  <div class="transfer-account">
                    {{
                      form.payment_method === 'gcash'
                        ? st.gcash_account
                        : form.payment_method === 'maya'
                          ? st.maya_account
                          : st.bank_account
                    }}
                  </div>
                }
                <div class="grid-2" style="margin-top: 0.75rem">
                  <div class="field">
                    <label for="pref">Reference Number (optional)</label>
                    <input pInputText id="pref" [(ngModel)]="form.payment_reference" autocapitalize="none" placeholder="e.g., 1029384756" fluid />
                  </div>
                  <div class="field">
                    <label for="pproof">Payment Screenshot Proof *</label>
                    <input id="pproof" type="file" accept="image/*" (change)="onProofSelected($event)" class="file-input" />
                  </div>
                </div>
              </div>
            }

            <div class="field">
              <label for="cnotes">Delivery Notes (optional)</label>
              <input pInputText id="cnotes" [(ngModel)]="form.notes" placeholder="Gate color, call upon arrival..." fluid />
            </div>

            <div class="consent-row">
              <p-checkbox [(ngModel)]="form.sms_opt_in" [binary]="true" inputId="smsOpt" />
              <label for="smsOpt">
                I consent to receive factual SMS alerts when new stocks arrive (optional, can opt out anytime).
              </label>
            </div>
          </section>
        </div>

        <aside class="summary-card">
          <h2>Order Summary</h2>

          @if (cart.settings(); as st) {
            @if (st.free_delivery_threshold > 0 && cart.subtotal() < st.free_delivery_threshold) {
              <div class="free-ship-note">
                <i class="pi pi-truck" aria-hidden="true"></i>
                <span>
                  Add
                  <strong class="tabular-nums">{{
                    st.free_delivery_threshold - cart.subtotal() | currency: 'PHP':'symbol':'1.2-2'
                  }}</strong>
                  more for free delivery.
                </span>
              </div>
            } @else if (st.free_delivery_threshold > 0) {
              <div class="free-ship-note unlocked">
                <i class="pi pi-check-circle" aria-hidden="true"></i>
                <span>Free city delivery unlocked!</span>
              </div>
            }
          }

          <div class="bag-items">
            @for (item of cart.items(); track item.variant_id) {
              <div class="bag-row">
                <div class="bag-item-meta">
                  <strong>{{ item.product_name }}</strong>
                  <div class="muted">{{ item.flavor }} · {{ item.price | currency: 'PHP':'symbol':'1.2-2' }}</div>
                </div>
                <div class="qty-stepper">
                  <button type="button" (click)="cart.updateQty(item.variant_id, -1)" aria-label="Decrease quantity">
                    <i class="pi pi-minus" aria-hidden="true"></i>
                  </button>
                  <span class="tabular-nums">{{ item.quantity }}</span>
                  <button type="button" (click)="cart.updateQty(item.variant_id, 1)" aria-label="Increase quantity">
                    <i class="pi pi-plus" aria-hidden="true"></i>
                  </button>
                </div>
              </div>
            }
          </div>

          <div class="totals-section">
            <div class="t-row">
              <span>Subtotal</span>
              <span class="tabular-nums">{{ cart.subtotal() | currency: 'PHP':'symbol':'1.2-2' }}</span>
            </div>
            <div class="t-row">
              <span>Delivery Fee</span>
              <span class="tabular-nums">
                {{ cart.deliveryFee() === 0 ? 'FREE' : (cart.deliveryFee() | currency: 'PHP':'symbol':'1.2-2') }}
              </span>
            </div>
            <div class="t-row grand">
              <span>Total</span>
              <span class="tabular-nums">{{ cart.total() | currency: 'PHP':'symbol':'1.2-2' }}</span>
            </div>
          </div>

          @if (!cart.meetsMinOrder() && cart.settings()) {
            <p-message severity="warn" [text]="'Minimum order is PHP ' + cart.settings()!.min_order_amount" />
          }

          <p-button
            label="Place Order"
            icon="pi pi-check"
            styleClass="place-btn"
            [loading]="submitting()"
            [disabled]="!cart.meetsMinOrder() || submitting()"
            (onClick)="placeOrder()"
            fluid
          />

          <p class="id-reminder">
            <i class="pi pi-shield" aria-hidden="true"></i>
            Valid 18+ ID checked at delivery. You can cancel anytime before confirmation.
          </p>
        </aside>
      </div>
    }
  `,
  styles: `
    .checkout-head { margin-bottom: 1.4rem; h1 { margin: 0.35rem 0 0; font-size: 2.15rem; } }
    .back-link { display: inline-flex; align-items: center; gap: 0.4rem; font-size: 0.84rem; font-weight: 600; color: var(--color-muted-foreground); text-decoration: none; }

    .empty-card {
      max-width: 520px;
      margin: 2rem auto;
      background: #ffffff;
      border: 1px solid var(--color-border);
      border-radius: var(--radius-md);
      padding: 3rem 1.5rem;
      text-align: center;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0.65rem;
      h2 { margin: 0; font-size: 1.8rem; }
      p { margin: 0; color: var(--color-muted-foreground); }
    }

    .empty-icon {
      width: 54px; height: 54px; border-radius: 14px; background: var(--color-surface-subtle);
      color: #a16207; display: inline-flex; align-items: center; justify-content: center; font-size: 1.45rem;
    }

    .checkout-grid { display: grid; grid-template-columns: 1.45fr 1fr; gap: 1.5rem; align-items: start; }
    @media (max-width: 920px) { .checkout-grid { grid-template-columns: 1fr; } }

    .steps-col { display: flex; flex-direction: column; gap: 1.2rem; }

    .step-card,
    .summary-card {
      background: #ffffff;
      border: 1px solid var(--color-border);
      border-radius: var(--radius-md);
      padding: 1.35rem;
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }

    .summary-card { position: sticky; top: 82px; h2 { margin: 0; font-size: 1.6rem; } }

    .step-title {
      display: flex; align-items: flex-start; gap: 0.8rem;
      h2 { margin: 0; font-size: 1.42rem; line-height: 1.15; }
      p { margin: 0.2rem 0 0; font-size: 0.82rem; color: var(--color-muted-foreground); }
    }

    .step-icon {
      width: 36px; height: 36px; border-radius: 10px; background: #1c1917; color: #eab308;
      display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0;
    }

    .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 0.85rem; }
    @media (max-width: 560px) { .grid-2 { grid-template-columns: 1fr; } }

    .field { display: flex; flex-direction: column; gap: 0.35rem; label { font-size: 0.82rem; font-weight: 600; color: #292524; } }
    .date-input, .file-input {
      min-height: 44px; padding: 0.55rem 0.8rem; border: 1px solid #d6d3d1; border-radius: 8px;
      font-family: var(--font-body); font-size: 0.9rem; background: #ffffff; width: 100%;
    }

    .map-toolbar { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.5rem; }
    .pin-status { display: inline-flex; align-items: center; gap: 0.4rem; font-size: 0.82rem; color: var(--color-muted-foreground); .ok { color: #059669; } }
    .map-box { height: 260px; width: 100%; border-radius: 10px; border: 1px solid var(--color-border-strong); z-index: 1; background: #e7e5e4; }

    .transfer-box { padding: 1rem; border-radius: 10px; background: #fefce8; border: 1px solid #fde047; }
    .transfer-label { font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.08em; font-weight: 700; color: #854d0e; }
    .transfer-account { font-size: 0.95rem; font-weight: 700; color: #1c1917; margin-top: 0.2rem; }

    .consent-row { display: flex; align-items: flex-start; gap: 0.55rem; font-size: 0.82rem; color: var(--color-muted-foreground); }

    .free-ship-note {
      display: flex; align-items: center; gap: 0.55rem; padding: 0.65rem 0.85rem; border-radius: 9px;
      background: #fafaf9; border: 1px solid var(--color-border); font-size: 0.82rem; color: #44403c;
      &.unlocked { background: #ecfdf5; border-color: #a7f3d0; color: #065f46; }
    }

    .bag-items { display: flex; flex-direction: column; gap: 0.75rem; }
    .bag-row { display: flex; justify-content: space-between; align-items: center; gap: 0.65rem; padding-bottom: 0.75rem; border-bottom: 1px solid var(--color-border); &:last-child { border-bottom: none; padding-bottom: 0; } }
    .bag-item-meta { font-size: 0.88rem; .muted { font-size: 0.78rem; color: var(--color-muted-foreground); } }

    .qty-stepper {
      display: inline-flex; align-items: center; border: 1px solid var(--color-border-strong); border-radius: 8px; overflow: hidden;
      button { width: 38px; height: 38px; border: none; background: var(--color-surface-subtle); color: #1c1917; display: inline-flex; align-items: center; justify-content: center; }
      span { min-width: 30px; text-align: center; font-size: 0.88rem; font-weight: 600; }
    }

    .totals-section { padding-top: 0.85rem; border-top: 1px solid var(--color-border); display: flex; flex-direction: column; gap: 0.4rem; }
    .t-row { display: flex; justify-content: space-between; font-size: 0.9rem; color: #44403c; &.grand { margin-top: 0.35rem; padding-top: 0.55rem; border-top: 1px solid var(--color-border); font-size: 1.15rem; font-weight: 700; color: #0c0a09; } }
    ::ng-deep .place-btn { min-height: 46px !important; }
    .id-reminder { margin: 0; font-size: 0.78rem; color: var(--color-muted-foreground); display: flex; align-items: center; gap: 0.45rem; i { color: #a16207; } }
  `,
})
export class CheckoutComponent implements AfterViewInit, OnDestroy {
  @ViewChild('mapEl') mapEl?: ElementRef<HTMLDivElement>;

  private readonly api = inject(StorefrontApiService);
  private readonly router = inject(Router);
  private readonly toast = inject(MessageService);
  readonly cart = inject(CartService);

  readonly submitting = signal(false);
  readonly errorMsg = signal<string | null>(null);

  form = {
    customer_name: '',
    customer_phone: '',
    birthdate_declared: '',
    delivery_address: '',
    latitude: null as number | null,
    longitude: null as number | null,
    payment_method: 'cod',
    payment_reference: '',
    notes: '',
    sms_opt_in: false,
  };
  proofFile: File | null = null;

  readonly paymentOptions = [
    { label: 'Cash on Delivery (COD)', value: 'cod' },
    { label: 'GCash (Upload Proof Screenshot)', value: 'gcash' },
    { label: 'Maya (Upload Proof Screenshot)', value: 'maya' },
    { label: 'Bank Transfer (Upload Proof Screenshot)', value: 'bank_transfer' },
  ];

  private map?: L.Map;
  private marker?: L.CircleMarker;
  private resizeObserver?: ResizeObserver;

  ngAfterViewInit(): void {
    if (!this.mapEl) return;
    const el = this.mapEl.nativeElement;
    this.map = L.map(el).setView([14.5995, 120.9842], 12);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      crossOrigin: true,
    }).addTo(this.map);

    this.map.on('click', (e: L.LeafletMouseEvent) => {
      this.setPin(e.latlng.lat, e.latlng.lng);
    });

    // Ensure tiles render cleanly after grid/font layout settles
    setTimeout(() => this.map?.invalidateSize(), 200);
    setTimeout(() => this.map?.invalidateSize(), 600);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.map?.invalidateSize());
      this.resizeObserver.observe(el);
    }
  }

  ngOnDestroy(): void {
    this.resizeObserver?.disconnect();
    this.map?.remove();
  }

  useMyLocation(): void {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        this.setPin(pos.coords.latitude, pos.coords.longitude);
        this.map?.setView([pos.coords.latitude, pos.coords.longitude], 15);
      },
      () =>
        this.toast.add({
          severity: 'warn',
          summary: 'Location Permission',
          detail: 'Click directly on the map to place your delivery pin.',
        }),
    );
  }

  private setPin(lat: number, lng: number): void {
    this.form.latitude = lat;
    this.form.longitude = lng;
    if (this.map) {
      if (this.marker) this.marker.remove();
      this.marker = L.circleMarker([lat, lng], {
        radius: 9,
        color: '#a16207',
        fillColor: '#eab308',
        fillOpacity: 0.9,
      }).addTo(this.map);
    }
  }

  onProofSelected(e: Event): void {
    const input = e.target as HTMLInputElement;
    this.proofFile = input.files?.[0] ?? null;
  }

  placeOrder(): void {
    this.errorMsg.set(null);
    this.submitting.set(true);

    const fd = new FormData();
    fd.append('customer_name', this.form.customer_name);
    fd.append('customer_phone', this.form.customer_phone);
    fd.append('birthdate_declared', this.form.birthdate_declared);
    fd.append('delivery_address', this.form.delivery_address);
    if (this.form.latitude !== null) fd.append('latitude', String(this.form.latitude));
    if (this.form.longitude !== null) fd.append('longitude', String(this.form.longitude));
    fd.append('payment_method', this.form.payment_method);
    if (this.form.payment_reference) fd.append('payment_reference', this.form.payment_reference);
    if (this.form.notes) fd.append('notes', this.form.notes);
    fd.append('sms_opt_in', this.form.sms_opt_in ? '1' : '0');
    if (this.proofFile) fd.append('proof_image', this.proofFile);
    fd.append(
      'items',
      JSON.stringify(this.cart.items().map((i) => ({ variant_id: i.variant_id, quantity: i.quantity }))),
    );

    this.api.checkout(fd).subscribe({
      next: (res) => {
        this.submitting.set(false);
        this.cart.clear();
        this.toast.add({
          severity: 'success',
          summary: 'Order Placed',
          detail: `Order ${res.data.order_number} received.`,
        });
        void this.router.navigate(['/track', res.tracking_token]);
      },
      error: (err) => {
        this.submitting.set(false);
        const firstErr = err.error?.errors ? Object.values(err.error.errors).flat()[0] : null;
        this.errorMsg.set(String(firstErr || err.error?.message || 'Unable to place order.'));
      },
    });
  }
}
