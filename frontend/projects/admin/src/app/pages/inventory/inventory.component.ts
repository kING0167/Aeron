import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { TabsModule } from 'primeng/tabs';
import { TagModule } from 'primeng/tag';
import { AdminApiService, InventoryRecord, StockMovement, Stocktake } from 'shared';
import { NotificationStateService } from '../../services/notification-state.service';

@Component({
  selector: 'app-inventory',
  imports: [
    CurrencyPipe,
    DatePipe,
    FormsModule,
    TabsModule,
    TableModule,
    ButtonModule,
    DialogModule,
    InputTextModule,
    InputNumberModule,
    CheckboxModule,
    SelectModule,
    TagModule,
  ],
  template: `
    <div class="page-header">
      <div>
        <h1>Inventory &amp; Stocktake</h1>
        <p>Available = On Hand − Reserved. Every change writes an immutable stock movement.</p>
      </div>
      <p-button label="Refresh" icon="pi pi-refresh" [outlined]="true" (onClick)="loadAll()" />
    </div>

    <p-tabs value="0">
      <p-tablist>
        <p-tab value="0">Stock ({{ filteredStockItems().length }})</p-tab>
        <p-tab value="1">Ledger</p-tab>
        <p-tab value="2">Stocktake</p-tab>
        <p-tab value="3">Archived ({{ archivedItems().length }})</p-tab>
      </p-tablist>

      <p-tabpanels>
        <p-tabpanel value="0">
          <div class="toolbar ops-panel">
            <div class="search-wrap">
              <i class="pi pi-search" aria-hidden="true"></i>
              <input
                pInputText
                [(ngModel)]="search"
                (keyup.enter)="loadInventory()"
                placeholder="Search product, flavor, SKU..."
                aria-label="Search inventory"
                fluid
              />
              @if (search) {
                <button type="button" class="clear-x" aria-label="Clear search" (click)="search = ''; loadInventory()">
                  <i class="pi pi-times" aria-hidden="true"></i>
                </button>
              }
            </div>
            <p-select
              [options]="stocktakeProductOptions()"
              [(ngModel)]="selectedStockProductId"
              (onChange)="stockProductIdSignal.set($event.value)"
              optionLabel="label"
              optionValue="value"
              placeholder="All Products"
              styleClass="filter-select"
            />
            <div class="toolbar-controls">
              <div class="check-row">
                <p-checkbox [(ngModel)]="lowStockOnly" [binary]="true" inputId="lowOnly" (onChange)="loadInventory()" />
                <label for="lowOnly">Low Stock Only</label>
              </div>
              <p-button label="Filter" icon="pi pi-search" (onClick)="loadInventory()" styleClass="filter-btn" />
            </div>
          </div>

          <div class="desktop-table">
            <p-table [value]="filteredStockItems()" styleClass="p-datatable-sm">
              <ng-template #header>
                <tr>
                  <th>Product / Flavor</th>
                  <th>SKU</th>
                  <th>Price / Cost</th>
                  <th>On Hand</th>
                  <th>Reserved</th>
                  <th>Available</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </ng-template>
              <ng-template #body let-row>
                <tr>
                  <td>
                    <strong>{{ row.variant?.product?.name }}</strong>
                    <div class="muted">{{ row.variant?.flavor }}</div>
                  </td>
                  <td><code>{{ row.variant?.sku }}</code></td>
                  <td class="mono">
                    {{ row.variant?.price | currency: 'PHP':'symbol':'1.2-2' }}
                    <div class="muted">Cost: {{ row.variant?.cost_price | currency: 'PHP':'symbol':'1.2-2' }}</div>
                  </td>
                  <td class="mono"><strong>{{ row.on_hand }}</strong></td>
                  <td class="mono">{{ row.reserved }}</td>
                  <td class="mono"><strong>{{ row.available }}</strong></td>
                  <td>
                    @if (row.on_hand <= (row.variant?.low_stock_threshold ?? 5)) {
                      <p-tag value="LOW STOCK" severity="danger" />
                    } @else {
                      <p-tag value="OK" severity="success" />
                    }
                  </td>
                  <td>
                    <div class="row-acts">
                      <p-button label="Adjust" icon="pi pi-sliders-h" size="small" [outlined]="true" (onClick)="openAdjust(row)" />
                      <p-button
                        icon="pi pi-trash"
                        severity="danger"
                        [text]="true"
                        size="small"
                        [ariaLabel]="'Archive variant ' + (row.variant?.flavor ?? '')"
                        (onClick)="archiveVariant(row)"
                      />
                    </div>
                  </td>
                </tr>
              </ng-template>
              <ng-template #emptymessage>
                <tr>
                  <td colspan="8" class="empty-cell">No stock items match your filter. Add products in Catalog first.</td>
                </tr>
              </ng-template>
            </p-table>
          </div>

          <div class="mobile-cards">
            @for (row of filteredStockItems(); track row.variant_id) {
              <div class="m-card">
                <div class="m-card-head">
                  <div>
                    <strong>{{ row.variant?.product?.name }}</strong>
                    <div class="muted">{{ row.variant?.flavor }} · <code>{{ row.variant?.sku }}</code></div>
                  </div>
                  @if (row.on_hand <= (row.variant?.low_stock_threshold ?? 5)) {
                    <p-tag value="LOW" severity="danger" />
                  } @else {
                    <p-tag value="OK" severity="success" />
                  }
                </div>
                <div class="stock-triplet mono">
                  <div><span class="muted">On Hand</span><strong>{{ row.on_hand }}</strong></div>
                  <div><span class="muted">Reserved</span><strong>{{ row.reserved }}</strong></div>
                  <div><span class="muted">Available</span><strong>{{ row.available }}</strong></div>
                </div>
                <div class="m-card-actions">
                  <p-button label="Adjust Stock" icon="pi pi-sliders-h" size="small" [outlined]="true" (onClick)="openAdjust(row)" />
                  <p-button label="Archive" icon="pi pi-trash" size="small" severity="danger" [text]="true" (onClick)="archiveVariant(row)" />
                </div>
              </div>
            } @empty {
              <div class="empty-box">
                <i class="pi pi-warehouse" aria-hidden="true"></i>
                <strong>No inventory items found</strong>
                <p>Create products in Catalog or adjust your filter to view live stock.</p>
              </div>
            }
          </div>
        </p-tabpanel>

        <p-tabpanel value="1">
          <div class="toolbar ops-panel">
            <div class="ledger-filter-left">
              <p-select
                [options]="movementTypeOptions"
                [(ngModel)]="ledgerTypeFilter"
                (onChange)="loadMovements()"
                optionLabel="label"
                optionValue="value"
                placeholder="All Movement Types"
                styleClass="filter-select"
              />
              @if (ledgerTypeFilter) {
                <p-button label="Clear" icon="pi pi-times" severity="secondary" [text]="true" size="small" (onClick)="ledgerTypeFilter = ''; loadMovements()" />
              }
            </div>
            <span class="muted mono">{{ movements().length }} entry(s)</span>
          </div>

          <div class="desktop-table">
            <p-table [value]="movements()" styleClass="p-datatable-sm">
              <ng-template #header>
                <tr>
                  <th>Date</th>
                  <th>Product / Flavor</th>
                  <th>Type</th>
                  <th>Delta</th>
                  <th>Balance</th>
                  <th>Reason</th>
                  <th>By</th>
                  <th style="width: 72px">Action</th>
                </tr>
              </ng-template>
              <ng-template #body let-m>
                <tr>
                  <td>{{ m.created_at | date: 'short' }}</td>
                  <td>{{ m.variant?.product?.name || 'Archived' }} — {{ m.variant?.flavor }}</td>
                  <td><p-tag [value]="m.type" severity="info" /></td>
                  <td class="mono" [class.pos]="m.quantity > 0" [class.neg]="m.quantity < 0">
                    <strong>{{ m.quantity > 0 ? '+' + m.quantity : m.quantity }}</strong>
                  </td>
                  <td class="mono">{{ m.balance_after }}</td>
                  <td>{{ m.reason || '—' }}</td>
                  <td>{{ m.user?.name || 'System' }}</td>
                  <td>
                    <p-button
                      icon="pi pi-trash"
                      severity="danger"
                      [text]="true"
                      size="small"
                      [ariaLabel]="'Delete ledger entry ' + m.id"
                      (onClick)="deleteMovement(m)"
                    />
                  </td>
                </tr>
              </ng-template>
              <ng-template #emptymessage>
                <tr><td colspan="8" class="empty-cell">No stock movements recorded yet.</td></tr>
              </ng-template>
            </p-table>
          </div>

          <div class="mobile-cards">
            @for (m of movements(); track m.id) {
              <div class="m-card">
                <div class="m-card-head">
                  <div>
                    <strong>{{ m.variant?.product?.name }} — {{ m.variant?.flavor }}</strong>
                    <div class="muted">{{ m.created_at | date: 'short' }}</div>
                  </div>
                  <strong class="mono" [class.pos]="m.quantity > 0" [class.neg]="m.quantity < 0">
                    {{ m.quantity > 0 ? '+' + m.quantity : m.quantity }}
                  </strong>
                </div>
                <div class="m-card-meta">
                  <p-tag [value]="m.type" severity="info" />
                  <span class="mono">Balance: {{ m.balance_after }}</span>
                </div>
                @if (m.reason) {
                  <div class="muted">{{ m.reason }}</div>
                }
                <div class="m-card-actions">
                  <p-button label="Delete Entry" icon="pi pi-trash" size="small" severity="danger" [text]="true" (onClick)="deleteMovement(m)" />
                </div>
              </div>
            } @empty {
              <div class="empty-box">
                <i class="pi pi-history" aria-hidden="true"></i>
                <strong>No stock movements yet</strong>
                <p>Purchases, sales, returns, and adjustments will log here automatically.</p>
              </div>
            }
          </div>
        </p-tabpanel>

        <p-tabpanel value="2">
          <div class="stocktake-bar ops-panel">
            <p-select
              [options]="stocktakeProductOptions()"
              [(ngModel)]="selectedStocktakeProductId"
              (onChange)="stocktakeProductIdSignal.set($event.value)"
              optionLabel="label"
              optionValue="value"
              placeholder="All Products"
              styleClass="filter-select"
            />
            <input pInputText [(ngModel)]="stocktakeNotes" placeholder="Stocktake notes (e.g., Weekly shelf audit)" class="stocktake-input" fluid />
            <p-button
              [label]="'Submit Count (' + filteredStocktakeItems().length + ')'"
              icon="pi pi-check-square"
              (onClick)="submitStocktake()"
              [disabled]="filteredStocktakeItems().length === 0"
              styleClass="submit-count-btn"
            />
          </div>

          <div class="desktop-table">
            <p-table [value]="filteredStocktakeItems()" styleClass="p-datatable-sm">
              <ng-template #header>
                <tr>
                  <th>Product / Flavor</th>
                  <th>System On Hand</th>
                  <th>Physical Count</th>
                  <th>Discrepancy</th>
                </tr>
              </ng-template>
              <ng-template #body let-row>
                <tr>
                  <td><strong>{{ row.variant?.product?.name }}</strong> — {{ row.variant?.flavor }}</td>
                  <td class="mono">{{ row.on_hand }}</td>
                  <td>
                    <p-inputnumber [(ngModel)]="countedMap[row.variant_id]" [min]="0" [inputStyle]="{ width: '100px' }" />
                  </td>
                  <td>
                    @let diff = (countedMap[row.variant_id] ?? row.on_hand) - row.on_hand;
                    <p-tag
                      [value]="diff > 0 ? '+' + diff : '' + diff"
                      [severity]="diff === 0 ? 'secondary' : diff > 0 ? 'success' : 'danger'"
                    />
                  </td>
                </tr>
              </ng-template>
              <ng-template #emptymessage>
                <tr><td colspan="4" class="empty-cell">No items available for stocktake.</td></tr>
              </ng-template>
            </p-table>
          </div>

          <div class="mobile-cards">
            @for (row of filteredStocktakeItems(); track row.variant_id) {
              @let diff = (countedMap[row.variant_id] ?? row.on_hand) - row.on_hand;
              <div class="m-card">
                <div class="m-card-head">
                  <strong>{{ row.variant?.product?.name }} — {{ row.variant?.flavor }}</strong>
                  <p-tag [value]="diff > 0 ? '+' + diff : '' + diff" [severity]="diff === 0 ? 'secondary' : diff > 0 ? 'success' : 'danger'" />
                </div>
                <div class="m-card-meta">
                  <span class="mono">System: {{ row.on_hand }}</span>
                  <p-inputnumber [(ngModel)]="countedMap[row.variant_id]" [min]="0" [inputStyle]="{ width: '90px' }" />
                </div>
              </div>
            }
          </div>

          <h2 class="section-sub">Past Stocktakes</h2>
          <div class="desktop-table">
            <p-table [value]="stocktakes()" styleClass="p-datatable-sm">
              <ng-template #header>
                <tr><th>Reference</th><th>Completed</th><th>Items</th><th>Notes</th><th style="width: 80px">Action</th></tr>
              </ng-template>
              <ng-template #body let-s>
                <tr>
                  <td><code>{{ s.reference_number }}</code></td>
                  <td>{{ s.completed_at | date: 'short' }}</td>
                  <td class="mono">{{ s.items_count }}</td>
                  <td>{{ s.notes || '—' }}</td>
                  <td>
                    <p-button
                      icon="pi pi-trash"
                      severity="danger"
                      [text]="true"
                      size="small"
                      [ariaLabel]="'Delete stocktake ' + s.reference_number"
                      (onClick)="deleteStocktake(s)"
                    />
                  </td>
                </tr>
              </ng-template>
              <ng-template #emptymessage>
                <tr><td colspan="5" class="empty-cell">No stocktakes submitted yet.</td></tr>
              </ng-template>
            </p-table>
          </div>
          <div class="mobile-cards">
            @for (s of stocktakes(); track s.id) {
              <div class="m-card">
                <div class="m-card-head">
                  <code>{{ s.reference_number }}</code>
                  <span class="mono">{{ s.items_count }} item(s)</span>
                </div>
                <div class="muted">{{ s.completed_at | date: 'short' }} @if (s.notes) { · {{ s.notes }} }</div>
                <div class="m-card-actions">
                  <p-button label="Delete Stocktake" icon="pi pi-trash" size="small" severity="danger" [text]="true" (onClick)="deleteStocktake(s)" />
                </div>
              </div>
            } @empty {
              <div class="muted">No stocktakes submitted yet.</div>
            }
          </div>
        </p-tabpanel>

        <p-tabpanel value="3">
          <div class="toolbar ops-panel">
            <div class="search-wrap">
              <i class="pi pi-search" aria-hidden="true"></i>
              <input
                pInputText
                [(ngModel)]="archivedSearch"
                (keyup.enter)="loadArchived()"
                placeholder="Search archived product, flavor, SKU..."
                aria-label="Search archived inventory"
                fluid
              />
              @if (archivedSearch) {
                <button type="button" class="clear-x" aria-label="Clear archived search" (click)="archivedSearch = ''; loadArchived()">
                  <i class="pi pi-times" aria-hidden="true"></i>
                </button>
              }
            </div>
            <div class="toolbar-controls">
              <p-button label="Filter" icon="pi pi-search" (onClick)="loadArchived()" styleClass="filter-btn" />
            </div>
          </div>

          <div class="desktop-table">
            <p-table [value]="archivedItems()" styleClass="p-datatable-sm">
              <ng-template #header>
                <tr>
                  <th>Product / Flavor</th>
                  <th>SKU</th>
                  <th>Saved Stock</th>
                  <th>Archived Date</th>
                  <th>Actions</th>
                </tr>
              </ng-template>
              <ng-template #body let-row>
                <tr>
                  <td>
                    <strong>{{ row.variant?.product?.name || 'Product' }}</strong>
                    <div class="muted">
                      {{ row.variant?.flavor }}
                      @if (row.product_archived) {
                        · <p-tag value="Product Archived" severity="warn" />
                      }
                    </div>
                  </td>
                  <td><code>{{ row.variant?.sku }}</code></td>
                  <td class="mono">
                    <strong>{{ row.on_hand }}</strong> on hand
                    @if (row.reserved > 0) {
                      <div class="muted">{{ row.reserved }} reserved</div>
                    }
                  </td>
                  <td>{{ row.archived_at ? (row.archived_at | date: 'short') : '—' }}</td>
                  <td>
                    <div class="row-acts">
                      <p-button
                        label="Restore"
                        icon="pi pi-replay"
                        size="small"
                        severity="success"
                        [outlined]="true"
                        (onClick)="restoreVariant(row)"
                      />
                      <p-button
                        icon="pi pi-trash"
                        severity="danger"
                        [text]="true"
                        size="small"
                        [ariaLabel]="'Permanently delete ' + (row.variant?.flavor ?? '')"
                        (onClick)="forceDeleteVariant(row)"
                      />
                    </div>
                  </td>
                </tr>
              </ng-template>
              <ng-template #emptymessage>
                <tr>
                  <td colspan="5" class="empty-cell">No archived stock items. Any flavor you archive will appear here so you can restore it anytime.</td>
                </tr>
              </ng-template>
            </p-table>
          </div>

          <div class="mobile-cards">
            @for (row of archivedItems(); track row.variant_id) {
              <div class="m-card">
                <div class="m-card-head">
                  <div>
                    <strong>{{ row.variant?.product?.name || 'Product' }}</strong>
                    <div class="muted">{{ row.variant?.flavor }} · <code>{{ row.variant?.sku }}</code></div>
                  </div>
                  <p-tag value="ARCHIVED" severity="secondary" />
                </div>
                <div class="stock-triplet mono">
                  <div><span class="muted">On Hand</span><strong>{{ row.on_hand }}</strong></div>
                  <div><span class="muted">Reserved</span><strong>{{ row.reserved }}</strong></div>
                  <div><span class="muted">Available</span><strong>{{ row.available }}</strong></div>
                </div>
                <div class="muted">
                  Archived: {{ row.archived_at ? (row.archived_at | date: 'short') : '—' }}
                  @if (row.product_archived) { · Parent product will also be restored }
                </div>
                <div class="m-card-actions">
                  <p-button label="Restore" icon="pi pi-replay" size="small" severity="success" [outlined]="true" (onClick)="restoreVariant(row)" />
                  <p-button label="Delete Forever" icon="pi pi-trash" size="small" severity="danger" [text]="true" (onClick)="forceDeleteVariant(row)" />
                </div>
              </div>
            } @empty {
              <div class="empty-box">
                <i class="pi pi-inbox" aria-hidden="true"></i>
                <strong>No archived stock</strong>
                <p>Archived flavors stay safely here with their stock count until you restore them.</p>
              </div>
            }
          </div>
        </p-tabpanel>
      </p-tabpanels>
    </p-tabs>

    <p-dialog [(visible)]="adjustDialog" header="Manual Stock Adjustment" [modal]="true" [style]="{ width: '440px', maxWidth: '94vw' }">
      <div class="form-stack">
        <div><strong>{{ adjustTargetLabel }}</strong></div>
        <div class="field">
          <label>Quantity Change (+ add / - subtract) *</label>
          <p-inputnumber [(ngModel)]="adjustForm.quantity" fluid />
        </div>
        <div class="field">
          <label>Reason *</label>
          <input pInputText [(ngModel)]="adjustForm.reason" placeholder="e.g., Opening stock, Damaged bottle" fluid />
        </div>
      </div>
      <ng-template #footer>
        <p-button label="Cancel" severity="secondary" [text]="true" (onClick)="adjustDialog = false" />
        <p-button label="Apply Adjustment" icon="pi pi-check" (onClick)="saveAdjust()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .page-header { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 1rem; margin-bottom: 1.25rem; h1 { margin: 0; font-size: 1.5rem; font-weight: 700; } p { margin: 0.2rem 0 0; color: var(--text-secondary); font-size: 0.88rem; } }
    .toolbar, .stocktake-bar {
      display: flex;
      gap: 0.75rem;
      align-items: center;
      flex-wrap: wrap;
      padding: 0.75rem 1rem;
      margin-bottom: 1rem;
    }
    .search-wrap {
      position: relative;
      display: flex;
      align-items: center;
      flex: 1 1 260px;
      max-width: 380px;
      min-width: 0;
      i.pi-search { position: absolute; left: 0.85rem; color: #64748b; font-size: 0.85rem; pointer-events: none; z-index: 1; }
      input { padding-left: 2.3rem !important; padding-right: 2.1rem !important; }
    }
    .clear-x {
      position: absolute; right: 0.35rem; width: 30px; height: 30px; border: none; background: transparent;
      color: #64748b; display: inline-flex; align-items: center; justify-content: center; cursor: pointer;
    }
    .toolbar-controls {
      display: flex;
      align-items: center;
      gap: 0.85rem;
      flex-wrap: wrap;
    }
    .check-row {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
      min-height: 38px;
      label { font-size: 0.86rem; font-weight: 500; color: var(--text-primary); cursor: pointer; user-select: none; white-space: nowrap; }
    }
    .stocktake-input { flex: 1 1 240px; min-width: 0; }
    .ledger-filter-left { display: flex; align-items: center; gap: 0.55rem; flex-wrap: wrap; flex: 1; min-width: 0; }
    :host ::ng-deep .filter-select { min-width: 210px; }
    @media (max-width: 680px) {
      .toolbar, .stocktake-bar {
        flex-direction: column;
        align-items: stretch;
        gap: 0.7rem;
        padding: 0.8rem;
      }
      .ledger-filter-left {
        width: 100%;
        flex: none;
      }
      :host ::ng-deep .filter-select {
        width: 100%;
        min-width: 0;
      }
      .search-wrap {
        flex: none;
        width: 100%;
        max-width: none;
      }
      .toolbar-controls {
        width: 100%;
        justify-content: space-between;
        gap: 0.65rem;
        flex-wrap: nowrap;
      }
      .check-row {
        min-height: 44px;
      }
      :host ::ng-deep .filter-btn {
        min-height: 44px;
        padding-inline: 1.1rem;
      }
      .stocktake-input {
        flex: none;
        width: 100%;
      }
      :host ::ng-deep .submit-count-btn {
        width: 100%;
        min-height: 44px;
      }
    }
    .muted { font-size: 0.78rem; color: var(--text-secondary); }
    .pos { color: #059669; }
    .neg { color: #dc2626; }
    .stock-triplet { display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.5rem; padding: 0.6rem; background: #f8fafc; border-radius: 8px; text-align: center; div { display: flex; flex-direction: column; gap: 0.15rem; } }
    .section-sub { margin: 1.5rem 0 0.75rem; font-size: 1.05rem; }
    .row-acts { display: flex; align-items: center; gap: 0.35rem; }
    .form-stack { display: flex; flex-direction: column; gap: 0.9rem; }
    .field { display: flex; flex-direction: column; gap: 0.35rem; label { font-size: 0.84rem; font-weight: 600; } }
  `,
})
export class InventoryComponent implements OnInit {
  private readonly api = inject(AdminApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly toast = inject(MessageService);
  private readonly confirm = inject(ConfirmationService);
  private readonly notifState = inject(NotificationStateService);

  readonly items = signal<InventoryRecord[]>([]);
  readonly archivedItems = signal<InventoryRecord[]>([]);
  readonly allInventory = signal<InventoryRecord[]>([]);
  readonly movements = signal<StockMovement[]>([]);
  readonly stocktakes = signal<Stocktake[]>([]);

  search = '';
  archivedSearch = '';
  lowStockOnly = false;
  ledgerTypeFilter = '';
  selectedStockProductId: number | null = null;
  readonly stockProductIdSignal = signal<number | null>(null);
  selectedStocktakeProductId: number | null = null;
  readonly stocktakeProductIdSignal = signal<number | null>(null);
  stocktakeNotes = '';
  countedMap: Record<number, number | undefined> = {};

  readonly movementTypeOptions = [
    { label: 'All Types', value: '' },
    { label: 'Adjustment', value: 'adjustment' },
    { label: 'Purchase', value: 'purchase' },
    { label: 'Online Sale', value: 'sale_online' },
    { label: 'POS Sale', value: 'sale_pos' },
    { label: 'Return Restock', value: 'return_restock' },
    { label: 'Return Damaged', value: 'return_damaged' },
    { label: 'Stocktake', value: 'stocktake' },
  ];

  readonly stocktakeProductOptions = computed(() => {
    const seen = new Map<number, string>();
    for (const row of this.allInventory()) {
      const prod = row.variant?.product;
      if (prod?.id && !seen.has(prod.id)) {
        seen.set(prod.id, prod.name);
      }
    }
    const sorted = Array.from(seen.entries())
      .map(([value, label]) => ({ label, value }))
      .sort((a, b) => a.label.localeCompare(b.label));

    return [{ label: 'All Products', value: null as number | null }, ...sorted];
  });

  readonly filteredStockItems = computed(() => {
    const pid = this.stockProductIdSignal();
    const list = this.items();
    if (pid === null) return list;
    return list.filter((row) => row.variant?.product?.id === pid);
  });

  readonly filteredStocktakeItems = computed(() => {
    const pid = this.stocktakeProductIdSignal();
    const list = this.allInventory();
    if (pid === null) return list;
    return list.filter((row) => row.variant?.product?.id === pid);
  });

  adjustDialog = false;
  adjustTargetLabel = '';
  adjustForm = { variant_id: 0, quantity: 0, reason: '' };

  ngOnInit(): void {
    this.route.queryParamMap.subscribe((params) => {
      if (params.get('lowStock') === '1') {
        this.lowStockOnly = true;
      }
      this.loadAll();
    });
  }

  loadAll(): void {
    this.loadInventory();
    this.loadArchived();
    this.loadAllInventoryForStocktake();
    this.loadMovements();
    this.api.getStocktakes().subscribe((res) => this.stocktakes.set(res.data));
  }

  loadArchived(): void {
    this.api.getArchivedInventory(this.archivedSearch).subscribe((res) => {
      this.archivedItems.set(res.data);
    });
  }

  loadMovements(): void {
    this.api.getMovements(undefined, this.ledgerTypeFilter || undefined).subscribe((res) => this.movements.set(res.data));
  }

  loadInventory(): void {
    this.api.getInventory(this.search, this.lowStockOnly).subscribe((res) => {
      this.items.set(res.data);
    });
  }

  private loadAllInventoryForStocktake(): void {
    this.api.getInventory().subscribe((res) => {
      this.allInventory.set(res.data);
      const map: Record<number, number | undefined> = {};
      for (const row of res.data) {
        map[row.variant_id] = row.on_hand;
      }
      this.countedMap = map;

      // Reset product filter if previously selected product no longer exists
      const pid = this.stocktakeProductIdSignal();
      if (pid !== null && !res.data.some((r) => r.variant?.product?.id === pid)) {
        this.selectedStocktakeProductId = null;
        this.stocktakeProductIdSignal.set(null);
      }
      const stockPid = this.stockProductIdSignal();
      if (stockPid !== null && !res.data.some((r) => r.variant?.product?.id === stockPid)) {
        this.selectedStockProductId = null;
        this.stockProductIdSignal.set(null);
      }
    });
  }

  openAdjust(row: InventoryRecord): void {
    this.adjustTargetLabel = `${row.variant?.product?.name} — ${row.variant?.flavor} (On Hand: ${row.on_hand})`;
    this.adjustForm = { variant_id: row.variant_id, quantity: 0, reason: '' };
    this.adjustDialog = true;
  }

  saveAdjust(): void {
    this.api.adjustStock(this.adjustForm).subscribe({
      next: () => {
        this.adjustDialog = false;
        this.toast.add({ severity: 'success', summary: 'Adjusted', detail: 'Stock movement recorded.' });
        this.loadAll();
        this.notifState.refresh(false);
      },
      error: (err) => this.toast.add({ severity: 'error', summary: 'Error', detail: err.error?.message || 'Invalid adjustment.' }),
    });
  }

  archiveVariant(row: InventoryRecord): void {
    const label = `${row.variant?.product?.name ?? 'Product'} — ${row.variant?.flavor ?? ''}`;
    this.confirm.confirm({
      header: 'Archive Inventory Item',
      message: `Remove "${label}" from active inventory and storefront?`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Archive',
      rejectLabel: 'Cancel',
      acceptButtonStyleClass: 'p-button-danger',
      rejectButtonStyleClass: 'p-button-text p-button-secondary',
      accept: () => {
        this.api.archiveVariant(row.variant_id).subscribe({
          next: () => {
            this.toast.add({
              severity: 'info',
              summary: 'Variant Archived',
              detail: `${label} moved to Archived tab.`,
            });
            this.loadAll();
          },
          error: (err) => this.toast.add({ severity: 'error', summary: 'Error', detail: err.error?.message || 'Could not archive variant.' }),
        });
      },
    });
  }

  restoreVariant(row: InventoryRecord): void {
    const label = `${row.variant?.product?.name ?? 'Product'} — ${row.variant?.flavor ?? ''}`;
    this.confirm.confirm({
      header: 'Restore Archived Stock',
      message: `Restore "${label}" (${row.on_hand} on hand) back to active inventory, POS, and storefront?`,
      icon: 'pi pi-replay',
      acceptLabel: 'Restore',
      rejectLabel: 'Cancel',
      acceptButtonStyleClass: 'p-button-success',
      rejectButtonStyleClass: 'p-button-text p-button-secondary',
      accept: () => {
        this.api.restoreVariant(row.variant_id).subscribe({
          next: () => {
            this.toast.add({
              severity: 'success',
              summary: 'Stock Restored',
              detail: `${label} is back in active inventory.`,
            });
            this.loadAll();
            this.notifState.refresh(false);
          },
          error: (err) => this.toast.add({ severity: 'error', summary: 'Error', detail: err.error?.message || 'Could not restore variant.' }),
        });
      },
    });
  }

  forceDeleteVariant(row: InventoryRecord): void {
    const label = `${row.variant?.product?.name ?? 'Product'} — ${row.variant?.flavor ?? ''}`;
    this.confirm.confirm({
      header: 'Permanently Delete Stock',
      message: `Permanently delete "${label}"? This cannot be undone. Items linked to past orders or purchases cannot be permanently deleted.`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Delete Permanently',
      rejectLabel: 'Cancel',
      acceptButtonStyleClass: 'p-button-danger',
      rejectButtonStyleClass: 'p-button-text p-button-secondary',
      accept: () => {
        this.api.forceDeleteVariant(row.variant_id).subscribe({
          next: () => {
            this.toast.add({
              severity: 'info',
              summary: 'Deleted Permanently',
              detail: `${label} was permanently removed.`,
            });
            this.loadAll();
          },
          error: (err) => this.toast.add({ severity: 'warn', summary: 'Cannot Delete', detail: err.error?.message || 'Could not permanently delete variant.' }),
        });
      },
    });
  }

  deleteMovement(m: StockMovement): void {
    this.confirm.confirm({
      header: 'Delete Ledger Entry',
      message: `Delete this ${m.type} movement (${m.quantity > 0 ? '+' + m.quantity : m.quantity}) from the stock ledger?`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Delete',
      rejectLabel: 'Cancel',
      acceptButtonStyleClass: 'p-button-danger',
      rejectButtonStyleClass: 'p-button-text p-button-secondary',
      accept: () => {
        this.api.deleteMovement(m.id).subscribe({
          next: () => {
            this.toast.add({ severity: 'info', summary: 'Deleted', detail: 'Stock ledger entry deleted.' });
            this.loadAll();
          },
          error: (err) => this.toast.add({ severity: 'error', summary: 'Error', detail: err.error?.message || 'Could not delete ledger entry.' }),
        });
      },
    });
  }

  deleteStocktake(s: Stocktake): void {
    this.confirm.confirm({
      header: 'Delete Stocktake Record',
      message: `Permanently delete stocktake "${s.reference_number}"?`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Delete',
      rejectLabel: 'Cancel',
      acceptButtonStyleClass: 'p-button-danger',
      rejectButtonStyleClass: 'p-button-text p-button-secondary',
      accept: () => {
        this.api.deleteStocktake(s.id).subscribe({
          next: (res) => {
            this.toast.add({ severity: 'info', summary: 'Deleted', detail: res.message });
            this.loadAll();
          },
          error: (err) => this.toast.add({ severity: 'error', summary: 'Error', detail: err.error?.message || 'Could not delete stocktake.' }),
        });
      },
    });
  }

  submitStocktake(): void {
    const items = this.filteredStocktakeItems().map((r) => ({
      variant_id: r.variant_id,
      counted_quantity: Number(this.countedMap[r.variant_id] ?? r.on_hand),
    }));

    this.api.createStocktake({ notes: this.stocktakeNotes || undefined, items }).subscribe({
      next: () => {
        this.stocktakeNotes = '';
        this.toast.add({ severity: 'success', summary: 'Stocktake Saved', detail: 'Adjustments posted for all discrepancies.' });
        this.loadAll();
        this.notifState.refresh(false);
      },
      error: (err) => this.toast.add({ severity: 'error', summary: 'Error', detail: err.error?.message || 'Failed to save stocktake.' }),
    });
  }
}
