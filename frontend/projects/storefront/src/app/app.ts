import { Component, inject, OnInit, signal } from '@angular/core';
import { CardModule } from 'primeng/card';
import { TagModule } from 'primeng/tag';
import { AuthService, HealthResponse } from 'shared';

@Component({
  selector: 'app-root',
  imports: [CardModule, TagModule],
  template: `
    <div class="storefront-shell">
      <p-card header="Vape Storefront" subheader="Customer E-commerce Portal (18+ Only)">
        <p class="intro">
          Storefront shell is connected and ready for Milestone 4 (18+ age gate, product catalog,
          cart, guest checkout, payment proof upload, and order tracking).
        </p>

        @if (health(); as h) {
          <p-tag [value]="'API ' + h.status.toUpperCase() + ' (' + h.database + ')'" severity="success" />
        } @else {
          <p-tag value="Checking API..." severity="secondary" />
        }
      </p-card>
    </div>
  `,
  styles: `
    .storefront-shell {
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 1.5rem;
    }

    .intro {
      margin: 0 0 1rem;
      max-width: 520px;
      line-height: 1.5;
      color: #475569;
    }
  `,
})
export class App implements OnInit {
  private readonly authService = inject(AuthService);
  readonly health = signal<HealthResponse | null>(null);

  ngOnInit(): void {
    this.authService.checkHealth().subscribe({
      next: (res) => this.health.set(res),
      error: () => this.health.set(null),
    });
  }
}
