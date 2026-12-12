import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { TabsModule } from 'primeng/tabs';
import { TagModule } from 'primeng/tag';
import { AdminApiService, SmsLog } from 'shared';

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
          <div class="toolbar">
            <p-select [options]="periodOptions" [(ngModel)]="period" optionLabel="label" optionValue="value" (onChange)="loadReport()" />
            <input type="date" [(ngModel)]="fromDate" class="date-input" />
            <input type="date" [(ngModel)]="toDate" class="date-input" />
            <p-button label="Run Report" icon="pi pi-chart-line" (onClick)="loadReport()" />
          </div>

          @if (report(); as r) {
            <div class="kpi-grid">
              <p-card header="Net Sales">
                <div class="kpi">{{ r.totals.net_sales | currency: 'PHP':'symbol':'1.2-2' }}</div>
                <div class="muted">{{ r.totals.orders_count }} orders</div>
              </p-card>
              <p-card header="Cost of Goods (COGS)">
                <div class="kpi">{{ r.totals.cogs | currency: 'PHP':'symbol':'1.2-2' }}</div>
                <div class="muted">From order item snapshots</div>
              </p-card>
              <p-card header="Gross Profit">
                <div class="kpi profit">{{ r.totals.gross_profit | currency: 'PHP':'symbol':'1.2-2' }}</div>
                <div class="muted">Margin: {{ r.totals.gross_margin_percent }}%</div>
              </p-card>
              <p-card header="By Channel">
                <div class="ch-row"><span>Online:</span><strong>{{ r.by_channel.online.net_sales | currency: 'PHP':'symbol':'1.2-2' }}</strong></div>
                <div class="ch-row"><span>POS:</span><strong>{{ r.by_channel.pos.net_sales | currency: 'PHP':'symbol':'1.2-2' }}</strong></div>
              </p-card>
            </div>

            <p-table [value]="r.series || []" styleClass="p-datatable-sm" style="margin-top: 1.25rem">
              <ng-template #header>
                <tr><th>Period</th><th>Orders</th><th>Net Sales</th><th>COGS</th><th>Gross Profit</th></tr>
              </ng-template>
              <ng-template #body let-row>
                <tr>
                  <td><strong>{{ row.period }}</strong></td>
                  <td>{{ row.orders_count }}</td>
                  <td>{{ row.net_sales | currency: 'PHP':'symbol':'1.2-2' }}</td>
                  <td>{{ row.cogs | currency: 'PHP':'symbol':'1.2-2' }}</td>
                  <td class="profit"><strong>{{ row.gross_profit | currency: 'PHP':'symbol':'1.2-2' }}</strong></td>
                </tr>
              </ng-template>
            </p-table>
          }
        </p-tabpanel>

        <p-tabpanel value="1">
          <p-table [value]="bestSellers()" styleClass="p-datatable-sm">
            <ng-template #header>
              <tr><th>Product</th><th>Flavor</th><th>SKU</th><th>Units Sold</th><th>Revenue</th><th>Gross Profit</th></tr>
            </ng-template>
            <ng-template #body let-b>
              <tr>
                <td><strong>{{ b.product_name }}</strong></td>
                <td>{{ b.flavor }}</td>
                <td><code>{{ b.sku }}</code></td>
                <td><strong>{{ b.units_sold }}</strong></td>
                <td>{{ b.revenue | currency: 'PHP':'symbol':'1.2-2' }}</td>
                <td class="profit"><strong>{{ b.gross_profit | currency: 'PHP':'symbol':'1.2-2' }}</strong></td>
              </tr>
            </ng-template>
          </p-table>
        </p-tabpanel>

        <p-tabpanel value="2">
          <div class="broadcast-box">
            <input pInputText [(ngModel)]="broadcastMsg" placeholder="Factual restock notice for opted-in customers (RA 11900 compliant)..." style="flex: 1" />
            <p-button label="Send to Opted-In Customers" icon="pi pi-send" (onClick)="sendBroadcast()" [disabled]="!broadcastMsg.trim()" />
          </div>

          <p-table [value]="smsLogs()" styleClass="p-datatable-sm">
            <ng-template #header>
              <tr><th>Date</th><th>Phone</th><th>Trigger</th><th>Message</th><th>Status</th></tr>
            </ng-template>
            <ng-template #body let-s>
              <tr>
                <td>{{ s.created_at | date: 'short' }}</td>
                <td><code>{{ s.recipient_phone }}</code></td>
                <td><p-tag [value]="s.trigger_type" severity="info" /></td>
                <td>{{ s.message }}</td>
                <td><p-tag [value]="s.status" [severity]="s.status === 'failed' ? 'danger' : 'success'" /></td>
              </tr>
            </ng-template>
          </p-table>
        </p-tabpanel>
      </p-tabpanels>
    </p-tabs>
  `,
  styles: `
    .page-header { margin-bottom: 1.25rem; h1 { margin: 0; font-size: 1.5rem; font-weight: 700; } p { margin: 0.2rem 0 0; color: var(--text-secondary); font-size: 0.88rem; } }
    .toolbar, .broadcast-box { display: flex; gap: 0.6rem; flex-wrap: wrap; align-items: center; margin-bottom: 1rem; }
    .date-input { padding: 0.55rem 0.75rem; border: 1px solid #cbd5e1; border-radius: 6px; font-family: inherit; }
    .kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 1rem; margin-bottom: 1.25rem; }
    .kpi { font-size: 1.5rem; font-weight: 700; }
    .profit { color: #16a34a; }
    .muted { font-size: 0.82rem; color: var(--text-secondary); margin-top: 0.2rem; }
    .ch-row { display: flex; justify-content: space-between; font-size: 0.9rem; padding: 0.2rem 0; }
  `,
})
export class ReportsComponent implements OnInit {
  private readonly api = inject(AdminApiService);
  private readonly toast = inject(MessageService);

  readonly report = signal<any>(null);
  readonly bestSellers = signal<any[]>([]);
  readonly smsLogs = signal<SmsLog[]>([]);

  period = 'daily';
  fromDate = '';
  toDate = '';
  broadcastMsg = '';

  readonly periodOptions = [
    { label: 'Daily', value: 'daily' },
    { label: 'Weekly', value: 'weekly' },
    { label: 'Monthly', value: 'monthly' },
  ];

  ngOnInit(): void {
    this.loadReport();
    this.api.getBestSellers(30, 15).subscribe((r) => this.bestSellers.set(r.data));
    this.loadSms();
  }

  loadReport(): void {
    this.api
      .getSalesProfitReport(this.period, this.fromDate || undefined, this.toDate || undefined)
      .subscribe((r) => this.report.set(r.data));
  }

  loadSms(): void {
    this.api.getSmsLogs().subscribe((r) => this.smsLogs.set(r.data));
  }

  sendBroadcast(): void {
    this.api.broadcastNewStockSms(this.broadcastMsg).subscribe({
      next: (res) => {
        this.broadcastMsg = '';
        this.toast.add({ severity: 'success', summary: 'SMS Queued', detail: res.message });
        this.loadSms();
      },
      error: (err) => this.toast.add({ severity: 'error', summary: 'Error', detail: err.error?.message || 'Failed.' }),
    });
  }
}
