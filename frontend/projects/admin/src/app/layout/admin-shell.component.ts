import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { TagModule } from 'primeng/tag';
import { AuthService } from 'shared';

interface NavItem {
  label: string;
  icon: string;
  route?: string;
  badge?: string;
}

@Component({
  selector: 'app-admin-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, ButtonModule, TagModule],
  template: `
    <div class="shell" [class.sidebar-open]="mobileMenuOpen()">
      <aside class="sidebar">
        <div class="sidebar-brand">
          <i class="pi pi-shop"></i>
          <span>Vape System</span>
        </div>

        <nav class="nav">
          @for (item of navItems; track item.label) {
            @if (item.route) {
              <a
                [routerLink]="item.route"
                routerLinkActive="active"
                [routerLinkActiveOptions]="{ exact: true }"
                class="nav-item"
                (click)="mobileMenuOpen.set(false)"
              >
                <i [class]="item.icon"></i>
                <span>{{ item.label }}</span>
              </a>
            } @else {
              <div class="nav-item disabled" title="Upcoming milestone">
                <i [class]="item.icon"></i>
                <span>{{ item.label }}</span>
                @if (item.badge) {
                  <span class="nav-badge">{{ item.badge }}</span>
                }
              </div>
            }
          }
        </nav>
      </aside>

      <div class="main-area">
        <header class="topbar">
          <div class="topbar-left">
            <p-button
              icon="pi pi-bars"
              [text]="true"
              severity="secondary"
              styleClass="mobile-toggle"
              (onClick)="mobileMenuOpen.set(!mobileMenuOpen())"
            />
            <span class="page-title">Owner Dashboard</span>
          </div>

          <div class="topbar-right">
            @if (user(); as currentUser) {
              <div class="user-info">
                <span class="user-name">{{ currentUser.name }}</span>
                @for (role of currentUser.roles; track role) {
                  <p-tag [value]="role.toUpperCase()" severity="success" />
                }
              </div>
            }
            <p-button
              label="Logout"
              icon="pi pi-sign-out"
              severity="secondary"
              [outlined]="true"
              size="small"
              [loading]="loggingOut()"
              (onClick)="onLogout()"
            />
          </div>
        </header>

        <main class="content">
          <router-outlet />
        </main>
      </div>
    </div>
  `,
  styles: `
    .shell {
      display: flex;
      min-height: 100vh;
    }

    .sidebar {
      width: 248px;
      background: var(--sidebar-bg);
      color: var(--sidebar-text);
      display: flex;
      flex-direction: column;
      flex-shrink: 0;
    }

    .sidebar-brand {
      height: 60px;
      display: flex;
      align-items: center;
      gap: 0.75rem;
      padding: 0 1.25rem;
      font-size: 1.1rem;
      font-weight: 700;
      color: #f8fafc;
      border-bottom: 1px solid rgba(148, 163, 184, 0.15);

      i {
        color: #34d399;
        font-size: 1.25rem;
      }
    }

    .nav {
      padding: 1rem 0.75rem;
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
    }

    .nav-item {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      padding: 0.65rem 0.85rem;
      border-radius: 8px;
      color: var(--sidebar-text);
      text-decoration: none;
      font-size: 0.9rem;
      transition: background 0.15s ease;

      &:hover:not(.disabled) {
        background: var(--sidebar-active);
        color: #ffffff;
      }

      &.active {
        background: rgba(16, 185, 129, 0.18);
        color: #34d399;
        font-weight: 600;
      }

      &.disabled {
        opacity: 0.55;
        cursor: default;
      }
    }

    .nav-badge {
      margin-left: auto;
      font-size: 0.7rem;
      padding: 0.1rem 0.4rem;
      border-radius: 999px;
      background: rgba(148, 163, 184, 0.2);
      color: #cbd5e1;
    }

    .main-area {
      flex: 1;
      display: flex;
      flex-direction: column;
      min-width: 0;
    }

    .topbar {
      height: 60px;
      background: var(--surface-card);
      border-bottom: 1px solid var(--surface-border);
      padding: 0 1.25rem;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
    }

    .topbar-left,
    .topbar-right {
      display: flex;
      align-items: center;
      gap: 0.75rem;
    }

    .page-title {
      font-weight: 600;
      font-size: 1rem;
    }

    .user-info {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }

    .user-name {
      font-size: 0.9rem;
      font-weight: 500;
      color: var(--text-secondary);
    }

    .content {
      padding: 1.5rem;
      flex: 1;
    }

    ::ng-deep .mobile-toggle {
      display: none !important;
    }

    @media (max-width: 768px) {
      .sidebar {
        position: fixed;
        inset: 0 auto 0 0;
        z-index: 100;
        transform: translateX(-100%);
        transition: transform 0.2s ease;
      }

      .shell.sidebar-open .sidebar {
        transform: translateX(0);
      }

      ::ng-deep .mobile-toggle {
        display: inline-flex !important;
      }

      .user-name {
        display: none;
      }
    }
  `,
})
export class AdminShellComponent {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  readonly user = this.authService.user;
  readonly mobileMenuOpen = signal(false);
  readonly loggingOut = signal(false);

  readonly navItems: NavItem[] = [
    { label: 'Dashboard', icon: 'pi pi-home', route: '/' },
    { label: 'Catalog', icon: 'pi pi-box', badge: 'M2' },
    { label: 'Inventory', icon: 'pi pi-warehouse', badge: 'M2' },
    { label: 'Suppliers & Purchases', icon: 'pi pi-truck', badge: 'M2' },
    { label: 'In-Store POS', icon: 'pi pi-calculator', badge: 'M3' },
    { label: 'Online Orders', icon: 'pi pi-shopping-bag', badge: 'M5' },
    { label: 'Customers', icon: 'pi pi-users', badge: 'M5' },
    { label: 'Reports', icon: 'pi pi-chart-bar', badge: 'M5' },
    { label: 'AI Assistant', icon: 'pi pi-sparkles', badge: 'M8' },
    { label: 'Settings', icon: 'pi pi-cog', badge: 'M2' },
  ];

  onLogout(): void {
    this.loggingOut.set(true);
    this.authService.logout().subscribe(() => {
      this.loggingOut.set(false);
      void this.router.navigate(['/login']);
    });
  }
}
