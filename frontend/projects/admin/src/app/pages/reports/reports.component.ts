import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { TabsModule } from 'primeng/tabs';
import { TagModule } from 'primeng/tag';
import { AdminApiService, Customer, SmsLog } from 'shared';

@Component({
  selector: 'app-reports',
  imports: [
    CurrencyPipe,
    DatePipe,
    FormsModule,
    TabsModule,
    CardModule,
    SelectModule,
    InputTextModule,
    ButtonModule,
    TableModule,
    TagModule,
  ],
  template: `
    <div class="page-header">
      <div>
        <h1>Reports, Analytics &amp; SMS Logs</h1>
        <p>Sales & gross profit calculated directly from immutable order-item cost snapshots</p>
      </div>
    </div>

    <p-tabs value="0">
      <p-tablist>
        <p-tab value="0">Sales & Gross Profit</p-tab>
        <p-tab value="1">Best Sellers</p-tab>
        <p-tab value="2">SMS Notifications ({{ smsLogs().length }})</p-tab>
      </p-tablist>
      <p-tabpanels>
        <p-tabpanel value="0">
          <div class="toolbar ops-panel">
            <p-select [options]="periodOptions" [(ngModel)]="period" optionLabel="label" optionValue="value" (onChange)="loadReport()" styleClass="period-select" />
            <div class="date-pair">
              <label class="date-field">
                <span>From</span>
                <input type="date" [(ngModel)]="fromDate" class="date-input" aria-label="From date" />
              </label>
              <label class="date-field">
                <span>To</span>
                <input type="date" [(ngModel)]="toDate" class="date-input" aria-label="To date" />
              </label>
            </div>
            <p-button label="Run Report" icon="pi pi-chart-line" (onClick)="loadReport()" styleClass="run-btn" />
          </div>

          @if (report(); as r) {
            <div class="kpi-grid">
              <p-card header="Net Sales">
                <div class="kpi mono">{{ r.totals.net_sales | currency: 'PHP':'symbol':'1.2-2' }}</div>
                <div class="muted">{{ r.totals.orders_count }} orders</div>
              </p-card>
              <p-card header="Cost of Goods (COGS)">
                <div class="kpi mono">{{ r.totals.cogs | currency: 'PHP':'symbol':'1.2-2' }}</div>
                <div class="muted">From order item snapshots</div>
              </p-card>
              <p-card header="Gross Profit">
                <div class="kpi profit mono">{{ r.totals.gross_profit | currency: 'PHP':'symbol':'1.2-2' }}</div>
                <div class="muted">Margin: {{ r.totals.gross_margin_percent }}%</div>
              </p-card>
              <p-card header="Operating Expenses">
                <div class="kpi expense mono">{{ (r.totals.total_expenses ?? 0) | currency: 'PHP':'symbol':'1.2-2' }}</div>
                <div class="muted">Delivery, shipping, rent &amp; other</div>
              </p-card>
              <p-card header="Net Profit">
                <div class="kpi mono" [class.profit]="(r.totals.net_profit ?? r.totals.gross_profit) >= 0" [class.expense]="(r.totals.net_profit ?? 0) < 0">
                  {{ (r.totals.net_profit ?? r.totals.gross_profit) | currency: 'PHP':'symbol':'1.2-2' }}
                </div>
                <div class="muted">Net margin: {{ r.totals.net_margin_percent ?? r.totals.gross_margin_percent }}%</div>
              </p-card>
              <p-card header="By Channel">
                <div class="ch-row"><span>Online:</span><strong class="mono">{{ r.by_channel.online.net_sales | currency: 'PHP':'symbol':'1.2-2' }}</strong></div>
                <div class="ch-row"><span>POS:</span><strong class="mono">{{ r.by_channel.pos.net_sales | currency: 'PHP':'symbol':'1.2-2' }}</strong></div>
              </p-card>
            </div>

            <div class="desktop-table" style="margin-top: 1.25rem">
              <p-table [value]="r.series || []" styleClass="p-datatable-sm">
                <ng-template #header>
                  <tr><th>Period</th><th>Orders</th><th>Net Sales</th><th>COGS</th><th>Gross Profit</th><th>Expenses</th><th>Net Profit</th></tr>
                </ng-template>
                <ng-template #body let-row>
                  <tr>
                    <td><strong>{{ row.period }}</strong></td>
                    <td class="mono">{{ row.orders_count }}</td>
                    <td class="mono">{{ row.net_sales | currency: 'PHP':'symbol':'1.2-2' }}</td>
                    <td class="mono">{{ row.cogs | currency: 'PHP':'symbol':'1.2-2' }}</td>
                    <td class="profit mono"><strong>{{ row.gross_profit | currency: 'PHP':'symbol':'1.2-2' }}</strong></td>
                    <td class="expense mono">{{ (row.expenses ?? 0) | currency: 'PHP':'symbol':'1.2-2' }}</td>
                    <td class="mono" [class.profit]="(row.net_profit ?? row.gross_profit) >= 0" [class.expense]="(row.net_profit ?? 0) < 0">
                      <strong>{{ (row.net_profit ?? row.gross_profit) | currency: 'PHP':'symbol':'1.2-2' }}</strong>
                    </td>
                  </tr>
                </ng-template>
              </p-table>
            </div>

            <div class="mobile-cards" style="margin-top: 1rem">
              @for (row of r.series || []; track row.period) {
                <div class="m-card">
                  <div class="m-card-head">
                    <strong>{{ row.period }}</strong>
                    <span class="muted">{{ row.orders_count }} order(s)</span>
                  </div>
                  <div class="rep-grid">
                    <div><span class="muted">Sales</span><strong class="mono">{{ row.net_sales | currency: 'PHP':'symbol':'1.2-2' }}</strong></div>
                    <div><span class="muted">COGS</span><strong class="mono">{{ row.cogs | currency: 'PHP':'symbol':'1.2-2' }}</strong></div>
                    <div><span class="muted">Gross</span><strong class="profit mono">{{ row.gross_profit | currency: 'PHP':'symbol':'1.2-2' }}</strong></div>
                    <div><span class="muted">Expenses</span><strong class="expense mono">{{ (row.expenses ?? 0) | currency: 'PHP':'symbol':'1.2-2' }}</strong></div>
                    <div>
                      <span class="muted">Net Profit</span>
                      <strong class="mono" [class.profit]="(row.net_profit ?? row.gross_profit) >= 0" [class.expense]="(row.net_profit ?? 0) < 0">
                        {{ (row.net_profit ?? row.gross_profit) | currency: 'PHP':'symbol':'1.2-2' }}
                      </strong>
                    </div>
                  </div>
                </div>
              }
            </div>
          }
        </p-tabpanel>

        <p-tabpanel value="1">
          <div class="desktop-table">
            <p-table [value]="bestSellers()" styleClass="p-datatable-sm">
              <ng-template #header>
                <tr><th>Product</th><th>Flavor</th><th>SKU</th><th>Units Sold</th><th>Revenue</th><th>Gross Profit</th></tr>
              </ng-template>
              <ng-template #body let-b>
                <tr>
                  <td><strong>{{ b.product_name }}</strong></td>
                  <td>{{ b.flavor }}</td>
                  <td><code>{{ b.sku }}</code></td>
                  <td class="mono"><strong>{{ b.units_sold }}</strong></td>
                  <td class="mono">{{ b.revenue | currency: 'PHP':'symbol':'1.2-2' }}</td>
                  <td class="profit mono"><strong>{{ b.gross_profit | currency: 'PHP':'symbol':'1.2-2' }}</strong></td>
                </tr>
              </ng-template>
              <ng-template #emptymessage>
                <tr><td colspan="6" class="empty-cell">No sales recorded in the last 30 days.</td></tr>
              </ng-template>
            </p-table>
          </div>

          <div class="mobile-cards">
            @for (b of bestSellers(); track b.sku) {
              <div class="m-card">
                <div class="m-card-head">
                  <div>
                    <strong>{{ b.product_name }}</strong>
                    <div class="muted">{{ b.flavor }} · <code>{{ b.sku }}</code></div>
                  </div>
                  <strong class="mono">{{ b.units_sold }} sold</strong>
                </div>
                <div class="m-card-meta">
                  <span class="muted">Rev: <strong class="mono">{{ b.revenue | currency: 'PHP':'symbol':'1.2-2' }}</strong></span>
                  <span class="profit mono"><strong>Profit: {{ b.gross_profit | currency: 'PHP':'symbol':'1.2-2' }}</strong></span>
                </div>
              </div>
            } @empty {
              <div class="empty-box">
                <i class="pi pi-chart-bar" aria-hidden="true"></i>
                <strong>No best sellers yet</strong>
                <p>Completed online and POS orders will rank top flavors here.</p>
              </div>
            }
          </div>
        </p-tabpanel>

        <p-tabpanel value="2">
          <div class="sms-composer ops-panel">
            <div class="sms-mode-row" role="tablist" aria-label="SMS recipient mode">
              <button
                type="button"
                class="mode-pill"
                [class.active]="smsMode === 'direct'"
                (click)="smsMode = 'direct'"
              >
                <i class="pi pi-user" aria-hidden="true"></i>
                Direct to Customer
              </button>
              <button
                type="button"
                class="mode-pill"
                [class.active]="smsMode === 'broadcast'"
                (click)="smsMode = 'broadcast'"
              >
                <i class="pi pi-users" aria-hidden="true"></i>
                Broadcast to All Active Customers
              </button>
            </div>

            @if (smsMode === 'direct') {
              <div class="direct-grid">
                <div class="composer-field">
                  <label>Pick Customer (optional)</label>
                  <p-select
                    [options]="customerOptions()"
                    [(ngModel)]="selectedCustomerId"
                    optionLabel="label"
                    optionValue="value"
                    placeholder="Select a customer..."
                    [filter]="true"
                    [showClear]="true"
                    (onChange)="onCustomerSelected($event.value)"
                    fluid
                  />
                </div>
                <div class="composer-field">
                  <label for="directPhone">Mobile Number *</label>
                  <input
                    pInputText
                    id="directPhone"
                    type="tel"
                    inputmode="tel"
                    [(ngModel)]="directPhone"
                    placeholder="0917XXXXXXX"
                    fluid
                  />
                </div>
              </div>
              <div class="broadcast-box">
                <textarea
                  [(ngModel)]="directMsg"
                  rows="1"
                  maxlength="320"
                  placeholder="Type direct SMS message to this customer..."
                  class="sms-textarea"
                  (input)="autoResize($event)"
                  (keydown)="onSmsKeydown($event, 'direct')"
                ></textarea>
                <p-button
                  label="Send Direct SMS"
                  icon="pi pi-send"
                  [loading]="sendingSms()"
                  [disabled]="!directPhone.trim() || !directMsg.trim() || sendingSms()"
                  (onClick)="sendDirect()"
                />
              </div>
              <div class="char-meta">{{ directMsg.length }} / 320 characters · Enter to send, Shift+Enter for new line</div>
            } @else {
              <div class="broadcast-box">
                <textarea
                  [(ngModel)]="broadcastMsg"
                  rows="1"
                  maxlength="320"
                  placeholder="Factual restock notice for active customers (RA 11900 compliant)..."
                  class="sms-textarea"
                  (input)="autoResize($event)"
                  (keydown)="onSmsKeydown($event, 'broadcast')"
                ></textarea>
                <p-button
                  label="Send to All Customers"
                  icon="pi pi-send"
                  [loading]="sendingSms()"
                  [disabled]="!broadcastMsg.trim() || sendingSms()"
                  (onClick)="sendBroadcast()"
                />
              </div>
              <div class="char-meta">{{ broadcastMsg.length }} / 320 characters · Sends to all unblocked customers with a phone number.</div>
            }
          </div>

          <div class="desktop-table">
            <p-table [value]="smsLogs()" styleClass="p-datatable-sm">
              <ng-template #header>
                <tr><th>Date</th><th>Phone</th><th>Trigger</th><th>Message</th><th>Status</th><th style="width: 72px">Action</th></tr>
              </ng-template>
              <ng-template #body let-s>
                <tr>
                  <td>{{ s.created_at | date: 'short' }}</td>
                  <td><code>{{ s.recipient_phone }}</code></td>
                  <td><p-tag [value]="s.trigger_type" severity="info" /></td>
                  <td>{{ s.message }}</td>
                  <td><p-tag [value]="s.status" [severity]="s.status === 'failed' ? 'danger' : 'success'" /></td>
                  <td>
                    <p-button
                      icon="pi pi-trash"
                      severity="danger"
                      [text]="true"
                      size="small"
                      [ariaLabel]="'Delete SMS log ' + s.id"
                      (onClick)="deleteSmsLog(s)"
                    />
                  </td>
                </tr>
              </ng-template>
              <ng-template #emptymessage>
                <tr><td colspan="6" class="empty-cell">No SMS notifications sent yet.</td></tr>
              </ng-template>
            </p-table>
          </div>

          <div class="mobile-cards">
            @for (s of smsLogs(); track s.id) {
              <div class="m-card">
                <div class="m-card-head">
                  <code>{{ s.recipient_phone }}</code>
                  <p-tag [value]="s.status" [severity]="s.status === 'failed' ? 'danger' : 'success'" />
                </div>
                <div class="sms-body">{{ s.message }}</div>
                <div class="m-card-meta">
                  <p-tag [value]="s.trigger_type" severity="info" />
                  <span class="muted">{{ s.created_at | date: 'short' }}</span>
                </div>
                <div class="m-card-actions">
                  <p-button label="Delete Log" icon="pi pi-trash" size="small" severity="danger" [text]="true" (onClick)="deleteSmsLog(s)" />
                </div>
              </div>
            } @empty {
              <div class="empty-box">
                <i class="pi pi-send" aria-hidden="true"></i>
                <strong>No SMS logs yet</strong>
                <p>Order updates, low-stock alerts, and customer restock notices will appear here.</p>
              </div>
            }
          </div>
        </p-tabpanel>
      </p-tabpanels>
    </p-tabs>
  `,
  styles: `
    .page-header { margin-bottom: 1.25rem; h1 { margin: 0; font-size: 1.5rem; font-weight: 700; } p { margin: 0.2rem 0 0; color: var(--text-secondary); font-size: 0.88rem; } }
    .toolbar, .broadcast-box { display: flex; gap: 0.65rem; flex-wrap: wrap; align-items: flex-end; margin-bottom: 1rem; }
    .toolbar.ops-panel { padding: 0.75rem 1rem; }
    :host ::ng-deep .period-select { min-width: 150px; }
    .date-pair { display: flex; gap: 0.5rem; align-items: flex-end; min-width: 0; }
    .date-field {
      display: flex; flex-direction: column; gap: 0.2rem; min-width: 0; flex: 1;
      span { font-size: 0.7rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: var(--text-secondary); }
    }
    .date-input {
      -webkit-appearance: none;
      appearance: none;
      display: block;
      width: 100%;
      min-width: 0;
      max-width: 100%;
      box-sizing: border-box;
      padding: 0.52rem 0.65rem;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      font-family: inherit;
      font-size: 0.86rem;
      background: #ffffff;
      color: var(--text-primary);
      color-scheme: light;
      min-height: 40px;
      text-align: left;
    }
    @media (max-width: 720px) {
      .toolbar.ops-panel { flex-direction: column; align-items: stretch; gap: 0.65rem; padding: 0.8rem; }
      :host ::ng-deep .period-select { width: 100%; min-width: 0; }
      .date-pair { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.55rem; width: 100%; }
      .date-field { overflow: hidden; }
      .date-input { width: 100%; min-height: 44px; font-size: 16px; padding: 0.5rem 0.65rem; }
      :host ::ng-deep .run-btn { width: 100%; min-height: 44px; }
    }
    @media (max-width: 560px) {
      .date-pair { grid-template-columns: minmax(0, 1fr); }
    }
    .kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 1rem; margin-bottom: 1.25rem; }
    .kpi { font-size: 1.45rem; font-weight: 700; }
    .profit { color: #16a34a; }
    .expense { color: #dc2626; }
    .muted { font-size: 0.82rem; color: var(--text-secondary); margin-top: 0.2rem; }
    .broadcast-input { flex: 1 1 240px; min-width: 0; }
    .sms-textarea {
      flex: 1 1 240px;
      min-width: 0;
      min-height: 40px;
      max-height: 160px;
      padding: 0.55rem 0.78rem;
      border-radius: 8px;
      border: 1px solid #cbd5e1;
      background: #ffffff;
      color: var(--text-primary);
      font-family: inherit;
      font-size: 0.9rem;
      line-height: 1.45;
      resize: none;
      overflow-y: auto;
      white-space: pre-wrap;
      word-break: break-word;
      transition: border-color 150ms ease, box-shadow 150ms ease;
      &:focus {
        outline: none;
        border-color: var(--color-primary);
        box-shadow: 0 0 0 2px rgba(30, 64, 175, 0.14);
      }
    }
    .sms-composer { display: flex; flex-direction: column; gap: 0.75rem; margin-bottom: 1rem; .broadcast-box { margin-bottom: 0; } }
    .sms-mode-row { display: flex; gap: 0.45rem; flex-wrap: wrap; }
    .mode-pill {
      display: inline-flex; align-items: center; gap: 0.4rem;
      padding: 0.42rem 0.85rem; border-radius: 999px;
      border: 1px solid var(--surface-border); background: #f8fafc; color: var(--text-secondary);
      font-size: 0.82rem; font-weight: 600; cursor: pointer;
      &.active { background: #1e40af; border-color: #1e40af; color: #ffffff; }
    }
    .direct-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.65rem; }
    @media (max-width: 640px) { .direct-grid { grid-template-columns: 1fr; } }
    .composer-field { display: flex; flex-direction: column; gap: 0.25rem; label { font-size: 0.78rem; font-weight: 600; color: var(--text-secondary); } }
    .char-meta { font-size: 0.74rem; color: var(--text-secondary); }
    .rep-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.45rem; div { display: flex; flex-direction: column; gap: 0.15rem; strong { font-size: 0.85rem; } } }
    .sms-body { font-size: 0.86rem; color: var(--text-primary); line-height: 1.4; overflow-wrap: anywhere; }
    .ch-row { display: flex; justify-content: space-between; font-size: 0.9rem; padding: 0.2rem 0; }
  `,
})
export class ReportsComponent implements OnInit {
  private readonly api = inject(AdminApiService);
  private readonly toast = inject(MessageService);
  private readonly confirm = inject(ConfirmationService);

