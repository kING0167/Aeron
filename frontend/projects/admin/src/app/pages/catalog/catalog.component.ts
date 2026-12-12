import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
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
import { TextareaModule } from 'primeng/textarea';
import { AdminApiService, Category, compressImageIfNeeded, formatFileSize, Product, ProductVariant } from 'shared';

@Component({
  selector: 'app-catalog',
  imports: [
    CurrencyPipe,
    FormsModule,
    TabsModule,
    TableModule,
    ButtonModule,
    DialogModule,
    InputTextModule,
    InputNumberModule,
    SelectModule,
    TagModule,
    CheckboxModule,
    TextareaModule,
  ],
  template: `
    <div class="page-header">
      <div>
        <h1>Catalog Management</h1>
        <p>Products, flavor variants, margins, and storefront availability</p>
      </div>
      <div class="actions">
        <p-button label="New Category" icon="pi pi-folder-plus" severity="secondary" [outlined]="true" (onClick)="openCategoryDialog()" />
        <p-button label="New Product" icon="pi pi-plus" (onClick)="openProductDialog()" />
      </div>
    </div>

    <p-tabs value="0">
      <p-tablist>
        <p-tab value="0">Products ({{ products().length }})</p-tab>
        <p-tab value="1">Categories ({{ categories().length }})</p-tab>
      </p-tablist>

      <p-tabpanels>
        <p-tabpanel value="0">
          <!-- Compact Filter & Summary Bar -->
          <div class="filter-bar ops-panel">
            <div class="filter-left">
              <div class="search-wrap">
                <i class="pi pi-search" aria-hidden="true"></i>
                <input
                  pInputText
                  [(ngModel)]="search"
                  (input)="searchSignal.set(search)"
                  (keyup.enter)="loadProducts()"
                  placeholder="Search product, flavor, or SKU..."
                  aria-label="Search products"
                  fluid
                />
                @if (search) {
                  <button type="button" class="clear-x" aria-label="Clear search" (click)="search = ''; searchSignal.set(''); loadProducts()">
                    <i class="pi pi-times" aria-hidden="true"></i>
                  </button>
                }
              </div>

              <p-select
                [options]="categoryFilterOptions()"
                [(ngModel)]="selectedCategoryFilter"
                (onChange)="categoryFilterSignal.set($event.value)"
                optionLabel="label"
                optionValue="value"
                placeholder="All Categories"
                styleClass="filter-select"
              />

              <div class="seg-group" role="group" aria-label="Stock filter">
                <button type="button" [class.active]="stockFilter() === 'all'" (click)="stockFilter.set('all')">All</button>
                <button type="button" [class.active]="stockFilter() === 'in_stock'" (click)="stockFilter.set('in_stock')">In Stock</button>
                <button type="button" [class.active]="stockFilter() === 'out'" (click)="stockFilter.set('out')">Out of Stock</button>
              </div>
            </div>

            <div class="summary-stats mono">
              <span><strong>{{ catalogStats().variants }}</strong> flavors</span>
              <span class="sep">·</span>
              <span class="ok-stat"><strong>{{ catalogStats().totalUnits }}</strong> avail</span>
              @if (catalogStats().outOfStock > 0) {
                <span class="sep">·</span>
                <span class="out-stat"><strong>{{ catalogStats().outOfStock }}</strong> out</span>
              }
            </div>
          </div>

          <!-- Structured Product + Aligned Variant Cards -->
          @if (loading()) {
            <div class="skeleton-panel" aria-hidden="true"></div>
          } @else if (filteredProducts().length === 0) {
            <div class="empty-box">
              <i class="pi pi-box" aria-hidden="true"></i>
              <strong>No matching products</strong>
              <p>Try clearing your filters or create a new product with flavor variants.</p>
              <p-button label="New Product" icon="pi pi-plus" size="small" (onClick)="openProductDialog()" />
            </div>
          } @else {
            <div class="product-stack">
              @for (p of filteredProducts(); track p.id) {
                <article class="product-group">
                  <!-- Product Header -->
                  <header class="pg-header">
                    <div class="pg-identity">
                      @if (p.image_url) {
                        <img [src]="p.image_url" [alt]="p.name" class="pg-thumb" />
                      } @else {
                        <div class="pg-monogram" aria-hidden="true">{{ productInitials(p.name) }}</div>
                      }

                      <div class="pg-title-block">
                        <div class="pg-name-row">
                          <h2>{{ p.name }}</h2>
                          <p-tag [value]="p.is_active ? 'Active' : 'Inactive'" [severity]="p.is_active ? 'success' : 'danger'" />
                        </div>
                        <div class="pg-meta">
                          @if (p.brand) {
                            <span class="meta-strong">{{ p.brand }}</span>
                          }
                          <span class="meta-chip">{{ p.category?.name }}</span>
                          <span class="meta-chip">{{ p.is_device ? 'Device' : 'Consumable' }}</span>
                          <span class="meta-stat mono">
                            {{ (p.variants || []).length }} {{ p.is_device ? 'option(s)' : 'flavor(s)' }}
                          </span>
                          <span class="meta-stat mono">{{ totalProductStock(p) }} in stock</span>
                        </div>
                      </div>
                    </div>

                    <div class="pg-actions">
                      <p-button [label]="p.is_device ? 'Add Option' : 'Add Flavor'" icon="pi pi-plus" size="small" [outlined]="true" (onClick)="openAddVariant(p)" />
                      <p-button
                        icon="pi pi-pencil"
                        label="Edit"
                        size="small"
                        severity="secondary"
                        [outlined]="true"
                        [ariaLabel]="'Edit product ' + p.name"
                        (onClick)="openEditProduct(p)"
                      />
                      <p-button
                        icon="pi pi-trash"
                        severity="danger"
                        [text]="true"
                        size="small"
                        [ariaLabel]="'Archive product ' + p.name"
                        (onClick)="archiveProduct(p)"
                      />
                    </div>
                  </header>

                  <!-- Razor-Aligned Variant Table -->
                  <div class="variant-table">
                    <div class="vt-head">
                      <span>{{ p.is_device ? 'Color / Option' : 'Flavor' }}</span>
                      <span>SKU</span>
                      <span class="num">Price</span>
                      <span class="num">Cost / Margin</span>
                      <span class="num">Stock</span>
                      <span class="num">Edit</span>
                    </div>

                    @for (v of visibleVariants(p); track v.id) {
                      @let avail = v.inventory?.available ?? 0;
                      @let margin = calcMargin(v.price, v.cost_price);
                      <div class="vt-row" [class.inactive-var]="!v.is_active">
                        <div class="vt-flavor">
                          <strong>{{ v.flavor }}</strong>
                          @if (!v.is_active) {
                            <span class="muted"> (Hidden)</span>
                          }
                        </div>

                        <div class="vt-sku">
                          <code class="sku-code">{{ v.sku }}</code>
                        </div>

                        <div class="vt-price num mono">
                          <strong>{{ v.price | currency: 'PHP':'symbol':'1.2-2' }}</strong>
                        </div>

                        <div class="vt-cost num mono">
                          <span>{{ v.cost_price | currency: 'PHP':'symbol':'1.2-2' }}</span>
                          @if (margin !== null) {
                            <span class="margin-pill">{{ margin }}%</span>
                          }
                        </div>

                        <div class="vt-stock num">
                          <span class="avail-pill mono" [class.zero]="avail === 0" [class.low]="avail > 0 && avail <= v.low_stock_threshold">
                            {{ avail === 0 ? 'Out of stock' : avail + ' avail' }}
                          </span>
                        </div>

                        <div class="vt-act num">
                          <p-button
                            icon="pi pi-pencil"
                            [text]="true"
                            size="small"
                            [ariaLabel]="'Edit ' + (p.is_device ? 'option ' : 'flavor ') + v.flavor"
                            (onClick)="openEditVariant(v, p.is_device)"
                          />
                        </div>
                      </div>
                    }
                  </div>
                </article>
              }
            </div>
          }
        </p-tabpanel>

        <p-tabpanel value="1">
          <div class="desktop-table">
            <p-table [value]="categories()" styleClass="p-datatable-sm">
              <ng-template #header>
                <tr>
                  <th>Name</th>
                  <th>Description</th>
                  <th>Products</th>
                  <th>Status</th>
                  <th style="width: 140px">Actions</th>
                </tr>
              </ng-template>
              <ng-template #body let-c>
                <tr>
                  <td><strong>{{ c.name }}</strong></td>
                  <td>{{ c.description || '—' }}</td>
                  <td class="mono">{{ c.products_count ?? 0 }}</td>
                  <td><p-tag [value]="c.is_active ? 'Active' : 'Inactive'" [severity]="c.is_active ? 'success' : 'warn'" /></td>
                  <td>
                    <p-button icon="pi pi-pencil" [text]="true" size="small" [ariaLabel]="'Edit category ' + c.name" (onClick)="openCategoryDialog(c)" />
                    <p-button icon="pi pi-trash" severity="danger" [text]="true" size="small" [ariaLabel]="'Delete category ' + c.name" (onClick)="deleteCategory(c)" />
                  </td>
                </tr>
              </ng-template>
              <ng-template #emptymessage>
                <tr><td colspan="5" class="empty-cell">No categories created yet.</td></tr>
              </ng-template>
            </p-table>
          </div>

          <div class="mobile-cards">
            @for (c of categories(); track c.id) {
              <div class="m-card">
                <div class="m-card-head">
                  <div>
                    <strong>{{ c.name }}</strong>
                    <div class="muted">{{ c.description || 'No description' }}</div>
                  </div>
                  <p-tag [value]="(c.products_count ?? 0) + ' items'" severity="secondary" />
                </div>
                <div class="m-card-actions">
                  <p-button label="Edit" icon="pi pi-pencil" size="small" [outlined]="true" (onClick)="openCategoryDialog(c)" />
                  <p-button label="Delete" icon="pi pi-trash" size="small" severity="danger" [text]="true" (onClick)="deleteCategory(c)" />
                </div>
              </div>
            } @empty {
              <div class="empty-box">
                <i class="pi pi-folder" aria-hidden="true"></i>
                <strong>No categories yet</strong>
                <p-button label="New Category" icon="pi pi-folder-plus" size="small" (onClick)="openCategoryDialog()" />
              </div>
            }
          </div>
        </p-tabpanel>
      </p-tabpanels>
    </p-tabs>

    <!-- Category Dialog -->
    <p-dialog [(visible)]="categoryDialog" [header]="editingCategoryId ? 'Edit Category' : 'New Category'" [modal]="true" [style]="{ width: '440px', maxWidth: '94vw' }">
      <div class="form-stack">
        <div class="field">
          <label>Name *</label>
          <input pInputText [(ngModel)]="catForm.name" fluid />
        </div>
        <div class="field">
          <label>Description</label>
          <textarea pTextarea [(ngModel)]="catForm.description" rows="2" fluid></textarea>
        </div>
        <div class="check-row">
          <p-checkbox [(ngModel)]="catForm.is_active" [binary]="true" inputId="catActive" />
          <label for="catActive">Active</label>
        </div>
      </div>
      <ng-template #footer>
        <p-button label="Cancel" severity="secondary" [text]="true" (onClick)="categoryDialog = false" />
        <p-button label="Save" icon="pi pi-check" (onClick)="saveCategory()" />
      </ng-template>
    </p-dialog>

    <!-- New Product Dialog -->
    <p-dialog [(visible)]="productDialog" [header]="prodForm.is_device ? 'New Hardware / Device' : 'New Product & Flavors'" [modal]="true" [style]="{ width: '780px', maxWidth: '95vw' }">
      <div class="form-stack">
        <div class="grid-2">
          <div class="field">
            <label>Category *</label>
            <p-select
              [options]="categories()"
              [(ngModel)]="prodForm.category_id"
              (onChange)="onProductCategoryChange($event.value)"
              optionLabel="name"
              optionValue="id"
              placeholder="Select category"
              fluid
            />
          </div>
          <div class="field">
            <label>Brand</label>
            <input pInputText [(ngModel)]="prodForm.brand" placeholder="e.g., RELX, Flava, BLCK MNL" fluid />
          </div>
        </div>
        <div class="field">
          <label>Product Name *</label>
          <input pInputText [(ngModel)]="prodForm.name" [placeholder]="prodForm.is_device ? 'e.g., BLCK MNL V5 Battery' : 'e.g., Flava 50000'" fluid />
        </div>
        <div class="field">
          <label>Description</label>
          <textarea pTextarea [(ngModel)]="prodForm.description" rows="2" fluid></textarea>
        </div>
        <div class="grid-2">
          <div class="field">
            <label>Product Photo (Transparent PNG/WebP — auto-compressed if large)</label>
            <input type="file" accept="image/*" (change)="onProductImageSelected($event)" />
            @if (imageStatusNote()) {
              <span class="muted">{{ imageStatusNote() }}</span>
            }
          </div>
          <div class="check-row" style="align-self: end">
            <p-checkbox [(ngModel)]="prodForm.is_device" [binary]="true" inputId="prodDevice" (onChange)="onDeviceToggle()" />
            <label for="prodDevice">Hardware / Device (no flavors · eligible for defective return)</label>
          </div>
        </div>

        <div class="variants-box">
          <div class="variants-header">
            <strong>{{ prodForm.is_device ? 'Pricing, Stock & Color / Edition' : 'Flavor Variants *' }}</strong>
            <p-button
              [label]="prodForm.is_device ? 'Add Color / Option' : 'Add Flavor'"
              icon="pi pi-plus"
              size="small"
              [outlined]="true"
              (onClick)="addDraftVariant()"
            />
          </div>
          @for (v of prodForm.variants; track $index) {
            <div class="draft-var-card">
              <div class="draft-var-top">
                <span class="draft-var-num">{{ prodForm.is_device ? 'Option ' + ($index + 1) : 'Flavor ' + ($index + 1) }}</span>
                @if (prodForm.variants.length > 1) {
                  <p-button icon="pi pi-times" label="Remove" severity="danger" [text]="true" size="small" ariaLabel="Remove row" (onClick)="prodForm.variants.splice($index, 1)" />
                }
              </div>
              <div class="draft-var-grid">
                <div class="sub-field draft-flavor">
                  <label>{{ prodForm.is_device ? 'Color / Edition (optional)' : 'Flavor *' }}</label>
                  <input
                    pInputText
                    [(ngModel)]="v.flavor"
                    [placeholder]="prodForm.is_device ? 'Leave blank for Standard, or e.g. Matte Black' : 'e.g., Menthol'"
                    fluid
                  />
                </div>
                <div class="sub-field">
                  <label>Selling Price</label>
                  <p-inputnumber [(ngModel)]="v.price" mode="currency" currency="PHP" placeholder="Price" fluid />
                </div>
                <div class="sub-field">
                  <label>Cost Price</label>
                  <p-inputnumber [(ngModel)]="v.cost_price" mode="currency" currency="PHP" placeholder="Cost" fluid />
                </div>
                <div class="sub-field">
                  <label>Initial Stock</label>
                  <p-inputnumber [(ngModel)]="v.initial_stock" [min]="0" placeholder="0" fluid />
                </div>
                <div class="sub-field">
                  <label>Low-Stock Alert</label>
                  <p-inputnumber [(ngModel)]="v.low_stock_threshold" [min]="0" placeholder="5" fluid />
                </div>
              </div>
            </div>
          }
        </div>
      </div>
      <ng-template #footer>
        <p-button label="Cancel" severity="secondary" [text]="true" (onClick)="productDialog = false" />
        <p-button label="Create Product" icon="pi pi-check" (onClick)="saveProduct()" />
      </ng-template>
    </p-dialog>

    <!-- Edit Product Dialog (Update Info & Upload Photo) -->
    <p-dialog [(visible)]="editProductDialog" header="Edit Product" [modal]="true" [style]="{ width: '540px', maxWidth: '94vw' }">
      <div class="form-stack">
        <div class="grid-2">
          <div class="field">
            <label>Category *</label>
            <p-select [options]="categories()" [(ngModel)]="editProdForm.category_id" optionLabel="name" optionValue="id" fluid />
          </div>
          <div class="field">
            <label>Brand</label>
            <input pInputText [(ngModel)]="editProdForm.brand" fluid />
          </div>
        </div>
        <div class="field">
          <label>Product Name *</label>
          <input pInputText [(ngModel)]="editProdForm.name" fluid />
        </div>
        <div class="field">
          <label>Description</label>
          <textarea pTextarea [(ngModel)]="editProdForm.description" rows="2" fluid></textarea>
        </div>
        <div class="field">
          <label>Replace Product Photo (Transparent PNG/WebP — auto-compressed if large)</label>
          <input type="file" accept="image/*" (change)="onEditImageSelected($event)" />
          @if (editImageStatusNote()) {
            <span class="muted">{{ editImageStatusNote() }}</span>
          }
        </div>
        <div class="check-row">
          <p-checkbox [(ngModel)]="editProdForm.is_device" [binary]="true" inputId="editDev" />
          <label for="editDev">Hardware / Device</label>
        </div>
        <div class="check-row">
          <p-checkbox [(ngModel)]="editProdForm.is_active" [binary]="true" inputId="editAct" />
          <label for="editAct">Active on storefront &amp; POS</label>
        </div>
      </div>
      <ng-template #footer>
        <p-button label="Cancel" severity="secondary" [text]="true" (onClick)="editProductDialog = false" />
        <p-button label="Save Changes" icon="pi pi-check" (onClick)="updateProduct()" />
      </ng-template>
    </p-dialog>

    <!-- Variant Dialog (Add or Edit) -->
    <p-dialog
      [(visible)]="variantDialog"
      [header]="editingVariantId ? (targetProductIsDevice ? 'Edit Color / Option' : 'Edit Flavor Variant') : (targetProductIsDevice ? 'Add Color / Option' : 'Add Flavor Variant')"
      [modal]="true"
      [style]="{ width: '460px', maxWidth: '94vw' }"
    >
      <div class="form-stack">
        <div class="field">
          <label>{{ targetProductIsDevice ? 'Color / Edition (leave blank for Standard)' : 'Flavor *' }}</label>
          <input pInputText [(ngModel)]="varForm.flavor" [placeholder]="targetProductIsDevice ? 'e.g., Matte Black or Standard' : 'e.g., Menthol'" fluid />
        </div>
        <div class="grid-2">
          <div class="field">
            <label>Selling Price (PHP) *</label>
            <p-inputnumber [(ngModel)]="varForm.price" mode="currency" currency="PHP" fluid />
          </div>
          <div class="field">
            <label>Cost Price (PHP)</label>
            <p-inputnumber [(ngModel)]="varForm.cost_price" mode="currency" currency="PHP" fluid />
          </div>
        </div>
        <div class="field">
          <label>Low-Stock Threshold</label>
          <p-inputnumber [(ngModel)]="varForm.low_stock_threshold" [min]="0" fluid />
        </div>
        <div class="check-row">
          <p-checkbox [(ngModel)]="varForm.is_active" [binary]="true" inputId="varActive" />
          <label for="varActive">Active</label>
        </div>
      </div>
      <ng-template #footer>
        <p-button label="Cancel" severity="secondary" [text]="true" (onClick)="variantDialog = false" />
        <p-button label="Save Variant" icon="pi pi-check" (onClick)="saveVariant()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .page-header {
      display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 1rem; margin-bottom: 1.25rem;
      h1 { margin: 0; font-size: 1.5rem; font-weight: 700; }
      p { margin: 0.2rem 0 0; color: var(--text-secondary); font-size: 0.88rem; }
    }
    .actions { display: flex; gap: 0.55rem; flex-wrap: wrap; }

    /* Compact Filter Bar */
    .filter-bar {
      display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.85rem;
      padding: 0.75rem 1rem; margin-bottom: 1rem;
    }

    .filter-left { display: flex; align-items: center; flex-wrap: wrap; gap: 0.65rem; flex: 1; }

    .search-wrap {
      position: relative; display: flex; align-items: center; width: 300px; max-width: 100%;
      i.pi-search { position: absolute; left: 0.85rem; color: #64748b; font-size: 0.85rem; pointer-events: none; z-index: 1; }
      input { padding-left: 2.3rem !important; padding-right: 2.1rem !important; }
    }

    .clear-x {
      position: absolute; right: 0.35rem; width: 30px; height: 30px; border: none; background: transparent;
      color: #64748b; display: inline-flex; align-items: center; justify-content: center;
    }

    .seg-group {
      display: inline-flex; padding: 3px; border-radius: 9px; background: #f1f5f9; border: 1px solid var(--surface-border);
      button {
        border: none; background: transparent; padding: 0.38rem 0.75rem; border-radius: 6px;
        font-size: 0.8rem; font-weight: 600; color: var(--text-secondary); min-height: 32px;
        &.active { background: #ffffff; color: var(--text-primary); box-shadow: 0 1px 2px rgba(15, 23, 42, 0.08); }
      }
    }

    .summary-stats { display: flex; align-items: center; gap: 0.45rem; font-size: 0.8rem; color: var(--text-secondary); white-space: nowrap; }
    .ok-stat strong { color: #059669; }
    .out-stat strong { color: #dc2626; }
    .sep { opacity: 0.4; }

    /* Product Group Cards */
    .product-stack { display: flex; flex-direction: column; gap: 1rem; }

    .product-group {
      background: var(--surface-card); border: 1px solid var(--surface-border); border-radius: var(--radius-md); overflow: hidden;
    }

    .pg-header {
      display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.9rem;
      padding: 1rem 1.2rem; border-bottom: 1px solid var(--surface-border); background: #ffffff;
    }

    .pg-identity { display: flex; align-items: center; gap: 0.9rem; min-width: 0; }

    .pg-thumb, .pg-monogram {
      width: 48px; height: 48px; border-radius: 10px; flex-shrink: 0;
    }

    .pg-thumb { object-fit: contain; background: #0f172a; padding: 3px; border: 1px solid var(--surface-border); }

    .pg-monogram {
      background: linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%);
      color: #dbeafe; font-family: var(--font-mono); font-weight: 700; font-size: 0.95rem;
      display: inline-flex; align-items: center; justify-content: center; letter-spacing: 0.04em;
    }

    .pg-title-block { min-width: 0; }
    .pg-name-row { display: flex; align-items: center; gap: 0.55rem; flex-wrap: wrap; h2 { margin: 0; font-size: 1.08rem; font-weight: 700; color: var(--text-primary); } }
    .pg-meta { display: flex; align-items: center; flex-wrap: wrap; gap: 0.35rem 0.55rem; margin-top: 0.28rem; font-size: 0.8rem; color: var(--text-secondary); }
    .meta-strong { font-weight: 700; color: #334155; }
    .meta-chip { background: #f1f5f9; color: #475569; padding: 0.1rem 0.45rem; border-radius: 5px; font-size: 0.74rem; font-weight: 600; }
    .meta-stat { font-size: 0.76rem; color: #64748b; }
    .pg-actions { display: flex; align-items: center; gap: 0.45rem; flex-wrap: wrap; }

    /* Razor-Aligned Variant Table */
    .variant-table { display: flex; flex-direction: column; }

    .vt-head, .vt-row {
      display: grid;
      grid-template-columns: minmax(150px, 1.3fr) minmax(200px, 1.6fr) 115px 150px 125px 60px;
      align-items: center;
      gap: 0.75rem;
      padding: 0.65rem 1.2rem;
    }

    .vt-head {
      background: #f8fafc;
      border-bottom: 1px solid var(--surface-border);
      font-size: 0.7rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: #64748b;
    }

    .vt-row {
      border-bottom: 1px solid #f1f5f9;
      font-size: 0.88rem;
      transition: background-color 140ms ease;

      &:last-child { border-bottom: none; }
      &.inactive-var { opacity: 0.55; }
    }

    @media (hover: hover) and (pointer: fine) {
      .vt-row:hover { background: #f8fafc; }
    }

    .num { text-align: right; justify-self: end; }
    .sku-code { font-size: 0.75rem; color: #475569; background: #f1f5f9; padding: 0.16rem 0.48rem; border-radius: 5px; }

    .vt-cost {
      display: inline-flex; align-items: center; justify-content: flex-end; gap: 0.4rem; font-size: 0.82rem; color: var(--text-secondary);
    }

    .margin-pill {
      font-size: 0.7rem; font-weight: 700; padding: 0.1rem 0.4rem; border-radius: 5px;
      background: #eff6ff; color: #1e40af;
    }

    .avail-pill {
      display: inline-flex; align-items: center; font-size: 0.74rem; font-weight: 700;
      padding: 0.18rem 0.6rem; border-radius: 999px; white-space: nowrap;
      background: #ecfdf5; color: #065f46;
      &.low { background: #fffbeb; color: #b45309; }
      &.zero { background: #fef2f2; color: #b91c1c; }
    }

    /* Responsive Mobile Stacking for Filter Bar & Variant Rows */
    @media (max-width: 860px) {
      .page-header .actions {
        width: 100%;
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 0.55rem;
      }
      :host ::ng-deep .page-header .actions .p-button {
        width: 100%;
        min-height: 44px;
        justify-content: center;
      }
      .filter-bar {
        flex-direction: column;
        align-items: stretch;
        gap: 0.7rem;
        padding: 0.8rem;
      }
      .filter-left {
        flex: none;
        flex-direction: column;
        align-items: stretch;
        width: 100%;
        gap: 0.6rem;
      }
      .search-wrap {
        width: 100%;
        max-width: none;
      }
      :host ::ng-deep .filter-select {
        width: 100%;
      }
      .seg-group {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        width: 100%;
        button {
          width: 100%;
          min-height: 40px;
          padding: 0.35rem 0.3rem;
          font-size: 0.78rem;
          white-space: nowrap;
        }
      }
      .summary-stats {
        width: 100%;
        justify-content: flex-start;
        padding-top: 0.6rem;
        border-top: 1px solid var(--surface-border);
      }
      :host ::ng-deep .pg-actions .p-button,
      :host ::ng-deep .vt-act .p-button {
        min-height: 44px;
        min-width: 44px;
      }
      .vt-head { display: none; }
      .vt-row {
        grid-template-columns: 1fr auto;
        gap: 0.35rem 0.75rem;
        padding: 0.85rem 1rem;
      }
      .vt-flavor { grid-column: 1; }
      .vt-act { grid-column: 2; grid-row: 1; }
      .vt-sku { grid-column: 1 / -1; }
      .vt-price { grid-column: 1; text-align: left; justify-self: start; }
      .vt-stock { grid-column: 2; }
      .vt-cost { grid-column: 1 / -1; justify-self: start; }
    }

    .skeleton-panel { height: 260px; border-radius: var(--radius-md); background: #e2e8f0; }
    .muted { font-size: 0.78rem; color: var(--text-secondary); }
    .form-stack { display: flex; flex-direction: column; gap: 0.9rem; }
    .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 0.75rem; }
    @media (max-width: 560px) { .grid-2 { grid-template-columns: 1fr; } }
    .field { display: flex; flex-direction: column; gap: 0.35rem; label { font-size: 0.84rem; font-weight: 600; } }
    .check-row { display: flex; align-items: center; gap: 0.5rem; }
    .variants-box { border: 1px solid var(--surface-border); border-radius: 10px; padding: 0.75rem; display: flex; flex-direction: column; gap: 0.65rem; min-width: 0; }
    .variants-header { display: flex; justify-content: space-between; align-items: center; }
    .draft-var-card { background: #f8fafc; border: 1px solid var(--surface-border); border-radius: 8px; padding: 0.65rem; display: flex; flex-direction: column; gap: 0.5rem; min-width: 0; }
    .draft-var-top { display: flex; justify-content: space-between; align-items: center; }
    .draft-var-num { font-size: 0.74rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: var(--text-secondary); }
    .draft-var-grid { display: grid; grid-template-columns: minmax(0, 1.4fr) repeat(4, minmax(0, 1fr)); gap: 0.5rem; align-items: end; }
    .sub-field { display: flex; flex-direction: column; gap: 0.25rem; min-width: 0; label { font-size: 0.73rem; font-weight: 600; color: var(--text-secondary); } }
    @media (max-width: 680px) {
      .draft-var-grid { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
      .draft-flavor { grid-column: 1 / -1; }
    }
  `,
})
export class CatalogComponent implements OnInit {
  private readonly api = inject(AdminApiService);
  private readonly toast = inject(MessageService);
  private readonly confirm = inject(ConfirmationService);

