import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { AdminApiService, Customer } from 'shared';

@Component({
  selector: 'app-customers',
  imports: [CurrencyPipe, DatePipe, FormsModule, TableModule, ButtonModule, DialogModule, InputTextModule, TagModule],
  template: `
    <div class="page-header">
      <div>
        <h1>Customers &amp; Blocklist</h1>
        <p>Automatically grouped by phone number from guest checkouts and POS sales</p>
      </div>
    </div>

    <div class="toolbar">
      <input pInputText [(ngModel)]="search" (keyup.enter)="load()" placeholder="Search name or phone..." class="search-input" aria-label="Search customers" />
      <p-button label="Search" icon="pi pi-search" (onClick)="load()" />
    </div>

    <div class="desktop-table">
      <p-table [value]="customers()" styleClass="p-datatable-sm">
        <ng-template #header>
          <tr>
            <th>Customer</th>
            <th>Phone</th>
            <th>Orders</th>
            <th>Total Spent</th>
            <th>Status</th>
            <th>Actions</th>
          </tr>
        </ng-template>
        <ng-template #body let-c>
          <tr>
            <td><strong>{{ c.name }}</strong></td>
            <td><code>{{ c.phone }}</code></td>
            <td class="mono">{{ c.orders_count ?? 0 }}</td>
            <td class="mono">{{ +(c.total_spent || 0) | currency: 'PHP':'symbol':'1.2-2' }}</td>
            <td>
              @if (c.is_blocked) {
                <p-tag value="BLOCKED" severity="danger" />
                <div class="muted">{{ c.block_reason }}</div>
              } @else {
                <p-tag value="Active" severity="success" />
              }
            </td>
            <td>
              <div class="btn-row">
                <p-button label="History" icon="pi pi-history" size="small" [outlined]="true" (onClick)="viewCustomer(c.id)" />
                @if (!c.is_blocked) {
                  <p-button label="Block" icon="pi pi-ban" size="small" severity="danger" [text]="true" (onClick)="openBlock(c)" />
                } @else {
                  <p-button label="Unblock" icon="pi pi-check" size="small" severity="success" [text]="true" (onClick)="unblock(c)" />
                }
                <p-button
                  icon="pi pi-trash"
                  severity="danger"
                  [text]="true"
                  size="small"
                  [ariaLabel]="'Delete customer ' + c.name"
                  (onClick)="deleteCustomer(c)"
                />
              </div>
            </td>
          </tr>
        </ng-template>
        <ng-template #emptymessage>
          <tr><td colspan="6" class="empty-cell">No customers found yet.</td></tr>
        </ng-template>
      </p-table>
    </div>

    <div class="mobile-cards">
      @for (c of customers(); track c.id) {
        <div class="m-card">
          <div class="m-card-head">
            <div>
              <strong>{{ c.name }}</strong>
              <div class="phone-row"><code>{{ c.phone }}</code></div>
            </div>
            @if (c.is_blocked) {
              <p-tag value="BLOCKED" severity="danger" />
            } @else {
              <p-tag value="Active" severity="success" />
            }
          </div>

          @if (c.is_blocked && c.block_reason) {
            <div class="block-note">{{ c.block_reason }}</div>
          }

          <div class="cust-stats">
            <div class="stat-box">
              <span class="muted">Orders</span>
              <strong class="mono">{{ c.orders_count ?? 0 }}</strong>
            </div>
            <div class="stat-box">
              <span class="muted">Total Spent</span>
              <strong class="mono">{{ +(c.total_spent || 0) | currency: 'PHP':'symbol':'1.2-2' }}</strong>
            </div>
          </div>

          <div class="m-card-actions">
            <p-button label="Order History" icon="pi pi-history" size="small" [outlined]="true" (onClick)="viewCustomer(c.id)" />
            @if (!c.is_blocked) {
              <p-button label="Block" icon="pi pi-ban" size="small" severity="danger" [text]="true" (onClick)="openBlock(c)" />
            } @else {
              <p-button label="Unblock" icon="pi pi-check" size="small" severity="success" [text]="true" (onClick)="unblock(c)" />
            }
            <p-button label="Delete" icon="pi pi-trash" size="small" severity="danger" [text]="true" (onClick)="deleteCustomer(c)" />
          </div>
        </div>
      } @empty {
        <div class="empty-box">
          <i class="pi pi-users" aria-hidden="true"></i>
          <strong>No customers yet</strong>
          <p>Customers will be automatically grouped by phone number from guest checkouts and POS sales.</p>
        </div>
      }
    </div>

    <p-dialog [(visible)]="blockDialog" header="Block Phone Number" [modal]="true" [style]="{ width: '420px', maxWidth: '94vw' }">
      <div class="field">
        <label>Reason for blocking {{ targetCustomer?.phone }} *</label>
        <input pInputText [(ngModel)]="blockReason" placeholder="e.g., Repeated no-show / fake orders" fluid />
      </div>
      <ng-template #footer>
        <p-button label="Cancel" severity="secondary" [text]="true" (onClick)="blockDialog = false" />
        <p-button label="Block Customer" severity="danger" icon="pi pi-ban" (onClick)="confirmBlock()" />
      </ng-template>
    </p-dialog>

    <p-dialog [(visible)]="historyDialog" [header]="'Orders — ' + (selectedCustomer()?.name ?? '')" [modal]="true" [style]="{ width: '640px', maxWidth: '95vw' }">
      @if (selectedCustomer(); as c) {
        <div class="desktop-table">
          <p-table [value]="c.orders || []" styleClass="p-datatable-sm">
            <ng-template #header>
              <tr><th>Order #</th><th>Channel</th><th>Status</th><th>Total</th><th>Date</th></tr>
            </ng-template>
            <ng-template #body let-o>
              <tr>
                <td><code>{{ o.order_number }}</code></td>
                <td>{{ o.channel }}</td>
                <td><p-tag [value]="o.status" /></td>
                <td class="mono">{{ o.total | currency: 'PHP':'symbol':'1.2-2' }}</td>
                <td>{{ o.created_at | date: 'short' }}</td>
              </tr>
            </ng-template>
          </p-table>
        </div>

        <div class="mobile-cards">
          @for (o of c.orders || []; track o.id) {
            <div class="m-card">
              <div class="m-card-head">
                <code>{{ o.order_number }}</code>
                <strong class="mono">{{ o.total | currency: 'PHP':'symbol':'1.2-2' }}</strong>
              </div>
              <div class="m-card-meta">
                <div class="btn-row">
                  <p-tag [value]="o.channel.toUpperCase()" severity="secondary" />
                  <p-tag [value]="o.status" />
                </div>
                <span class="muted">{{ o.created_at | date: 'short' }}</span>
              </div>
            </div>
          } @empty {
            <div class="muted">No orders recorded for this customer yet.</div>
          }
        </div>
      }
    </p-dialog>
  `,
  styles: `
    .page-header { margin-bottom: 1.25rem; h1 { margin: 0; font-size: 1.5rem; font-weight: 700; } p { margin: 0.2rem 0 0; color: var(--text-secondary); font-size: 0.88rem; } }
    .toolbar, .btn-row { display: flex; gap: 0.5rem; align-items: center; flex-wrap: wrap; }
    .toolbar { margin-bottom: 1rem; }
    .search-input { width: 280px; max-width: 100%; flex: 1 1 200px; }
    .muted { font-size: 0.78rem; color: var(--text-secondary); }
    .phone-row { margin-top: 0.2rem; }
    .block-note { font-size: 0.8rem; color: #b91c1c; background: #fef2f2; border: 1px solid #fecaca; border-radius: 7px; padding: 0.45rem 0.65rem; }
    .cust-stats { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.5rem; padding: 0.55rem 0; border-top: 1px solid var(--surface-border); border-bottom: 1px solid var(--surface-border); }
    .stat-box { display: flex; flex-direction: column; align-items: flex-start; gap: 0.2rem; strong { font-size: 0.92rem; } }
    .field { display: flex; flex-direction: column; gap: 0.35rem; label { font-size: 0.85rem; font-weight: 600; } }
  `,
})
export class CustomersComponent implements OnInit {
  private readonly api = inject(AdminApiService);
  private readonly toast = inject(MessageService);
  private readonly confirm = inject(ConfirmationService);

