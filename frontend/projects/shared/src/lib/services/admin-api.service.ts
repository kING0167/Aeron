import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL } from '../api.config';
import {
  AdminNotification,
  AdminNotificationsFeed,
  AiAction,
  AiConversation,
  Category,
  Customer,
  Expense,
  ExpensesResponse,
  InventoryRecord,
  Order,
  PaginatedResponse,
  PosShift,
  Product,
  ProductVariant,
  Purchase,
  PushStatusResponse,
  SmsLog,
  StockMovement,
  Stocktake,
  StoreSettings,
  Supplier,
} from '../models/domain.models';

@Injectable({ providedIn: 'root' })
export class AdminApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${inject(API_BASE_URL)}/admin`;

  // In-App Notifications & Sidebar Badges
  getNotifications(limit = 25): Observable<AdminNotificationsFeed> {
    return this.http.get<AdminNotificationsFeed>(`${this.base}/notifications`, {
      params: { limit },
    });
  }

  markNotificationRead(id: number): Observable<{ data: AdminNotification }> {
    return this.http.post<{ data: AdminNotification }>(`${this.base}/notifications/${id}/read`, {});
  }

  markAllNotificationsRead(): Observable<{ message: string; updated_count: number }> {
    return this.http.post<{ message: string; updated_count: number }>(`${this.base}/notifications/read-all`, {});
  }

  deleteNotification(id: number): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.base}/notifications/${id}`);
  }

  clearReadNotifications(): Observable<{ message: string; deleted_count: number }> {
    return this.http.delete<{ message: string; deleted_count: number }>(`${this.base}/notifications/clear-read`);
  }

  // Dashboard & Reports
  getDashboard(): Observable<{ data: Record<string, any> }> {
    return this.http.get<{ data: Record<string, any> }>(`${this.base}/dashboard`);
  }

  getSalesProfitReport(period = 'daily', from?: string, to?: string): Observable<{ data: any }> {
    let params = new HttpParams().set('period', period);
    if (from) params = params.set('from', from);
    if (to) params = params.set('to', to);
    return this.http.get<{ data: any }>(`${this.base}/reports/sales-profit`, { params });
  }

  getBestSellers(days = 30, limit = 10): Observable<{ data: any[] }> {
    return this.http.get<{ data: any[] }>(`${this.base}/reports/best-sellers`, {
      params: { days, limit },
    });
  }

  // Operating Expenses
  getExpenses(filters: { category?: string; from?: string; to?: string; search?: string } = {}): Observable<ExpensesResponse> {
    let params = new HttpParams().set('per_page', '50');
    if (filters.category) params = params.set('category', filters.category);
    if (filters.from) params = params.set('from', filters.from);
    if (filters.to) params = params.set('to', filters.to);
    if (filters.search) params = params.set('search', filters.search);
    return this.http.get<ExpensesResponse>(`${this.base}/expenses`, { params });
  }

  createExpense(body: Partial<Expense>): Observable<{ data: Expense }> {
    return this.http.post<{ data: Expense }>(`${this.base}/expenses`, body);
  }

  updateExpense(id: number, body: Partial<Expense>): Observable<{ data: Expense }> {
    return this.http.put<{ data: Expense }>(`${this.base}/expenses/${id}`, body);
  }

  deleteExpense(id: number): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.base}/expenses/${id}`);
  }

  // Categories
  getCategories(): Observable<{ data: Category[] }> {
    return this.http.get<{ data: Category[] }>(`${this.base}/categories`);
  }

  createCategory(body: Partial<Category>): Observable<{ data: Category }> {
    return this.http.post<{ data: Category }>(`${this.base}/categories`, body);
  }

  updateCategory(id: number, body: Partial<Category>): Observable<{ data: Category }> {
    return this.http.put<{ data: Category }>(`${this.base}/categories/${id}`, body);
  }

  deleteCategory(id: number): Observable<any> {
    return this.http.delete(`${this.base}/categories/${id}`);
  }

  // Products & Variants
  getProducts(search = ''): Observable<{ data: Product[] }> {
    let params = new HttpParams();
    if (search) params = params.set('search', search);
    return this.http.get<{ data: Product[] }>(`${this.base}/products`, { params });
  }

  createProduct(body: FormData | Record<string, any>): Observable<{ data: Product }> {
    return this.http.post<{ data: Product }>(`${this.base}/products`, body);
  }

  updateProduct(id: number, body: FormData | Record<string, any>): Observable<{ data: Product }> {
    return this.http.post<{ data: Product }>(`${this.base}/products/${id}`, body);
  }

  archiveProduct(id: number): Observable<any> {
    return this.http.delete(`${this.base}/products/${id}`);
  }

  addVariant(productId: number, body: Partial<ProductVariant>): Observable<{ data: ProductVariant }> {
    return this.http.post<{ data: ProductVariant }>(`${this.base}/products/${productId}/variants`, body);
  }

  updateVariant(variantId: number, body: Partial<ProductVariant>): Observable<{ data: ProductVariant }> {
    return this.http.put<{ data: ProductVariant }>(`${this.base}/variants/${variantId}`, body);
  }

  archiveVariant(variantId: number): Observable<any> {
    return this.http.delete(`${this.base}/variants/${variantId}`);
  }

  restoreVariant(variantId: number): Observable<{ message: string; data: ProductVariant }> {
    return this.http.post<{ message: string; data: ProductVariant }>(`${this.base}/variants/${variantId}/restore`, {});
  }

  forceDeleteVariant(variantId: number): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.base}/variants/${variantId}/force`);
  }

  // Inventory & Stocktakes
  getInventory(search = '', lowStockOnly = false): Observable<{ data: InventoryRecord[] }> {
    let params = new HttpParams();
    if (search) params = params.set('search', search);
    if (lowStockOnly) params = params.set('low_stock_only', '1');
    return this.http.get<{ data: InventoryRecord[] }>(`${this.base}/inventory`, { params });
  }

  getArchivedInventory(search = ''): Observable<{ data: InventoryRecord[] }> {
    let params = new HttpParams();
    if (search) params = params.set('search', search);
    return this.http.get<{ data: InventoryRecord[] }>(`${this.base}/inventory/archived`, { params });
  }

  getMovements(variantId?: number, type?: string): Observable<PaginatedResponse<StockMovement>> {
    let params = new HttpParams().set('per_page', '50');
    if (variantId) params = params.set('variant_id', String(variantId));
    if (type) params = params.set('type', type);
    return this.http.get<PaginatedResponse<StockMovement>>(`${this.base}/inventory/movements`, { params });
  }

  deleteMovement(id: number): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.base}/inventory/movements/${id}`);
  }

  adjustStock(body: { variant_id: number; quantity: number; reason: string }): Observable<{ data: StockMovement }> {
    return this.http.post<{ data: StockMovement }>(`${this.base}/inventory/adjust`, body);
  }

  getStocktakes(): Observable<PaginatedResponse<Stocktake>> {
    return this.http.get<PaginatedResponse<Stocktake>>(`${this.base}/stocktakes`);
  }

  createStocktake(body: { notes?: string; items: Array<{ variant_id: number; counted_quantity: number }> }): Observable<{ data: Stocktake }> {
    return this.http.post<{ data: Stocktake }>(`${this.base}/stocktakes`, body);
  }

  deleteStocktake(id: number): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.base}/stocktakes/${id}`);
  }

  // Suppliers & Purchases
  getSuppliers(): Observable<{ data: Supplier[] }> {
    return this.http.get<{ data: Supplier[] }>(`${this.base}/suppliers`);
  }

  createSupplier(body: Partial<Supplier>): Observable<{ data: Supplier }> {
    return this.http.post<{ data: Supplier }>(`${this.base}/suppliers`, body);
  }

  updateSupplier(id: number, body: Partial<Supplier>): Observable<{ data: Supplier }> {
    return this.http.put<{ data: Supplier }>(`${this.base}/suppliers/${id}`, body);
  }

  deleteSupplier(id: number): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.base}/suppliers/${id}`);
  }

  getPurchases(): Observable<PaginatedResponse<Purchase>> {
    return this.http.get<PaginatedResponse<Purchase>>(`${this.base}/purchases`);
  }

  receivePurchase(body: {
    supplier_id: number;
    notes?: string;
    notify_opted_in_customers?: boolean;
    sms_message?: string;
    items: Array<{ variant_id: number; quantity: number; unit_cost: number }>;
  }): Observable<{ data: Purchase; sms_queued: number }> {
    return this.http.post<{ data: Purchase; sms_queued: number }>(`${this.base}/purchases`, body);
  }

  deletePurchase(id: number): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.base}/purchases/${id}`);
  }

  // POS
  getCurrentShift(): Observable<{ shift: PosShift | null; summary: any }> {
    return this.http.get<{ shift: PosShift | null; summary: any }>(`${this.base}/pos/shift/current`);
  }

  getShifts(): Observable<PaginatedResponse<PosShift>> {
    return this.http.get<PaginatedResponse<PosShift>>(`${this.base}/pos/shifts`);
  }

  openShift(opening_cash: number, notes?: string): Observable<{ data: PosShift }> {
    return this.http.post<{ data: PosShift }>(`${this.base}/pos/shifts/open`, { opening_cash, notes });
  }

  closeShift(shiftId: number, counted_cash: number, notes?: string): Observable<{ data: PosShift }> {
    return this.http.post<{ data: PosShift }>(`${this.base}/pos/shifts/${shiftId}/close`, { counted_cash, notes });
  }

  deleteShift(shiftId: number): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.base}/pos/shifts/${shiftId}`);
  }

  createPosSale(body: {
    items: Array<{ variant_id: number; quantity: number }>;
    payments: Array<{ method: string; amount: number; reference_number?: string }>;
    discount_type?: 'fixed' | 'percent' | null;
    discount_value?: number | null;
    customer_name?: string;
    customer_phone?: string;
    notes?: string;
  }): Observable<{ data: Order }> {
    return this.http.post<{ data: Order }>(`${this.base}/pos/sales`, body);
  }

  // Orders, Payments, Returns & Live Delivery Location
  getOrders(filters: { channel?: string; status?: string; search?: string } = {}): Observable<PaginatedResponse<Order>> {
    let params = new HttpParams().set('per_page', '30');
    if (filters.channel) params = params.set('channel', filters.channel);
    if (filters.status) params = params.set('status', filters.status);
    if (filters.search) params = params.set('search', filters.search);
    return this.http.get<PaginatedResponse<Order>>(`${this.base}/orders`, { params });
  }

  getOrder(id: number): Observable<{ data: Order }> {
    return this.http.get<{ data: Order }>(`${this.base}/orders/${id}`);
  }

  deleteOrder(id: number): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.base}/orders/${id}`);
  }

  updateOrderStatus(orderId: number, body: { status: string; note?: string; id_verified?: boolean }): Observable<{ data: Order }> {
    return this.http.post<{ data: Order }>(`${this.base}/orders/${orderId}/status`, body);
  }

  waiveDeliveryFee(orderId: number): Observable<{ message: string; data: Order }> {
    return this.http.post<{ message: string; data: Order }>(`${this.base}/orders/${orderId}/waive-delivery-fee`, {});
  }

  verifyPayment(paymentId: number, approved: boolean, notes?: string): Observable<any> {
    return this.http.post(`${this.base}/payments/${paymentId}/verify`, { approved, notes });
  }

  processReturn(orderId: number, body: {
    reason: string;
    issue_replacement: boolean;
    items: Array<{ order_item_id: number; quantity: number; disposition: 'restock' | 'damaged' }>;
  }): Observable<any> {
    return this.http.post(`${this.base}/orders/${orderId}/returns`, body);
  }

  sendDeliveryLocation(orderId: number, latitude: number, longitude: number, accuracy?: number): Observable<any> {
    return this.http.post(`${this.base}/orders/${orderId}/location`, { latitude, longitude, accuracy });
  }

  stopDeliveryLocation(orderId: number): Observable<any> {
    return this.http.delete(`${this.base}/orders/${orderId}/location`);
  }

  // Customers
  getCustomers(search = ''): Observable<PaginatedResponse<Customer>> {
    let params = new HttpParams().set('per_page', '30');
    if (search) params = params.set('search', search);
    return this.http.get<PaginatedResponse<Customer>>(`${this.base}/customers`, { params });
  }

  getCustomer(id: number): Observable<{ data: Customer }> {
    return this.http.get<{ data: Customer }>(`${this.base}/customers/${id}`);
  }

  blockCustomer(id: number, reason: string): Observable<{ data: Customer }> {
    return this.http.post<{ data: Customer }>(`${this.base}/customers/${id}/block`, { reason });
  }

  unblockCustomer(id: number): Observable<{ data: Customer }> {
    return this.http.post<{ data: Customer }>(`${this.base}/customers/${id}/unblock`, {});
  }

  deleteCustomer(id: number): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.base}/customers/${id}`);
  }

  // SMS & Settings
  getSmsLogs(): Observable<PaginatedResponse<SmsLog>> {
    return this.http.get<PaginatedResponse<SmsLog>>(`${this.base}/sms/logs`);
  }

  broadcastNewStockSms(message: string): Observable<{ message: string; queued_count: number }> {
    return this.http.post<{ message: string; queued_count: number }>(`${this.base}/sms/broadcast-new-stock`, { message });
  }

  sendDirectSms(body: { phone: string; message: string; customer_id?: number | null }): Observable<{ message: string; data: SmsLog }> {
    return this.http.post<{ message: string; data: SmsLog }>(`${this.base}/sms/send-direct`, body);
  }

  deleteSmsLog(id: number): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.base}/sms/logs/${id}`);
  }

  getSettings(): Observable<{ settings: StoreSettings; locations: any[] }> {
    return this.http.get<{ settings: StoreSettings; locations: any[] }>(`${this.base}/settings`);
  }

  updateSettings(settings: Partial<StoreSettings>): Observable<{ settings: StoreSettings }> {
    return this.http.put<{ settings: StoreSettings }>(`${this.base}/settings`, { settings });
  }

  uploadPaymentQr(method: 'gcash' | 'bank_transfer', file: File): Observable<{ message: string; url: string; settings: StoreSettings }> {
    const fd = new FormData();
    fd.append('method', method);
    fd.append('qr_image', file);
    return this.http.post<{ message: string; url: string; settings: StoreSettings }>(`${this.base}/settings/payment-qr`, fd);
  }

  uploadStallImage(file: File): Observable<{ message: string; url: string; settings: StoreSettings }> {
    const fd = new FormData();
    fd.append('stall_image', file);
    return this.http.post<{ message: string; url: string; settings: StoreSettings }>(`${this.base}/settings/stall-image`, fd);
  }

  // PWA Push Notifications
  getPushStatus(): Observable<PushStatusResponse> {
    return this.http.get<PushStatusResponse>(`${this.base}/push/status`);
  }

  subscribePush(body: {
    endpoint: string;
    keys: { p256dh: string; auth: string };
    content_encoding?: 'aes128gcm' | 'aesgcm';
    device_label?: string;
  }): Observable<{ message: string; data: { id: number; device_label?: string | null } }> {
    return this.http.post<{ message: string; data: { id: number; device_label?: string | null } }>(`${this.base}/push/subscribe`, body);
  }

  unsubscribePush(endpoint?: string): Observable<{ message: string; deleted: number }> {
    return this.http.post<{ message: string; deleted: number }>(`${this.base}/push/unsubscribe`, { endpoint });
  }

  sendTestPush(): Observable<{ message: string; result: { sent: number; failed: number; pruned: number; total: number; errors: string[] } }> {
    return this.http.post<{ message: string; result: { sent: number; failed: number; pruned: number; total: number; errors: string[] } }>(
      `${this.base}/push/test`,
      {},
    );
  }

  // AI Assistant
  getAiStatus(): Observable<{ configured_model: string; ollama: { online: boolean; models: string[]; error?: string } }> {
    return this.http.get<any>(`${this.base}/ai/status`);
  }

  getAiConversations(): Observable<{ data: AiConversation[] }> {
    return this.http.get<{ data: AiConversation[] }>(`${this.base}/ai/conversations`);
  }

  createAiConversation(title?: string): Observable<{ data: AiConversation }> {
    return this.http.post<{ data: AiConversation }>(`${this.base}/ai/conversations`, { title });
  }

  getAiConversation(id: number): Observable<{ data: AiConversation }> {
    return this.http.get<{ data: AiConversation }>(`${this.base}/ai/conversations/${id}`);
  }

  deleteAiConversation(id: number): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.base}/ai/conversations/${id}`);
  }

  sendAiMessage(conversationId: number, message: string): Observable<{ data: any; created_actions: AiAction[]; conversation: AiConversation }> {
    return this.http.post<any>(`${this.base}/ai/conversations/${conversationId}/messages`, { message });
  }

  getPendingAiActions(): Observable<{ data: AiAction[] }> {
    return this.http.get<{ data: AiAction[] }>(`${this.base}/ai/actions/pending`);
  }

  approveAiAction(actionId: number): Observable<{ data: AiAction }> {
    return this.http.post<{ data: AiAction }>(`${this.base}/ai/actions/${actionId}/approve`, {});
  }

  rejectAiAction(actionId: number): Observable<{ data: AiAction }> {
    return this.http.post<{ data: AiAction }>(`${this.base}/ai/actions/${actionId}/reject`, {});
  }
}
