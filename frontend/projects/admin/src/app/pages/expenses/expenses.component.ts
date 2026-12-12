import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { TextareaModule } from 'primeng/textarea';
import { AdminApiService, Expense, ExpenseCategory } from 'shared';

@Component({
  selector: 'app-expenses',
  imports: [
    CurrencyPipe,
    DatePipe,
    FormsModule,
    TableModule,
    ButtonModule,
    DialogModule,
    InputTextModule,
    InputNumberModule,
    SelectModule,
    TagModule,
    TextareaModule,
  ],
  template: `
    <div class="page-header">
      <div>
        <h1>Operating Expenses</h1>
        <p>Track delivery gas, supplier shipping, packaging, rent, and other costs for true Net Profit</p>
      </div>
      <p-button label="Log Expense" icon="pi pi-plus" (onClick)="openDialog()" />
    </div>

    <!-- Summary Strip -->
    <div class="summary-grid">
      <div class="sum-card">
        <span class="sum-label">Total Expenses</span>
        <strong class="sum-val mono">{{ totalAmount() | currency: 'PHP':'symbol':'1.2-2' }}</strong>
        <span class="muted">{{ totalCount() }} recorded entry(s)</span>
      </div>

      <div class="sum-card breakdown-card">
        <span class="sum-label">Top Categories</span>
        @if (byCategory().length === 0) {
          <span class="muted">No expenses logged for this filter yet.</span>
        } @else {
          <div class="cat-chips">
            @for (c of byCategory(); track c.category) {
              <span class="cat-chip">
                <span>{{ categoryLabel(c.category) }}</span>
                <strong class="mono">{{ c.total | currency: 'PHP':'symbol':'1.2-2' }}</strong>
              </span>
            }
          </div>
        }
      </div>
    </div>

    <!-- Filter Bar -->
    <div class="toolbar ops-panel">
      <div class="search-wrap">
        <i class="pi pi-search" aria-hidden="true"></i>
        <input
          pInputText
          [(ngModel)]="search"
          (keyup.enter)="load()"
          placeholder="Search description, ref #, notes..."
          aria-label="Search expenses"
          fluid
        />
        @if (search) {
          <button type="button" class="clear-x" aria-label="Clear search" (click)="search = ''; load()">
            <i class="pi pi-times" aria-hidden="true"></i>
          </button>
        }
      </div>

      <p-select
        [options]="filterCategoryOptions"
        [(ngModel)]="categoryFilter"
        (onChange)="load()"
        optionLabel="label"
        optionValue="value"
        placeholder="All Categories"
        styleClass="exp-select"
      />

      <div class="date-pair">
        <label class="date-field">
          <span>From</span>
          <input type="date" [(ngModel)]="fromDate" class="date-input" aria-label="From date" />
        </label>
        <label class="date-field">
          <span>To</span>
          <input type="date" [(ngModel)]="toDate" class="date-input" aria-label="To date" />
        </label>
      </div>

      <div class="filter-btns">
        <p-button label="Filter" icon="pi pi-search" (onClick)="load()" styleClass="act-btn" />
        @if (search || categoryFilter || fromDate || toDate) {
          <p-button label="Reset" severity="secondary" [text]="true" (onClick)="resetFilters()" />
        }
      </div>
    </div>

    <!-- Desktop Table -->
    <div class="desktop-table">
      <p-table [value]="expenses()" styleClass="p-datatable-sm">
        <ng-template #header>
          <tr>
            <th>Date</th>
            <th>Category</th>
            <th>Description</th>
            <th>Method</th>
            <th>Amount</th>
            <th>Recorded By</th>
            <th style="width: 112px">Actions</th>
          </tr>
        </ng-template>
        <ng-template #body let-e>
          <tr>
            <td class="mono">{{ e.expense_date | date: 'mediumDate' }}</td>
            <td><p-tag [value]="categoryLabel(e.category)" [severity]="categorySeverity(e.category)" /></td>
            <td>
              <strong>{{ e.description }}</strong>
              @if (e.reference_number || e.notes) {
                <div class="muted">
                  @if (e.reference_number) { Ref: <code>{{ e.reference_number }}</code> }
                  @if (e.reference_number && e.notes) { · }
                  @if (e.notes) { {{ e.notes }} }
                </div>
              }
            </td>
            <td><span class="method-badge">{{ methodLabel(e.payment_method) }}</span></td>
            <td class="mono neg"><strong>{{ e.amount | currency: 'PHP':'symbol':'1.2-2' }}</strong></td>
            <td>{{ e.recorder?.name || 'Admin' }}</td>
            <td>
              <div class="row-acts">
                <p-button icon="pi pi-pencil" [text]="true" size="small" [ariaLabel]="'Edit expense ' + e.description" (onClick)="openDialog(e)" />
                <p-button icon="pi pi-trash" severity="danger" [text]="true" size="small" [ariaLabel]="'Delete expense ' + e.description" (onClick)="deleteExpense(e)" />
              </div>
            </td>
          </tr>
        </ng-template>
        <ng-template #emptymessage>
          <tr><td colspan="7" class="empty-cell">No expenses recorded yet. Click "Log Expense" to add delivery, shipping, or shop costs.</td></tr>
        </ng-template>
      </p-table>
    </div>

    <!-- Mobile Cards -->
    <div class="mobile-cards">
      @for (e of expenses(); track e.id) {
        <div class="m-card">
          <div class="m-card-head">
            <div>
              <strong>{{ e.description }}</strong>
              <div class="muted mono">{{ e.expense_date | date: 'mediumDate' }} · {{ methodLabel(e.payment_method) }}</div>
            </div>
            <strong class="mono neg">{{ e.amount | currency: 'PHP':'symbol':'1.2-2' }}</strong>
          </div>
          <div class="m-card-meta">
            <p-tag [value]="categoryLabel(e.category)" [severity]="categorySeverity(e.category)" />
            <span class="muted">{{ e.recorder?.name || 'Admin' }}</span>
          </div>
          @if (e.reference_number || e.notes) {
            <div class="muted">
              @if (e.reference_number) { Ref: <code>{{ e.reference_number }}</code> }
              @if (e.reference_number && e.notes) { · }
              @if (e.notes) { {{ e.notes }} }
            </div>
          }
          <div class="m-card-actions">
            <p-button label="Edit" icon="pi pi-pencil" size="small" [outlined]="true" (onClick)="openDialog(e)" />
            <p-button label="Delete" icon="pi pi-trash" size="small" severity="danger" [text]="true" (onClick)="deleteExpense(e)" />
          </div>
        </div>
      } @empty {
        <div class="empty-box">
          <i class="pi pi-receipt" aria-hidden="true"></i>
          <strong>No expenses recorded</strong>
          <p>Log delivery gas, supplier shipping, packaging, or rent to track true Net Profit.</p>
          <p-button label="Log Expense" icon="pi pi-plus" size="small" (onClick)="openDialog()" />
        </div>
      }
    </div>

    <!-- Log / Edit Expense Dialog -->
    <p-dialog [(visible)]="dialogVisible" [header]="editingId ? 'Edit Expense' : 'Log Operating Expense'" [modal]="true" [style]="{ width: '480px', maxWidth: '94vw' }">
      <div class="form-stack">
        <div class="grid-2">
          <div class="field">
            <label>Category *</label>
            <p-select [options]="categoryOptions" [(ngModel)]="form.category" optionLabel="label" optionValue="value" fluid />
          </div>
          <div class="field">
            <label>Date *</label>
            <input type="date" [(ngModel)]="form.expense_date" class="date-input full-date" />
          </div>
        </div>

        <div class="field">
          <label>Description *</label>
          <input pInputText [(ngModel)]="form.description" placeholder="e.g., Rider gas Baguio delivery, J&T supplier cargo" fluid />
        </div>

        <div class="grid-2">
          <div class="field">
            <label>Amount (PHP) *</label>
            <p-inputnumber [(ngModel)]="form.amount" mode="currency" currency="PHP" [min]="0.01" fluid />
          </div>
          <div class="field">
            <label>Payment Method</label>
            <p-select [options]="paymentOptions" [(ngModel)]="form.payment_method" optionLabel="label" optionValue="value" fluid />
          </div>
        </div>

        <div class="field">
          <label>Reference / Receipt # (optional)</label>
          <input pInputText [(ngModel)]="form.reference_number" placeholder="e.g., OR-1024, GCash Ref" fluid />
        </div>

        <div class="field">
          <label>Notes (optional)</label>
          <textarea pTextarea [(ngModel)]="form.notes" rows="2" placeholder="Additional details..." fluid></textarea>
        </div>
      </div>

      <ng-template #footer>
        <p-button label="Cancel" severity="secondary" [text]="true" (onClick)="dialogVisible = false" />
        <p-button [label]="editingId ? 'Save Changes' : 'Save Expense'" icon="pi pi-check" (onClick)="save()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .page-header {
      display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 1rem; margin-bottom: 1.25rem;
      h1 { margin: 0; font-size: 1.5rem; font-weight: 700; }
      p { margin: 0.2rem 0 0; color: var(--text-secondary); font-size: 0.88rem; }
    }

    .summary-grid {
      display: grid; grid-template-columns: 280px minmax(0, 1fr); gap: 1rem; margin-bottom: 1rem;
    }
    @media (max-width: 820px) { .summary-grid { grid-template-columns: minmax(0, 1fr); } }

    .sum-card {
      background: #ffffff; border: 1px solid var(--surface-border); border-radius: var(--radius-md);
      padding: 1rem 1.15rem; display: flex; flex-direction: column; gap: 0.35rem; min-width: 0;
    }
    .sum-label { font-size: 0.74rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: var(--text-secondary); }
    .sum-val { font-size: 1.5rem; font-weight: 700; color: #dc2626; }

    .cat-chips { display: flex; flex-wrap: wrap; gap: 0.45rem; margin-top: 0.15rem; }
    .cat-chip {
      display: inline-flex; align-items: center; gap: 0.45rem; padding: 0.3rem 0.65rem;
      border-radius: 8px; background: #f8fafc; border: 1px solid var(--surface-border); font-size: 0.8rem;
      strong { color: var(--text-primary); }
    }

    .toolbar {
      display: flex; gap: 0.65rem; align-items: center; flex-wrap: wrap; padding: 0.75rem 1rem; margin-bottom: 1rem;
    }
    .search-wrap {
      position: relative; display: flex; align-items: center; flex: 1 1 220px; min-width: 0;
      i.pi-search { position: absolute; left: 0.85rem; color: #64748b; font-size: 0.85rem; pointer-events: none; z-index: 1; }
      input { padding-left: 2.3rem !important; padding-right: 2.1rem !important; }
    }
    .clear-x {
      position: absolute; right: 0.35rem; width: 30px; height: 30px; border: none; background: transparent;
      color: #64748b; display: inline-flex; align-items: center; justify-content: center; cursor: pointer;
    }
    :host ::ng-deep .exp-select { min-width: 185px; }
    .date-pair { display: flex; gap: 0.5rem; align-items: flex-end; min-width: 0; }
    .date-field {
      display: flex; flex-direction: column; gap: 0.2rem; min-width: 0; flex: 1;
      span { font-size: 0.7rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: var(--text-secondary); }
    }
    .date-input {
      -webkit-appearance: none;
      appearance: none;
      display: block;
      width: 100%;
      min-width: 0;
      max-width: 100%;
      box-sizing: border-box;
      padding: 0.52rem 0.65rem;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      font-family: inherit;
      font-size: 0.86rem;
      background: #ffffff;
      color: var(--text-primary);
      color-scheme: light;
      min-height: 40px;
      text-align: left;
    }
    .full-date { width: 100%; }
    .filter-btns { display: flex; align-items: center; gap: 0.4rem; }

    @media (max-width: 720px) {
      .toolbar { flex-direction: column; align-items: stretch; gap: 0.65rem; padding: 0.8rem; }
      .search-wrap { flex: none; width: 100%; }
      :host ::ng-deep .exp-select { width: 100%; min-width: 0; }
      .date-pair { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.55rem; width: 100%; }
      .date-field { overflow: hidden; }
      .date-input { width: 100%; min-height: 44px; font-size: 16px; padding: 0.5rem 0.65rem; }
      .filter-btns { width: 100%; justify-content: space-between; }
      :host ::ng-deep .act-btn { min-height: 44px; padding-inline: 1.15rem; }
    }
    @media (max-width: 560px) {
      .date-pair { grid-template-columns: minmax(0, 1fr); }
    }

    .row-acts { display: flex; align-items: center; gap: 0.25rem; }
    .method-badge {
      display: inline-block; padding: 0.15rem 0.5rem; border-radius: 6px;
      background: #f1f5f9; color: #334155; font-size: 0.76rem; font-weight: 600;
    }
    .neg { color: #dc2626; }
    .muted { font-size: 0.78rem; color: var(--text-secondary); }
    .form-stack { display: flex; flex-direction: column; gap: 0.85rem; }
    .grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.7rem; }
    @media (max-width: 520px) { .grid-2 { grid-template-columns: 1fr; } }
    .field { display: flex; flex-direction: column; gap: 0.35rem; label { font-size: 0.84rem; font-weight: 600; } }
  `,
})
export class ExpensesComponent implements OnInit {
  private readonly api = inject(AdminApiService);
  private readonly toast = inject(MessageService);
  private readonly confirm = inject(ConfirmationService);

