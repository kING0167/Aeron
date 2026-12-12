import { Component, inject, OnInit, signal } from '@angular/core';
import { CardModule } from 'primeng/card';
import { TagModule } from 'primeng/tag';
import { AuthService, HealthResponse } from 'shared';

@Component({
  selector: 'app-dashboard',
  imports: [CardModule, TagModule],
  template: `
    <div class="dashboard-grid">
      <p-card header="System Status" subheader="Milestone 1 Foundation">
        @if (health(); as h) {
          <div class="status-row">
            <span>API Connection</span>
            <p-tag value="ONLINE" severity="success" />
          </div>
          <div class="status-row">
            <span>Database Driver</span>
            <strong>{{ h.database }}</strong>
          </div>
          <div class="status-row">
            <span>Service</span>
            <strong>{{ h.service }}</strong>
          </div>
        } @else if (healthError()) {
          <p-tag value="API UNREACHABLE" severity="danger" />
        } @else {
          <span>Checking API status...</span>
        }
      </p-card>

      <p-card header="Authenticated Session" subheader="Laravel Sanctum + Spatie Permissions">
        @if (user(); as currentUser) {
          <div class="status-row">
            <span>Owner</span>
            <strong>{{ currentUser.name }}</strong>
          </div>
          <div class="status-row">
            <span>Email</span>
            <strong>{{ currentUser.email }}</strong>
          </div>
          <div class="status-row">
            <span>Active Permissions</span>
            <p-tag [value]="currentUser.permissions.length + ' granted'" severity="info" />
          </div>
        }
      </p-card>

      <p-card header="Next Milestone" subheader="Milestone 2: Catalog & Inventory">
        <p class="milestone-text">
          Ready to build categories, products, flavor variants, suppliers, purchases, locked stock
          movements, low-stock alerts, stocktake, and store settings.
        </p>
      </p-card>
    </div>
  `,
  styles: `
    .dashboard-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
      gap: 1.25rem;
    }

    .status-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 0.5rem 0;
      border-bottom: 1px solid #f1f5f9;
      font-size: 0.9rem;

      &:last-child {
        border-bottom: none;
      }
    }

    .milestone-text {
      margin: 0;
      line-height: 1.5;
      color: var(--text-secondary);
      font-size: 0.92rem;
    }
  `,
})
export class DashboardComponent implements OnInit {
  private readonly authService = inject(AuthService);

  readonly user = this.authService.user;
  readonly health = signal<HealthResponse | null>(null);
  readonly healthError = signal(false);

  ngOnInit(): void {
    this.authService.checkHealth().subscribe({
      next: (res) => this.health.set(res),
      error: () => this.healthError.set(true),
    });
  }
}