  readonly categories = signal<Category[]>([]);
  readonly products = signal<Product[]>([]);
  readonly loading = signal(false);

  search = '';
  readonly searchSignal = signal('');
  selectedCategoryFilter: number | null = null;
  readonly categoryFilterSignal = signal<number | null>(null);
  readonly stockFilter = signal<'all' | 'in_stock' | 'out'>('all');

  readonly categoryFilterOptions = computed(() => [
    { label: 'All Categories', value: null },
    ...this.categories().map((c) => ({ label: c.name, value: c.id })),
  ]);

  readonly filteredProducts = computed(() => {
    const q = this.searchSignal().trim().toLowerCase();
    const catId = this.categoryFilterSignal();
    const sf = this.stockFilter();

    return this.products().filter((p) => {
      if (catId !== null && p.category_id !== catId) return false;
      if (q) {
        const prodMatch = `${p.name} ${p.brand ?? ''} ${p.category?.name ?? ''}`.toLowerCase().includes(q);
        const varMatch = (p.variants || []).some((v) => `${v.flavor} ${v.sku}`.toLowerCase().includes(q));
        if (!prodMatch && !varMatch) return false;
      }
      if (sf !== 'all') {
        const hasMatch = (p.variants || []).some((v) => {
          const avail = v.inventory?.available ?? 0;
          return sf === 'in_stock' ? avail > 0 : avail === 0;
        });
        if (!hasMatch) return false;
      }
      return true;
    });
  });

