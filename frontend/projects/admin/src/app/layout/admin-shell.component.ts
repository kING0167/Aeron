import { Component, HostListener, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { ToastModule } from 'primeng/toast';
import { AdminNotification, AuthService, resolveRuntimeStorefrontUrl } from 'shared';
import { AiStateService } from '../services/ai-state.service';
import { LiveGpsService } from '../services/live-gps.service';
import { NotificationStateService } from '../services/notification-state.service';

interface NavItem {
  label: string;
  icon: string;
  route: string;
  exact?: boolean;
  badgeKey?: 'orders' | 'inventory';
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

@Component({
  selector: 'app-admin-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, ButtonModule, ConfirmDialogModule, ToastModule],
  template: `
    <p-toast position="top-right" [style]="{ top: '74px', right: '16px', maxWidth: 'calc(100vw - 2rem)' }" />
    <p-confirmdialog [style]="{ width: '440px', maxWidth: '94vw' }" />
    <div class="shell" [class.sidebar-open]="mobileMenuOpen()">
      @if (mobileMenuOpen()) {
        <div class="mobile-backdrop" (click)="mobileMenuOpen.set(false)"></div>
      }

      <aside class="sidebar" [attr.aria-label]="'Admin navigation'">
        <div class="sidebar-brand">
          <div class="brand-left">
            <span class="brand-mark" aria-hidden="true">
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none">
                <path d="M12 2.5L21 20.5H16.8L12 10.6L7.2 20.5H3L12 2.5Z" fill="currentColor" />
                <path d="M9.4 16.5H14.6L15.7 19H8.3L9.4 16.5Z" fill="#D4AF37" />
              </svg>
            </span>
            <div>
              <div class="brand-name">Aeron</div>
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
                  <span class="nav-label">{{ item.label }}</span>
                  @if (item.badgeKey === 'orders' && notifState.ordersAttentionCount() > 0) {
                    <span
                      class="nav-badge nav-badge-orders mono"
                      [attr.aria-label]="notifState.ordersAttentionCount() + ' pending online orders'"
                    >
                      {{ notifState.ordersAttentionCount() > 99 ? '99+' : notifState.ordersAttentionCount() }}
                    </span>
                  }
                  @if (item.badgeKey === 'inventory' && notifState.lowStockCount() > 0) {
                    <span
                      class="nav-badge nav-badge-stock mono"
                      [attr.aria-label]="notifState.lowStockCount() + ' low-stock items'"
                    >
                      {{ notifState.lowStockCount() > 99 ? '99+' : notifState.lowStockCount() }}
                    </span>
                  }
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
            @if (liveGps.sharingOrders(); as activeList) {
              @if (activeList.length === 1) {
                <a
                  [routerLink]="['/orders']"
                  [queryParams]="{ orderId: activeList[0].id }"
                  class="gps-live-chip"
                  aria-label="Live GPS tracking active for 1 order"
                >
                  <span class="gps-live-dot" aria-hidden="true"></span>
                  <span class="live-full">GPS Live · {{ activeList[0].order_number }}</span>
                  <span class="live-short">GPS Live</span>
                </a>
              } @else if (activeList.length > 1) {
                <a
                  [routerLink]="['/orders']"
                  class="gps-live-chip"
                  [attr.aria-label]="'Live GPS tracking active for ' + activeList.length + ' orders'"
                >
                  <span class="gps-live-dot" aria-hidden="true"></span>
                  <span class="live-full">GPS Live · {{ activeList.length }} orders</span>
                  <span class="live-short">GPS ({{ activeList.length }})</span>
                </a>
              }
            }
            @if (aiState.sending()) {
              <a routerLink="/ai" class="ai-busy-chip" aria-label="AI Assistant is processing in background">
                <i class="pi pi-spin pi-spinner" aria-hidden="true"></i>
                <span class="live-full">AI Processing...</span>
                <span class="live-short">AI...</span>
              </a>
            }
          </div>

          <div class="topbar-right">
            <!-- In-App Notification Bell -->
            <div class="notif-wrap" (click)="$event.stopPropagation()">
              <button
                type="button"
                class="bell-btn"
                [class.has-unread]="notifState.unreadCount() > 0"
                [attr.aria-expanded]="notifOpen()"
                aria-label="Store notifications"
                (click)="toggleNotifPanel()"
              >
                <i class="pi pi-bell" aria-hidden="true"></i>
                @if (notifState.unreadCount() > 0) {
                  <span class="bell-badge mono">
                    {{ notifState.unreadCount() > 9 ? '9+' : notifState.unreadCount() }}
                  </span>
                }
              </button>

              @if (notifOpen()) {
                <div class="notif-panel" role="dialog" aria-label="Notifications">
                  <div class="notif-head">
                    <div class="notif-head-left">
                      <strong>Notifications</strong>
                      @if (notifState.unreadCount() > 0) {
                        <span class="notif-pill mono">{{ notifState.unreadCount() }} new</span>
                      }
                    </div>
                    <div class="notif-head-actions">
                      <button
                        type="button"
                        class="notif-icon-btn"
                        [title]="notifState.soundEnabled() ? 'Mute chime' : 'Enable chime'"
                        [attr.aria-label]="notifState.soundEnabled() ? 'Mute notification sound' : 'Enable notification sound'"
                        (click)="notifState.toggleSound()"
                      >
                        <i [class]="notifState.soundEnabled() ? 'pi pi-volume-up' : 'pi pi-volume-off'" aria-hidden="true"></i>
                      </button>
                      @if (notifState.unreadCount() > 0) {
                        <button type="button" class="notif-text-btn" (click)="notifState.markAllRead()">
                          Mark all read
                        </button>
                      }
                    </div>
                  </div>

                  <div class="notif-list">
                    @for (n of notifState.notifications(); track n.id) {
                      <div
                        class="notif-item"
                        [class.unread]="!n.read_at"
                        role="button"
                        tabindex="0"
                        (click)="openNotification(n)"
                        (keyup.enter)="openNotification(n)"
                      >
                        <span class="notif-type-icon" [class]="'sev-' + n.severity" aria-hidden="true">
                          <i [class]="notifIcon(n.type)"></i>
                        </span>
                        <div class="notif-body">
                          <div class="notif-title-row">
                            <span class="notif-title">{{ n.title }}</span>
                            @if (!n.read_at) {
                              <span class="unread-dot" aria-label="Unread"></span>
                            }
                          </div>
                          <p class="notif-desc">{{ n.body }}</p>
                          <span class="notif-time">{{ relativeTime(n.created_at) }}</span>
                        </div>
                        <button
                          type="button"
                          class="notif-dismiss"
                          aria-label="Dismiss notification"
                          (click)="dismissNotification($event, n.id)"
                        >
                          <i class="pi pi-times" aria-hidden="true"></i>
                        </button>
                      </div>
                    } @empty {
                      <div class="notif-empty">
                        <i class="pi pi-check-circle" aria-hidden="true"></i>
                        <strong>All caught up</strong>
                        <span>New online orders, payment proofs, and low-stock alerts will appear here.</span>
                      </div>
                    }
                  </div>

                  @if (hasReadNotifications()) {
                    <div class="notif-foot">
                      <button type="button" class="notif-text-btn muted-btn" (click)="notifState.clearRead()">
                        Clear read notifications
                      </button>
                    </div>
                  }
                </div>
              }
            </div>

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
      background: #141418;
      border: 1px solid rgba(212, 175, 55, 0.45);
      color: #f8fafc;
      display: inline-flex; align-items: center; justify-content: center;
      flex-shrink: 0;
    }

    .brand-name { font-weight: 700; font-size: 1.02rem; letter-spacing: 0.08em; text-transform: uppercase; color: #f8fafc; line-height: 1.15; }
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

    .nav-label { flex: 1; min-width: 0; }

    .nav-badge {
      min-width: 22px;
      height: 20px;
      padding: 0 6px;
      border-radius: 999px;
      font-size: 0.7rem;
      font-weight: 700;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      line-height: 1;
    }

    .nav-badge-orders {
      background: #ef4444;
      color: #ffffff;
      box-shadow: 0 0 0 2px rgba(239, 68, 68, 0.22);
    }

    .nav-badge-stock {
      background: #f59e0b;
      color: #111827;
    }

    @media (hover: hover) and (pointer: fine) {
      .nav-item:hover:not(.active) { background: var(--sidebar-hover); color: #f8fafc; }
      .store-link:hover { background: rgba(255, 255, 255, 0.08); color: #ffffff; }
      .bell-btn:hover { background: #f1f5f9; border-color: #cbd5e1; color: #0f172a; }
      .notif-item:hover { background: #f8fafc; }
      .notif-icon-btn:hover { background: #f1f5f9; color: #0f172a; }
      .notif-dismiss:hover { background: #fee2e2; color: #dc2626; }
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
    .live-short { display: none; }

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

    .gps-live-chip {
      display: inline-flex;
      align-items: center;
      gap: 0.45rem;
      padding: 0.32rem 0.75rem;
      border-radius: 999px;
      background: #ecfdf5;
      border: 1px solid #6ee7b7;
      color: #065f46;
      font-size: 0.78rem;
      font-weight: 600;
      text-decoration: none;
      white-space: nowrap;
    }

    .gps-live-dot {
      width: 8px;
      height: 8px;
      border-radius: 999px;
      background: #10b981;
      box-shadow: 0 0 0 3px rgba(16, 185, 129, 0.28);
      flex-shrink: 0;
    }

    /* Notification Bell & Popover */
    .notif-wrap { position: relative; }

    .bell-btn {
      position: relative;
      width: 38px;
      height: 38px;
      border-radius: 10px;
      border: 1px solid var(--surface-border);
      background: #ffffff;
      color: #475569;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      transition: background-color 150ms ease, border-color 150ms ease, color 150ms ease;

      i { font-size: 1rem; }

      &.has-unread {
        color: #1e40af;
        border-color: #bfdbfe;
        background: #eff6ff;
      }
    }

    .bell-badge {
      position: absolute;
      top: -5px;
      right: -5px;
      min-width: 19px;
      height: 19px;
      padding: 0 5px;
      border-radius: 999px;
      background: #ef4444;
      color: #ffffff;
      font-size: 0.66rem;
      font-weight: 700;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border: 2px solid #ffffff;
      line-height: 1;
    }

    .notif-panel {
      position: absolute;
      top: calc(100% + 10px);
      right: 0;
      width: 380px;
      max-width: calc(100vw - 1.5rem);
      background: #ffffff;
      border: 1px solid var(--surface-border);
      border-radius: 14px;
      box-shadow: 0 20px 45px -15px rgba(15, 23, 42, 0.22);
      overflow: hidden;
      z-index: 60;
    }

    .notif-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
      padding: 0.85rem 1rem;
      border-bottom: 1px solid var(--surface-border);
      background: #f8fafc;
    }

    .notif-head-left {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      strong { font-size: 0.92rem; color: var(--text-primary); }
    }

    .notif-pill {
      padding: 0.12rem 0.48rem;
      border-radius: 999px;
      background: #fee2e2;
      color: #b91c1c;
      font-size: 0.7rem;
      font-weight: 700;
    }

    .notif-head-actions { display: flex; align-items: center; gap: 0.35rem; }

    .notif-icon-btn {
      width: 30px;
      height: 30px;
      border-radius: 8px;
      border: 1px solid transparent;
      background: transparent;
      color: #64748b;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
    }

    .notif-text-btn {
      border: none;
      background: transparent;
      color: #1e40af;
      font-size: 0.76rem;
      font-weight: 600;
      padding: 0.25rem 0.45rem;
      border-radius: 6px;
      cursor: pointer;

      &.muted-btn { color: #64748b; }
    }

    .notif-list {
      max-height: 380px;
      overflow-y: auto;
      overscroll-behavior: contain;
    }

    .notif-item {
      display: flex;
      align-items: flex-start;
      gap: 0.7rem;
      padding: 0.8rem 0.95rem;
      border-bottom: 1px solid #f1f5f9;
      cursor: pointer;
      transition: background-color 140ms ease;

      &:last-child { border-bottom: none; }
      &.unread { background: #f8fbff; }
    }

    .notif-type-icon {
      width: 34px;
      height: 34px;
      border-radius: 10px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      font-size: 0.9rem;
      margin-top: 0.1rem;

      &.sev-info { background: #dbeafe; color: #1d4ed8; }
      &.sev-warn { background: #fef3c7; color: #b45309; }
      &.sev-danger { background: #fee2e2; color: #b91c1c; }
      &.sev-success { background: #dcfce7; color: #15803d; }
    }

    .notif-body { flex: 1; min-width: 0; }
    .notif-title-row { display: flex; align-items: center; gap: 0.4rem; }
    .notif-title { font-size: 0.84rem; font-weight: 600; color: var(--text-primary); line-height: 1.3; }
    .unread-dot { width: 7px; height: 7px; border-radius: 999px; background: #2563eb; flex-shrink: 0; }
    .notif-desc { margin: 0.2rem 0 0.25rem; font-size: 0.78rem; color: var(--text-secondary); line-height: 1.4; }
    .notif-time { font-size: 0.71rem; color: #94a3b8; font-weight: 500; }

    .notif-dismiss {
      width: 26px;
      height: 26px;
      border-radius: 6px;
      border: none;
      background: transparent;
      color: #94a3b8;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      cursor: pointer;
      font-size: 0.72rem;
    }

    .notif-empty {
      padding: 2.25rem 1.25rem;
      text-align: center;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0.35rem;
      i { font-size: 1.6rem; color: #10b981; margin-bottom: 0.2rem; }
      strong { font-size: 0.92rem; color: var(--text-primary); }
      span { font-size: 0.79rem; color: var(--text-secondary); line-height: 1.45; max-width: 260px; }
    }

    .notif-foot {
      padding: 0.55rem 0.85rem;
      border-top: 1px solid var(--surface-border);
      background: #f8fafc;
      text-align: center;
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

    @media (max-width: 520px) {
      .notif-panel {
        position: fixed;
        top: calc(64px + env(safe-area-inset-top, 0px));
        left: 0.75rem;
        right: 0.75rem;
        width: auto;
        max-width: none;
      }
    }
  `,
})
export class AdminShellComponent implements OnInit, OnDestroy {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  readonly aiState = inject(AiStateService);
  readonly liveGps = inject(LiveGpsService);
  readonly notifState = inject(NotificationStateService);

  readonly user = this.authService.user;
  readonly mobileMenuOpen = signal(false);
  readonly notifOpen = signal(false);
  readonly loggingOut = signal(false);
  readonly storefrontUrl = resolveRuntimeStorefrontUrl();

  readonly navGroups: NavGroup[] = [
    {
      title: 'Operations',
      items: [
        { label: 'Dashboard', icon: 'pi pi-home', route: '/', exact: true },
        { label: 'In-Store POS', icon: 'pi pi-calculator', route: '/pos' },
        { label: 'Orders & Delivery', icon: 'pi pi-shopping-bag', route: '/orders', badgeKey: 'orders' },
      ],
    },
    {
      title: 'Catalog & Stock',
      items: [
        { label: 'Catalog', icon: 'pi pi-box', route: '/catalog' },
        { label: 'Inventory & Stocktake', icon: 'pi pi-warehouse', route: '/inventory', badgeKey: 'inventory' },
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

  ngOnInit(): void {
    this.notifState.start();
    this.liveGps.restoreIfActive();
  }

  ngOnDestroy(): void {
    this.notifState.stop();
  }

  @HostListener('document:click')
  onDocumentClick(): void {
    if (this.notifOpen()) {
      this.notifOpen.set(false);
    }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.notifOpen.set(false);
  }

  toggleNotifPanel(): void {
    const next = !this.notifOpen();
    this.notifOpen.set(next);
    if (next) {
      this.notifState.refresh(false);
    }
  }

  openNotification(item: AdminNotification): void {
    this.notifState.markRead(item);
    this.notifOpen.set(false);

    if (item.route === '/orders' && item.meta?.['order_id']) {
      void this.router.navigate(['/orders'], { queryParams: { orderId: item.meta['order_id'] } });
      return;
    }

    if (item.route === '/inventory') {
      void this.router.navigate(['/inventory'], { queryParams: { lowStock: '1' } });
      return;
    }

    void this.router.navigate([item.route || '/']);
  }

  dismissNotification(event: Event, id: number): void {
    event.stopPropagation();
    this.notifState.dismiss(id);
  }

  hasReadNotifications(): boolean {
    return this.notifState.notifications().some((n) => Boolean(n.read_at));
  }

  notifIcon(type: string): string {
    switch (type) {
      case 'payment_proof':
        return 'pi pi-wallet';
      case 'new_order':
        return 'pi pi-shopping-bag';
      case 'order_cancelled':
        return 'pi pi-times-circle';
      case 'low_stock':
        return 'pi pi-exclamation-triangle';
      default:
        return 'pi pi-bell';
    }
  }

  relativeTime(iso: string): string {
    const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
    if (diffSec < 45) return 'Just now';
    const min = Math.floor(diffSec / 60);
    if (min < 60) return `${min}m ago`;
    const hr = Math.floor(min / 60);
    if (hr < 24) return `${hr}h ago`;
    const day = Math.floor(hr / 24);
    return `${day}d ago`;
  }

  onLogout(): void {
    this.loggingOut.set(true);
    this.notifState.stop();
    this.liveGps.stopAll(false);
    this.authService.logout().subscribe(() => {
      this.loggingOut.set(false);
      void this.router.navigate(['/login']);
    });
  }
}
