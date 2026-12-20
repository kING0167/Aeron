import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { TagModule } from 'primeng/tag';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { AdminApiService, compressImageIfNeeded, resolveRuntimeStorefrontUrl, StoreSettings } from 'shared';
import { WebPushClientService } from '../../services/web-push.service';

@Component({
  selector: 'app-settings',
  imports: [FormsModule, CardModule, InputTextModule, InputNumberModule, TagModule, ToggleSwitchModule, ButtonModule],
  template: `
    <div class="page-header">
      <div>
        <h1>Store Settings</h1>
        <p>Configure delivery fees, stall drop-off, payment QR codes, and Ollama AI model</p>
      </div>
      <p-button label="Save Settings" icon="pi pi-save" [loading]="saving()" (onClick)="save()" />
    </div>

    @if (form) {
      <div class="settings-grid">
        <p-card header="Order Push Alerts (iPhone & Desktop)">
          <div class="form-stack">
            <div class="push-box">
              <div class="push-head">
                <div>
                  <strong>Instant Lock-Screen Push Notifications</strong>
                  <span class="muted">Free real-time alerts whenever a new online order is placed or cancelled — no SMS credits used.</span>
                </div>
                @if (push.isSubscribedHere()) {
                  <p-tag value="Active" severity="success" />
                } @else if (push.needsHomeScreenInstall) {
                  <p-tag value="Add to Home Screen" severity="info" />
                } @else if (push.permission() === 'denied') {
                  <p-tag value="Blocked" severity="danger" />
                } @else {
                  <p-tag value="Off" severity="secondary" />
                }
              </div>

              @if (push.needsHomeScreenInstall) {
                <div class="push-tip">
                  <i class="pi pi-mobile" aria-hidden="true"></i>
                  <span>
                    <strong>iPhone Setup:</strong> If you added this site earlier, delete the old shortcut once, tap Safari's
                    <strong>Share</strong> button → <strong>Add to Home Screen</strong>, then open <strong>AERON Admin</strong> from your
                    Home Screen icon and tap Enable below.
                  </span>
                </div>
              } @else if (!push.isSupported) {
                <div class="push-tip">
                  <i class="pi pi-info-circle" aria-hidden="true"></i>
                  <span>This browser does not support Web Push notifications. Use Safari (Home Screen app on iPhone iOS 16.4+) or Chrome/Edge.</span>
                </div>
              } @else if (push.permission() === 'denied') {
                <div class="push-tip warn">
                  <i class="pi pi-exclamation-triangle" aria-hidden="true"></i>
                  <span>Notifications are blocked for AERON Admin. Allow them in iPhone <strong>Settings → Notifications → AERON Admin</strong> (or browser site settings), then reload.</span>
                </div>
              }

              <div class="push-actions">
                @if (!push.isSubscribedHere()) {
                  <p-button
                    label="Enable Push Notifications"
                    icon="pi pi-bell"
                    [loading]="push.busy()"
                    [disabled]="push.loading() || push.needsHomeScreenInstall || !push.isSupported"
                    (onClick)="enablePush()"
                  />
                } @else {
                  <p-button
                    label="Send Test Notification"
                    icon="pi pi-send"
                    severity="secondary"
                    [loading]="push.testing()"
                    (onClick)="sendTestPush()"
                  />
                  <p-button
                    label="Disable on This Device"
                    icon="pi pi-bell-slash"
                    severity="secondary"
                    [outlined]="true"
                    [loading]="push.busy()"
                    (onClick)="disablePush()"
                  />
                }
              </div>

              @if (push.myDevices().length > 0) {
                <div class="push-devices">
                  <span class="muted">Subscribed devices ({{ push.myDevices().length }}):</span>
                  <div class="device-chips">
                    @for (dev of push.myDevices(); track dev.id) {
                      <span class="device-chip"><i class="pi pi-check-circle" aria-hidden="true"></i> {{ dev.device_label }}</span>
                    }
                  </div>
                </div>
              }
            </div>

            <div class="fulfillment-toggles">
              <div class="toggle-head">
                <strong>Owner New-Order SMS Fallback</strong>
                <span class="muted">Customer Delivery &amp; Pickup SMS always remains active.</span>
              </div>
              <div class="toggle-row">
                <div>
                  <label for="toggleOwnerSms">Send SMS to Owner on New Order</label>
                  <span class="muted">Keep OFF to save Semaphore SMS credits and rely on free Push Notifications.</span>
                </div>
                <p-toggleswitch inputId="toggleOwnerSms" [(ngModel)]="form.owner_new_order_sms_enabled" />
              </div>
            </div>
          </div>
        </p-card>

        <p-card header="Store Profile & Hours">
          <div class="form-stack">
            <div class="field"><label>Store Name</label><input pInputText [(ngModel)]="form.store_name" fluid /></div>
            <div class="field">
              <label>Storefront Website URL</label>
              <input pInputText [(ngModel)]="form.storefront_url" placeholder="https://your-domain.com" fluid />
              <span class="muted">Used automatically by the AI Assistant and in customer SMS tracking links. Update this when deployed.</span>
            </div>
            <div class="field"><label>Public Contact Phone</label><input pInputText [(ngModel)]="form.store_phone" fluid /></div>
            <div class="field"><label>Owner Alert SMS Phone</label><input pInputText [(ngModel)]="form.owner_sms_phone" fluid /></div>
            <div class="field"><label>Store Address</label><input pInputText [(ngModel)]="form.store_address" fluid /></div>
            <div class="field"><label>Operating Hours</label><input pInputText [(ngModel)]="form.operating_hours" fluid /></div>
          </div>
        </p-card>

        <p-card header="Delivery, Orders & Inventory Rules">
          <div class="form-stack">
            <div class="fulfillment-toggles">
              <div class="toggle-head">
                <strong>Online Checkout Fulfillment Options</strong>
                <span class="muted">Turn any option off anytime (e.g., rain, class schedule, or stall closed).</span>
              </div>
              <div class="toggle-row">
                <div>
                  <label for="toggleDelivery">Door-to-Door Delivery</label>
                  <span class="muted">Allow doorstep rider delivery orders</span>
                </div>
                <p-toggleswitch inputId="toggleDelivery" [(ngModel)]="form.enable_delivery" />
              </div>
              <div class="toggle-row">
                <div>
                  <label for="toggleMeetup">Free Meet-Up</label>
                  <span class="muted">Allow along-the-way ₱0 fee meet-up handoffs</span>
                </div>
                <p-toggleswitch inputId="toggleMeetup" [(ngModel)]="form.enable_meetup" />
              </div>
              <div class="toggle-row">
                <div>
                  <label for="toggleStall">Stall Drop-Off</label>
                  <span class="muted">Allow pickup at Dropline Stall #10</span>
                </div>
                <p-toggleswitch inputId="toggleStall" [(ngModel)]="form.enable_stall_dropoff" />
              </div>
              @if (!form.enable_delivery && !form.enable_meetup && !form.enable_stall_dropoff) {
                <div class="paused-warn">
                  <i class="pi pi-exclamation-triangle" aria-hidden="true"></i>
                  <span>All 3 fulfillment options are off — Storefront checkout will be paused until you turn at least one back on.</span>
                </div>
              }
            </div>
            <div class="field"><label>Flat Delivery Fee (PHP)</label><p-inputnumber [(ngModel)]="form.delivery_fee" mode="currency" currency="PHP" fluid /></div>
            <div class="field"><label>Free Delivery Above (PHP)</label><p-inputnumber [(ngModel)]="form.free_delivery_threshold" mode="currency" currency="PHP" fluid /></div>
            <div class="field">
              <label>Drop-off Stall Name</label>
              <input pInputText [(ngModel)]="form.pickup_stall_name" placeholder="Dropline Stall #10 Mabini Shopping Center" fluid />
            </div>
            <div class="field">
              <label>Drop-off Stall Address (Shown at Stall Pickup Checkout)</label>
              <input pInputText [(ngModel)]="form.pickup_stall_location" placeholder="Olympian Lifestyle Center, 5 Upper Mabini St, Baguio, 2600 Benguet" fluid />
            </div>
            <div class="qr-item">
              <div class="qr-meta">
                <strong>Stall Drop-Off Photo</strong>
                <span class="muted">Shown on both Storefront Checkout and the customer Order Tracking page.</span>
              </div>
              @if (stallImagePreviewUrl()) {
                <a [href]="stallImagePreviewUrl()" target="_blank" rel="noopener" class="qr-thumb-link" title="View full stall photo">
                  <img [src]="stallImagePreviewUrl()" alt="Stall Drop-off Photo" class="qr-thumb" />
                </a>
              }
              <div class="field">
                <label for="stallImageInput">Replace Stall Drop-Off Photo</label>
                <input id="stallImageInput" type="file" accept="image/*" (change)="onStallImageSelected($event)" [disabled]="uploadingStall()" />
              </div>
            </div>
            <div class="field"><label>Minimum Order Amount (PHP)</label><p-inputnumber [(ngModel)]="form.min_order_amount" mode="currency" currency="PHP" fluid /></div>
            <div class="field"><label>Max Quantity Per Item Per Order</label><p-inputnumber [(ngModel)]="form.max_qty_per_item" [min]="1" fluid /></div>
            <div class="field"><label>Defective Device Return Window (Days)</label><p-inputnumber [(ngModel)]="form.return_window_days" [min]="0" fluid /></div>
            <div class="field"><label>Default Low-Stock Threshold</label><p-inputnumber [(ngModel)]="form.default_low_stock_threshold" [min]="0" fluid /></div>
          </div>
        </p-card>

        <p-card header="Payment QR Codes (Shown at Guest Checkout)">
          <div class="qr-stack">
            <div class="qr-item">
              <div class="qr-meta">
                <strong>GCash QR Code</strong>
                <span class="muted">Shown automatically when a buyer selects GCash at checkout.</span>
              </div>
              @if (form.gcash_qr_url) {
                <a [href]="form.gcash_qr_url" target="_blank" rel="noopener" class="qr-thumb-link" title="View full GCash QR">
                  <img [src]="form.gcash_qr_url" alt="GCash Payment QR" class="qr-thumb" />
                </a>
              }
              <div class="field">
                <label for="gcashQrInput">Replace GCash QR Image</label>
                <input id="gcashQrInput" type="file" accept="image/*" (change)="onQrSelected('gcash', $event)" [disabled]="uploadingQr() === 'gcash'" />
              </div>
            </div>

            <div class="qr-item">
              <div class="qr-meta">
                <strong>Bank Transfer QR Code</strong>
                <span class="muted">Shown automatically when a buyer selects Bank Transfer (GoTyme / InstaPay).</span>
              </div>
              @if (form.bank_qr_url) {
                <a [href]="form.bank_qr_url" target="_blank" rel="noopener" class="qr-thumb-link" title="View full Bank Transfer QR">
                  <img [src]="form.bank_qr_url" alt="Bank Transfer Payment QR" class="qr-thumb" />
                </a>
              }
              <div class="field">
                <label for="bankQrInput">Replace Bank Transfer QR Image</label>
                <input id="bankQrInput" type="file" accept="image/*" (change)="onQrSelected('bank_transfer', $event)" [disabled]="uploadingQr() === 'bank_transfer'" />
              </div>
            </div>
          </div>
        </p-card>

        <p-card header="Private AI Assistant (Ollama)">
          <div class="form-stack">
            <div class="field">
              <label>Ollama Model Name</label>
              <input pInputText [(ngModel)]="form.ollama_model" placeholder="llama3.1:8b" fluid />
            </div>
          </div>
        </p-card>
      </div>
    }
  `,
  styles: `
    .page-header { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.85rem; margin-bottom: 1.25rem; h1 { margin: 0; font-size: 1.5rem; font-weight: 700; } p { margin: 0.2rem 0 0; color: var(--text-secondary); font-size: 0.88rem; } }
    .settings-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(320px, 100%), 1fr)); gap: 1.25rem; }
    .form-stack { display: flex; flex-direction: column; gap: 0.85rem; }
    .field { display: flex; flex-direction: column; gap: 0.3rem; label { font-size: 0.85rem; font-weight: 600; } }
    .qr-stack { display: flex; flex-direction: column; gap: 1rem; }
    .qr-item {
      padding: 0.9rem; border: 1px solid var(--surface-border); border-radius: 10px; background: #f8fafc;
      display: flex; flex-direction: column; gap: 0.65rem;
    }
    .qr-meta { display: flex; flex-direction: column; gap: 0.15rem; strong { font-size: 0.92rem; } }
    .muted { font-size: 0.78rem; color: var(--text-secondary); }
    .qr-thumb-link { display: inline-block; width: fit-content; border-radius: 8px; overflow: hidden; border: 1px solid #cbd5e1; background: #ffffff; }
    .qr-thumb { display: block; max-height: 190px; max-width: 100%; object-fit: contain; }
    .fulfillment-toggles {
      padding: 0.85rem; border: 1px solid var(--surface-border); border-radius: 10px; background: #f8fafc;
      display: flex; flex-direction: column; gap: 0.65rem;
    }
    .toggle-head { display: flex; flex-direction: column; gap: 0.1rem; strong { font-size: 0.9rem; } }
    .toggle-row {
      display: flex; justify-content: space-between; align-items: center; gap: 0.75rem;
      padding-top: 0.55rem; border-top: 1px solid #e2e8f0;
      > div { display: flex; flex-direction: column; gap: 0.08rem; }
      label { font-size: 0.85rem; font-weight: 600; cursor: pointer; }
    }
    .paused-warn {
      display: flex; align-items: flex-start; gap: 0.45rem; padding: 0.55rem 0.7rem; border-radius: 8px;
      background: #fffbeb; border: 1px solid #fde68a; color: #92400e; font-size: 0.78rem; line-height: 1.4;
      i { margin-top: 0.12rem; flex-shrink: 0; }
    }
    .push-box {
      padding: 0.9rem; border: 1px solid var(--surface-border); border-radius: 10px; background: #f8fafc;
      display: flex; flex-direction: column; gap: 0.75rem;
    }
    .push-head {
      display: flex; justify-content: space-between; align-items: flex-start; gap: 0.65rem;
      > div { display: flex; flex-direction: column; gap: 0.15rem; }
      strong { font-size: 0.92rem; }
    }
    .push-tip {
      display: flex; align-items: flex-start; gap: 0.5rem; padding: 0.65rem 0.75rem; border-radius: 8px;
      background: #eff6ff; border: 1px solid #bfdbfe; color: #1e3a8a; font-size: 0.8rem; line-height: 1.45;
      i { margin-top: 0.15rem; flex-shrink: 0; }
      &.warn { background: #fffbeb; border-color: #fde68a; color: #92400e; }
    }
    .push-actions { display: flex; flex-wrap: wrap; gap: 0.55rem; }
    .push-devices { display: flex; flex-direction: column; gap: 0.35rem; padding-top: 0.45rem; border-top: 1px solid #e2e8f0; }
    .device-chips { display: flex; flex-wrap: wrap; gap: 0.4rem; }
    .device-chip {
      display: inline-flex; align-items: center; gap: 0.3rem; padding: 0.22rem 0.55rem; border-radius: 999px;
      background: #ecfdf5; border: 1px solid #a7f3d0; color: #065f46; font-size: 0.75rem; font-weight: 600;
      i { font-size: 0.72rem; }
    }
  `,
})
export class SettingsComponent implements OnInit {
  private readonly api = inject(AdminApiService);
  private readonly toast = inject(MessageService);
  readonly push = inject(WebPushClientService);

