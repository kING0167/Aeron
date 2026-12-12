import { CurrencyPipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { CheckboxModule } from 'primeng/checkbox';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { TabsModule } from 'primeng/tabs';
import { TagModule } from 'primeng/tag';
import { TextareaModule } from 'primeng/textarea';
import { AdminApiService, Category, Product, ProductVariant } from 'shared';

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
    CardModule,
  ],
  template: `
    <div class="page-header">
      <div>
        <h2>Catalog Management</h2>
        <p>Manage categories, products, and flavor variants with selling & cost prices</p>
      </div>
      <div class="actions">
        <p-button label="New Category" icon="pi pi-folder-plus" severity="secondary" [outlined]="true" (onClick)="openCategoryDialog()" />
        <p-button label="New Product" icon="pi pi-plus" (onClick)="openProductDialog()" />
      </div>
    </div>

    <p-tabs value="0">
      <p-tablist>
        <p-tab value="0">Products & Flavors ({{ products().length }})</p-tab>
        <p-tab value="1">Categories ({{ categories().length }})</p-tab>
      </p-tablist>
      <p-tabpanels>
        <p-tabpanel value="0">
          <div class="toolbar">
            <input pInputText [(ngModel)]="search" (keyup.enter)="loadProducts()" placeholder="Search product, brand, flavor, or SKU..." class="search-input" />
            <p-button label="Search" icon="pi pi-search" (onClick)="loadProducts()" />
          </div>

          <p-table [value]="products()" [loading]="loading()" styleClass="p-datatable-sm">
            <ng-template #header>
              <tr>
                <th>Product</th>
                <th>Category</th>
                <th>Type</th>
                <th>Flavor Variants (SKU / Price / Stock)</th>
                <th>Status</th>
                <th style="width: 190px">Actions</th>
              </tr>
            </ng-template>
            <ng-template #body let-p>
              <tr>
                <td>
                  <div class="prod-cell">
                    @if (p.image_url) {
                      <img [src]="p.image_url" [alt]="p.name" class="thumb" />
                    }
                    <div>
                      <strong>{{ p.name }}</strong>
                      @if (p.brand) {
                        <div class="muted">{{ p.brand }}</div>
                      }
                    </div>
                  </div>
                </td>
                <td>{{ p.category?.name }}</td>
                <td>
                  <p-tag [value]="p.is_device ? 'Device' : 'Consumable'" [severity]="p.is_device ? 'info' : 'secondary'" />
                </td>
                <td>
                  <div class="variants-list">
                    @for (v of p.variants || []; track v.id) {
                      <div class="variant-chip">
                        <span><strong>{{ v.flavor }}</strong> · {{ v.price | currency: 'PHP':'symbol':'1.2-2' }}</span>
                        <span class="muted"> (Avail: {{ v.inventory?.available ?? 0 }})</span>
                        <p-button icon="pi pi-pencil" [text]="true" size="small" (onClick)="openEditVariant(v)" />
                      </div>
                    }
                  </div>
                </td>
                <td>
                  <p-tag [value]="p.is_active ? 'Active' : 'Inactive'" [severity]="p.is_active ? 'success' : 'danger'" />
                </td>
                <td>
                  <div class="row-actions">
                    <p-button label="+ Flavor" size="small" [outlined]="true" (onClick)="openAddVariant(p)" />
                    <p-button icon="pi pi-trash" severity="danger" [text]="true" size="small" (onClick)="archiveProduct(p)" />
                  </div>
                </td>
              </tr>
            </ng-template>
          </p-table>
        </p-tabpanel>

        <p-tabpanel value="1">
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
                <td>{{ c.products_count ?? 0 }}</td>
                <td><p-tag [value]="c.is_active ? 'Active' : 'Inactive'" [severity]="c.is_active ? 'success' : 'warn'" /></td>
                <td>
                  <p-button icon="pi pi-pencil" [text]="true" size="small" (onClick)="openCategoryDialog(c)" />
                  <p-button icon="pi pi-trash" severity="danger" [text]="true" size="small" (onClick)="deleteCategory(c)" />
                </td>
              </tr>
            </ng-template>
          </p-table>
        </p-tabpanel>
      </p-tabpanels>
    </p-tabs>

    <!-- Category Dialog -->
    <p-dialog [(visible)]="categoryDialog" [header]="editingCategoryId ? 'Edit Category' : 'New Category'" [modal]="true" [style]="{ width: '440px' }">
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
    <p-dialog [(visible)]="productDialog" header="New Product & Flavors" [modal]="true" [style]="{ width: '780px' }">
      <div class="form-stack">
        <div class="grid-2">
          <div class="field">
            <label>Category *</label>
            <p-select [options]="categories()" [(ngModel)]="prodForm.category_id" optionLabel="name" optionValue="id" placeholder="Select category" fluid />
          </div>
          <div class="field">
            <label>Brand</label>
            <input pInputText [(ngModel)]="prodForm.brand" placeholder="e.g., RELX, Vaporesso" fluid />
          </div>
        </div>
        <div class="field">
          <label>Product Name *</label>
          <input pInputText [(ngModel)]="prodForm.name" placeholder="e.g., CloudX Salt Nic 30ml" fluid />
        </div>
        <div class="field">
          <label>Description</label>
          <textarea pTextarea [(ngModel)]="prodForm.description" rows="2" fluid></textarea>
        </div>
        <div class="grid-2">
          <div class="field">
            <label>Product Image (optional)</label>
            <input type="file" accept="image/*" (change)="onProductImageSelected($event)" />
          </div>
          <div class="check-row" style="align-self: end">
            <p-checkbox [(ngModel)]="prodForm.is_device" [binary]="true" inputId="prodDevice" />
            <label for="prodDevice">Hardware / Device (eligible for defective return)</label>
          </div>
        </div>

        <div class="variants-box">
          <div class="variants-header">
            <strong>Flavor Variants *</strong>
            <p-button label="Add Flavor" icon="pi pi-plus" size="small" [outlined]="true" (onClick)="addDraftVariant()" />
          </div>
          <div class="variant-row variant-col-heads">
            <span>Flavor / Option</span>
            <span>Selling Price</span>
            <span>Cost Price</span>
            <span>Initial Stock</span>
            <span>Low-Stock Alert</span>
            <span></span>
          </div>
          @for (v of prodForm.variants; track $index) {
            <div class="variant-row">
              <input pInputText [(ngModel)]="v.flavor" placeholder="Flavor / Color" />
              <p-inputnumber [(ngModel)]="v.price" mode="currency" currency="PHP" placeholder="Price" />
              <p-inputnumber [(ngModel)]="v.cost_price" mode="currency" currency="PHP" placeholder="Cost" />
              <p-inputnumber [(ngModel)]="v.initial_stock" [min]="0" placeholder="0" />
              <p-inputnumber [(ngModel)]="v.low_stock_threshold" [min]="0" placeholder="5" />
              @if (prodForm.variants.length > 1) {
                <p-button icon="pi pi-times" severity="danger" [text]="true" (onClick)="prodForm.variants.splice($index, 1)" />
              } @else {
                <span></span>
              }
            </div>
          }
        </div>
      </div>
      <ng-template #footer>
        <p-button label="Cancel" severity="secondary" [text]="true" (onClick)="productDialog = false" />
        <p-button label="Create Product" icon="pi pi-check" (onClick)="saveProduct()" />
      </ng-template>
    </p-dialog>

    <!-- Variant Dialog (Add or Edit) -->
    <p-dialog [(visible)]="variantDialog" [header]="editingVariantId ? 'Edit Flavor Variant' : 'Add Flavor Variant'" [modal]="true" [style]="{ width: '460px' }">
      <div class="form-stack">
        <div class="field">
          <label>Flavor / Option *</label>
          <input pInputText [(ngModel)]="varForm.flavor" fluid />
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
    .page-header { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 1rem; margin-bottom: 1.25rem; h2 { margin: 0; } p { margin: 0.25rem 0 0; color: var(--text-secondary); font-size: 0.9rem; } }
    .actions, .row-actions, .toolbar { display: flex; gap: 0.5rem; align-items: center; flex-wrap: wrap; }
    .toolbar { margin-bottom: 1rem; }
    .search-input { width: 320px; max-width: 100%; }
    .prod-cell { display: flex; align-items: center; gap: 0.75rem; }
    .thumb { width: 42px; height: 42px; object-fit: cover; border-radius: 6px; border: 1px solid #e2e8f0; }
    .muted { font-size: 0.8rem; color: var(--text-secondary); }
    .variants-list { display: flex; flex-direction: column; gap: 0.25rem; }
    .variant-chip { display: flex; align-items: center; gap: 0.35rem; font-size: 0.85rem; }
    .form-stack { display: flex; flex-direction: column; gap: 0.9rem; }
    .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 0.75rem; }
    .field { display: flex; flex-direction: column; gap: 0.35rem; label { font-size: 0.85rem; font-weight: 600; } }
    .check-row { display: flex; align-items: center; gap: 0.5rem; }
    .variants-box { border: 1px solid #e2e8f0; border-radius: 8px; padding: 0.75rem; display: flex; flex-direction: column; gap: 0.6rem; }
    .variants-header { display: flex; justify-content: space-between; align-items: center; }
    .variant-row { display: grid; grid-template-columns: 1.3fr 1fr 1fr 0.75fr 0.75fr auto; gap: 0.4rem; align-items: center; }
    .variant-col-heads { font-size: 0.75rem; font-weight: 600; color: var(--text-secondary); }
  `,
})
export class CatalogComponent implements OnInit {
  private readonly api = inject(AdminApiService);
  private readonly toast = inject(MessageService);

