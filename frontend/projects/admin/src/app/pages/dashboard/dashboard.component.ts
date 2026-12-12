import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { AdminApiService } from 'shared';

@Component({
  selector: 'app-dashboard',
  imports: [CurrencyPipe, DatePipe, RouterLink, CardModule, TableModule, TagModule, ButtonModule],
  template: `
    @if (data(); as d) {
      <div class="kpi-grid">
        <p-card header="Today's Sales">
          <div class="kpi">{{ d['today_sales'] | currency: 'PHP':'symbol':'1.2-2' }}</div>
          <div class="muted">{{ d['today_orders_count'] }} completed order(s)</div>
        </p-card>
        <p-card header="Today's Gross Profit">
          <div class="kpi profit">{{ d['today_gross_profit'] | currency: 'PHP':'symbol':'1.2-2' }}</div>
          <div class="muted">Revenue minus COGS</div>
        </p-card>
        <p-card header="Active Online Orders">
          <div class="kpi">{{ d['pending_online_orders'] }}</div>
          <a routerLink="/orders" class="card-link">Manage orders →</a>
        </p-card>
        <p-card header="Available Stock Units">
          <div class="kpi">{{ d['total_available_units'] }}</div>
          <div class="muted">{{ d['active_variants_count'] }} active flavors · {{ d['low_stock_count'] }} low stock</div>
        </p-card>
      </div>

      <div class="tables-grid">
        <p-card header="Low-Stock Alerts">
          <p-table [value]="d['low_stock_items'] || []" styleClass="p-datatable-sm">
            <ng-template #header>
              <tr><th>Product / Flavor</th><th>On Hand</th><th>Threshold</th></tr>
            </ng-template>
            <ng-template #body let-row>
              <tr>
                <td><strong>{{ row.variant?.product?.name }}</strong> — {{ row.variant?.flavor }}</td>
                <td><p-tag [value]="'' + row.on_hand" severity="danger" /></td>
                <td>{{ row.variant?.low_stock_threshold }}</td>
              </tr>
            </ng-template>
            <ng-template #emptymessage>
              <tr><td colspan="3" class="muted">No low-stock alerts right now.</td></tr>
            </ng-template>
          </p-table>
        </p-card>

        <p-card header="Recent Orders">
          <p-table [value]="d['recent_orders'] || []" styleClass="p-datatable-sm">
            <ng-template #header>
              <tr><th>Order #</th><th>Channel</th><th>Status</th><th>Total</th><th>Time</th></tr>
            </ng-template>
            <ng-template #body let-o>
              <tr>
                <td><code>{{ o.order_number }}</code></td>
                <td><p-tag [value]="o.channel.toUpperCase()" severity="secondary" /></td>
                <td><p-tag [value]="o.status" severity="info" /></td>
                <td>{{ o.total | currency: 'PHP':'symbol':'1.2-2' }}</td>
                <td>{{ o.created_at | date: 'shortTime' }}</td>
              </tr>
            </ng-template>
            <ng-template #emptymessage>
              <tr><td colspan="5" class="muted">No orders yet.</td></tr>
            </ng-template>
          </p-table>
        </p-card>
      </div>
    } @else {
      <p>Loading live dashboard metrics...</p>
    }
  `,
  styles: `
    .kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 1rem; margin-bottom: 1.25rem; }
    .tables-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(340px, 1fr)); gap: 1.25rem; }
    .kpi { font-size: 1.65rem; font-weight: 700; }
    .profit { color: #16a34a; }
    .muted { font-size: 0.82rem; color: var(--text-secondary); margin-top: 0.25rem; }
    .card-link { display: inline-block; margin-top: 0.25rem; font-size: 0.85rem; color: #0284c7; text-decoration: none; font-weight: 600; }
  `,
})
export class DashboardComponent implements OnInit {
  private readonly api = inject(AdminApiService);
  readonly data = signal<Record<string, any> | null>(null);

  ngOnInit(): void {
    this.api.getDashboard().subscribe((res) => this.data.set(res.data));
  }
}
