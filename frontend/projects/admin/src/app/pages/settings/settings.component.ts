import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { AdminApiService, compressImageIfNeeded, StoreSettings } from 'shared';

@Component({
  selector: 'app-settings',
  imports: [FormsModule, CardModule, InputTextModule, InputNumberModule, ButtonModule],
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
  `,
})
export class SettingsComponent implements OnInit {
  private readonly api = inject(AdminApiService);
  private readonly toast = inject(MessageService);

  form: StoreSettings | null = null;
  readonly saving = signal(false);
  readonly uploadingQr = signal<'gcash' | 'bank_transfer' | null>(null);

  ngOnInit(): void {
    this.api.getSettings().subscribe((res) => (this.form = { ...res.settings }));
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