  readonly categories = signal<Category[]>([]);
  readonly products = signal<Product[]>([]);
  readonly loading = signal(false);

  search = '';
  categoryDialog = false;
  editingCategoryId: number | null = null;
  catForm = { name: '', description: '', is_active: true };

  productDialog = false;
  selectedImage: File | null = null;
  prodForm = {
    category_id: 0,
    name: '',
    brand: '',
    description: '',
    is_device: false,
    variants: [{ flavor: 'Original', price: 350, cost_price: 180, initial_stock: 0, low_stock_threshold: 5 }],
  };

  variantDialog = false;
  editingVariantId: number | null = null;
  targetProductId: number | null = null;
  varForm = { flavor: '', price: 350, cost_price: 180, low_stock_threshold: 5, is_active: true };

  ngOnInit(): void {
    this.loadCategories();
    this.loadProducts();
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
    this.api.deleteCategory(cat.id).subscribe({
      next: () => {
        this.toast.add({ severity: 'info', summary: 'Deleted', detail: `Category "${cat.name}" removed.` });
        this.loadCategories();
      },
      error: (err) => this.toast.add({ severity: 'error', summary: 'Cannot Delete', detail: err.error?.message || 'Category has products.' }),
    });
  }

  openProductDialog(): void {
    this.selectedImage = null;
    this.prodForm = {
      category_id: this.categories()[0]?.id ?? 0,
      name: '',
      brand: '',
      description: '',
      is_device: false,
      variants: [{ flavor: 'Menthol', price: 350, cost_price: 180, initial_stock: 0, low_stock_threshold: 5 }],
    };
    this.productDialog = true;
  }