  readonly catalogStats = computed(() => {
    let variants = 0;
    let totalUnits = 0;
    let outOfStock = 0;
    for (const p of this.filteredProducts()) {
      for (const v of p.variants || []) {
        variants++;
        const avail = v.inventory?.available ?? 0;
        totalUnits += avail;
        if (avail === 0) outOfStock++;
      }
    }
    return { variants, totalUnits, outOfStock };
  });

  categoryDialog = false;
  editingCategoryId: number | null = null;
  catForm = { name: '', description: '', is_active: true };

  productDialog = false;
  selectedImage: File | null = null;
  readonly imageStatusNote = signal<string | null>(null);
  prodForm = {
    category_id: 0,
    name: '',
    brand: '',
    description: '',
    is_device: false,
    variants: [{ flavor: 'Original', price: 350, cost_price: 180, initial_stock: 0, low_stock_threshold: 5 }],
  };

  editProductDialog = false;
  editingProductId: number | null = null;
  editImage: File | null = null;
  readonly editImageStatusNote = signal<string | null>(null);
  editProdForm = {
    category_id: 0,
    name: '',
    brand: '',
    description: '',
    is_device: false,
    is_active: true,
  };

  variantDialog = false;
  editingVariantId: number | null = null;
  targetProductId: number | null = null;
  targetProductIsDevice = false;
  varForm = { flavor: '', price: 350, cost_price: 180, low_stock_threshold: 5, is_active: true };

