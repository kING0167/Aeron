import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { ToastModule } from 'primeng/toast';
import { AuthService } from 'shared';
import { AiStateService } from '../services/ai-state.service';

interface NavGroup {
  title: string;
  items: Array<{ label: string; icon: string; route: string; exact?: boolean }>;
}

@Component({
  selector: 'app-admin-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, ButtonModule, ConfirmDialogModule, ToastModule],
  template: `
    <p-toast position="top-right" />
    <p-confirmdialog [style]="{ width: '440px', maxWidth: '94vw' }" />
    <div class="shell" [class.sidebar-open]="mobileMenuOpen()">
      @if (mobileMenuOpen()) {
        <div class="mobile-backdrop" (click)="mobileMenuOpen.set(false)"></div>
      }

      <aside class="sidebar" [attr.aria-label]="'Admin navigation'">
        <div class="sidebar-brand">
          <div class="brand-left">
            <span class="brand-mark">VH</span>
            <div>
              <div class="brand-name">Vape Hub Ops</div>
              <div class="brand-sub">Admin &amp; POS</div>
            </div>
          </div>
          <button
            type="button"
            class="drawer-close"
            aria-label="Close navigation menu"
            (click)="mobileMenuOpen.set(false)"
          >
            <i class="pi pi-times" aria-hidden="true"></i>
          </button>
        </div>

        <nav class="nav">
          @for (group of navGroups; track group.title) {
            <div class="nav-group">
              <div class="group-title">{{ group.title }}</div>
              @for (item of group.items; track item.route) {
                <a
                  [routerLink]="item.route"
                  routerLinkActive="active"
                  [routerLinkActiveOptions]="{ exact: !!item.exact }"
                  class="nav-item"
                  (click)="mobileMenuOpen.set(false)"
                >
                  <i [class]="item.icon" aria-hidden="true"></i>
                  <span>{{ item.label }}</span>
                </a>
              }
            </div>
          }
        </nav>

        <div class="sidebar-foot">
          <a [href]="storefrontUrl" target="_blank" rel="noopener" class="store-link">
            <i class="pi pi-external-link" aria-hidden="true"></i>
            <span>Open Storefront</span>
          </a>
        </div>
      </aside>

      <div class="main-area">
        <header class="topbar">
          <div class="topbar-left">
            <p-button
              icon="pi pi-bars"
              [text]="true"
              severity="secondary"
              styleClass="mobile-toggle"
              ariaLabel="Open navigation menu"
              (onClick)="mobileMenuOpen.set(true)"
            />
            <div class="live-chip">
              <span class="live-dot" aria-hidden="true"></span>
              <span class="live-full">Main Store · Live Sync</span>
              <span class="live-short">Live Sync</span>
            </div>
            @if (aiState.sending()) {
              <a routerLink="/ai" class="ai-busy-chip" aria-label="AI Assistant is processing in background">
                <i class="pi pi-spin pi-spinner" aria-hidden="true"></i>
                <span class="live-full">AI Processing...</span>
                <span class="live-short">AI...</span>
              </a>
            }
          </div>

          <div class="topbar-right">
            @if (user(); as currentUser) {
              <div class="user-pill">
                <span class="avatar" aria-hidden="true">{{ currentUser.name.slice(0, 1).toUpperCase() }}</span>
                <div class="user-meta">
                  <span class="user-name">{{ currentUser.name }}</span>
                  <span class="user-role">{{ currentUser.roles[0] || 'owner' }}</span>
                </div>
              </div>
            }
            <p-button
              label="Logout"
              icon="pi pi-sign-out"
              severity="secondary"
              [outlined]="true"
              size="small"
              styleClass="logout-btn"
              ariaLabel="Logout"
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
    .shell { display: flex; min-height: 100dvh; }

    .sidebar {
      width: 256px;
      background: var(--sidebar-bg);
      color: var(--sidebar-text);
      display: flex;
      flex-direction: column;
      flex-shrink: 0;
      border-right: 1px solid var(--sidebar-border);
    }

    .sidebar-brand {
      min-height: 64px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      padding: calc(0.5rem + env(safe-area-inset-top, 0px)) 1rem 0.5rem 1.2rem;
      border-bottom: 1px solid var(--sidebar-border);
    }

    .brand-left { display: flex; align-items: center; gap: 0.75rem; }

    .brand-mark {
      width: 34px; height: 34px; border-radius: 9px;
      background: linear-gradient(135deg, #2563eb 0%, #1e40af 100%);
      color: #ffffff; font-family: var(--font-mono); font-weight: 700; font-size: 0.9rem;
      display: inline-flex; align-items: center; justify-content: center;
    }

    .brand-name { font-weight: 700; font-size: 0.98rem; color: #f8fafc; line-height: 1.15; }
    .brand-sub { font-size: 0.72rem; color: #94a3b8; }

    .drawer-close {
      display: none;
      width: 40px;
      height: 40px;
      border-radius: 9px;
      border: 1px solid rgba(148, 163, 184, 0.25);
      background: rgba(255, 255, 255, 0.06);
      color: #e2e8f0;
      align-items: center;
      justify-content: center;
    }

    .nav {
      padding: 1rem 0.75rem;
      display: flex;
      flex-direction: column;
      gap: 1.15rem;
      flex: 1;
      overflow-y: auto;
      overscroll-behavior: contain;
    }

    .nav-group { display: flex; flex-direction: column; gap: 0.2rem; }
    .group-title { font-size: 0.68rem; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; color: #64748b; padding: 0 0.75rem 0.25rem; }

    .nav-item {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      min-height: 42px;
      padding: 0.55rem 0.85rem;
      border-radius: 9px;
      border: 1px solid transparent;
      color: var(--sidebar-text);
      text-decoration: none;
      font-size: 0.88rem;
      font-weight: 500;
      transition: background-color 150ms ease, color 150ms ease, border-color 150ms ease;

      &.active {
        background: var(--sidebar-active-bg);
        border-color: var(--sidebar-active-border);
        color: var(--sidebar-active-text);
        font-weight: 600;
      }
    }

    @media (hover: hover) and (pointer: fine) {
      .nav-item:hover:not(.active) { background: var(--sidebar-hover); color: #f8fafc; }
      .store-link:hover { background: rgba(255, 255, 255, 0.08); color: #ffffff; }
    }

    .sidebar-foot {
      padding: 0.85rem 0.85rem calc(0.85rem + env(safe-area-inset-bottom, 0px));
      border-top: 1px solid var(--sidebar-border);
    }

    .store-link {
      display: flex; align-items: center; justify-content: center; gap: 0.5rem; min-height: 42px;
      border-radius: 9px; border: 1px solid rgba(148, 163, 184, 0.22); color: #cbd5e1;
      text-decoration: none; font-size: 0.82rem; font-weight: 600;
    }

    .main-area { flex: 1; display: flex; flex-direction: column; min-width: 0; }

    .topbar {
      min-height: 62px;
      background: rgba(255, 255, 255, 0.92);
      backdrop-filter: blur(10px);
      -webkit-backdrop-filter: blur(10px);
      border-bottom: 1px solid var(--surface-border);
      padding: calc(0.45rem + env(safe-area-inset-top, 0px)) 1.25rem 0.45rem;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      position: sticky;
      top: 0;
      z-index: 30;
    }

    .topbar-left, .topbar-right { display: flex; align-items: center; gap: 0.65rem; min-width: 0; }

    .live-chip {
      display: inline-flex;
      align-items: center;
      gap: 0.45rem;
      padding: 0.32rem 0.75rem;
      border-radius: 999px;
      background: #ecfdf5;
      border: 1px solid #a7f3d0;
      color: #065f46;
      font-size: 0.78rem;
      font-weight: 600;
      white-space: nowrap;
    }

    .live-short { display: none; }
    .live-dot { width: 7px; height: 7px; border-radius: 999px; background: #10b981; flex-shrink: 0; }

    .ai-busy-chip {
      display: inline-flex;
      align-items: center;
      gap: 0.45rem;
      padding: 0.32rem 0.75rem;
      border-radius: 999px;
      background: #eff6ff;
      border: 1px solid #bfdbfe;
      color: #1e40af;
      font-size: 0.78rem;
      font-weight: 600;
      text-decoration: none;
      white-space: nowrap;
    }

    .user-pill { display: flex; align-items: center; gap: 0.55rem; }
    .avatar {
      width: 34px; height: 34px; border-radius: 999px; background: #dbeafe; color: #1e40af;
      font-weight: 700; font-size: 0.85rem; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0;
    }
    .user-meta { display: flex; flex-direction: column; line-height: 1.2; }
    .user-name { font-size: 0.85rem; font-weight: 600; color: var(--text-primary); }
    .user-role { font-size: 0.74rem; font-weight: 600; color: var(--text-secondary); text-transform: uppercase; letter-spacing: 0.04em; }

    .content { padding: 1.4rem 1.5rem calc(2rem + env(safe-area-inset-bottom, 0px)); flex: 1; max-width: 1480px; width: 100%; margin: 0 auto; }
    .mobile-backdrop { display: none; }
    ::ng-deep .mobile-toggle { display: none !important; }

    @media (max-width: 820px) {
      .sidebar {
        position: fixed;
        inset: 0 auto 0 0;
        height: 100dvh;
        width: min(280px, 84vw);
        z-index: 100;
        transform: translateX(-100%);
        transition: transform 240ms var(--ease-drawer);
      }

      .drawer-close { display: inline-flex; }
      .shell.sidebar-open .sidebar { transform: translateX(0); }

      .mobile-backdrop {
        display: block;
        position: fixed;
        inset: 0;
        background: rgba(15, 23, 42, 0.5);
        z-index: 90;
      }

      ::ng-deep .mobile-toggle { display: inline-flex !important; min-width: 42px; min-height: 42px; }
      .topbar { padding-inline: 0.75rem; }
      .live-full { display: none; }
      .live-short { display: inline; }
      .user-meta { display: none; }
      .content { padding: 1rem 0.9rem calc(2rem + env(safe-area-inset-bottom, 0px)); }
    }
  `,
})
export class AdminShellComponent {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  readonly aiState = inject(AiStateService);