  addDraftVariant(): void {
    this.prodForm.variants.push({ flavor: '', price: 350, cost_price: 180, initial_stock: 0, low_stock_threshold: 5 });
  }

  onProductImageSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.selectedImage = input.files?.[0] ?? null;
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
      fd.append(`variants[${idx}][flavor]`, v.flavor);
      fd.append(`variants[${idx}][price]`, String(v.price));
      fd.append(`variants[${idx}][cost_price]`, String(v.cost_price));
      fd.append(`variants[${idx}][initial_stock]`, String(v.initial_stock ?? 0));
      fd.append(`variants[${idx}][low_stock_threshold]`, String(v.low_stock_threshold));
    });

    this.api.createProduct(fd).subscribe({
      next: () => {
        this.productDialog = false;
        this.toast.add({ severity: 'success', summary: 'Created', detail: 'Product and flavor variants created.' });
        this.loadProducts();
      },
      error: (err) => this.toast.add({ severity: 'error', summary: 'Error', detail: err.error?.message || 'Check required fields.' }),
    });
  }

  archiveProduct(p: Product): void {
    this.api.archiveProduct(p.id).subscribe(() => {
      this.toast.add({ severity: 'info', summary: 'Archived', detail: `${p.name} archived.` });
      this.loadProducts();
    });
  }

  openAddVariant(p: Product): void {
    this.editingVariantId = null;
    this.targetProductId = p.id;
    this.varForm = { flavor: '', price: 350, cost_price: 180, low_stock_threshold: 5, is_active: true };
    this.variantDialog = true;
  }

  openEditVariant(v: ProductVariant): void {
    this.editingVariantId = v.id;
    this.targetProductId = v.product_id;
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
    const req = this.editingVariantId
      ? this.api.updateVariant(this.editingVariantId, this.varForm)
      : this.api.addVariant(this.targetProductId!, this.varForm);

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
