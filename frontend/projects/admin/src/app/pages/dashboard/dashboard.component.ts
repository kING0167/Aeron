import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { AdminApiService } from 'shared';

@Component({
  selector: 'app-dashboard',
  imports: [CurrencyPipe, DatePipe, RouterLink, TableModule, TagModule, ButtonModule],
  template: `
    <div class="dash-head">
      <div>
        <h1>Store Overview</h1>
        <p>Live retail performance across online orders and counter POS</p>
      </div>
      <div class="quick-actions">
        <a routerLink="/pos"><p-button label="Open POS" icon="pi pi-calculator" size="small" /></a>
        <a routerLink="/purchasing"><p-button label="Receive Stock" icon="pi pi-truck" size="small" severity="secondary" [outlined]="true" /></a>
        <a routerLink="/ai"><p-button label="Ask AI" icon="pi pi-sparkles" size="small" severity="secondary" [outlined]="true" /></a>
      </div>
    </div>

    @if (data(); as d) {
      <section class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">Today's Sales</span>
            <span class="kpi-icon blue"><i class="pi pi-wallet"></i></span>
          </div>
          <div class="kpi-value">{{ d['today_sales'] | currency: 'PHP':'symbol':'1.2-2' }}</div>
          <div class="kpi-sub">{{ d['today_orders_count'] }} completed order(s) today</div>
        </div>

        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">Today's Gross Profit</span>
            <span class="kpi-icon green"><i class="pi pi-chart-line"></i></span>
          </div>
          <div class="kpi-value profit">{{ d['today_gross_profit'] | currency: 'PHP':'symbol':'1.2-2' }}</div>
          <div class="kpi-sub">Revenue minus snapshot COGS</div>
        </div>

        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">Active Online Orders</span>
            <span class="kpi-icon amber"><i class="pi pi-shopping-bag"></i></span>
          </div>
          <div class="kpi-value">{{ d['pending_online_orders'] }}</div>
          <a routerLink="/orders" class="kpi-link">Review queue →</a>
        </div>

        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">Available Inventory</span>
            <span class="kpi-icon slate"><i class="pi pi-warehouse"></i></span>
          </div>
          <div class="kpi-value">{{ d['total_available_units'] }}</div>
          <div class="kpi-sub">
            {{ d['active_variants_count'] }} active flavors ·
            <strong [class.warn-text]="d['low_stock_count'] > 0">{{ d['low_stock_count'] }} low stock</strong>
          </div>
        </div>
      </section>

      <section class="panels-grid">
        <div class="ops-panel">
          <div class="panel-head">
            <div>
              <h2>Low-Stock Alerts</h2>
              <p>Variants at or below alert threshold</p>
            </div>
            <a routerLink="/inventory" class="panel-link">Manage stock →</a>
          </div>
          <p-table [value]="d['low_stock_items'] || []" styleClass="p-datatable-sm">
            <ng-template #header>
              <tr><th>Product / Flavor</th><th>On Hand</th><th>Threshold</th></tr>
            </ng-template>
            <ng-template #body let-row>
              <tr>
                <td>
                  <strong>{{ row.variant?.product?.name }}</strong>
                  <div class="muted">{{ row.variant?.flavor }}</div>
                </td>
                <td><p-tag [value]="'' + row.on_hand" severity="danger" /></td>
                <td class="mono">{{ row.variant?.low_stock_threshold }}</td>
              </tr>
            </ng-template>
            <ng-template #emptymessage>
              <tr><td colspan="3" class="muted">All active variants are healthy above threshold.</td></tr>
            </ng-template>
          </p-table>
        </div>

        <div class="ops-panel">
          <div class="panel-head">
            <div>
              <h2>Recent Orders</h2>
              <p>Latest online and in-store transactions</p>
            </div>
            <a routerLink="/orders" class="panel-link">View all →</a>
          </div>
          <p-table [value]="d['recent_orders'] || []" styleClass="p-datatable-sm">
            <ng-template #header>
              <tr><th>Order #</th><th>Channel</th><th>Status</th><th>Total</th><th>Time</th></tr>
            </ng-template>
            <ng-template #body let-o>
              <tr>
                <td><code>{{ o.order_number }}</code></td>
                <td><p-tag [value]="o.channel.toUpperCase()" [severity]="o.channel === 'online' ? 'info' : 'secondary'" /></td>
                <td><p-tag [value]="o.status" severity="info" /></td>
                <td class="mono"><strong>{{ o.total | currency: 'PHP':'symbol':'1.2-2' }}</strong></td>
                <td class="muted">{{ o.created_at | date: 'shortTime' }}</td>
              </tr>
            </ng-template>
            <ng-template #emptymessage>
              <tr><td colspan="5" class="muted">No orders recorded yet.</td></tr>
            </ng-template>
          </p-table>
        </div>
      </section>
    } @else {
      <div class="kpi-grid">
        @for (i of [1, 2, 3, 4]; track i) {
          <div class="kpi-skeleton"></div>
        }
      </div>
    }
  `,
  styles: `
    .dash-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 1rem;
      margin-bottom: 1.4rem;
      h1 { margin: 0; font-size: 1.5rem; font-weight: 700; }
      p { margin: 0.2rem 0 0; font-size: 0.88rem; color: var(--text-secondary); }
    }

    .quick-actions { display: flex; gap: 0.5rem; flex-wrap: wrap; a { text-decoration: none; } }

    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(230px, 1fr));
      gap: 1rem;
      margin-bottom: 1.35rem;
    }

    .kpi-card {
      background: #ffffff;
      border: 1px solid var(--surface-border);
      border-radius: var(--radius-md);
      padding: 1.15rem 1.25rem;
      box-shadow: var(--shadow-sm);
      display: flex;
      flex-direction: column;
      gap: 0.4rem;
      transition: box-shadow 180ms ease, border-color 180ms ease;

      &:hover {
        border-color: #cbd5e1;
        box-shadow: var(--shadow-md);
      }
    }

    .kpi-top { display: flex; justify-content: space-between; align-items: center; }
    .kpi-label { font-size: 0.8rem; font-weight: 600; color: var(--text-secondary); text-transform: uppercase; letter-spacing: 0.04em; }

    .kpi-icon {
      width: 34px;
      height: 34px;
      border-radius: 9px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 0.95rem;
      &.blue { background: #eff6ff; color: #1e40af; }
      &.green { background: #ecfdf5; color: #059669; }
      &.amber { background: #fffbeb; color: #d97706; }
      &.slate { background: #f1f5f9; color: #334155; }
    }

    .kpi-value { font-size: 1.65rem; font-weight: 700; color: var(--text-primary); line-height: 1.2; &.profit { color: #059669; } }
    .kpi-sub { font-size: 0.8rem; color: var(--text-secondary); }
    .warn-text { color: #dc2626; }
    .kpi-link, .panel-link { font-size: 0.82rem; font-weight: 600; color: #1e40af; text-decoration: none; &:hover { text-decoration: underline; } }

    .panels-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(380px, 1fr));
      gap: 1.25rem;
    }

    @media (max-width: 500px) {
      .panels-grid { grid-template-columns: 1fr; }
    }

    .panel-head {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin-bottom: 0.9rem;
      h2 { margin: 0; font-size: 1rem; font-weight: 700; }
      p { margin: 0.15rem 0 0; font-size: 0.8rem; color: var(--text-secondary); }
    }

    .muted { font-size: 0.8rem; color: var(--text-secondary); }
    .kpi-skeleton { height: 120px; border-radius: var(--radius-md); background: #e2e8f0; }
  `,
})
export class DashboardComponent implements OnInit {
  private readonly api = inject(AdminApiService);
  readonly data = signal<Record<string, any> | null>(null);

  ngOnInit(): void {
    this.api.getDashboard().subscribe((res) => this.data.set(res.data));
  }
}
