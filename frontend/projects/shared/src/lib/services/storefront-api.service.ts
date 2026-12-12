import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL } from '../api.config';
import { Category, Product, StoreSettings } from '../models/domain.models';

@Injectable({ providedIn: 'root' })
export class StorefrontApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${inject(API_BASE_URL)}/storefront`;

  getPublicSettings(): Observable<{ settings: StoreSettings }> {
    return this.http.get<{ settings: StoreSettings }>(`${this.base}/settings`);
  }

  getCatalog(categoryId?: number, search = ''): Observable<{ categories: Category[]; products: Product[] }> {
    let params = new HttpParams();
    if (categoryId) params = params.set('category_id', String(categoryId));
    if (search) params = params.set('search', search);
    return this.http.get<{ categories: Category[]; products: Product[] }>(`${this.base}/catalog`, { params });
  }

  checkout(formData: FormData): Observable<{ data: any; tracking_token: string }> {
    return this.http.post<{ data: any; tracking_token: string }>(`${this.base}/checkout`, formData);
  }

  lookupOrder(orderNumber: string, phone: string): Observable<{ data: any }> {
    return this.http.get<{ data: any }>(`${this.base}/orders/lookup`, {
      params: { order_number: orderNumber, phone },
    });
  }

  trackByToken(token: string): Observable<{ data: any }> {
    return this.http.get<{ data: any }>(`${this.base}/orders/${token}`);
  }

  cancelOrder(token: string, reason?: string): Observable<{ data: any }> {
    return this.http.post<{ data: any }>(`${this.base}/orders/${token}/cancel`, { reason });
  }

  getDeliveryLocation(token: string): Observable<{
    order_status: string;
    destination: { latitude: number | null; longitude: number | null; address: string };
    rider: { latitude: number; longitude: number; accuracy?: number; recorded_at: string } | null;
  }> {
    return this.http.get<any>(`${this.base}/orders/${token}/location`);
  }

  optOutSms(phone: string): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.base}/sms/opt-out`, { phone });
  }
}
