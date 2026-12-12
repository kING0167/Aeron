import { CurrencyPipe } from '@angular/common';
import { AfterViewInit, Component, ElementRef, inject, OnDestroy, signal, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import * as L from 'leaflet';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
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
    CardModule,
    ButtonModule,
    InputTextModule,
    TextareaModule,
    SelectModule,
    CheckboxModule,
    MessageModule,
  ],
  template: `
    <h2>Guest Checkout</h2>

    @if (cart.items().length === 0) {
      <p-card>
        <p>Your cart is empty.</p>
        <a routerLink="/"><p-button label="Browse Products" icon="pi pi-arrow-left" /></a>
      </p-card>
    } @else {
      <div class="checkout-grid">
        <!-- Form -->
        <p-card header="Delivery & Verification Details">
          <div class="form-stack">
            @if (errorMsg()) {
              <p-message severity="error" [text]="errorMsg()!" />
            }

            <div class="grid-2">
              <div class="field">
                <label>Full Name *</label>
                <input pInputText [(ngModel)]="form.customer_name" placeholder="Juan Dela Cruz" fluid />
              </div>
              <div class="field">
                <label>Mobile Number *</label>
                <input pInputText [(ngModel)]="form.customer_phone" placeholder="0917XXXXXXX" fluid />
              </div>
            </div>

            <div class="field">
              <label>Date of Birth (18+ Required under RA 11900) *</label>
              <input type="date" [(ngModel)]="form.birthdate_declared" class="date-input" />
            </div>

            <div class="field">
              <label>Complete Delivery Address & Landmarks *</label>
              <textarea pTextarea [(ngModel)]="form.delivery_address" rows="2" placeholder="House/Unit, Street, Barangay, City" fluid></textarea>
            </div>

            <div class="field">
              <div class="map-head">
                <label>Pin Your Delivery Location (Click map or use GPS)</label>
                <p-button label="Use My Current Location" icon="pi pi-compass" size="small" [outlined]="true" (onClick)="useMyLocation()" />
              </div>
              <div #mapEl class="map-box"></div>
              @if (form.latitude && form.longitude) {
                <small class="muted">Pinned: {{ form.latitude.toFixed(5) }}, {{ form.longitude.toFixed(5) }}</small>
              }
            </div>

            <div class="field">
              <label>Payment Method *</label>
              <p-select [options]="paymentOptions" [(ngModel)]="form.payment_method" optionLabel="label" optionValue="value" fluid />
            </div>

            @if (form.payment_method !== 'cod') {
              <div class="pay-info">
                <strong>Send Payment To:</strong>
                @if (cart.settings(); as st) {
                  <div>{{ form.payment_method === 'gcash' ? st.gcash_account : form.payment_method === 'maya' ? st.maya_account : st.bank_account }}</div>
                }
                <div class="field" style="margin-top: 0.6rem">
                  <label>Reference Number (optional)</label>
                  <input pInputText [(ngModel)]="form.payment_reference" fluid />
                </div>
                <div class="field" style="margin-top: 0.6rem">
                  <label>Upload Payment Screenshot Proof *</label>
                  <input type="file" accept="image/*" (change)="onProofSelected($event)" />
                </div>
              </div>
            }

            <div class="field">
              <label>Order Notes (optional)</label>
              <input pInputText [(ngModel)]="form.notes" placeholder="Gate color, call upon arrival..." fluid />
            </div>

            <div class="check-row">
              <p-checkbox [(ngModel)]="form.sms_opt_in" [binary]="true" inputId="smsOpt" />
              <label for="smsOpt">I consent to receive factual SMS alerts when new stocks arrive (optional, can opt out anytime).</label>
            </div>
          </div>
        </p-card>

        <!-- Summary -->
        <p-card header="Order Summary">
          <div class="summary-stack">
            @for (item of cart.items(); track item.variant_id) {
              <div class="sum-row">
                <div>
                  <strong>{{ item.product_name }}</strong>
                  <div class="muted">{{ item.flavor }} · {{ item.price | currency: 'PHP':'symbol':'1.2-2' }}</div>
                </div>
                <div class="qty-btns">
                  <p-button icon="pi pi-minus" [text]="true" size="small" (onClick)="cart.updateQty(item.variant_id, -1)" />
                  <span>{{ item.quantity }}</span>
                  <p-button icon="pi pi-plus" [text]="true" size="small" (onClick)="cart.updateQty(item.variant_id, 1)" />
                </div>
              </div>
            }

            <hr />
            <div class="t-row"><span>Subtotal</span><span>{{ cart.subtotal() | currency: 'PHP':'symbol':'1.2-2' }}</span></div>
            <div class="t-row">
              <span>Delivery Fee</span>
              <span>{{ cart.deliveryFee() === 0 ? 'FREE' : (cart.deliveryFee() | currency: 'PHP':'symbol':'1.2-2') }}</span>
            </div>
            <div class="t-row grand"><span>Total</span><span>{{ cart.total() | currency: 'PHP':'symbol':'1.2-2' }}</span></div>

            @if (!cart.meetsMinOrder() && cart.settings()) {
              <p-message severity="warn" [text]="'Minimum order is PHP ' + cart.settings()!.min_order_amount" />
            }

            <p-button
              label="Place Order"
              icon="pi pi-check"
              [loading]="submitting()"
              [disabled]="!cart.meetsMinOrder() || submitting()"
              (onClick)="placeOrder()"
              fluid
            />
            <small class="muted">Store owner will call/message you to confirm before dispatch. Valid 18+ ID required on delivery.</small>
          </div>
        </p-card>
      </div>
    }
  `,
  styles: `
    h2 { margin-top: 0; }
    .checkout-grid { display: grid; grid-template-columns: 1.4fr 1fr; gap: 1.25rem; align-items: start; }
    @media (max-width: 900px) { .checkout-grid { grid-template-columns: 1fr; } }
    .form-stack, .summary-stack { display: flex; flex-direction: column; gap: 0.9rem; }
    .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 0.75rem; }
    .field { display: flex; flex-direction: column; gap: 0.35rem; label { font-size: 0.85rem; font-weight: 600; } }
    .date-input { padding: 0.55rem 0.75rem; border: 1px solid #cbd5e1; border-radius: 6px; font-family: inherit; }
    .map-head { display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; flex-wrap: wrap; }
    .map-box { height: 240px; border-radius: 8px; border: 1px solid #cbd5e1; z-index: 1; }
    .pay-info { padding: 0.75rem; background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 8px; font-size: 0.9rem; }
    .check-row { display: flex; align-items: flex-start; gap: 0.5rem; font-size: 0.85rem; }
    .sum-row { display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; }
    .qty-btns { display: flex; align-items: center; gap: 0.25rem; }
    .t-row { display: flex; justify-content: space-between; font-size: 0.92rem; &.grand { font-size: 1.1rem; font-weight: 700; } }
    .muted { font-size: 0.8rem; color: #64748b; }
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
    { label: 'GCash (Upload Proof)', value: 'gcash' },
    { label: 'Maya (Upload Proof)', value: 'maya' },
    { label: 'Bank Transfer (Upload Proof)', value: 'bank_transfer' },
  ];

  private map?: L.Map;
  private marker?: L.CircleMarker;

  ngAfterViewInit(): void {
    if (!this.mapEl) return;
    this.map = L.map(this.mapEl.nativeElement).setView([14.5995, 120.9842], 12);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
    }).addTo(this.map);

    this.map.on('click', (e: L.LeafletMouseEvent) => {
      this.setPin(e.latlng.lat, e.latlng.lng);
    });
  }

  ngOnDestroy(): void {
    this.map?.remove();
  }

  useMyLocation(): void {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        this.setPin(pos.coords.latitude, pos.coords.longitude);
        this.map?.setView([pos.coords.latitude, pos.coords.longitude], 15);
      },
      () => this.toast.add({ severity: 'warn', summary: 'Location Denied', detail: 'Click directly on the map to pin your address.' }),
    );
  }

  private setPin(lat: number, lng: number): void {
    this.form.latitude = lat;
    this.form.longitude = lng;
    if (this.map) {
      if (this.marker) this.marker.remove();
      this.marker = L.circleMarker([lat, lng], { radius: 9, color: '#059669', fillColor: '#10b981', fillOpacity: 0.85 }).addTo(this.map);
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
        this.toast.add({ severity: 'success', summary: 'Order Placed!', detail: `Order ${res.data.order_number} received.` });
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
