import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', loadComponent: () => import('./pages/shop/shop.component').then((m) => m.ShopComponent) },
  { path: 'checkout', loadComponent: () => import('./pages/checkout/checkout.component').then((m) => m.CheckoutComponent) },
  { path: 'track', loadComponent: () => import('./pages/track/track.component').then((m) => m.TrackComponent) },
  { path: 'track/:token', loadComponent: () => import('./pages/track/track.component').then((m) => m.TrackComponent) },
  { path: '**', redirectTo: '' },
];