  form: StoreSettings | null = null;
  readonly saving = signal(false);
  readonly uploadingQr = signal<'gcash' | 'bank_transfer' | null>(null);
  readonly uploadingStall = signal(false);

  stallImagePreviewUrl(): string {
    const raw = this.form?.pickup_stall_image?.trim() || '';
    if (!raw || raw === '/storage/stall/dropline-stall-10.jpg' || raw === '/stall/dropline-stall-10.jpg') {
      return `${resolveRuntimeStorefrontUrl()}/stall/dropline-stall-10.jpg`;
    }
    return raw;
  }

  ngOnInit(): void {
    this.api.getSettings().subscribe((res) => {
      this.form = {
        ...res.settings,
        enable_delivery: res.settings.enable_delivery ?? true,
        enable_meetup: res.settings.enable_meetup ?? true,
        enable_stall_dropoff: res.settings.enable_stall_dropoff ?? true,
        owner_new_order_sms_enabled: res.settings.owner_new_order_sms_enabled ?? false,
      };
    });
    void this.push.refreshStatus().catch(() => {
      // ignore if offline
    });
  }

  async enablePush(): Promise<void> {
    try {
      const msg = await this.push.enable();
      this.toast.add({ severity: 'success', summary: 'Push Enabled', detail: msg });
    } catch (err: any) {
      this.toast.add({
        severity: 'warn',
        summary: 'Push Notifications',
        detail: err?.error?.message || err?.message || 'Could not enable push notifications.',
      });
    }
  }