  readonly expenses = signal<Expense[]>([]);
  readonly totalAmount = signal(0);
  readonly totalCount = signal(0);
  readonly byCategory = signal<Array<{ category: ExpenseCategory; count: number; total: number }>>([]);

  search = '';
  categoryFilter = '';
  fromDate = '';
  toDate = '';

  dialogVisible = false;
  editingId: number | null = null;
  form: {
    category: ExpenseCategory;
    description: string;
    amount: number;
    payment_method: 'cash' | 'gcash' | 'maya' | 'bank_transfer';
    expense_date: string;
    reference_number: string;
    notes: string;
  } = this.emptyForm();

  readonly categoryOptions: Array<{ label: string; value: ExpenseCategory }> = [
    { label: 'Delivery / Gas', value: 'delivery' },
    { label: 'Supplier Shipping', value: 'supplier_shipping' },
    { label: 'Packaging & Supplies', value: 'packaging' },
    { label: 'Rent', value: 'rent' },
    { label: 'Utilities & Internet', value: 'utilities' },
    { label: 'Marketing & SMS', value: 'marketing' },
    { label: 'Staff / Salary', value: 'salary' },
    { label: 'Other', value: 'other' },
  ];

  readonly filterCategoryOptions = [
    { label: 'All Categories', value: '' },
    ...this.categoryOptions,
  ];