  ngOnInit(): void {
    this.loadCategories();
    this.loadProducts();
  }

  visibleVariants(p: Product): ProductVariant[] {
    const sf = this.stockFilter();
    const list = p.variants || [];
    if (sf === 'all') return list;
    return list.filter((v) => {
      const avail = v.inventory?.available ?? 0;
      return sf === 'in_stock' ? avail > 0 : avail === 0;
    });
  }

  totalProductStock(p: Product): number {
    return (p.variants || []).reduce((sum, v) => sum + (v.inventory?.available ?? 0), 0);
  }

  productInitials(name: string): string {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return name.slice(0, 2).toUpperCase();
  }

  calcMargin(price: string | number, cost: string | number): number | null {
    const p = Number(price);
    const c = Number(cost);
    if (!p || p <= 0) return null;
    return Math.round(((p - c) / p) * 100);
  }

  loadCategories(): void {
    this.api.getCategories().subscribe((res) => this.categories.set(res.data));
  }

  loadProducts(): void {
    this.loading.set(true);
    this.api.getProducts(this.search).subscribe({
      next: (res) => {
        this.products.set(res.data);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  openCategoryDialog(cat?: Category): void {
    this.editingCategoryId = cat?.id ?? null;
    this.catForm = {
      name: cat?.name ?? '',
      description: cat?.description ?? '',
      is_active: cat?.is_active ?? true,
    };
    this.categoryDialog = true;
  }

  saveCategory(): void {
    const req = this.editingCategoryId
      ? this.api.updateCategory(this.editingCategoryId, this.catForm)
      : this.api.createCategory(this.catForm);

    req.subscribe({
      next: () => {
        this.categoryDialog = false;
        this.toast.add({ severity: 'success', summary: 'Saved', detail: 'Category updated.' });
        this.loadCategories();
      },
      error: (err) => this.toast.add({ severity: 'error', summary: 'Error', detail: err.error?.message || 'Failed to save category.' }),
    });
  }

  deleteCategory(cat: Category): void {
    this.confirm.confirm({
      header: 'Delete Category',
      message: `Are you sure you want to delete category "${cat.name}"?`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Delete',
      rejectLabel: 'Cancel',
      acceptButtonStyleClass: 'p-button-danger',
      rejectButtonStyleClass: 'p-button-text p-button-secondary',
      accept: () => {
        this.api.deleteCategory(cat.id).subscribe({
          next: () => {
            this.toast.add({ severity: 'info', summary: 'Deleted', detail: `Category "${cat.name}" removed.` });
            this.loadCategories();
          },
          error: (err) => this.toast.add({ severity: 'error', summary: 'Cannot Delete', detail: err.error?.message || 'Category has products.' }),
        });
      },
    });
  }

  openProductDialog(): void {
    this.selectedImage = null;
    this.imageStatusNote.set(null);
    const defaultCatId = this.categories()[0]?.id ?? 0;
    const isHardware = this.isHardwareCategory(defaultCatId);
    this.prodForm = {
      category_id: defaultCatId,
      name: '',
      brand: '',
      description: '',
      is_device: isHardware,
      variants: [{ flavor: isHardware ? '' : 'Menthol', price: 350, cost_price: 180, initial_stock: 0, low_stock_threshold: 5 }],
    };
    this.productDialog = true;
  }

  onProductCategoryChange(categoryId: number): void {
    const isHardware = this.isHardwareCategory(categoryId);
    this.prodForm.is_device = isHardware;
    this.onDeviceToggle();
  }

  onDeviceToggle(): void {
    if (this.prodForm.is_device) {
      for (const v of this.prodForm.variants) {
        if (v.flavor.trim().toLowerCase() === 'menthol' || v.flavor.trim().toLowerCase() === 'original') {
          v.flavor = '';
        }
      }
    }
  }

  private isHardwareCategory(categoryId: number): boolean {
    const cat = this.categories().find((c) => c.id === categoryId);
    if (!cat) return false;
    return /\b(battery|batteries|device|devices|mod|mods|kit|kits|hardware|charger|accessory|accessories|coil|coils)\b/i.test(cat.name);
  }

  addDraftVariant(): void {
    this.prodForm.variants.push({ flavor: '', price: 350, cost_price: 180, initial_stock: 0, low_stock_threshold: 5 });
  }

  async onProductImageSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const raw = input.files?.[0] ?? null;
    if (!raw) {
      this.selectedImage = null;
      this.imageStatusNote.set(null);
      return;
    }
    this.imageStatusNote.set('Optimizing image...');
    const res = await compressImageIfNeeded(raw);
    this.selectedImage = res.file;
    this.imageStatusNote.set(
      res.compressed
        ? `Auto-compressed: ${formatFileSize(res.originalBytes)} → ${formatFileSize(res.finalBytes)} (transparency preserved)`
        : `Ready: ${formatFileSize(res.finalBytes)}`,
    );
  }

  saveProduct(): void {
    const fd = new FormData();
    fd.append('category_id', String(this.prodForm.category_id));
    fd.append('name', this.prodForm.name);
    if (this.prodForm.brand) fd.append('brand', this.prodForm.brand);
    if (this.prodForm.description) fd.append('description', this.prodForm.description);
    fd.append('is_device', this.prodForm.is_device ? '1' : '0');
    if (this.selectedImage) fd.append('image', this.selectedImage);

    this.prodForm.variants.forEach((v, idx) => {
      const label = v.flavor.trim() || (this.prodForm.is_device ? (idx === 0 ? 'Standard' : `Option ${idx + 1}`) : '');
      fd.append(`variants[${idx}][flavor]`, label);
      fd.append(`variants[${idx}][price]`, String(v.price));
      fd.append(`variants[${idx}][cost_price]`, String(v.cost_price));
      fd.append(`variants[${idx}][initial_stock]`, String(v.initial_stock ?? 0));
      fd.append(`variants[${idx}][low_stock_threshold]`, String(v.low_stock_threshold));
    });

    this.api.createProduct(fd).subscribe({
      next: () => {
        this.productDialog = false;
        this.toast.add({
          severity: 'success',
          summary: 'Created',
          detail: this.prodForm.is_device ? 'Hardware product created.' : 'Product and flavor variants created.',
        });
        this.loadProducts();
      },
      error: (err) => this.toast.add({ severity: 'error', summary: 'Error', detail: err.error?.message || 'Check required fields.' }),
    });
  }

  openEditProduct(p: Product): void {
    this.editingProductId = p.id;
    this.editImage = null;
    this.editImageStatusNote.set(null);
    this.editProdForm = {
      category_id: p.category_id,
      name: p.name,
      brand: p.brand ?? '',
      description: p.description ?? '',
      is_device: p.is_device,
      is_active: p.is_active,
    };
    this.editProductDialog = true;
  }

  async onEditImageSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const raw = input.files?.[0] ?? null;
    if (!raw) {
      this.editImage = null;
      this.editImageStatusNote.set(null);
      return;
    }
    this.editImageStatusNote.set('Optimizing image...');
    const res = await compressImageIfNeeded(raw);
    this.editImage = res.file;
    this.editImageStatusNote.set(
      res.compressed
        ? `Auto-compressed: ${formatFileSize(res.originalBytes)} → ${formatFileSize(res.finalBytes)} (transparency preserved)`
        : `Ready: ${formatFileSize(res.finalBytes)}`,
    );
  }

  updateProduct(): void {
    if (!this.editingProductId) return;
    const fd = new FormData();
    fd.append('category_id', String(this.editProdForm.category_id));
    fd.append('name', this.editProdForm.name);
    fd.append('brand', this.editProdForm.brand);
    fd.append('description', this.editProdForm.description);
    fd.append('is_device', this.editProdForm.is_device ? '1' : '0');
    fd.append('is_active', this.editProdForm.is_active ? '1' : '0');
    if (this.editImage) fd.append('image', this.editImage);

    this.api.updateProduct(this.editingProductId, fd).subscribe({
      next: () => {
        this.editProductDialog = false;
        this.toast.add({ severity: 'success', summary: 'Updated', detail: 'Product details updated.' });
        this.loadProducts();
      },
      error: (err) => this.toast.add({ severity: 'error', summary: 'Error', detail: err.error?.message || 'Failed to update product.' }),
    });
  }

  archiveProduct(p: Product): void {
    this.confirm.confirm({
      header: 'Archive Product',
      message: `Archive "${p.name}" and remove all its flavors from active inventory and storefront?`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Archive',
      rejectLabel: 'Cancel',
      acceptButtonStyleClass: 'p-button-danger',
      rejectButtonStyleClass: 'p-button-text p-button-secondary',
      accept: () => {
        this.api.archiveProduct(p.id).subscribe(() => {
          this.toast.add({ severity: 'info', summary: 'Archived', detail: `${p.name} archived.` });
          this.loadProducts();
        });
      },
    });
  }

  openAddVariant(p: Product): void {
    this.editingVariantId = null;
    this.targetProductId = p.id;
    this.targetProductIsDevice = Boolean(p.is_device);
    this.varForm = { flavor: '', price: 350, cost_price: 180, low_stock_threshold: 5, is_active: true };
    this.variantDialog = true;
  }

  openEditVariant(v: ProductVariant, isDevice = false): void {
    this.editingVariantId = v.id;
    this.targetProductId = v.product_id;
    this.targetProductIsDevice = isDevice;
    this.varForm = {
      flavor: v.flavor,
      price: Number(v.price),
      cost_price: Number(v.cost_price),
      low_stock_threshold: v.low_stock_threshold,
      is_active: v.is_active,
    };
    this.variantDialog = true;
  }

  saveVariant(): void {
    const payload = {
      ...this.varForm,
      flavor: this.varForm.flavor.trim() || (this.targetProductIsDevice ? 'Standard' : ''),
    };
    const req = this.editingVariantId
      ? this.api.updateVariant(this.editingVariantId, payload)
      : this.api.addVariant(this.targetProductId!, payload);

    req.subscribe({
      next: () => {
        this.variantDialog = false;
        this.toast.add({ severity: 'success', summary: 'Saved', detail: 'Variant saved.' });
        this.loadProducts();
      },
      error: (err) => this.toast.add({ severity: 'error', summary: 'Error', detail: err.error?.message || 'Failed to save variant.' }),
    });
  }
}