  async disablePush(): Promise<void> {
    try {
      const msg = await this.push.disable();
      this.toast.add({ severity: 'info', summary: 'Push Disabled', detail: msg });
    } catch (err: any) {
      this.toast.add({
        severity: 'error',
        summary: 'Error',
        detail: err?.error?.message || err?.message || 'Could not disable push notifications.',
      });
    }
  }

  async sendTestPush(): Promise<void> {
    try {
      const msg = await this.push.sendTest();
      this.toast.add({ severity: 'success', summary: 'Test Sent', detail: msg });
    } catch (err: any) {
      this.toast.add({
        severity: 'error',
        summary: 'Test Failed',
        detail: err?.error?.message || err?.message || 'Could not send test push notification.',
      });
    }
  }

  save(): void {
    if (!this.form) return;
    this.saving.set(true);
    this.api.updateSettings(this.form).subscribe({
      next: (res) => {
        this.form = { ...res.settings };
        this.saving.set(false);
        this.toast.add({ severity: 'success', summary: 'Saved', detail: 'Store settings updated.' });
      },
      error: (err) => {
        this.saving.set(false);
        this.toast.add({ severity: 'error', summary: 'Error', detail: err.error?.message || 'Failed to save.' });
      },
    });
  }

  async onStallImageSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const raw = input.files?.[0] ?? null;
    if (!raw) return;