  readonly report = signal<any>(null);
  readonly bestSellers = signal<any[]>([]);
  readonly smsLogs = signal<SmsLog[]>([]);
  readonly customers = signal<Customer[]>([]);
  readonly sendingSms = signal(false);

  period = 'daily';
  fromDate = '';
  toDate = '';
  smsMode: 'direct' | 'broadcast' = 'direct';
  selectedCustomerId: number | null = null;
  directPhone = '';
  directMsg = '';
  broadcastMsg = '';

  customerOptions(): Array<{ label: string; value: number }> {
    return this.customers()
      .filter((c) => !c.is_blocked && Boolean(c.phone))
      .map((c) => ({ label: `${c.name} — ${c.phone}`, value: c.id }));
  }

  onCustomerSelected(customerId: number | null): void {
    if (!customerId) return;
    const match = this.customers().find((c) => c.id === customerId);
    if (match?.phone) {
      this.directPhone = match.phone;
    }
  }

  readonly periodOptions = [
    { label: 'Daily', value: 'daily' },
    { label: 'Weekly', value: 'weekly' },
    { label: 'Monthly', value: 'monthly' },
  ];

  ngOnInit(): void {
    this.loadReport();
    this.api.getBestSellers(30, 15).subscribe((r) => this.bestSellers.set(r.data));
    this.loadSms();
    this.api.getCustomers('').subscribe((r) => this.customers.set(r.data));
  }

