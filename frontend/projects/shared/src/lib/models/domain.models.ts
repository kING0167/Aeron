export interface Category {
  id: number;
  name: string;
  slug: string;
  description?: string | null;
  is_active: boolean;
  sort_order: number;
  products_count?: number;
}

export interface InventoryRecord {
  id: number;
  variant_id: number;
  location_id: number;
  on_hand: number;
  reserved: number;
  available: number;
  archived_at?: string | null;
  product_archived?: boolean;
  variant?: ProductVariant;
}

export interface ProductVariant {
  id: number;
  product_id: number;
  flavor: string;
  sku: string;
  price: string | number;
  cost_price: string | number;
  low_stock_threshold: number;
  is_active: boolean;
  inventory?: InventoryRecord | null;
  product?: Product;
}

export interface Product {
  id: number;
  category_id: number;
  name: string;
  slug: string;
  brand?: string | null;
  description?: string | null;
  image_path?: string | null;
  image_url?: string | null;
  model_3d_path?: string | null;
  model_3d_url?: string | null;
  is_device: boolean;
  is_active: boolean;
  category?: { id: number; name: string; slug: string };
  variants?: ProductVariant[];
}

export interface StockMovement {
  id: number;
  variant_id: number;
  type: string;
  quantity: number;
  balance_after: number;
  unit_cost?: string | null;
  reason?: string | null;
  created_at: string;
  variant?: ProductVariant;
  user?: { id: number; name: string } | null;
}

export interface Supplier {
  id: number;
  name: string;
  contact_person?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  notes?: string | null;
  is_active: boolean;
  purchases_count?: number;
}

export interface PurchaseItem {
  id: number;
  variant_id: number;
  quantity: number;
  unit_cost: string | number;
  line_total: string | number;
  variant?: ProductVariant;
}

export interface Purchase {
  id: number;
  reference_number: string;
  supplier_id: number;
  total_cost: string | number;
  notes?: string | null;
  received_at: string;
  supplier?: { id: number; name: string };
  receiver?: { id: number; name: string } | null;
  items?: PurchaseItem[];
}

export interface Stocktake {
  id: number;
  reference_number: string;
  status: string;
  notes?: string | null;
  completed_at?: string | null;
  items_count?: number;
  user?: { id: number; name: string } | null;
  items?: Array<{
    id: number;
    variant_id: number;
    system_quantity: number;
    counted_quantity: number;
    discrepancy: number;
    variant?: ProductVariant;
  }>;
}

export interface Customer {
  id: number;
  name: string;
  phone: string;
  sms_opt_in: boolean;
  sms_consent_at?: string | null;
  is_blocked: boolean;
  block_reason?: string | null;
  blocked_at?: string | null;
  orders_count?: number;
  total_spent?: string | number | null;
  orders?: Order[];
}

export interface OrderItem {
  id: number;
  order_id: number;
  variant_id: number;
  product_name_snapshot: string;
  flavor_snapshot: string;
  sku_snapshot: string;
  unit_price: string | number;
  unit_cost: string | number;
  quantity: number;
  line_total: string | number;
}

export interface Payment {
  id: number;
  order_id: number;
  method: string;
  amount: string | number;
  reference_number?: string | null;
  proof_image_url?: string | null;
  status: string;
  verified_at?: string | null;
  notes?: string | null;
}

export interface OrderStatusHistory {
  id: number;
  from_status?: string | null;
  to_status: string;
  note?: string | null;
  created_at: string;
  changer?: { id: number; name: string } | null;
}

export interface Order {
  id: number;
  order_number: string;
  tracking_token: string;
  channel: 'online' | 'pos';
  fulfillment_type?: 'delivery' | 'meetup' | 'stall_pickup';
  customer_id?: number | null;
  replaces_order_id?: number | null;
  customer_name?: string | null;
  customer_phone?: string | null;
  birthdate_declared?: string | null;
  delivery_address?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  status: string;
  payment_status: string;
  subtotal: string | number;
  discount: string | number;
  delivery_fee: string | number;
  total: string | number;
  id_verified_at?: string | null;
  notes?: string | null;
  cancellation_reason?: string | null;
  created_at: string;
  items?: OrderItem[];
  payments?: Payment[];
  status_history?: OrderStatusHistory[];
  customer?: Customer | null;
}

