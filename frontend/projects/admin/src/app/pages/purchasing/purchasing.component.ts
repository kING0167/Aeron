import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { TabsModule } from 'primeng/tabs';
import { TagModule } from 'primeng/tag';
import { AdminApiService, InventoryRecord, Purchase, Supplier } from 'shared';

@Component({
  selector: 'app-purchasing',
  imports: [
    CurrencyPipe,
    DatePipe,
    FormsModule,
    TabsModule,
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
        <h1>Suppliers &amp; Stock-In Purchases</h1>
        <p>Record upfront supplier deliveries with unit cost tracking and optional opted-in customer SMS</p>
      </div>
      <div class="actions">
        <p-button label="New Supplier" icon="pi pi-user-plus" severity="secondary" [outlined]="true" (onClick)="openSupplierDialog()" />
        <p-button label="Receive Stock" icon="pi pi-plus" (onClick)="openPurchaseDialog()" />
      </div>
    </div>

    <p-tabs value="0">
      <p-tablist>
        <p-tab value="0">Purchases ({{ purchases().length }})</p-tab>
        <p-tab value="1">Suppliers ({{ suppliers().length }})</p-tab>
      </p-tablist>
      <p-tabpanels>
        <p-tabpanel value="0">
          <div class="desktop-table">
            <p-table [value]="purchases()" styleClass="p-datatable-sm">
              <ng-template #header>
                <tr>
                  <th>Reference</th>
                  <th>Date</th>
                  <th>Supplier</th>
                  <th>Items</th>
                  <th>Total Cost</th>
                  <th>Notes</th>
                  <th style="width: 90px">Action</th>
                </tr>
              </ng-template>
              <ng-template #body let-p>
                <tr>
                  <td><code>{{ p.reference_number }}</code></td>
                  <td>{{ p.received_at | date: 'short' }}</td>
                  <td><strong>{{ p.supplier?.name }}</strong></td>
                  <td>
                    @for (i of p.items || []; track i.id) {
                      <div class="muted">{{ i.variant?.product?.name }} ({{ i.variant?.flavor }}) × {{ i.quantity }} &#64; {{ i.unit_cost | currency: 'PHP':'symbol':'1.2-2' }}</div>
                    }
                  </td>
                  <td class="mono"><strong>{{ p.total_cost | currency: 'PHP':'symbol':'1.2-2' }}</strong></td>
                  <td>{{ p.notes || '—' }}</td>
                  <td>
                    <p-button
                      icon="pi pi-trash"
                      severity="danger"
                      [text]="true"
                      size="small"
                      [ariaLabel]="'Delete purchase ' + p.reference_number"
                      (onClick)="deletePurchase(p)"
                    />
                  </td>
                </tr>
              </ng-template>
              <ng-template #emptymessage>
                <tr><td colspan="7" class="empty-cell">No stock-in purchases recorded yet.</td></tr>
              </ng-template>
            </p-table>
          </div>

          <div class="mobile-cards">
            @for (p of purchases(); track p.id) {
              <div class="m-card">
                <div class="m-card-head">
                  <div>
                    <code>{{ p.reference_number }}</code>
                    <div><strong>{{ p.supplier?.name }}</strong></div>
                  </div>
                  <strong class="mono">{{ p.total_cost | currency: 'PHP':'symbol':'1.2-2' }}</strong>
                </div>
                <div class="muted">{{ p.received_at | date: 'short' }}</div>
                <div class="items-list">
                  @for (i of p.items || []; track i.id) {
                    <div class="muted">{{ i.variant?.product?.name }} ({{ i.variant?.flavor }}) × {{ i.quantity }} &#64; {{ i.unit_cost | currency: 'PHP':'symbol':'1.2-2' }}</div>
                  }
                </div>
                @if (p.notes) {
                  <div class="muted">Notes: {{ p.notes }}</div>
                }
                <div class="m-card-actions">
                  <p-button label="Delete Purchase" icon="pi pi-trash" severity="danger" [text]="true" size="small" (onClick)="deletePurchase(p)" />
                </div>
              </div>
            } @empty {
              <div class="empty-box">
                <i class="pi pi-truck" aria-hidden="true"></i>
                <strong>No purchases recorded yet</strong>
                <p>Use Receive Stock to log supplier deliveries and add sellable stock.</p>
              </div>
            }
          </div>
        </p-tabpanel>

        <p-tabpanel value="1">
          <div class="desktop-table">
            <p-table [value]="suppliers()" styleClass="p-datatable-sm">
              <ng-template #header>
                <tr>
                  <th>Supplier</th>
                  <th>Contact</th>
                  <th>Phone / Email</th>
                  <th>Purchases</th>
                  <th>Status</th>
                  <th style="width: 90px">Action</th>
                </tr>
              </ng-template>
              <ng-template #body let-s>
                <tr>
                  <td><strong>{{ s.name }}</strong></td>
                  <td>{{ s.contact_person || '—' }}</td>
                  <td>{{ s.phone || '—' }} <div class="muted">{{ s.email || '' }}</div></td>
                  <td class="mono">{{ s.purchases_count ?? 0 }}</td>
                  <td><p-tag [value]="s.is_active ? 'Active' : 'Inactive'" [severity]="s.is_active ? 'success' : 'warn'" /></td>
                  <td>
                    <p-button
                      icon="pi pi-trash"
                      severity="danger"
                      [text]="true"
                      size="small"
                      [ariaLabel]="'Delete supplier ' + s.name"
                      (onClick)="deleteSupplier(s)"
                    />
                  </td>
                </tr>
              </ng-template>
              <ng-template #emptymessage>
                <tr><td colspan="6" class="empty-cell">No suppliers added yet.</td></tr>
              </ng-template>
            </p-table>
          </div>

          <div class="mobile-cards">
            @for (s of suppliers(); track s.id) {
              <div class="m-card">
                <div class="m-card-head">
                  <div>
                    <strong>{{ s.name }}</strong>
                    @if (s.contact_person) { <div class="muted">{{ s.contact_person }}</div> }
                  </div>
                  <p-tag [value]="s.is_active ? 'Active' : 'Inactive'" [severity]="s.is_active ? 'success' : 'warn'" />
                </div>
                <div class="m-card-meta">
                  <span class="muted">{{ s.phone || 'No phone' }} @if (s.email) { · {{ s.email }} }</span>
                  <strong class="mono">{{ s.purchases_count ?? 0 }} PO(s)</strong>
                </div>
                <div class="m-card-actions">
                  <p-button label="Delete Supplier" icon="pi pi-trash" severity="danger" [text]="true" size="small" (onClick)="deleteSupplier(s)" />
                </div>
              </div>
            } @empty {
              <div class="empty-box">
                <i class="pi pi-building" aria-hidden="true"></i>
                <strong>No suppliers yet</strong>
                <p>Add your vape distributors to track restock costs and delivery history.</p>
              </div>
            }
          </div>
        </p-tabpanel>
      </p-tabpanels>
    </p-tabs>

    <p-dialog [(visible)]="supplierDialog" header="New Supplier" [modal]="true" [style]="{ width: '440px', maxWidth: '94vw' }">
      <div class="form-stack">
        <div class="field"><label>Name *</label><input pInputText [(ngModel)]="supForm.name" fluid /></div>
        <div class="field"><label>Contact Person</label><input pInputText [(ngModel)]="supForm.contact_person" fluid /></div>
        <div class="field"><label>Phone</label><input pInputText [(ngModel)]="supForm.phone" fluid /></div>
        <div class="field"><label>Email</label><input pInputText [(ngModel)]="supForm.email" fluid /></div>
        <div class="field"><label>Address</label><input pInputText [(ngModel)]="supForm.address" fluid /></div>
      </div>
      <ng-template #footer>
        <p-button label="Cancel" severity="secondary" [text]="true" (onClick)="supplierDialog = false" />
        <p-button label="Save Supplier" icon="pi pi-check" (onClick)="saveSupplier()" />
      </ng-template>
    </p-dialog>

    <p-dialog [(visible)]="purchaseDialog" header="Receive Stock Purchase" [modal]="true" [style]="{ width: '680px', maxWidth: '95vw' }">
      <div class="form-stack">
        <div class="field">
          <label>Supplier *</label>
          <p-select [options]="suppliers()" [(ngModel)]="purForm.supplier_id" optionLabel="name" optionValue="id" placeholder="Select supplier" fluid />
        </div>
        <div class="field">
          <label>Notes</label>
          <input pInputText [(ngModel)]="purForm.notes" placeholder="Invoice / delivery receipt notes" fluid />
        </div>

        <div class="lines-box">
          <div class="lines-header">
            <strong>Items Received *</strong>
            <p-button label="Add Line" icon="pi pi-plus" size="small" [outlined]="true" (onClick)="addLine()" />
          </div>
          @for (line of purForm.items; track $index) {
            <div class="line-card">
              <div class="line-top">
                <span class="line-num">Item {{ $index + 1 }}</span>
                @if (purForm.items.length > 1) {
                  <p-button
                    icon="pi pi-times"
                    label="Remove"
                    severity="danger"
                    [text]="true"
                    size="small"
                    (onClick)="purForm.items.splice($index, 1)"
                  />
                }
              </div>
              <div class="line-fields">
                <div class="sub-field line-var">
                  <label>Product / Flavor</label>
                  <p-select
                    [options]="variantOptions()"
                    [(ngModel)]="line.variant_id"
                    optionLabel="label"
                    optionValue="value"
                    placeholder="Select variant"
                    [filter]="true"
                    appendTo="body"
                    fluid
                  />
                </div>
                <div class="sub-field">
                  <label>Qty</label>
                  <p-inputnumber [(ngModel)]="line.quantity" [min]="1" placeholder="10" fluid />
                </div>
                <div class="sub-field">
                  <label>Unit Cost</label>
                  <p-inputnumber [(ngModel)]="line.unit_cost" mode="currency" currency="PHP" placeholder="₱180" fluid />
                </div>
              </div>
            </div>
          }
        </div>

        <div class="check-row">
          <p-checkbox [(ngModel)]="purForm.notify_opted_in_customers" [binary]="true" inputId="notifyOptIn" />
          <label for="notifyOptIn">Send factual "New Stock" SMS to opted-in customers (RA 11900 / DPA)</label>
        </div>
        @if (purForm.notify_opted_in_customers) {
          <div class="field">
            <label>Custom SMS Message (optional)</label>
            <input pInputText [(ngModel)]="purForm.sms_message" placeholder="Leave blank to auto-generate factual restock notice" fluid />
          </div>
        }
      </div>
      <ng-template #footer>
        <p-button label="Cancel" severity="secondary" [text]="true" (onClick)="purchaseDialog = false" />
        <p-button label="Receive & Add Stock" icon="pi pi-check" (onClick)="savePurchase()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .page-header { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 1rem; margin-bottom: 1.25rem; h1 { margin: 0; font-size: 1.5rem; font-weight: 700; } p { margin: 0.2rem 0 0; color: var(--text-secondary); font-size: 0.88rem; } }
    .actions { display: flex; gap: 0.5rem; flex-wrap: wrap; }
    .muted { font-size: 0.82rem; color: var(--text-secondary); }
    .items-list { display: flex; flex-direction: column; gap: 0.2rem; padding-top: 0.35rem; border-top: 1px solid var(--surface-border); }
    .form-stack { display: flex; flex-direction: column; gap: 0.9rem; }
    .field { display: flex; flex-direction: column; gap: 0.35rem; label { font-size: 0.85rem; font-weight: 600; } }
    .check-row { display: flex; align-items: center; gap: 0.5rem; font-size: 0.88rem; }
    .lines-box { border: 1px solid #e2e8f0; border-radius: 10px; padding: 0.75rem; display: flex; flex-direction: column; gap: 0.65rem; min-width: 0; }
    .lines-header { display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; }
    .line-card {
      background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 0.65rem;
      display: flex; flex-direction: column; gap: 0.55rem; min-width: 0;
    }
    .line-top { display: flex; justify-content: space-between; align-items: center; }
    .line-num { font-size: 0.75rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: var(--text-secondary); }
    .line-fields {
      display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 0.75fr) minmax(0, 1fr); gap: 0.55rem; align-items: end;
    }
    .sub-field { display: flex; flex-direction: column; gap: 0.25rem; min-width: 0; label { font-size: 0.74rem; font-weight: 600; color: var(--text-secondary); } }
    @media (max-width: 640px) {
      .line-fields { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
      .line-var { grid-column: 1 / -1; }
    }
  `,
})
export class PurchasingComponent implements OnInit {
  private readonly api = inject(AdminApiService);
  private readonly toast = inject(MessageService);
  private readonly confirm = inject(ConfirmationService);

  readonly suppliers = signal<Supplier[]>([]);
  readonly purchases = signal<Purchase[]>([]);
  readonly variantOptions = signal<Array<{ label: string; value: number }>>([]);

  supplierDialog = false;
  supForm = { name: '', contact_person: '', phone: '', email: '', address: '' };

  purchaseDialog = false;
  purForm = {
    supplier_id: 0,
    notes: '',
    notify_opted_in_customers: false,
    sms_message: '',
    items: [{ variant_id: 0, quantity: 10, unit_cost: 180 }],
  };

  ngOnInit(): void {
    this.loadAll();
  }

  loadAll(): void {
    this.api.getSuppliers().subscribe((r) => this.suppliers.set(r.data));
    this.api.getPurchases().subscribe((r) => this.purchases.set(r.data));
    this.api.getInventory().subscribe((r) => {
      this.variantOptions.set(
        r.data.map((inv: InventoryRecord) => ({
          label: `${inv.variant?.product?.name} — ${inv.variant?.flavor} (Stock: ${inv.on_hand})`,
          value: inv.variant_id,
        })),
      );
    });
  }

  openSupplierDialog(): void {
    this.supForm = { name: '', contact_person: '', phone: '', email: '', address: '' };
    this.supplierDialog = true;
  }

  saveSupplier(): void {
    this.api.createSupplier(this.supForm).subscribe({
      next: () => {
        this.supplierDialog = false;
        this.toast.add({ severity: 'success', summary: 'Created', detail: 'Supplier saved.' });
        this.loadAll();
      },
      error: (err) => this.toast.add({ severity: 'error', summary: 'Error', detail: err.error?.message || 'Failed.' }),
    });
  }

  openPurchaseDialog(): void {
    this.purForm = {
      supplier_id: this.suppliers()[0]?.id ?? 0,
      notes: '',
      notify_opted_in_customers: false,
      sms_message: '',
      items: [{ variant_id: this.variantOptions()[0]?.value ?? 0, quantity: 10, unit_cost: 180 }],
    };
    this.purchaseDialog = true;
  }

  addLine(): void {
    this.purForm.items.push({ variant_id: this.variantOptions()[0]?.value ?? 0, quantity: 10, unit_cost: 180 });
  }

  savePurchase(): void {
    this.api.receivePurchase(this.purForm).subscribe({
      next: (res) => {
        this.purchaseDialog = false;
        const smsNote = res.sms_queued ? ` Queued ${res.sms_queued} SMS.` : '';
        this.toast.add({ severity: 'success', summary: 'Stock Received', detail: `Purchase ${res.data.reference_number} recorded.${smsNote}` });
        this.loadAll();
      },
      error: (err) => this.toast.add({ severity: 'error', summary: 'Error', detail: err.error?.message || 'Check items and supplier.' }),
    });
  }

  deletePurchase(p: Purchase): void {
    this.confirm.confirm({
      header: 'Delete Stock Purchase',
      message: `Delete purchase "${p.reference_number}" and reverse its received stock quantities?`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Delete',
      rejectLabel: 'Cancel',
      acceptButtonStyleClass: 'p-button-danger',
      rejectButtonStyleClass: 'p-button-text p-button-secondary',
      accept: () => {
        this.api.deletePurchase(p.id).subscribe({
          next: (res) => {
            this.toast.add({ severity: 'info', summary: 'Purchase Deleted', detail: res.message });
            this.loadAll();
          },
          error: (err) => this.toast.add({ severity: 'error', summary: 'Error', detail: err.error?.message || 'Could not delete purchase.' }),
        });
      },
    });
  }

  deleteSupplier(s: Supplier): void {
    this.confirm.confirm({
      header: 'Delete Supplier',
      message: `Are you sure you want to delete supplier "${s.name}"?`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Delete',
      rejectLabel: 'Cancel',
      acceptButtonStyleClass: 'p-button-danger',
      rejectButtonStyleClass: 'p-button-text p-button-secondary',
      accept: () => {
        this.api.deleteSupplier(s.id).subscribe({
          next: (res) => {
            this.toast.add({ severity: 'info', summary: 'Supplier Updated', detail: res.message });
            this.loadAll();
          },
          error: (err) => this.toast.add({ severity: 'error', summary: 'Error', detail: err.error?.message || 'Could not delete supplier.' }),
        });
      },
    });
  }
}
