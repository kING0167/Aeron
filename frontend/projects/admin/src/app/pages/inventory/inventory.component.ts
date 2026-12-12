import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { TableModule } from 'primeng/table';
import { TabsModule } from 'primeng/tabs';
import { TagModule } from 'primeng/tag';
import { AdminApiService, InventoryRecord, StockMovement, Stocktake } from 'shared';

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
    TagModule,
  ],
  template: `
    <div class="page-header">
      <div>
        <h2>Inventory & Stocktake</h2>
        <p>Available = On Hand − Reserved. Every change writes an immutable stock movement.</p>
      </div>
      <p-button label="Refresh" icon="pi pi-refresh" [outlined]="true" (onClick)="loadAll()" />
    </div>

    <p-tabs value="0">
      <p-tablist>
        <p-tab value="0">Live Stock ({{ items().length }})</p-tab>
        <p-tab value="1">Stock Movements Ledger</p-tab>
        <p-tab value="2">Physical Stocktake</p-tab>
      </p-tablist>

      <p-tabpanels>
        <p-tabpanel value="0">
          <div class="toolbar">
            <input pInputText [(ngModel)]="search" (keyup.enter)="loadInventory()" placeholder="Search product, flavor, SKU..." class="search-input" />
            <div class="check-row">
              <p-checkbox [(ngModel)]="lowStockOnly" [binary]="true" inputId="lowOnly" (onChange)="loadInventory()" />
              <label for="lowOnly">Low Stock Only</label>
            </div>
            <p-button label="Filter" icon="pi pi-search" (onClick)="loadInventory()" />
          </div>

          <p-table [value]="items()" styleClass="p-datatable-sm">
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
                <td>
                  {{ row.variant?.price | currency: 'PHP':'symbol':'1.2-2' }}
                  <div class="muted">Cost: {{ row.variant?.cost_price | currency: 'PHP':'symbol':'1.2-2' }}</div>
                </td>
                <td><strong>{{ row.on_hand }}</strong></td>
                <td>{{ row.reserved }}</td>
                <td><strong>{{ row.available }}</strong></td>
                <td>
                  @if (row.on_hand <= (row.variant?.low_stock_threshold ?? 5)) {
                    <p-tag value="LOW STOCK" severity="danger" />
                  } @else {
                    <p-tag value="OK" severity="success" />
                  }
                </td>
                <td>
                  <p-button label="Adjust" icon="pi pi-sliders-h" size="small" [outlined]="true" (onClick)="openAdjust(row)" />
                </td>
              </tr>
            </ng-template>
          </p-table>
        </p-tabpanel>

        <p-tabpanel value="1">
          <p-table [value]="movements()" styleClass="p-datatable-sm">
            <ng-template #header>
              <tr>
                <th>Date</th>
                <th>Product / Flavor</th>
                <th>Type</th>
                <th>Delta</th>
                <th>Balance After</th>
                <th>Reason</th>
                <th>By</th>
              </tr>
            </ng-template>
            <ng-template #body let-m>
              <tr>
                <td>{{ m.created_at | date: 'short' }}</td>
                <td>{{ m.variant?.product?.name }} — {{ m.variant?.flavor }}</td>
                <td><p-tag [value]="m.type" severity="info" /></td>
                <td [class.pos]="m.quantity > 0" [class.neg]="m.quantity < 0">
                  <strong>{{ m.quantity > 0 ? '+' + m.quantity : m.quantity }}</strong>
                </td>
                <td>{{ m.balance_after }}</td>
                <td>{{ m.reason || '—' }}</td>
                <td>{{ m.user?.name || 'System' }}</td>
              </tr>
            </ng-template>
          </p-table>
        </p-tabpanel>

        <p-tabpanel value="2">
          <div class="stocktake-bar">
            <input pInputText [(ngModel)]="stocktakeNotes" placeholder="Stocktake notes (e.g., Weekly shelf audit)" style="width: 340px" />
            <p-button label="Submit Physical Count" icon="pi pi-check-square" (onClick)="submitStocktake()" [disabled]="items().length === 0" />
          </div>

          <p-table [value]="items()" styleClass="p-datatable-sm">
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
                <td>{{ row.on_hand }}</td>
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
          </p-table>

          <h3 style="margin-top: 1.5rem">Past Stocktakes</h3>
          <p-table [value]="stocktakes()" styleClass="p-datatable-sm">
            <ng-template #header>
              <tr>
                <th>Reference</th>
                <th>Completed</th>
                <th>Items Counted</th>
                <th>Notes</th>
              </tr>
            </ng-template>
            <ng-template #body let-s>
              <tr>
                <td><code>{{ s.reference_number }}</code></td>
                <td>{{ s.completed_at | date: 'short' }}</td>
                <td>{{ s.items_count }}</td>
                <td>{{ s.notes || '—' }}</td>
              </tr>
            </ng-template>
          </p-table>
        </p-tabpanel>
      </p-tabpanels>
    </p-tabs>

    <p-dialog [(visible)]="adjustDialog" header="Manual Stock Adjustment" [modal]="true" [style]="{ width: '440px' }">
      <div class="form-stack">
        <div><strong>{{ adjustTargetLabel }}</strong></div>
        <div class="field">
          <label>Quantity Change (+ add / - subtract) *</label>
          <p-inputnumber [(ngModel)]="adjustForm.quantity" fluid />
        </div>
        <div class="field">
          <label>Reason *</label>
          <input pInputText [(ngModel)]="adjustForm.reason" placeholder="e.g., Damaged bottle, Found extra unit" fluid />
        </div>
      </div>
      <ng-template #footer>
        <p-button label="Cancel" severity="secondary" [text]="true" (onClick)="adjustDialog = false" />
        <p-button label="Apply Adjustment" icon="pi pi-check" (onClick)="saveAdjust()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .page-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 1.25rem; h2 { margin: 0; } p { margin: 0.25rem 0 0; color: var(--text-secondary); font-size: 0.9rem; } }
    .toolbar, .stocktake-bar { display: flex; gap: 0.75rem; align-items: center; flex-wrap: wrap; margin-bottom: 1rem; }
    .search-input { width: 300px; max-width: 100%; }
    .check-row { display: flex; align-items: center; gap: 0.4rem; }
    .muted { font-size: 0.8rem; color: var(--text-secondary); }
    .pos { color: #16a34a; }
    .neg { color: #dc2626; }
    .form-stack { display: flex; flex-direction: column; gap: 0.9rem; }
    .field { display: flex; flex-direction: column; gap: 0.35rem; label { font-size: 0.85rem; font-weight: 600; } }
  `,
})
export class InventoryComponent implements OnInit {
  private readonly api = inject(AdminApiService);
  private readonly toast = inject(MessageService);