export interface PosShift {
  id: number;
  opening_cash: string | number;
  expected_cash?: string | number | null;
  counted_cash?: string | number | null;
  variance?: string | number | null;
  notes?: string | null;
  opened_at: string;
  closed_at?: string | null;
  orders_count?: number;
  user?: { id: number; name: string };
}

export interface AiConversation {
  id: number;
  title: string;
  model?: string | null;
  updated_at: string;
  messages?: AiMessage[];
  actions?: AiAction[];
}

export interface AiMessage {
  id: number;
  role: 'user' | 'assistant' | 'tool';
  content?: string | null;
  tool_name?: string | null;
  tool_calls?: unknown[] | null;
  created_at: string;
}

export interface AiAction {
  id: number;
  conversation_id: number;
  tool_name: string;
  summary: string;
  payload: Record<string, unknown>;
  status: 'pending' | 'approved' | 'rejected' | 'executed' | 'failed';
  result?: Record<string, unknown> | null;
  error_message?: string | null;
  created_at: string;
}

export interface SmsLog {
  id: number;
  recipient_phone: string;
  trigger_type: string;
  message: string;
  status: string;
  sent_at?: string | null;
  created_at: string;
}

export interface AdminNotification {
  id: number;
  type: 'new_order' | 'payment_proof' | 'order_cancelled' | 'low_stock' | string;
  title: string;
  body: string;
  severity: 'info' | 'warn' | 'danger' | 'success';
  route?: string | null;
  reference_type?: string | null;
  reference_id?: number | null;
  meta?: Record<string, any> | null;
  read_at?: string | null;
  created_at: string;
}

export interface AdminNotificationsFeed {
  unread_count: number;
  badges: {
    orders_attention: number;
    low_stock: number;
  };
  data: AdminNotification[];
}

export type ExpenseCategory =
  | 'delivery'
  | 'supplier_shipping'
  | 'packaging'
  | 'rent'
  | 'utilities'
  | 'marketing'
  | 'salary'
  | 'other';

export interface Expense {
  id: number;
  category: ExpenseCategory;
  description: string;
  amount: string | number;
  payment_method: 'cash' | 'gcash' | 'maya' | 'bank_transfer';
  expense_date: string;
  reference_number?: string | null;
  notes?: string | null;
  recorder?: { id: number; name: string } | null;
  created_at: string;
}

export interface ExpensesResponse extends PaginatedResponse<Expense> {
  summary: {
    total_amount: number;
    count: number;
    by_category: Array<{ category: ExpenseCategory; count: number; total: number }>;
  };
}

export interface StoreSettings {
  store_name: string;
  storefront_url?: string;
  store_phone: string;
  store_address: string;
  owner_sms_phone?: string;
  owner_new_order_sms_enabled?: boolean;
  delivery_fee: number;
  free_delivery_threshold: number;
  enable_delivery?: boolean;
  enable_meetup?: boolean;
  enable_stall_dropoff?: boolean;
  pickup_stall_name?: string;
  pickup_stall_location?: string;
  pickup_stall_lat?: number;
  pickup_stall_lng?: number;
  pickup_stall_image?: string;
  min_order_amount: number;
  max_qty_per_item: number;
  operating_hours: string;
  return_window_days: number;
  default_low_stock_threshold?: number;
  gcash_qr_url?: string;
  bank_qr_url?: string;
  ollama_model?: string;
}

export interface PushDeviceInfo {
  id: number;
  endpoint: string;
  device_label: string;
  last_used_at?: string | null;
  created_at?: string | null;
}

export interface PushStatusResponse {
  configured: boolean;
  vapid_public_key: string | null;
  total_devices: number;
  my_device_count: number;
  devices: PushDeviceInfo[];
}

export interface PaginatedResponse<T> {
  data: T[];
  current_page: number;
  last_page: number;
  total: number;
  per_page: number;
}