  readonly paymentOptions = [
    { label: 'Cash', value: 'cash' },
    { label: 'GCash', value: 'gcash' },
    { label: 'Maya', value: 'maya' },
    { label: 'Bank Transfer', value: 'bank_transfer' },
  ];

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.api
      .getExpenses({
        category: this.categoryFilter || undefined,
        from: this.fromDate || undefined,
        to: this.toDate || undefined,
        search: this.search || undefined,
      })
      .subscribe((res) => {
        this.expenses.set(res.data);
        this.totalAmount.set(res.summary?.total_amount ?? 0);
        this.totalCount.set(res.summary?.count ?? res.data.length);
        this.byCategory.set(res.summary?.by_category ?? []);
      });
  }

  resetFilters(): void {
    this.search = '';
    this.categoryFilter = '';
    this.fromDate = '';
    this.toDate = '';
    this.load();
  }

  openDialog(expense?: Expense): void {
    this.editingId = expense?.id ?? null;
    if (expense) {
      this.form = {
        category: expense.category,
        description: expense.description,
        amount: Number(expense.amount),
        payment_method: expense.payment_method,
        expense_date: String(expense.expense_date).slice(0, 10),
        reference_number: expense.reference_number ?? '',
        notes: expense.notes ?? '',
      };
    } else {
      this.form = this.emptyForm();
    }
    this.dialogVisible = true;
  }

  save(): void {
    if (!this.form.description.trim() || !this.form.amount || this.form.amount <= 0) {
      this.toast.add({ severity: 'warn', summary: 'Missing Details', detail: 'Enter a description and valid amount.' });
      return;
    }

    const req = this.editingId
      ? this.api.updateExpense(this.editingId, this.form)
      : this.api.createExpense(this.form);

    req.subscribe({
      next: () => {
        this.dialogVisible = false;
        this.toast.add({
          severity: 'success',
          summary: this.editingId ? 'Updated' : 'Expense Logged',
          detail: `${this.form.description} saved.`,
        });
        this.load();
      },
      error: (err) => this.toast.add({ severity: 'error', summary: 'Error', detail: err.error?.message || 'Failed to save expense.' }),
    });
  }

  deleteExpense(e: Expense): void {
    this.confirm.confirm({
      header: 'Delete Expense',
      message: `Permanently delete expense "${e.description}" (₱${Number(e.amount).toFixed(2)})?`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Delete',
      rejectLabel: 'Cancel',
      acceptButtonStyleClass: 'p-button-danger',
      rejectButtonStyleClass: 'p-button-text p-button-secondary',
      accept: () => {
        this.api.deleteExpense(e.id).subscribe({
          next: (res) => {
            this.toast.add({ severity: 'info', summary: 'Deleted', detail: res.message });
            this.load();
          },
          error: (err) => this.toast.add({ severity: 'error', summary: 'Error', detail: err.error?.message || 'Could not delete expense.' }),
        });
      },
    });
  }

  categoryLabel(cat: string): string {
    return this.categoryOptions.find((o) => o.value === cat)?.label ?? cat;
  }

  methodLabel(method: string): string {
    return this.paymentOptions.find((o) => o.value === method)?.label ?? method;
  }

  categorySeverity(cat: string): 'info' | 'warn' | 'secondary' | 'danger' | 'success' {
    switch (cat) {
      case 'delivery':
      case 'supplier_shipping':
        return 'info';
      case 'rent':
      case 'utilities':
        return 'warn';
      case 'marketing':
        return 'success';
      default:
        return 'secondary';
    }
  }

  private emptyForm() {
    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const dd = String(today.getDate()).padStart(2, '0');
    return {
      category: 'delivery' as ExpenseCategory,
      description: '',
      amount: 0,
      payment_method: 'cash' as const,
      expense_date: `${yyyy}-${mm}-${dd}`,
      reference_number: '',
      notes: '',
    };
  }
}
