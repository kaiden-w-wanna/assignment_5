import {
  Component,
  inject,
  Injector,
  OnInit,
  OnDestroy,
  signal,
  computed,
  ChangeDetectorRef,
  runInInjectionContext,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink, Router } from '@angular/router';
import {
  FormsModule,
  ReactiveFormsModule,
  FormBuilder,
  FormGroup,
  Validators,
} from '@angular/forms';
import { Auth, authState, signOut } from '@angular/fire/auth';
import { Timestamp } from '@angular/fire/firestore';
import { UserService, UserProfile } from '../../core/services/user';
import { TransactionService, Transaction } from '../../core/services/transaction';
import { CategoryService, Category } from '../../core/services/category';
import { Subscription } from 'rxjs';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, RouterLink, FormsModule, ReactiveFormsModule],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.css',
})
export class DashboardComponent implements OnInit, OnDestroy {
  private readonly fireAuth = inject(Auth);
  private readonly userService = inject(UserService);
  private readonly transactionService = inject(TransactionService);
  private readonly categoryService = inject(CategoryService);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly injector = inject(Injector);

  // --- State Signals ---
  userName = signal('Loading...');
  userInitial = signal('?');
  userId = signal<string | null>(null);
  userProfile = signal<UserProfile | null>(null);
  transactions = signal<Transaction[]>([]);
  categories = signal<Category[]>([]);
  loading = signal(true);

  // --- Modal State ---
  showModal = signal(false);
  editingTransaction = signal<Transaction | null>(null);
  modalSaving = signal(false);
  modalError = signal('');
  transactionForm!: FormGroup;

  // --- Filter State ---
  filterDateFrom = signal('');
  filterDateTo = signal('');
  filterCategory = signal('');
  filterAmountMin = signal<number | null>(null);
  filterAmountMax = signal<number | null>(null);

  // --- Pie Chart State ---
  chartSegments = signal<
    { label: string; value: number; color: string; percent: number; offset: number }[]
  >([]);
  hoveredSegment = signal<string | null>(null);

  private subs: Subscription[] = [];

  // --- Computed Values ---
  filteredTransactions = computed(() => {
    let txns = this.transactions();
    const from = this.filterDateFrom();
    const to = this.filterDateTo();
    const cat = this.filterCategory();
    const min = this.filterAmountMin();
    const max = this.filterAmountMax();

    if (from) txns = txns.filter((t) => this.toDate(t.date) >= new Date(from));
    if (to) {
      const toDate = new Date(to);
      toDate.setHours(23, 59, 59, 999);
      txns = txns.filter((t) => this.toDate(t.date) <= toDate);
    }
    if (cat) txns = txns.filter((t) => t.category === cat);
    if (min !== null) txns = txns.filter((t) => t.amount >= min);
    if (max !== null) txns = txns.filter((t) => t.amount <= max);
    return txns;
  });

  totalBalance = computed(() => {
    return this.transactions().reduce((sum, t) => {
      return t.type === 'income' ? sum + t.amount : sum - t.amount;
    }, 0);
  });

  monthlyIncome = computed(() => {
    const now = new Date();
    return this.transactions()
      .filter((t) => t.type === 'income' && this.isSameMonth(t.date, now))
      .reduce((sum, t) => sum + t.amount, 0);
  });

  monthlyExpenses = computed(() => {
    const now = new Date();
    return this.transactions()
      .filter((t) => t.type === 'expense' && this.isSameMonth(t.date, now))
      .reduce((sum, t) => sum + t.amount, 0);
  });

  budgetAlerts = computed(() => {
    const profile = this.userProfile();
    if (!profile?.monthlyBudgets) return [];
    const now = new Date();
    const spent: Record<string, number> = {};

    this.transactions()
      .filter((t) => t.type === 'expense' && this.isSameMonth(t.date, now))
      .forEach((t) => {
        spent[t.category] = (spent[t.category] || 0) + t.amount;
      });

    return Object.entries(profile.monthlyBudgets).map(([cat, limit]) => {
      const used = spent[cat] || 0;
      const pct = limit > 0 ? (used / limit) * 100 : 0;
      return {
        category: cat,
        used,
        limit,
        pct,
        status: pct >= 100 ? 'over' : pct >= 80 ? 'near' : 'ok',
      };
    });
  });

  ngOnInit(): void {
    this.transactionForm = this.fb.group({
      title: ['', Validators.required],
      amount: [0, [Validators.required, Validators.min(0.01)]],
      category: ['', Validators.required],
      date: ['', Validators.required],
      notes: [''],
      type: ['expense', Validators.required],
    });

    const authSub = authState(this.fireAuth).subscribe((user) => {
      if (!user) {
        this.router.navigate(['/login']);
        return;
      }
      this.userId.set(user.uid);

      runInInjectionContext(this.injector, () => {
        const userSub = this.userService.getUserProfile(user.uid).subscribe((profile) => {
          this.userProfile.set(profile ?? null);
          const name = profile?.displayName || 'User';
          this.userName.set(name);
          this.userInitial.set(name.charAt(0).toUpperCase());
        });

        const txnSub = this.transactionService.getTransactions(user.uid).subscribe((txns) => {
          this.transactions.set(txns);
          this.updateChart();
          this.loading.set(false);
          this.cdr.markForCheck();
        });

        const catSub = this.categoryService.getCategories(user.uid).subscribe((cats) => {
          this.categories.set(cats);
        });

        this.subs.push(userSub, txnSub, catSub);
      });
    });
    this.subs.push(authSub);
  }