  readonly user = this.authService.user;
  readonly mobileMenuOpen = signal(false);
  readonly loggingOut = signal(false);
  readonly storefrontUrl = `http://${window.location.hostname}:4200`;

  readonly navGroups: NavGroup[] = [
    {
      title: 'Operations',
      items: [
        { label: 'Dashboard', icon: 'pi pi-home', route: '/', exact: true },
        { label: 'In-Store POS', icon: 'pi pi-calculator', route: '/pos' },
        { label: 'Orders & Delivery', icon: 'pi pi-shopping-bag', route: '/orders' },
      ],
    },
    {
      title: 'Catalog & Stock',
      items: [
        { label: 'Catalog', icon: 'pi pi-box', route: '/catalog' },
        { label: 'Inventory & Stocktake', icon: 'pi pi-warehouse', route: '/inventory' },
        { label: 'Suppliers & Purchases', icon: 'pi pi-truck', route: '/purchasing' },
      ],
    },
    {
      title: 'Intelligence & Admin',
      items: [
        { label: 'Customers & Blocklist', icon: 'pi pi-users', route: '/customers' },
        { label: 'Expenses', icon: 'pi pi-receipt', route: '/expenses' },
        { label: 'Reports & SMS', icon: 'pi pi-chart-bar', route: '/reports' },
        { label: 'AI Assistant', icon: 'pi pi-sparkles', route: '/ai' },
        { label: 'Settings', icon: 'pi pi-cog', route: '/settings' },
      ],
    },
  ];

  onLogout(): void {
    this.loggingOut.set(true);
    this.authService.logout().subscribe(() => {
      this.loggingOut.set(false);
      void this.router.navigate(['/login']);
    });
  }
}
