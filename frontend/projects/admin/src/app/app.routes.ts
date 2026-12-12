import { Routes } from '@angular/router';
import { authGuard, guestGuard } from 'shared';
import { AdminShellComponent } from './layout/admin-shell.component';

export const routes: Routes = [
  {
    path: 'login',
    loadComponent: () => import('./pages/login/login.component').then((m) => m.LoginComponent),
    canActivate: [guestGuard],
  },
  {
    path: '',
    component: AdminShellComponent,
    canActivate: [authGuard],
    children: [
      { path: '', loadComponent: () => import('./pages/dashboard/dashboard.component').then((m) => m.DashboardComponent) },
      { path: 'pos', loadComponent: () => import('./pages/pos/pos.component').then((m) => m.PosComponent) },
      { path: 'orders', loadComponent: () => import('./pages/orders/orders.component').then((m) => m.OrdersComponent) },
      { path: 'catalog', loadComponent: () => import('./pages/catalog/catalog.component').then((m) => m.CatalogComponent) },
      { path: 'inventory', loadComponent: () => import('./pages/inventory/inventory.component').then((m) => m.InventoryComponent) },
      { path: 'purchasing', loadComponent: () => import('./pages/purchasing/purchasing.component').then((m) => m.PurchasingComponent) },
      { path: 'customers', loadComponent: () => import('./pages/customers/customers.component').then((m) => m.CustomersComponent) },
      { path: 'expenses', loadComponent: () => import('./pages/expenses/expenses.component').then((m) => m.ExpensesComponent) },
      { path: 'reports', loadComponent: () => import('./pages/reports/reports.component').then((m) => m.ReportsComponent) },
      { path: 'ai', loadComponent: () => import('./pages/ai-assistant/ai-assistant.component').then((m) => m.AiAssistantComponent) },
      { path: 'settings', loadComponent: () => import('./pages/settings/settings.component').then((m) => m.SettingsComponent) },
    ],
  },
  {
    path: '**',
    redirectTo: '',
  },
];