  updateChart() {
    const now = new Date();
    const expenseMap: Record<string, number> = {};
    this.transactions()
      .filter((t) => t.type === 'expense' && this.isSameMonth(t.date, now))
      .forEach((t) => {
        expenseMap[t.category] = (expenseMap[t.category] || 0) + t.amount;
      });

    const total = Object.values(expenseMap).reduce((a, b) => a + b, 0);
    if (total === 0) {
      this.chartSegments.set([]);
      return;
    }

    const colors = [
      '#5865f2',
      '#eb459e',
      '#57f287',
      '#fee75c',
      '#ed4245',
      '#9b59b6',
      '#3498db',
      '#e67e22',
    ];
    let offset = 0;
    const segments = Object.entries(expenseMap).map(([label, value], i) => {
      const percent = (value / total) * 100;
      const seg = { label, value, color: colors[i % colors.length], percent, offset };
      offset += percent;
      return seg;
    });
    this.chartSegments.set(segments);
  }

  openAddModal() {
    this.editingTransaction.set(null);
    this.modalError.set('');
    const today = new Date().toISOString().split('T')[0];
    this.transactionForm.reset({ type: 'expense', date: today, amount: 0 });
    this.showModal.set(true);
  }

  openEditModal(t: Transaction) {
    this.editingTransaction.set(t);
    this.modalError.set('');
    const date = this.toDate(t.date).toISOString().split('T')[0];
    this.transactionForm.patchValue({ ...t, date });
    this.showModal.set(true);
  }

  closeModal() {
    this.showModal.set(false);
    this.editingTransaction.set(null);
  }

  async saveTransaction() {
    if (this.transactionForm.invalid) return;
    const uid = this.userId();
    if (!uid) return;

    this.modalSaving.set(true);
    this.modalError.set('');
    try {
      const val = this.transactionForm.value;
      const data: Omit<Transaction, 'id'> = {
        title: val.title,
        amount: Number(val.amount),
        category: val.category,
        date: Timestamp.fromDate(new Date(val.date + 'T12:00:00')),
        notes: val.notes || '',
        type: val.type,
        userId: uid,
      };

      const editing = this.editingTransaction();
      if (editing?.id) {
        await this.transactionService.updateTransaction(editing.id, data);
      } else {
        await this.transactionService.addTransaction(data);
      }
      this.closeModal();
    } catch (e: any) {
      this.modalError.set(e.message || 'Failed to save transaction.');
    } finally {
      this.modalSaving.set(false);
    }
  }

  async deleteTransaction(t: Transaction) {
    if (!t.id || !confirm(`Delete "${t.title}"?`)) return;
    await this.transactionService.deleteTransaction(t.id);
  }

  clearFilters() {
    this.filterDateFrom.set('');
    this.filterDateTo.set('');
    this.filterCategory.set('');
    this.filterAmountMin.set(null);
    this.filterAmountMax.set(null);
  }

  onDateFromChange(val: string) {
    this.filterDateFrom.set(val);
  }
  onDateToChange(val: string) {
    this.filterDateTo.set(val);
  }
  onCategoryFilterChange(val: string) {
    this.filterCategory.set(val);
  }
  onAmountMinChange(val: string) {
    this.filterAmountMin.set(val ? Number(val) : null);
  }
  onAmountMaxChange(val: string) {
    this.filterAmountMax.set(val ? Number(val) : null);
  }

  toDate(d: any): Date {
    if (!d) return new Date();
    if (d instanceof Date) return d;
    if (d?.toDate) return d.toDate();
    return new Date(d);
  }

  isSameMonth(d: any, ref: Date): boolean {
    const date = this.toDate(d);
    return date.getMonth() === ref.getMonth() && date.getFullYear() === ref.getFullYear();
  }

  formatCurrency(n: number): string {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(n);
  }

  formatDate(d: any): string {
    return this.toDate(d).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }

  getCategoryIcon(catName: string): string {
    const found = this.categories().find((c) => c.name === catName);
    return found?.icon ? found.icon : '💰';
  }

  getSegmentValue(label: string): number {
    return this.chartSegments().find((s) => s.label === label)?.value ?? 0;
  }

  getPieSegmentPath(percent: number, offset: number): string {
    const r = 80;
    const cx = 100,
      cy = 100;
    const startAngle = (offset / 100) * 2 * Math.PI - Math.PI / 2;
    const endAngle = ((offset + percent) / 100) * 2 * Math.PI - Math.PI / 2;
    const x1 = cx + r * Math.cos(startAngle);
    const y1 = cy + r * Math.sin(startAngle);
    const x2 = cx + r * Math.cos(endAngle);
    const y2 = cy + r * Math.sin(endAngle);
    const largeArc = percent > 50 ? 1 : 0;
    return `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} Z`;
  }

  trackById(index: number, item: Transaction) {
    return item.id || index;
  }

  async logout() {
    await signOut(this.fireAuth);
    this.router.navigate(['/login']);
  }

  ngOnDestroy(): void {
    this.subs.forEach((s) => s.unsubscribe());
  }
}