  loadReport(): void {
    this.api
      .getSalesProfitReport(this.period, this.fromDate || undefined, this.toDate || undefined)
      .subscribe((r) => this.report.set(r.data));
  }

  loadSms(): void {
    this.api.getSmsLogs().subscribe((r) => this.smsLogs.set(r.data));
  }

  autoResize(event: Event): void {
    const el = event.target as HTMLTextAreaElement | null;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }

  onSmsKeydown(event: KeyboardEvent, mode: 'direct' | 'broadcast'): void {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      if (mode === 'direct') {
        this.sendDirect();
      } else {
        this.sendBroadcast();
      }
    }
  }

  sendDirect(): void {
    if (this.sendingSms() || !this.directPhone.trim() || !this.directMsg.trim()) return;
    this.sendingSms.set(true);
    this.api
      .sendDirectSms({
        phone: this.directPhone.trim(),
        message: this.directMsg.trim(),
        customer_id: this.selectedCustomerId,
      })
      .subscribe({
        next: (res) => {
          this.sendingSms.set(false);
          this.directMsg = '';
          this.toast.add({ severity: 'success', summary: 'Direct SMS Sent', detail: res.message });
          this.loadSms();
        },
        error: (err) => {
          this.sendingSms.set(false);
          this.toast.add({ severity: 'error', summary: 'Error', detail: err.error?.message || 'Failed to send SMS.' });
        },
      });
  }

  sendBroadcast(): void {
    if (this.sendingSms() || !this.broadcastMsg.trim()) return;
    this.sendingSms.set(true);
    this.api.broadcastNewStockSms(this.broadcastMsg.trim()).subscribe({
      next: (res) => {
        this.sendingSms.set(false);
        this.broadcastMsg = '';
        this.toast.add({ severity: 'success', summary: 'SMS Sent', detail: res.message });
        this.loadSms();
      },
      error: (err) => {
        this.sendingSms.set(false);
        this.toast.add({ severity: 'error', summary: 'Error', detail: err.error?.message || 'Failed.' });
      },
    });
  }

  deleteSmsLog(log: SmsLog): void {
    this.confirm.confirm({
      header: 'Delete SMS Log',
      message: `Permanently delete this ${log.trigger_type} SMS notification log for ${log.recipient_phone}?`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Delete',
      rejectLabel: 'Cancel',
      acceptButtonStyleClass: 'p-button-danger',
      rejectButtonStyleClass: 'p-button-text p-button-secondary',
      accept: () => {
        this.api.deleteSmsLog(log.id).subscribe({
          next: (res) => {
            this.toast.add({ severity: 'info', summary: 'Deleted', detail: res.message });
            this.loadSms();
          },
          error: (err) => this.toast.add({ severity: 'error', summary: 'Error', detail: err.error?.message || 'Could not delete SMS log.' }),
        });
      },
    });
  }
}
