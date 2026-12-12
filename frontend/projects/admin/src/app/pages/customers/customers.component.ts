import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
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
      <input pInputText [(ngModel)]="search" (keyup.enter)="load()" placeholder="Search name or phone..." style="width: 280px" />
      <p-button label="Search" icon="pi pi-search" (onClick)="load()" />
    </div>

    <p-table [value]="customers()" styleClass="p-datatable-sm">
      <ng-template #header>
        <tr>
          <th>Customer</th>
          <th>Phone</th>
          <th>Orders</th>
          <th>Total Spent</th>
          <th>SMS Opt-In</th>
          <th>Status</th>
          <th>Actions</th>
        </tr>
      </ng-template>
      <ng-template #body let-c>
        <tr>
          <td><strong>{{ c.name }}</strong></td>
          <td><code>{{ c.phone }}</code></td>
          <td>{{ c.orders_count ?? 0 }}</td>
          <td>{{ +(c.total_spent || 0) | currency: 'PHP':'symbol':'1.2-2' }}</td>
          <td><p-tag [value]="c.sms_opt_in ? 'Opted In' : 'No'" [severity]="c.sms_opt_in ? 'success' : 'secondary'" /></td>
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
            </div>
          </td>
        </tr>
      </ng-template>
    </p-table>

    <p-dialog [(visible)]="blockDialog" header="Block Phone Number" [modal]="true" [style]="{ width: '420px' }">
      <div class="field">
        <label>Reason for blocking {{ targetCustomer?.phone }} *</label>
        <input pInputText [(ngModel)]="blockReason" placeholder="e.g., Repeated no-show / fake orders" fluid />
      </div>
      <ng-template #footer>
        <p-button label="Cancel" severity="secondary" [text]="true" (onClick)="blockDialog = false" />
        <p-button label="Block Customer" severity="danger" icon="pi pi-ban" (onClick)="confirmBlock()" />
      </ng-template>
    </p-dialog>

    <p-dialog [(visible)]="historyDialog" [header]="'Orders — ' + (selectedCustomer()?.name ?? '')" [modal]="true" [style]="{ width: '640px' }">
      @if (selectedCustomer(); as c) {
        <p-table [value]="c.orders || []" styleClass="p-datatable-sm">
          <ng-template #header>
            <tr><th>Order #</th><th>Channel</th><th>Status</th><th>Total</th><th>Date</th></tr>
          </ng-template>
          <ng-template #body let-o>
            <tr>
              <td><code>{{ o.order_number }}</code></td>
              <td>{{ o.channel }}</td>
              <td><p-tag [value]="o.status" /></td>
              <td>{{ o.total | currency: 'PHP':'symbol':'1.2-2' }}</td>
              <td>{{ o.created_at | date: 'short' }}</td>
            </tr>
          </ng-template>
        </p-table>
      }
    </p-dialog>
  `,
  styles: `
    .page-header { margin-bottom: 1.25rem; h1 { margin: 0; font-size: 1.5rem; font-weight: 700; } p { margin: 0.2rem 0 0; color: var(--text-secondary); font-size: 0.88rem; } }
    .toolbar, .btn-row { display: flex; gap: 0.5rem; align-items: center; }
    .toolbar { margin-bottom: 1rem; }
    .muted { font-size: 0.78rem; color: var(--text-secondary); }
    .field { display: flex; flex-direction: column; gap: 0.35rem; label { font-size: 0.85rem; font-weight: 600; } }
  `,
})
export class CustomersComponent implements OnInit {
  private readonly api = inject(AdminApiService);
  private readonly toast = inject(MessageService);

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
}