  readonly customers = signal<Customer[]>([]);
  readonly selectedCustomer = signal<Customer | null>(null);

  search = '';
  blockDialog = false;
  historyDialog = false;
  targetCustomer: Customer | null = null;
  blockReason = '';

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.api.getCustomers(this.search).subscribe((res) => this.customers.set(res.data));
  }

  viewCustomer(id: number): void {
    this.api.getCustomer(id).subscribe((res) => {
      this.selectedCustomer.set(res.data);
      this.historyDialog = true;
    });
  }

  openBlock(c: Customer): void {
    this.targetCustomer = c;
    this.blockReason = '';
    this.blockDialog = true;
  }

  confirmBlock(): void {
    if (!this.targetCustomer) return;
    this.api.blockCustomer(this.targetCustomer.id, this.blockReason).subscribe({
      next: () => {
        this.blockDialog = false;
        this.toast.add({ severity: 'warn', summary: 'Blocked', detail: `${this.targetCustomer?.phone} blocked from checkout.` });
        this.load();
      },
      error: (err) => this.toast.add({ severity: 'error', summary: 'Error', detail: err.error?.message || 'Failed.' }),
    });
  }

  unblock(c: Customer): void {
    this.api.unblockCustomer(c.id).subscribe(() => {
      this.toast.add({ severity: 'success', summary: 'Unblocked', detail: `${c.phone} unblocked.` });
      this.load();
    });
  }

  deleteCustomer(c: Customer): void {
    const orderNote =
      (c.orders_count ?? 0) > 0
        ? ` Their ${c.orders_count} historical order record(s) will remain intact in Orders & Reports.`
        : '';

    this.confirm.confirm({
      header: 'Delete Customer',
      message: `Permanently delete "${c.name}" (${c.phone}) from Customers & Blocklist?${orderNote}`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Delete',
      rejectLabel: 'Cancel',
      acceptButtonStyleClass: 'p-button-danger',
      rejectButtonStyleClass: 'p-button-text p-button-secondary',
      accept: () => {
        this.api.deleteCustomer(c.id).subscribe({
          next: (res) => {
            if (this.selectedCustomer()?.id === c.id) {
              this.historyDialog = false;
              this.selectedCustomer.set(null);
            }
            this.toast.add({ severity: 'info', summary: 'Customer Deleted', detail: res.message });
            this.load();
          },
          error: (err) =>
            this.toast.add({ severity: 'error', summary: 'Error', detail: err.error?.message || 'Could not delete customer.' }),
        });
      },
    });
  }
}