  readonly items = signal<InventoryRecord[]>([]);
  readonly movements = signal<StockMovement[]>([]);
  readonly stocktakes = signal<Stocktake[]>([]);

  search = '';
  lowStockOnly = false;
  stocktakeNotes = '';
  countedMap: Record<number, number | undefined> = {};

  adjustDialog = false;
  adjustTargetLabel = '';
  adjustForm = { variant_id: 0, quantity: 0, reason: '' };

  ngOnInit(): void {
    this.loadAll();
  }

  loadAll(): void {
    this.loadInventory();
    this.api.getMovements().subscribe((res) => this.movements.set(res.data));
    this.api.getStocktakes().subscribe((res) => this.stocktakes.set(res.data));
  }

  loadInventory(): void {
    this.api.getInventory(this.search, this.lowStockOnly).subscribe((res) => {
      this.items.set(res.data);
      const map: Record<number, number> = {};
      for (const row of res.data) {
        map[row.variant_id] = row.on_hand;
      }
      this.countedMap = map;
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
      },
      error: (err) => this.toast.add({ severity: 'error', summary: 'Error', detail: err.error?.message || 'Invalid adjustment.' }),
    });
  }

  submitStocktake(): void {
    const items = this.items().map((r) => ({
      variant_id: r.variant_id,
      counted_quantity: Number(this.countedMap[r.variant_id] ?? r.on_hand),
    }));

    this.api.createStocktake({ notes: this.stocktakeNotes || undefined, items }).subscribe({
      next: () => {
        this.stocktakeNotes = '';
        this.toast.add({ severity: 'success', summary: 'Stocktake Saved', detail: 'Adjustments posted for all discrepancies.' });
        this.loadAll();
      },
      error: (err) => this.toast.add({ severity: 'error', summary: 'Error', detail: err.error?.message || 'Failed to save stocktake.' }),
    });
  }
}
