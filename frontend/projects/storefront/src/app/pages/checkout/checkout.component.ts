import { CurrencyPipe } from '@angular/common';
import { AfterViewInit, ChangeDetectorRef, Component, effect, ElementRef, inject, NgZone, OnDestroy, OnInit, signal, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import * as L from 'leaflet';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';
import { compressImageIfNeeded, StorefrontApiService } from 'shared';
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

          <section id="customer-details-card" class="step-card">
            <div class="step-title">
              <span class="step-icon"><i class="pi pi-user" aria-hidden="true"></i></span>
              <div>
                <h2>Customer Details</h2>
                <p>No account required — we will call to confirm your order before dispatch.</p>
              </div>
            </div>

            <div class="grid-2">
              <div class="field">
                <label for="cname">Full Name *</label>
                <input
                  pInputText
                  id="cname"
                  [(ngModel)]="form.customer_name"
                  (ngModelChange)="clearFieldError('customer_name')"
                  [class.field-invalid]="!!fieldErrors()['customer_name']"
                  autocomplete="name"
                  enterkeyhint="next"
                  placeholder="Juan Dela Cruz"
                  fluid
                />
                @if (fieldErrors()['customer_name']; as msg) {
                  <small class="field-error" role="alert"><i class="pi pi-exclamation-circle" aria-hidden="true"></i> {{ msg }}</small>
                }
              </div>
              <div class="field">
                <label for="cphone">Mobile Number *</label>
                <input
                  pInputText
                  id="cphone"
                  type="tel"
                  inputmode="tel"
                  [(ngModel)]="form.customer_phone"
                  (ngModelChange)="clearFieldError('customer_phone')"
                  [class.field-invalid]="!!fieldErrors()['customer_phone']"
                  autocomplete="tel"
                  enterkeyhint="next"
                  placeholder="0917XXXXXXX"
                  fluid
                />
                @if (fieldErrors()['customer_phone']; as msg) {
                  <small class="field-error" role="alert"><i class="pi pi-exclamation-circle" aria-hidden="true"></i> {{ msg }}</small>
                }
              </div>
            </div>

            <div class="phone-notice">
              <i class="pi pi-comment" aria-hidden="true"></i>
              <span>Your mobile number will be used by AERON to send SMS updates regarding your order.</span>
            </div>
          </section>

          <section class="step-card">
            <div class="step-title">
              <span class="step-icon"><i class="pi pi-truck" aria-hidden="true"></i></span>
              <div>
                <h2>How Would You Like to Receive Your Order?</h2>
                <p>Choose from our currently available fulfillment options below.</p>
              </div>
            </div>

            @if (noFulfillmentAvailable()) {
              <div class="fulfillment-paused" role="alert">
                <i class="pi pi-clock" aria-hidden="true"></i>
                <div>
                  <strong>Online Ordering Temporarily Paused</strong>
                  <p>
                    All fulfillment options are currently turned off. Please check back shortly
                    @if (cart.settings()?.store_phone) {
                      or contact us at <strong>{{ cart.settings()!.store_phone }}</strong>
                    }.
                  </p>
                </div>
              </div>
            } @else {
              <div class="fulfillment-grid" role="radiogroup" aria-label="Fulfillment method">
                @if (isDeliveryEnabled()) {
                  <button
                    type="button"
                    class="fulfill-opt"
                    [class.active]="form.fulfillment_type === 'delivery'"
                    (click)="selectFulfillment('delivery')"
                  >
                    <div class="fulfill-top">
                      <i class="pi pi-truck" aria-hidden="true"></i>
                      <span class="fee-tag">
                        {{ cart.deliveryFee() === 0 ? 'FREE' : (cart.deliveryFee() | currency: 'PHP':'symbol':'1.0-0') }}
                      </span>
                    </div>
                    <strong>Delivery</strong>
                    <small>Doorstep rider delivery with live tracking</small>
                  </button>
                }

                @if (isMeetupEnabled()) {
                  <button
                    type="button"
                    class="fulfill-opt"
                    [class.active]="form.fulfillment_type === 'meetup'"
                    (click)="selectFulfillment('meetup')"
                  >
                    <div class="fulfill-top">
                      <i class="pi pi-directions" aria-hidden="true"></i>
                      <span class="fee-tag free">FREE</span>
                    </div>
                    <strong>Meet-up</strong>
                    <small>Along the way handoff (₱0 delivery fee)</small>
                  </button>
                }

                @if (isStallEnabled()) {
                  <button
                    type="button"
                    class="fulfill-opt"
                    [class.active]="form.fulfillment_type === 'stall_pickup'"
                    (click)="selectFulfillment('stall_pickup')"
                  >
                    <div class="fulfill-top">
                      <i class="pi pi-shop" aria-hidden="true"></i>
                      <span class="fee-tag free">FREE</span>
                    </div>
                    <strong>Stall Drop-off</strong>
                    <small>Pay online or pay cash at the stall</small>
                  </button>
                }
              </div>
            }
          </section>

          <section class="step-card">
            <div class="step-title">
              <span class="step-icon">
                <i [class]="form.fulfillment_type === 'stall_pickup' ? 'pi pi-shop' : 'pi pi-map-marker'" aria-hidden="true"></i>
              </span>
              <div>
                @if (form.fulfillment_type === 'stall_pickup') {
                  <h2>Stall Drop-off &amp; Pickup Details</h2>
                  <p>We will drop your order at the stall and notify you once it is ready for pickup.</p>
                } @else if (form.fulfillment_type === 'meetup') {
                  <h2>Meet-up Landmark &amp; Pin</h2>
                  <p>Enter your preferred landmark and time so we can coordinate an along-the-way handoff.</p>
                } @else {
                  <h2>Delivery Address &amp; Map Pin</h2>
                  <p>Type your address or a nearby landmark and the map pin will move automatically, or drag/tap the map.</p>
                }
              </div>
            </div>

            @if (form.fulfillment_type === 'stall_pickup') {
              <div class="stall-showcase">
                <a [href]="stallImageUrl()" target="_blank" rel="noopener" class="stall-photo-wrap" title="View full stall photo">
                  <img [src]="stallImageUrl()" [alt]="stallName()" class="stall-photo" />
                </a>
                <div class="stall-details">
                  <div class="stall-info-label"><i class="pi pi-shop" aria-hidden="true"></i> Official Drop-off Stall</div>
                  <strong class="stall-title">{{ stallName() }}</strong>
                  <p class="stall-addr">
                    <i class="pi pi-map-marker" aria-hidden="true"></i>
                    {{ stallAddress() }}
                  </p>
                  <p class="stall-note">
                    Wait for your order status to update to <strong>Ready for Pickup</strong> before heading to the stall. Bring a valid 18+ ID.
                  </p>
                  <a
                    [href]="'https://www.google.com/maps?q=' + stallCoords().lat + ',' + stallCoords().lng"
                    target="_blank"
                    rel="noopener"
                    class="stall-gmaps-link"
                  >
                    <i class="pi pi-external-link" aria-hidden="true"></i>
                    Open in Google Maps
                  </a>
                </div>
              </div>

              <div class="field">
                <label for="caddr">Preferred Pickup Time / Note (optional)</label>
                <input
                  pInputText
                  id="caddr"
                  [(ngModel)]="form.delivery_address"
                  placeholder="e.g., Will pick up today around 4:00 PM"
                  fluid
                />
              </div>
            } @else {
              <div class="field">
                <div class="label-row">
                  <label for="caddr">
                    {{ form.fulfillment_type === 'meetup' ? 'Meet-up Landmark & Preferred Time *' : 'Complete Address & Landmarks *' }}
                  </label>
                  @if (geocoding()) {
                    <span class="geo-badge searching"><i class="pi pi-spin pi-spinner" aria-hidden="true"></i> Locating...</span>
                  } @else if (matchedPlace()) {
                    <span class="geo-badge matched"><i class="pi pi-check" aria-hidden="true"></i> Map synced</span>
                  }
                </div>
                <textarea
                  pTextarea
                  id="caddr"
                  [(ngModel)]="form.delivery_address"
                  (ngModelChange)="clearFieldError('delivery_address'); onAddressInput($event)"
                  [class.field-invalid]="!!fieldErrors()['delivery_address']"
                  rows="3"
                  [autoResize]="true"
                  [placeholder]="
                    form.fulfillment_type === 'meetup'
                      ? 'e.g., Session Road / Burnham Park around 1:30 PM'
                      : 'House #, Street, Barangay, or landmark (e.g., Session Road, Bakakeng)'
                  "
                  fluid
                ></textarea>
                @if (fieldErrors()['delivery_address']; as msg) {
                  <small class="field-error" role="alert"><i class="pi pi-exclamation-circle" aria-hidden="true"></i> {{ msg }}</small>
                }

                @if (addressSuggestions().length > 0) {
                  <div class="suggestions-list" role="listbox" aria-label="Matching map locations">
                    <div class="suggestions-head">
                      <span>Matching places — tap to snap pin</span>
                      <button type="button" class="dismiss-btn" (click)="addressSuggestions.set([])">Hide</button>
                    </div>
                    @for (s of addressSuggestions(); track s.place_id) {
                      <button type="button" class="suggestion-item" (click)="selectSuggestion(s)">
                        <i class="pi pi-map-marker" aria-hidden="true"></i>
                        <span class="suggestion-text">
                          <strong>{{ s.shortName }}</strong>
                          <small>{{ s.display_name }}</small>
                        </span>
                      </button>
                    }
                  </div>
                }
              </div>

              <div class="map-toolbar">
                <span class="pin-status">
                  @if (form.latitude && form.longitude) {
                    <i class="pi pi-check-circle ok" aria-hidden="true"></i>
                    <span>
                      @if (matchedPlace()) {
                        <strong class="matched-name">{{ matchedPlace() }}</strong> · Drag pin to fine-tune
                      } @else {
                        <span class="tabular-nums">Pinned ({{ form.latitude.toFixed(4) }}, {{ form.longitude.toFixed(4) }})</span> · Drag to adjust
                      }
                    </span>
                  } @else {
                    <i class="pi pi-map-marker" aria-hidden="true"></i>
                    <span>Type a landmark above or tap the map to drop your pin</span>
                  }
                </span>
                <div class="map-btns">
                  @if (form.delivery_address.trim().length >= 3) {
                    <p-button
                      label="Find on Map"
                      icon="pi pi-search"
                      size="small"
                      severity="secondary"
                      [outlined]="true"
                      [loading]="geocoding()"
                      (onClick)="searchAddressNow()"
                    />
                  }
                  <p-button
                    label="Use My Current Location"
                    icon="pi pi-compass"
                    size="small"
                    [outlined]="true"
                    [loading]="locating()"
                    (onClick)="useMyLocation()"
                  />
                </div>
              </div>

              @if (locationHint(); as hint) {
                <div class="geo-hint" role="status">
                  <div class="geo-hint-top">
                    <i class="pi pi-info-circle" aria-hidden="true"></i>
                    <div class="geo-hint-body">
                      <strong>{{ hint.title }}</strong>
                      <p>{{ hint.detail }}</p>
                      @if (hint.showSettingsTip) {
                        <details class="settings-tip">
                          <summary>How to turn GPS back on (optional)</summary>
                          <p>
                            <strong>iPhone Safari:</strong> Tap the icon on the left of the address bar → <em>Website Settings</em> → <em>Location</em> → <em>Allow</em>.<br />
                            <strong>Android Chrome:</strong> Tap the tune/lock icon beside the address bar → <em>Permissions</em> → <em>Location</em> → <em>Allow</em>.
                          </p>
                        </details>
                      }
                    </div>
                    <button type="button" class="hint-close" aria-label="Dismiss tip" (click)="locationHint.set(null)">
                      <i class="pi pi-times" aria-hidden="true"></i>
                    </button>
                  </div>
                </div>
              }
            }

            <div #mapEl class="map-box"></div>
          </section>

          <section class="step-card">
            <div class="step-title">
              <span class="step-icon"><i class="pi pi-wallet" aria-hidden="true"></i></span>
              <div>
                <h2>Payment Method</h2>
                <p>
                  @if (form.fulfillment_type === 'stall_pickup') {
                    Pay online now via GCash or Bank Transfer QR, or pay cash directly at Dropline Stall #10 when you pick up.
                  } @else if (form.fulfillment_type === 'meetup') {
                    Pay cash on meet-up or scan our GCash / Bank Transfer QR and upload your receipt.
                  } @else {
                    Pay cash on delivery or scan our GCash / Bank Transfer QR and upload your receipt.
                  }
                </p>
              </div>
            </div>

            <div class="field">
              <label for="pmethod">Select Payment Method *</label>
              <p-select
                inputId="pmethod"
                [options]="activePaymentOptions()"
                [(ngModel)]="form.payment_method"
                optionLabel="label"
                optionValue="value"
                fluid
              />
            </div>

            @if (form.payment_method !== 'cod' && form.payment_method !== 'pay_at_stall') {
              <div class="transfer-box">
                <div class="transfer-label">
                  {{ form.payment_method === 'gcash' ? 'Scan GCash QR to Pay' : 'Scan Bank Transfer (GoTyme / InstaPay) QR to Pay' }}
                </div>
                <div class="qr-pay-panel">
                  <a [href]="activePaymentQrUrl()" target="_blank" rel="noopener" class="qr-img-frame" title="Open full QR code">
                    <img [src]="activePaymentQrUrl()" [alt]="form.payment_method === 'gcash' ? 'GCash QR Code' : 'Bank Transfer QR Code'" class="qr-pay-img" />
                  </a>
                  <div class="qr-pay-help">
                    <strong>Amount to Transfer: <span class="tabular-nums">{{ effectiveTotal() | currency: 'PHP':'symbol':'1.2-2' }}</span></strong>
                    <p>Scan this QR code or download it to upload directly inside your GCash or banking app, then attach your payment screenshot below.</p>
                    <a [href]="activePaymentQrUrl()" [attr.download]="form.payment_method === 'gcash' ? 'aeron-gcash-qr.jpg' : 'aeron-bank-qr.jpg'" class="qr-download-link">
                      <i class="pi pi-download" aria-hidden="true"></i> Save / Download QR
                    </a>
                  </div>
                </div>
                <div class="grid-2" style="margin-top: 0.85rem">
                  <div class="field">
                    <label for="pref">Reference Number (optional)</label>
                    <input pInputText id="pref" [(ngModel)]="form.payment_reference" autocapitalize="none" placeholder="e.g., 1029384756" fluid />
                  </div>
                  <div class="field">
                    <label for="pproof">Payment Screenshot Proof *</label>
                    <input
                      id="pproof"
                      type="file"
                      accept="image/*"
                      (change)="onProofSelected($event)"
                      class="file-input"
                      [class.field-invalid]="!!fieldErrors()['proof_image']"
                    />
                    @if (fieldErrors()['proof_image']; as msg) {
                      <small class="field-error" role="alert"><i class="pi pi-exclamation-circle" aria-hidden="true"></i> {{ msg }}</small>
                    }
                  </div>
                </div>
              </div>
            }

            <div class="field">
              <label for="cnotes">Delivery Notes (optional)</label>
              <input pInputText id="cnotes" [(ngModel)]="form.notes" placeholder="Gate color, call upon arrival..." fluid />
            </div>
          </section>
        </div>

        <aside class="summary-card">
          <h2>Order Summary</h2>

          @if (cart.settings(); as st) {
            @if (form.fulfillment_type !== 'delivery') {
              <div class="free-ship-note unlocked">
                <i class="pi pi-check-circle" aria-hidden="true"></i>
                <span>
                  {{ form.fulfillment_type === 'stall_pickup' ? '₱0 fee — Stall Drop-off Pickup' : '₱0 fee — Along-the-Way Meet-up' }}
                </span>
              </div>
            } @else if (st.free_delivery_threshold > 0 && cart.subtotal() < st.free_delivery_threshold) {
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
                {{ effectiveDeliveryFee() === 0 ? 'FREE' : (effectiveDeliveryFee() | currency: 'PHP':'symbol':'1.2-2') }}
              </span>
            </div>
            <div class="t-row grand">
              <span>Total</span>
              <span class="tabular-nums">{{ effectiveTotal() | currency: 'PHP':'symbol':'1.2-2' }}</span>
            </div>
          </div>

          @if (!cart.meetsMinOrder() && cart.settings()) {
            <p-message severity="warn" [text]="'Minimum order is PHP ' + cart.settings()!.min_order_amount" />
          }

          <p-button
            [label]="noFulfillmentAvailable() ? 'Checkout Temporarily Paused' : 'Place Order'"
            icon="pi pi-check"
            styleClass="place-btn"
            [loading]="submitting()"
            [disabled]="noFulfillmentAvailable() || !cart.meetsMinOrder() || submitting()"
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
    :host { display: block; overflow-anchor: none; }
    .checkout-head { margin-bottom: 1.4rem; h1 { margin: 0.35rem 0 0; font-size: 2rem; color: #ffffff; } }
    .back-link { display: inline-flex; align-items: center; gap: 0.4rem; font-size: 0.84rem; font-weight: 600; color: var(--color-muted-foreground); text-decoration: none; }

    .empty-card {
      max-width: 520px;
      margin: 2rem auto;
      background: var(--color-surface);
      border: 1px solid var(--color-border);
      border-radius: var(--radius-md);
      padding: 3rem 1.5rem;
      text-align: center;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0.65rem;
      h2 { margin: 0; font-size: 1.65rem; color: #ffffff; }
      p { margin: 0; color: var(--color-muted-foreground); }
    }

    .empty-icon {
      width: 54px; height: 54px; border-radius: 14px; background: var(--color-surface-subtle);
      border: 1px solid var(--color-border); color: var(--color-accent);
      display: inline-flex; align-items: center; justify-content: center; font-size: 1.4rem;
    }

    .checkout-grid { display: grid; grid-template-columns: 1.45fr 1fr; gap: 1.5rem; align-items: start; }
    @media (max-width: 920px) { .checkout-grid { grid-template-columns: 1fr; } }

    .steps-col { display: flex; flex-direction: column; gap: 1.2rem; min-width: 0; overflow-anchor: none; }

    .step-card,
    .summary-card {
      background: var(--color-surface);
      border: 1px solid var(--color-border);
      border-radius: var(--radius-md);
      padding: 1.35rem;
      display: flex;
      flex-direction: column;
      gap: 1rem;
      min-width: 0;
    }

    .summary-card { position: sticky; top: 82px; h2 { margin: 0; font-size: 1.4rem; color: #ffffff; } }

    .step-title {
      display: flex; align-items: flex-start; gap: 0.8rem;
      h2 { margin: 0; font-size: 1.25rem; line-height: 1.2; color: #ffffff; }
      p { margin: 0.2rem 0 0; font-size: 0.82rem; color: var(--color-muted-foreground); }
    }

    .step-icon {
      width: 36px; height: 36px; border-radius: 10px; background: var(--color-accent-soft);
      border: 1px solid rgba(212, 175, 55, 0.35); color: var(--color-accent);
      display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0;
    }

    .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 0.85rem; }
    @media (max-width: 560px) { .grid-2 { grid-template-columns: 1fr; } }
    .phone-notice {
      display: flex; align-items: flex-start; gap: 0.5rem; padding: 0.6rem 0.8rem; border-radius: 9px;
      background: var(--color-surface-subtle); border: 1px solid var(--color-border);
      font-size: 0.78rem; color: var(--color-muted-foreground); line-height: 1.45;
      i { color: var(--color-accent); margin-top: 0.14rem; flex-shrink: 0; font-size: 0.82rem; }
    }

    .field { display: flex; flex-direction: column; gap: 0.35rem; min-width: 0; label { font-size: 0.82rem; font-weight: 600; color: var(--color-secondary); } }
    .field-error {
      display: inline-flex; align-items: center; gap: 0.35rem;
      color: #f87171; font-size: 0.78rem; font-weight: 600; line-height: 1.35;
      i { font-size: 0.8rem; flex-shrink: 0; }
    }
    .field-invalid,
    :host ::ng-deep .field-invalid.p-inputtext,
    :host ::ng-deep .field-invalid.p-textarea {
      border-color: #ef4444 !important;
      box-shadow: 0 0 0 2px rgba(239, 68, 68, 0.25) !important;
    }
    .label-row { display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; flex-wrap: wrap; }
    .geo-badge {
      display: inline-flex; align-items: center; gap: 0.3rem; font-size: 0.74rem; font-weight: 600;
      padding: 0.14rem 0.55rem; border-radius: 999px;
      &.searching { background: var(--color-accent-soft); color: var(--color-accent); }
      &.matched { background: rgba(16, 185, 129, 0.14); color: #34d399; }
    }

    .suggestions-list {
      margin-top: 0.25rem; border: 1px solid var(--color-border-strong); border-radius: 10px;
      background: var(--color-surface-elevated); overflow: hidden; width: 100%; max-width: 100%; min-width: 0;
    }
    .suggestions-head {
      display: flex; justify-content: space-between; align-items: center; padding: 0.45rem 0.75rem;
      background: var(--color-surface-subtle); border-bottom: 1px solid var(--color-border);
      font-size: 0.73rem; font-weight: 600; color: var(--color-muted-foreground);
    }
    .dismiss-btn {
      border: none; background: transparent; color: var(--color-accent); font-size: 0.75rem; font-weight: 600;
      padding: 0.2rem 0.4rem; min-height: 30px;
    }
    .suggestion-item {
      width: 100%; display: flex; align-items: flex-start; gap: 0.6rem; text-align: left;
      padding: 0.65rem 0.75rem; min-height: 44px; border: none; border-bottom: 1px solid var(--color-border);
      background: transparent; color: #f4f4f6; font-family: inherit;
      &:last-child { border-bottom: none; }
      i { color: var(--color-accent); margin-top: 0.15rem; flex-shrink: 0; }
      &:active { background: var(--color-accent-soft); }
    }
    @media (hover: hover) and (pointer: fine) {
      .suggestion-item:hover { background: rgba(255, 255, 255, 0.05); }
    }
    .suggestion-text {
      display: flex; flex-direction: column; gap: 0.12rem; flex: 1; min-width: 0;
      strong { font-size: 0.85rem; color: #ffffff; overflow-wrap: anywhere; }
      small { font-size: 0.75rem; color: var(--color-muted-foreground); line-height: 1.3; white-space: normal; overflow-wrap: anywhere; }
    }

    .file-input {
      -webkit-appearance: none;
      appearance: none;
      display: block;
      min-width: 0;
      max-width: 100%;
      box-sizing: border-box;
      min-height: 44px; padding: 0.55rem 0.8rem; border: 1px solid var(--color-border-strong); border-radius: 8px;
      font-family: var(--font-body); font-size: 0.9rem; background: var(--color-surface-subtle); color: #f4f4f6; width: 100%;
      color-scheme: dark;
      text-align: left;
    }

    .map-toolbar { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.6rem; }
    .map-btns { display: flex; align-items: center; gap: 0.45rem; flex-wrap: wrap; }
    .pin-status { display: inline-flex; align-items: center; gap: 0.4rem; font-size: 0.82rem; color: var(--color-muted-foreground); .ok { color: #34d399; flex-shrink: 0; } }
    .matched-name { color: #ffffff; }

    .geo-hint {
      padding: 0.75rem 0.85rem; border-radius: 10px; background: var(--color-surface-subtle); border: 1px solid var(--color-border-strong);
      font-size: 0.82rem; color: var(--color-secondary);
    }
    .geo-hint-top {
      display: flex; align-items: flex-start; gap: 0.6rem;
      > i { color: var(--color-accent); margin-top: 0.15rem; flex-shrink: 0; }
    }
    .geo-hint-body {
      flex: 1; min-width: 0;
      strong { display: block; color: #ffffff; font-size: 0.84rem; }
      p { margin: 0.2rem 0 0; line-height: 1.45; }
    }
    .settings-tip {
      margin-top: 0.45rem;
      summary { cursor: pointer; font-weight: 600; color: var(--color-accent); font-size: 0.78rem; padding: 0.15rem 0; }
      p { margin-top: 0.35rem; font-size: 0.77rem; color: var(--color-muted-foreground); }
    }
    .hint-close {
      border: none; background: transparent; color: var(--color-muted-foreground); width: 32px; height: 32px;
      display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0;
    }

    .map-box { height: 290px; width: 100%; border-radius: 10px; border: 1px solid var(--color-border-strong); z-index: 1; background: #0e0e12; }

    :host ::ng-deep .gold-drop-pin { background: transparent; border: none; }
    :host ::ng-deep .gold-pin-svg { filter: drop-shadow(0 3px 6px rgba(0, 0, 0, 0.55)); transition: transform 150ms ease; }

    .transfer-box { padding: 1rem; border-radius: 10px; background: rgba(212, 175, 55, 0.08); border: 1px solid rgba(212, 175, 55, 0.32); }
    .transfer-label { font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.08em; font-weight: 700; color: var(--color-accent); }
    .transfer-account { font-size: 0.95rem; font-weight: 700; color: #ffffff; margin-top: 0.25rem; }

    .free-ship-note {
      display: flex; align-items: center; gap: 0.55rem; padding: 0.65rem 0.85rem; border-radius: 9px;
      background: var(--color-surface-subtle); border: 1px solid var(--color-border); font-size: 0.82rem; color: var(--color-secondary);
      &.unlocked { background: rgba(16, 185, 129, 0.12); border-color: rgba(16, 185, 129, 0.32); color: #34d399; }
    }

    .bag-items { display: flex; flex-direction: column; gap: 0.75rem; }
    .bag-row { display: flex; justify-content: space-between; align-items: center; gap: 0.65rem; padding-bottom: 0.75rem; border-bottom: 1px solid var(--color-border); &:last-child { border-bottom: none; padding-bottom: 0; } }
    .bag-item-meta { font-size: 0.88rem; color: #ffffff; .muted { font-size: 0.78rem; color: var(--color-muted-foreground); } }

    .qty-stepper {
      display: inline-flex; align-items: center; border: 1px solid var(--color-border-strong); border-radius: 8px; overflow: hidden;
      button { width: 38px; height: 38px; border: none; background: var(--color-surface-subtle); color: #f4f4f6; display: inline-flex; align-items: center; justify-content: center; }
      span { min-width: 30px; text-align: center; font-size: 0.88rem; font-weight: 600; color: #ffffff; }
    }

    .totals-section { padding-top: 0.85rem; border-top: 1px solid var(--color-border); display: flex; flex-direction: column; gap: 0.4rem; }
    .t-row { display: flex; justify-content: space-between; font-size: 0.9rem; color: var(--color-secondary); &.grand { margin-top: 0.35rem; padding-top: 0.55rem; border-top: 1px solid var(--color-border); font-size: 1.15rem; font-weight: 700; color: #ffffff; } }
    ::ng-deep .place-btn { min-height: 46px !important; background: var(--color-accent) !important; border-color: var(--color-accent) !important; color: #08080a !important; font-weight: 700 !important; }
    .id-reminder { margin: 0; font-size: 0.78rem; color: var(--color-muted-foreground); display: flex; align-items: center; gap: 0.45rem; i { color: var(--color-accent); } }

    .fulfillment-grid {
      display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 0.65rem;
    }
    @media (max-width: 620px) {
      .fulfillment-grid { grid-template-columns: 1fr; }
    }
    .fulfillment-paused {
      display: flex; align-items: flex-start; gap: 0.75rem; padding: 1rem; border-radius: 12px;
      background: rgba(212, 175, 55, 0.08); border: 1px solid rgba(212, 175, 55, 0.36);
      color: var(--color-secondary);
      i { font-size: 1.25rem; color: var(--color-accent); margin-top: 0.1rem; flex-shrink: 0; }
      strong { display: block; color: #ffffff; font-size: 0.95rem; margin-bottom: 0.2rem; }
      p { margin: 0; font-size: 0.84rem; line-height: 1.5; strong { display: inline; color: var(--color-accent); } }
    }
    .fulfill-opt {
      text-align: left; padding: 0.85rem 0.9rem; border-radius: 12px;
      background: var(--color-surface-subtle); border: 1px solid var(--color-border-strong);
      color: var(--color-secondary); display: flex; flex-direction: column; gap: 0.3rem;
      cursor: pointer; transition: border-color 150ms ease, background-color 150ms ease;
      strong { font-size: 0.92rem; color: #ffffff; }
      small { font-size: 0.74rem; color: var(--color-muted-foreground); line-height: 1.35; }
      &.active {
        border-color: var(--color-accent);
        background: rgba(212, 175, 55, 0.11);
        .fulfill-top i { color: var(--color-accent); }
      }
    }
    .fulfill-top {
      display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; margin-bottom: 0.15rem;
      i { font-size: 1rem; color: var(--color-muted-foreground); }
    }
    .fee-tag {
      font-family: var(--font-mono); font-size: 0.7rem; font-weight: 700; padding: 0.14rem 0.45rem;
      border-radius: 999px; background: rgba(255, 255, 255, 0.08); color: #e4e4e7;
      &.free { background: rgba(16, 185, 129, 0.18); color: #6ee7b7; }
    }
    .stall-showcase {
      display: grid; grid-template-columns: 150px minmax(0, 1fr); gap: 1rem; align-items: start;
      padding: 0.9rem; border-radius: 12px;
      background: rgba(212, 175, 55, 0.08); border: 1px solid rgba(212, 175, 55, 0.32);
    }
    @media (max-width: 560px) {
      .stall-showcase { grid-template-columns: 1fr; }
    }
    .stall-photo-wrap {
      display: block; border-radius: 10px; overflow: hidden; border: 1px solid rgba(255, 255, 255, 0.14);
      aspect-ratio: 3 / 4; max-height: 220px; width: 100%; background: #0b0b0e;
    }
    .stall-photo { width: 100%; height: 100%; object-fit: cover; display: block; }
    .stall-details { display: flex; flex-direction: column; gap: 0.35rem; min-width: 0; }
    .stall-title { color: #ffffff; font-size: 1rem; font-weight: 700; line-height: 1.25; }
    .stall-addr {
      margin: 0; font-size: 0.82rem; color: #f4f4f6; line-height: 1.4; display: flex; align-items: flex-start; gap: 0.35rem;
      i { color: var(--color-accent); margin-top: 0.2rem; flex-shrink: 0; }
    }
    .stall-note { margin: 0.15rem 0 0; font-size: 0.77rem; color: var(--color-muted-foreground); line-height: 1.45; strong { color: #ffffff; } }
    .stall-gmaps-link {
      display: inline-flex; align-items: center; gap: 0.4rem; margin-top: 0.25rem;
      font-size: 0.8rem; font-weight: 600; color: var(--color-accent); text-decoration: none;
    }
    .stall-info-label {
      display: inline-flex; align-items: center; gap: 0.35rem; font-size: 0.72rem; font-weight: 700;
      text-transform: uppercase; letter-spacing: 0.06em; color: var(--color-accent);
    }
    .qr-pay-panel {
      display: grid; grid-template-columns: 185px minmax(0, 1fr); gap: 1rem; align-items: center; margin-top: 0.5rem;
    }
    @media (max-width: 560px) {
      .qr-pay-panel { grid-template-columns: 1fr; justify-items: center; text-align: center; }
    }
    .qr-img-frame {
      display: block; border-radius: 12px; overflow: hidden; background: #ffffff; padding: 6px;
      border: 1px solid rgba(255, 255, 255, 0.22); max-width: 220px; width: 100%;
    }
    .qr-pay-img { display: block; width: 100%; height: auto; max-height: 260px; object-fit: contain; border-radius: 8px; }
    .qr-pay-help {
      display: flex; flex-direction: column; gap: 0.45rem;
      strong { color: #ffffff; font-size: 0.96rem; }
      p { margin: 0; font-size: 0.8rem; color: var(--color-secondary); line-height: 1.5; }
    }
    .qr-download-link {
      display: inline-flex; align-items: center; gap: 0.4rem; width: fit-content;
      padding: 0.42rem 0.8rem; border-radius: 8px;
      border: 1px solid rgba(212, 175, 55, 0.45); background: rgba(212, 175, 55, 0.12);
      color: var(--color-accent); font-size: 0.8rem; font-weight: 600; text-decoration: none;
    }
  `,
})
export class CheckoutComponent implements OnInit, AfterViewInit, OnDestroy {
  @ViewChild('mapEl') mapEl?: ElementRef<HTMLDivElement>;

  private readonly api = inject(StorefrontApiService);
  private readonly router = inject(Router);
  private readonly toast = inject(MessageService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly ngZone = inject(NgZone);
  readonly cart = inject(CartService);

  constructor() {
    effect(() => {
      // Re-run whenever live storefront settings load or update
      this.cart.settings();
      this.ensureEnabledFulfillmentSelected();
    });
  }

  ngOnInit(): void {
    // Always open checkout at the very top (even after scrolling deep in the catalog on mobile/IG WebView)
    this.scrollPageToTop();

    // Always fetch fresh settings on checkout so toggled fulfillment options apply immediately
    this.api.getPublicSettings().subscribe({
      next: (res) => {
        this.cart.settings.set(res.settings);
        this.ensureEnabledFulfillmentSelected();
      },
      error: () => {
        // fallback to cached settings
      },
    });
  }

  private scrollPageToTop(): void {
    if (typeof window === 'undefined') return;
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
    requestAnimationFrame(() => {
      window.scrollTo(0, 0);
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
    });
  }

  isDeliveryEnabled(): boolean {
    return this.cart.settings()?.enable_delivery ?? true;
  }

  isMeetupEnabled(): boolean {
    return this.cart.settings()?.enable_meetup ?? true;
  }

  isStallEnabled(): boolean {
    return this.cart.settings()?.enable_stall_dropoff ?? true;
  }

  noFulfillmentAvailable(): boolean {
    return !this.isDeliveryEnabled() && !this.isMeetupEnabled() && !this.isStallEnabled();
  }

  private ensureEnabledFulfillmentSelected(): void {
    const allowed: Array<'delivery' | 'meetup' | 'stall_pickup'> = [];
    if (this.isDeliveryEnabled()) allowed.push('delivery');
    if (this.isMeetupEnabled()) allowed.push('meetup');
    if (this.isStallEnabled()) allowed.push('stall_pickup');

    if (allowed.length === 0) return;
    if (!allowed.includes(this.form.fulfillment_type)) {
      this.selectFulfillment(allowed[0]);
    }
  }

  readonly submitting = signal(false);
  readonly errorMsg = signal<string | null>(null);
  readonly fieldErrors = signal<Record<string, string>>({});
  readonly locating = signal(false);
  readonly geocoding = signal(false);
  readonly matchedPlace = signal<string | null>(null);
  readonly addressSuggestions = signal<Array<{ place_id: number; lat: number; lon: number; shortName: string; display_name: string }>>([]);
  readonly locationHint = signal<{ title: string; detail: string; showSettingsTip: boolean } | null>(null);

  form = {
    customer_name: '',
    customer_phone: '',
    fulfillment_type: 'delivery' as 'delivery' | 'meetup' | 'stall_pickup',
    delivery_address: '',
    latitude: null as number | null,
    longitude: null as number | null,
    payment_method: 'cod',
    payment_reference: '',
    notes: '',
  };
  proofFile: File | null = null;

  activePaymentOptions(): Array<{ label: string; value: string }> {
    const online = [
      { label: 'GCash (Scan QR & Upload Proof)', value: 'gcash' },
      { label: 'Bank Transfer (Scan QR & Upload Proof)', value: 'bank_transfer' },
    ];
    if (this.form.fulfillment_type === 'stall_pickup') {
      return [{ label: 'Pay at Stall Drop-off (Cash on Pickup)', value: 'pay_at_stall' }, ...online];
    }
    if (this.form.fulfillment_type === 'meetup') {
      return [{ label: 'Cash on Meet-up', value: 'cod' }, ...online];
    }
    return [{ label: 'Cash on Delivery (COD)', value: 'cod' }, ...online];
  }

  activePaymentQrUrl(): string {
    const st = this.cart.settings();
    if (this.form.payment_method === 'gcash') {
      return st?.gcash_qr_url || '/storage/payment-qr/gcash-qr.jpg';
    }
    return st?.bank_qr_url || '/storage/payment-qr/bank-qr.jpg';
  }

  stallName(): string {
    return this.cart.settings()?.pickup_stall_name || 'Dropline Stall #10 Mabini Shopping Center';
  }

  stallAddress(): string {
    return this.cart.settings()?.pickup_stall_location || 'Olympian Lifestyle Center, 5 Upper Mabini St, Baguio, 2600 Benguet';
  }

  stallImageUrl(): string {
    const configured = this.cart.settings()?.pickup_stall_image;
    if (!configured || configured === '/storage/stall/dropline-stall-10.jpg') {
      return '/stall/dropline-stall-10.jpg';
    }
    return configured;
  }

  stallCoords(): { lat: number; lng: number } {
    return {
      lat: Number(this.cart.settings()?.pickup_stall_lat ?? 16.41409),
      lng: Number(this.cart.settings()?.pickup_stall_lng ?? 120.59646),
    };
  }

  selectFulfillment(type: 'delivery' | 'meetup' | 'stall_pickup'): void {
    this.form.fulfillment_type = type;
    this.clearFieldError('delivery_address');
    if (type === 'stall_pickup') {
      if (this.form.payment_method === 'cod') {
        this.form.payment_method = 'pay_at_stall';
      }
      this.showStallPinOnMap();
    } else {
      if (this.form.payment_method === 'pay_at_stall') {
        this.form.payment_method = 'cod';
      }
      this.restoreCustomerMap();
    }
  }

  effectiveDeliveryFee(): number {
    return this.form.fulfillment_type === 'delivery' ? this.cart.deliveryFee() : 0;
  }

  effectiveTotal(): number {
    return this.cart.subtotal() + this.effectiveDeliveryFee();
  }

  private map?: L.Map;
  private marker?: L.Marker;
  private stallMarker?: L.Marker;
  private resizeObserver?: ResizeObserver;
  private geocodeTimer?: ReturnType<typeof setTimeout>;
  private geocodeAbort?: AbortController;
  private manuallyPinned = false;
  private activeScrollRaf?: number;
  private activeScrollCleanup?: () => void;

  ngAfterViewInit(): void {
    if (!this.mapEl) return;
    const el = this.mapEl.nativeElement;
    // Default view: Baguio City (Burnham Park / Session Road)
    this.map = L.map(el).setView([16.4023, 120.596], 14);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      crossOrigin: true,
    }).addTo(this.map);

    this.map.on('click', (e: L.LeafletMouseEvent) => {
      if (this.form.fulfillment_type === 'stall_pickup') return;
      this.manuallyPinned = true;
      this.matchedPlace.set(null);
      this.addressSuggestions.set([]);
      this.setPin(e.latlng.lat, e.latlng.lng);
      void this.reverseGeocodeIfEmpty(e.latlng.lat, e.latlng.lng);
    });

    // Ensure tiles render cleanly after grid/font layout settles
    if (this.form.fulfillment_type === 'stall_pickup') {
      this.showStallPinOnMap();
    }
    setTimeout(() => this.map?.invalidateSize(), 200);
    setTimeout(() => this.map?.invalidateSize(), 600);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.map?.invalidateSize());
      this.resizeObserver.observe(el);
    }
  }

  ngOnDestroy(): void {
    this.cancelActiveScroll();
    if (this.geocodeTimer) clearTimeout(this.geocodeTimer);
    this.geocodeAbort?.abort();
    this.resizeObserver?.disconnect();
    this.map?.remove();
  }

  onAddressInput(value: string): void {
    if (this.geocodeTimer) clearTimeout(this.geocodeTimer);
    const trimmed = value.trim();
    if (trimmed.length < 4) {
      this.addressSuggestions.set([]);
      if (trimmed.length === 0) {
        this.manuallyPinned = false;
        this.matchedPlace.set(null);
      }
      return;
    }

    this.geocodeTimer = setTimeout(() => {
      void this.geocodeAddress(trimmed, !this.manuallyPinned);
    }, 650);
  }

  searchAddressNow(): void {
    const trimmed = this.form.delivery_address.trim();
    if (trimmed.length < 3) return;
    if (this.geocodeTimer) clearTimeout(this.geocodeTimer);
    this.manuallyPinned = false;
    void this.geocodeAddress(trimmed, true);
  }

  selectSuggestion(item: { lat: number; lon: number; shortName: string }): void {
    this.manuallyPinned = true;
    this.matchedPlace.set(item.shortName);
    this.addressSuggestions.set([]);
    this.locationHint.set(null);
    this.setPin(item.lat, item.lon);
    this.map?.flyTo([item.lat, item.lon], 16, { duration: 0.65 });
  }

  private async geocodeAddress(rawQuery: string, autoMovePin: boolean): Promise<void> {
    this.geocodeAbort?.abort();
    const controller = new AbortController();
    this.geocodeAbort = controller;
    this.geocoding.set(true);

    try {
      const mentionsLocalArea = /\b(baguio|la trinidad|benguet|itogon|tuba|sablan)\b/i.test(rawQuery);
      let results = mentionsLocalArea
        ? await this.queryNominatim(rawQuery, controller.signal)
        : await this.queryNominatim(`${rawQuery}, Baguio City`, controller.signal);

      // If no local Baguio match, try exact query across PH (biased toward Baguio)
      if (results.length === 0 && !mentionsLocalArea) {
        results = await this.queryNominatim(rawQuery, controller.signal);
      }

      // Fallback for PH addresses with leading unit/block/lot numbers (e.g., "Blk 4 Lot 5, Bakakeng, Baguio")
      if (results.length === 0) {
        const cleaned = this.simplifyPhAddress(rawQuery);
        if (cleaned && cleaned.toLowerCase() !== rawQuery.toLowerCase()) {
          results = await this.queryNominatim(
            mentionsLocalArea ? cleaned : `${cleaned}, Baguio City`,
            controller.signal,
          );
          if (results.length === 0 && !mentionsLocalArea) {
            results = await this.queryNominatim(cleaned, controller.signal);
          }
        }
      }

      if (controller.signal.aborted) return;

      const mapped = results.map((r) => ({
        place_id: r.place_id,
        lat: Number(r.lat),
        lon: Number(r.lon),
        shortName: r.name || r.display_name.split(',')[0].trim(),
        display_name: r.display_name,
      }));

      this.addressSuggestions.set(mapped);

      if (autoMovePin && mapped.length > 0) {
        const top = mapped[0];
        this.matchedPlace.set(top.shortName);
        this.setPin(top.lat, top.lon);
        this.map?.flyTo([top.lat, top.lon], 15, { duration: 0.65 });
      }
    } catch {
      // Silently ignore aborted or offline requests; user can always tap the map
    } finally {
      if (!controller.signal.aborted) {
        this.geocoding.set(false);
      }
    }
  }

  private async queryNominatim(
    q: string,
    signal: AbortSignal,
  ): Promise<Array<{ place_id: number; lat: string; lon: string; name?: string; display_name: string }>> {
    const url =
      'https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=ph&viewbox=120.52,16.47,120.66,16.34&limit=4&addressdetails=1&q=' +
      encodeURIComponent(q);
    const resp = await fetch(url, {
      signal,
      headers: { Accept: 'application/json' },
    });
    if (!resp.ok) return [];
    const data = (await resp.json()) as Array<{ place_id: number; lat: string; lon: string; name?: string; display_name: string }>;
    return Array.isArray(data) ? data : [];
  }

  private simplifyPhAddress(input: string): string {
    const parts = input.split(',').map((p) => p.trim()).filter(Boolean);
    if (parts.length > 1) {
      return parts.slice(1).join(', ');
    }
    return input
      .replace(/^(unit|blk|block|lot|phase|ph|house|room|rm|floor|flr|#)\s*[\w-]+\s*/gi, '')
      .trim();
  }

  private async reverseGeocodeIfEmpty(lat: number, lng: number): Promise<void> {
    if (this.form.delivery_address.trim().length > 0) return;
    try {
      const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}`;
      const resp = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!resp.ok) return;
      const data = (await resp.json()) as { display_name?: string; name?: string };
      if (data.display_name && this.form.delivery_address.trim().length === 0) {
        this.form.delivery_address = data.display_name;
        this.matchedPlace.set(data.name || data.display_name.split(',')[0].trim());
      }
    } catch {
      // Optional enhancement; ignore offline failures
    }
  }

  useMyLocation(): void {
    this.locationHint.set(null);

    if (!window.isSecureContext) {
      this.locationHint.set({
        title: 'Auto-GPS needs a secure (HTTPS) connection',
        detail: 'No worries — just type your barangay or nearest landmark in the address box above, and the pin will jump right to it (you can also drag or tap the map).',
        showSettingsTip: false,
      });
      return;
    }

    if (!navigator.geolocation) {
      this.locationHint.set({
        title: 'GPS is not supported on this browser',
        detail: 'Type your street or nearest landmark above to auto-pin the map, or tap directly on the map.',
        showSettingsTip: false,
      });
      return;
    }

    this.locating.set(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        this.locating.set(false);
        this.manuallyPinned = true;
        this.locationHint.set(null);
        this.setPin(pos.coords.latitude, pos.coords.longitude);
        this.map?.flyTo([pos.coords.latitude, pos.coords.longitude], 16, { duration: 0.65 });
        void this.reverseGeocodeIfEmpty(pos.coords.latitude, pos.coords.longitude);
      },
      (err) => {
        this.locating.set(false);
        if (err.code === err.PERMISSION_DENIED) {
          this.locationHint.set({
            title: 'Location access is turned off — no problem!',
            detail: 'Simply type your street, barangay, or nearby landmark in the address box above and the map pin will move automatically. You can also drag or tap the pin on the map.',
            showSettingsTip: true,
          });
        } else {
          this.locationHint.set({
            title: 'Could not lock onto your GPS signal',
            detail: 'Type a nearby landmark in the address box above or tap directly on the map to place your pin.',
            showSettingsTip: false,
          });
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  }

  private setPin(lat: number, lng: number): void {
    this.form.latitude = lat;
    this.form.longitude = lng;
    if (!this.map) return;

    if (this.marker) {
      this.marker.setLatLng([lat, lng]);
      return;
    }

    const pinIcon = L.divIcon({
      className: 'gold-drop-pin',
      html: `<svg class="gold-pin-svg" width="32" height="42" viewBox="0 0 32 42" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <path d="M16 1C7.716 1 1 7.716 1 16C1 26.8 16 41 16 41C16 41 31 26.8 31 16C31 7.716 24.284 1 16 1Z" fill="#1C1917" stroke="#EAB308" stroke-width="2.2"/>
        <circle cx="16" cy="15.5" r="5.5" fill="#EAB308"/>
      </svg>`,
      iconSize: [32, 42],
      iconAnchor: [16, 41],
    });

    this.marker = L.marker([lat, lng], {
      icon: pinIcon,
      draggable: true,
      autoPan: true,
    }).addTo(this.map);

    this.marker.on('dragend', () => {
      const pos = this.marker?.getLatLng();
      if (!pos) return;
      this.manuallyPinned = true;
      this.form.latitude = pos.lat;
      this.form.longitude = pos.lng;
      this.matchedPlace.set(null);
      void this.reverseGeocodeIfEmpty(pos.lat, pos.lng);
    });
  }

  private showStallPinOnMap(): void {
    if (!this.map) return;
    if (this.marker) {
      this.marker.remove();
      this.marker = undefined;
    }
    const { lat, lng } = this.stallCoords();
    const stallIcon = L.divIcon({
      className: 'gold-drop-pin',
      html: `<svg class="gold-pin-svg" width="34" height="44" viewBox="0 0 32 42" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <path d="M16 1C7.716 1 1 7.716 1 16C1 26.8 16 41 16 41C16 41 31 26.8 31 16C31 7.716 24.284 1 16 1Z" fill="#0f172a" stroke="#D4AF37" stroke-width="2.4"/>
        <circle cx="16" cy="15.5" r="5.5" fill="#D4AF37"/>
      </svg>`,
      iconSize: [34, 44],
      iconAnchor: [17, 43],
      popupAnchor: [0, -38],
    });

    if (this.stallMarker) {
      this.stallMarker.setLatLng([lat, lng]);
    } else {
      this.stallMarker = L.marker([lat, lng], { icon: stallIcon, draggable: false }).addTo(this.map);
    }

    this.stallMarker
      .bindPopup(`<strong>${this.stallName()}</strong><br/><small>${this.stallAddress()}</small>`)
      .openPopup();

    setTimeout(() => {
      this.map?.invalidateSize();
      this.map?.flyTo([lat, lng], 17, { duration: 0.65 });
    }, 80);
  }

  private restoreCustomerMap(): void {
    if (!this.map) return;
    if (this.stallMarker) {
      this.stallMarker.remove();
      this.stallMarker = undefined;
    }
    setTimeout(() => {
      this.map?.invalidateSize();
      if (this.form.latitude !== null && this.form.longitude !== null) {
        this.setPin(this.form.latitude, this.form.longitude);
        this.map?.flyTo([this.form.latitude, this.form.longitude], 15, { duration: 0.55 });
      } else {
        this.map?.flyTo([16.4023, 120.596], 14, { duration: 0.55 });
      }
    }, 80);
  }

  async onProofSelected(e: Event): Promise<void> {
    const input = e.target as HTMLInputElement;
    const raw = input.files?.[0] ?? null;
    if (!raw) {
      this.proofFile = null;
      return;
    }
    const res = await compressImageIfNeeded(raw, { maxBytes: 4 * 1024 * 1024, maxDimension: 1800 });
    this.proofFile = res.file;
    this.clearFieldError('proof_image');
  }

  clearFieldError(key: string): void {
    const current = this.fieldErrors();
    if (!current[key]) return;
    const next = { ...current };
    delete next[key];
    this.fieldErrors.set(next);
  }

  private cancelActiveScroll(): void {
    if (this.activeScrollRaf !== undefined) {
      cancelAnimationFrame(this.activeScrollRaf);
      this.activeScrollRaf = undefined;
    }
    if (this.activeScrollCleanup) {
      this.activeScrollCleanup();
      this.activeScrollCleanup = undefined;
    }
  }

  private getCurrentScrollY(): number {
    return (
      window.scrollY ??
      document.scrollingElement?.scrollTop ??
      document.documentElement.scrollTop ??
      document.body.scrollTop ??
      0
    );
  }

  private setScrollYImmediate(y: number): void {
    const clamped = Math.max(0, Math.round(y));
    window.scrollTo({ top: clamped, left: 0, behavior: 'auto' });
    const scroller = document.scrollingElement;
    if (scroller && Math.abs(scroller.scrollTop - clamped) > 1) {
      scroller.scrollTop = clamped;
    }
  }

  private smoothScrollToAnchor(anchorEl: HTMLElement | null, inputEl: HTMLElement | null): void {
    this.cancelActiveScroll();

    const measureTargetY = (): number => {
      if (!anchorEl) return 0;
      const curY = this.getCurrentScrollY();
      const rect = anchorEl.getBoundingClientRect();
      return Math.max(0, Math.round(curY + rect.top - 96));
    };

    const focusInput = (): void => {
      if (inputEl && typeof inputEl.focus === 'function') {
        try {
          inputEl.focus({ preventScroll: true });
        } catch {
          // ignore on browsers without preventScroll
        }
      }
    };

    const reducedMotion =
      typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const startY = this.getCurrentScrollY();
    const initialTargetY = measureTargetY();

    if (reducedMotion || Math.abs(startY - initialTargetY) < 4) {
      this.setScrollYImmediate(initialTargetY);
      focusInput();
      return;
    }

    const durationMs = 520;
    let startTime: number | null = null;

    this.ngZone.runOutsideAngular(() => {
      const onUserInterrupt = (): void => {
        this.cancelActiveScroll();
      };
      window.addEventListener('wheel', onUserInterrupt, { passive: true });
      window.addEventListener('touchstart', onUserInterrupt, { passive: true });
      this.activeScrollCleanup = () => {
        window.removeEventListener('wheel', onUserInterrupt);
        window.removeEventListener('touchstart', onUserInterrupt);
      };

      const step = (now: number): void => {
        if (startTime === null) startTime = now;
        const elapsed = now - startTime;
        const progress = Math.min(1, elapsed / durationMs);
        // Cubic ease-out: crisp launch, gentle deceleration like native iOS scroll
        const eased = 1 - Math.pow(1 - progress, 3);

        // Re-measure anchorEl on every frame so any late layout reflow never leaves us off-target
        const liveTargetY = measureTargetY();
        const nextY = startY + (liveTargetY - startY) * eased;
        this.setScrollYImmediate(nextY);

        if (progress < 1) {
          this.activeScrollRaf = requestAnimationFrame(step);
        } else {
          this.setScrollYImmediate(measureTargetY());
          this.cancelActiveScroll();
          focusInput();
        }
      };

      this.activeScrollRaf = requestAnimationFrame(step);
    });
  }

  private scrollToFirstError(errors: Record<string, string>): void {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    // Blur the Place Order button so mobile browsers never pull focus back down to it
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }

    // Flush Angular DOM updates synchronously so inline errors and top alert banner exist before measuring
    this.cdr.detectChanges();

    const order: Array<{ key: string; elId: string; containerId?: string }> = [
      { key: 'customer_name', elId: 'cname', containerId: 'customer-details-card' },
      { key: 'customer_phone', elId: 'cphone', containerId: 'customer-details-card' },
      { key: 'delivery_address', elId: 'caddr' },
      { key: 'proof_image', elId: 'pproof' },
    ];

    const match = order.find((item) => Boolean(errors[item.key]));

    // Wait one frame for browser reflow of the newly rendered error messages, then animate smoothly
    this.cancelActiveScroll();
    this.activeScrollRaf = requestAnimationFrame(() => {
      this.activeScrollRaf = undefined;
      const inputEl = match ? document.getElementById(match.elId) : null;
      const anchorEl =
        (match?.containerId ? document.getElementById(match.containerId) : null) ?? inputEl;
      this.smoothScrollToAnchor(anchorEl, inputEl);
    });
  }

  placeOrder(): void {
    if (this.noFulfillmentAvailable()) {
      this.errorMsg.set('Online ordering is temporarily paused. Please check back shortly.');
      this.smoothScrollToAnchor(null, null);
      return;
    }

    // Client-side validation so mobile buyers immediately scroll to missing Name / Phone / Address / Proof
    const clientErrors: Record<string, string> = {};
    if (!this.form.customer_name.trim()) {
      clientErrors['customer_name'] = 'Please enter your full name.';
    }
    const phoneDigits = this.form.customer_phone.replace(/\D/g, '');
    if (!this.form.customer_phone.trim() || phoneDigits.length < 10) {
      clientErrors['customer_phone'] = 'Please enter a valid 11-digit mobile number (e.g. 0917XXXXXXX).';
    }
    if (this.form.fulfillment_type !== 'stall_pickup' && !this.form.delivery_address.trim()) {
      clientErrors['delivery_address'] =
        this.form.fulfillment_type === 'meetup'
          ? 'Please enter your meet-up landmark and preferred time.'
          : 'Please enter your delivery address or landmark.';
    }
    if (this.form.payment_method !== 'cod' && this.form.payment_method !== 'pay_at_stall' && !this.proofFile) {
      clientErrors['proof_image'] = 'Please attach your GCash or Bank Transfer payment screenshot.';
    }

    if (Object.keys(clientErrors).length > 0) {
      this.fieldErrors.set(clientErrors);
      const firstMsg = Object.values(clientErrors)[0];
      this.errorMsg.set(firstMsg);
      this.toast.add({ severity: 'warn', summary: 'Missing Details', detail: firstMsg });
      this.scrollToFirstError(clientErrors);
      return;
    }

    this.fieldErrors.set({});
    this.errorMsg.set(null);
    this.submitting.set(true);

    const fd = new FormData();
    fd.append('customer_name', this.form.customer_name);
    fd.append('customer_phone', this.form.customer_phone);
    fd.append('fulfillment_type', this.form.fulfillment_type);
    fd.append('delivery_address', this.form.delivery_address);
    if (this.form.fulfillment_type !== 'stall_pickup' && this.form.latitude !== null) {
      fd.append('latitude', String(this.form.latitude));
    }
    if (this.form.fulfillment_type !== 'stall_pickup' && this.form.longitude !== null) {
      fd.append('longitude', String(this.form.longitude));
    }
    fd.append('payment_method', this.form.payment_method);
    if (this.form.payment_reference) fd.append('payment_reference', this.form.payment_reference);
    if (this.form.notes) fd.append('notes', this.form.notes);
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
        const serverErrors: Record<string, string> = {};
        if (err.error?.errors && typeof err.error.errors === 'object') {
          for (const [k, v] of Object.entries(err.error.errors)) {
            const first = Array.isArray(v) ? v[0] : v;
            if (first) serverErrors[k] = String(first);
          }
        }
        this.fieldErrors.set(serverErrors);
        const firstErr = Object.values(serverErrors)[0] || err.error?.message || 'Unable to place order.';
        this.errorMsg.set(String(firstErr));
        this.scrollToFirstError(serverErrors);
      },
    });
  }
}