    this.uploadingStall.set(true);
    try {
      const { file } = await compressImageIfNeeded(raw, { maxBytes: 4 * 1024 * 1024, maxDimension: 1800 });
      this.api.uploadStallImage(file).subscribe({
        next: (res) => {
          this.form = { ...this.form, ...res.settings };
          this.uploadingStall.set(false);
          this.toast.add({
            severity: 'success',
            summary: 'Stall Photo Updated',
            detail: 'Stall drop-off photo updated for both Checkout and Order Tracking.',
          });
        },
        error: (err) => {
          this.uploadingStall.set(false);
          this.toast.add({ severity: 'error', summary: 'Upload Failed', detail: err.error?.message || 'Could not upload stall photo.' });
        },
      });
    } catch {
      this.uploadingStall.set(false);
    }
  }

  async onQrSelected(method: 'gcash' | 'bank_transfer', event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const raw = input.files?.[0] ?? null;
    if (!raw) return;

    this.uploadingQr.set(method);
    try {
      const { file } = await compressImageIfNeeded(raw, { maxBytes: 4 * 1024 * 1024, maxDimension: 1800 });
      this.api.uploadPaymentQr(method, file).subscribe({
        next: (res) => {
          this.form = { ...res.settings };
          this.uploadingQr.set(null);
          this.toast.add({
            severity: 'success',
            summary: 'QR Updated',
            detail: method === 'gcash' ? 'GCash QR code updated.' : 'Bank Transfer QR code updated.',
          });
        },
        error: (err) => {
          this.uploadingQr.set(null);
          this.toast.add({ severity: 'error', summary: 'Upload Failed', detail: err.error?.message || 'Could not upload QR.' });
        },
      });
    } catch {
      this.uploadingQr.set(null);
    }
  }
}
