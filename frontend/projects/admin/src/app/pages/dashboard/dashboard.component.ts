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
        <a routerLink="/pos"><p-button label="Open POS" icon="pi pi-calculator" /></a>
        <a routerLink="/expenses"><p-button label="Log Expense" icon="pi pi-receipt" severity="secondary" [outlined]="true" /></a>
        <a routerLink="/purchasing"><p-button label="Receive Stock" icon="pi pi-truck" severity="secondary" [outlined]="true" /></a>
        <a routerLink="/ai"><p-button label="Ask AI" icon="pi pi-sparkles" severity="secondary" [outlined]="true" /></a>
      </div>
    </div>

    @if (data(); as d) {
      <section class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">Today's Sales</span>
            <span class="kpi-icon blue"><i class="pi pi-wallet" aria-hidden="true"></i></span>
          </div>
          <div class="kpi-value">{{ d['today_sales'] | currency: 'PHP':'symbol':'1.2-2' }}</div>
          <div class="kpi-sub">{{ d['today_orders_count'] }} completed order(s) today</div>
        </div>

        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">Today's Net Profit</span>
            <span class="kpi-icon green"><i class="pi pi-chart-line" aria-hidden="true"></i></span>
          </div>
          <div class="kpi-value" [class.profit]="(d['today_net_profit'] ?? d['today_gross_profit']) >= 0" [class.warn-text]="(d['today_net_profit'] ?? 0) < 0">
            {{ (d['today_net_profit'] ?? d['today_gross_profit']) | currency: 'PHP':'symbol':'1.2-2' }}
          </div>
          <div class="kpi-sub">
            Gross {{ d['today_gross_profit'] | currency: 'PHP':'symbol':'1.2-2' }} ·
            Expenses {{ (d['today_expenses'] ?? 0) | currency: 'PHP':'symbol':'1.2-2' }}
          </div>
        </div>

        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">Active Online Orders</span>
            <span class="kpi-icon amber"><i class="pi pi-shopping-bag" aria-hidden="true"></i></span>
          </div>
          <div class="kpi-value">{{ d['pending_online_orders'] }}</div>
          <a routerLink="/orders" class="kpi-link">Review queue →</a>
        </div>

        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">Available Inventory</span>
            <span class="kpi-icon slate"><i class="pi pi-warehouse" aria-hidden="true"></i></span>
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
              <p>Variants at or below their restock threshold</p>
            </div>
            <a routerLink="/inventory" class="panel-link">Manage stock →</a>
          </div>
          <div class="desktop-table">
            <p-table [value]="d['low_stock_items'] || []" styleClass="p-datatable-sm">
              <ng-template #header>
                <tr><th>Product / Flavor</th><th>On Hand</th><th>Min Alert</th></tr>
              </ng-template>
              <ng-template #body let-row>
                <tr>
                  <td>
                    <strong>{{ row.variant?.product?.name }}</strong>
                    <div class="muted">{{ row.variant?.flavor }}</div>
                  </td>
                  <td><p-tag [value]="'' + row.on_hand" severity="danger" /></td>
                  <td class="mono">{{ row.variant?.low_stock_threshold ?? '—' }}</td>
                </tr>
              </ng-template>
              <ng-template #emptymessage>
                <tr>
                  <td colspan="3" class="empty-cell">
                    <i class="pi pi-check-circle" style="color: #059669; margin-right: 0.4rem" aria-hidden="true"></i>
                    All active variants are healthy above threshold.
                  </td>
                </tr>
              </ng-template>
            </p-table>
          </div>

          <div class="mobile-cards">
            @for (row of d['low_stock_items'] || []; track row.id) {
              <div class="alert-row">
                <div class="alert-info">
                  <strong>{{ row.variant?.product?.name }}</strong>
                  <div class="muted">{{ row.variant?.flavor }}</div>
                </div>
                <div class="alert-qty">
                  <p-tag [value]="row.on_hand + ' on hand'" severity="danger" />
                  <span class="muted mono">Min: {{ row.variant?.low_stock_threshold ?? '—' }}</span>
                </div>
              </div>
            } @empty {
              <div class="healthy-note">
                <i class="pi pi-check-circle" aria-hidden="true"></i>
                <span>All active variants are healthy above threshold.</span>
              </div>
            }
          </div>
        </div>

        <div class="ops-panel">
          <div class="panel-head">
            <div>
              <h2>Recent Orders</h2>
              <p>Latest online and in-store transactions</p>
            </div>
            <a routerLink="/orders" class="panel-link">View all →</a>
          </div>

          @if ((d['recent_orders'] || []).length === 0) {
            <div class="empty-box">
              <i class="pi pi-receipt" aria-hidden="true"></i>
              <strong>No orders yet</strong>
              <p>Orders from your counter POS and online storefront will appear here in real time.</p>
              <a routerLink="/pos"><p-button label="Start First POS Sale" icon="pi pi-calculator" size="small" /></a>
            </div>
          } @else {
            <div class="desktop-table">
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
              </p-table>
            </div>

            <div class="mobile-cards">
              @for (o of d['recent_orders'] || []; track o.id) {
                <div class="order-row">
                  <div class="order-row-top">
                    <code>{{ o.order_number }}</code>
                    <strong class="mono">{{ o.total | currency: 'PHP':'symbol':'1.2-2' }}</strong>
                  </div>
                  <div class="order-row-bot">
                    <div class="tag-pair">
                      <p-tag [value]="o.channel.toUpperCase()" [severity]="o.channel === 'online' ? 'info' : 'secondary'" />
                      <p-tag [value]="o.status" severity="info" />
                    </div>
                    <span class="muted">{{ o.created_at | date: 'shortTime' }}</span>
                  </div>
                </div>
              }
            </div>
          }
        </div>
      </section>
    } @else {
      <!-- Exact-size skeleton matching final 4-col + 2-col layout (zero CLS) -->
      <section class="kpi-grid" aria-hidden="true">
        @for (i of [1, 2, 3, 4]; track i) {
          <div class="kpi-skeleton"></div>
        }
      </section>
      <section class="panels-grid" aria-hidden="true">
        <div class="panel-skeleton"></div>
        <div class="panel-skeleton"></div>
      </section>
    }
  `,
  styles: `
    .dash-head {
      display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 1rem; margin-bottom: 1.35rem;
      h1 { margin: 0; font-size: 1.5rem; font-weight: 700; }
      p { margin: 0.2rem 0 0; font-size: 0.88rem; color: var(--text-secondary); }
    }

    .quick-actions { display: flex; gap: 0.55rem; flex-wrap: wrap; a { text-decoration: none; } }

    .kpi-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 1rem; margin-bottom: 1.35rem; }
    @media (max-width: 1120px) { .kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
    @media (max-width: 560px) { .kpi-grid { grid-template-columns: 1fr; } }

    .kpi-card {
      background: #ffffff;
      border: 1px solid var(--surface-border);
      border-radius: var(--radius-md);
      padding: 1.15rem 1.25rem;
      display: flex;
      flex-direction: column;
      gap: 0.4rem;
      min-height: 122px;
      transition: border-color 150ms ease;
    }

    @media (hover: hover) and (pointer: fine) {
      .kpi-card:hover { border-color: #cbd5e1; }
    }

    .kpi-top { display: flex; justify-content: space-between; align-items: center; }
    .kpi-label { font-size: 0.76rem; font-weight: 700; color: var(--text-secondary); text-transform: uppercase; letter-spacing: 0.04em; }

    .kpi-icon {
      width: 34px; height: 34px; border-radius: 9px; display: inline-flex; align-items: center; justify-content: center; font-size: 0.95rem;
      &.blue { background: #eff6ff; color: #1e40af; }
      &.green { background: #ecfdf5; color: #059669; }
      &.amber { background: #fffbeb; color: #d97706; }
      &.slate { background: #f1f5f9; color: #334155; }
    }

    .kpi-value { font-size: 1.6rem; font-weight: 700; color: var(--text-primary); line-height: 1.2; &.profit { color: #059669; } }
    .kpi-sub { font-size: 0.8rem; color: var(--text-secondary); }
    .warn-text { color: #dc2626; }
    .kpi-link, .panel-link { font-size: 0.82rem; font-weight: 600; color: #1e40af; text-decoration: none; }

    .panels-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1.25rem; }
    @media (max-width: 960px) { .panels-grid { grid-template-columns: minmax(0, 1fr); } }

    .ops-panel { min-width: 0; max-width: 100%; overflow: hidden; }
    .desktop-table { overflow-x: auto; }

    .panel-head {
      display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 0.5rem; margin-bottom: 0.9rem;
      h2 { margin: 0; font-size: 1rem; font-weight: 700; }
      p { margin: 0.15rem 0 0; font-size: 0.8rem; color: var(--text-secondary); }
    }
    .panel-link { white-space: nowrap; }

    .alert-row,
    .order-row {
      padding: 0.7rem 0.75rem; border: 1px solid var(--surface-border); border-radius: 9px; background: #f8fafc;
    }
    .alert-row { display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; }
    .alert-info { min-width: 0; strong { display: block; font-size: 0.9rem; } }
    .alert-qty { display: flex; flex-direction: column; align-items: flex-end; gap: 0.2rem; flex-shrink: 0; }
    .healthy-note { display: flex; align-items: center; gap: 0.45rem; font-size: 0.84rem; color: #065f46; i { color: #059669; } }
    .order-row { display: flex; flex-direction: column; gap: 0.45rem; }
    .order-row-top, .order-row-bot { display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; flex-wrap: wrap; }
    .tag-pair { display: flex; align-items: center; gap: 0.35rem; flex-wrap: wrap; }

    .muted { font-size: 0.8rem; color: var(--text-secondary); }
    .kpi-skeleton { height: 122px; border-radius: var(--radius-md); background: #e2e8f0; }
    .panel-skeleton { height: 260px; border-radius: var(--radius-md); background: #e2e8f0; }
  `,
})
export class DashboardComponent implements OnInit {
  private readonly api = inject(AdminApiService);
  readonly data = signal<Record<string, any> | null>(null);

  ngOnInit(): void {
    this.api.getDashboard().subscribe((res) => this.data.set(res.data));
  }
}
