import { Component, inject, OnInit, OnDestroy, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink, Router } from '@angular/router';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Auth, authState, signOut } from '@angular/fire/auth';
import { UserService, UserProfile } from '../../core/services/user';
import { CategoryService, Category } from '../../core/services/category';
import { Subscription } from 'rxjs';

type Tab = 'account' | 'categories' | 'preferences';

const CATEGORY_ICONS = [
  { label: 'Food', value: '🍔' },
  { label: 'Home', value: '🏠' },
  { label: 'Transport', value: '🚗' },
  { label: 'Entertainment', value: '🎮' },
  { label: 'Health', value: '❤️' },
  { label: 'Shopping', value: '🛍️' },
  { label: 'Education', value: '📚' },
  { label: 'Travel', value: '✈️' },
  { label: 'Salary', value: '💰' },
  { label: 'Gift', value: '🎁' },
  { label: 'Other', value: '💲' },
];

@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [CommonModule, RouterLink, ReactiveFormsModule],
  templateUrl: './settings.html',
  styleUrl: './settings.css',
})
export class SettingsComponent implements OnInit, OnDestroy {
  private readonly fb = inject(FormBuilder);
  private readonly fireAuth = inject(Auth);
  private readonly userService = inject(UserService);
  private readonly categoryService = inject(CategoryService);
  private readonly router = inject(Router);

  // --- Tab State ---
  activeTab = signal<Tab>('account');

  // --- Loading / Status ---
  loading = signal(true);
  saving = signal(false);
  successMsg = signal('');
  errorMsg = signal('');

  // --- User Data ---
  private uid = signal<string | null>(null);
  userProfile = signal<UserProfile | null>(null);
  categories = signal<Category[]>([]);

  // --- Forms ---
  accountForm!: FormGroup;
  categoryForm!: FormGroup;

  // --- Category editing state ---
  editingCategoryId = signal<string | null>(null);
  categoryError = signal('');
  categorySaving = signal(false);

  readonly icons = CATEGORY_ICONS;

  private subs: Subscription[] = [];

  ngOnInit(): void {
    this.accountForm = this.fb.group({
      displayName: ['', Validators.required],
      email: [{ value: '', disabled: true }],
    });

    this.categoryForm = this.fb.group({
      name: ['', Validators.required],
      icon: ['💲', Validators.required],
      type: ['expense', Validators.required],
      budgetLimit: [0, [Validators.min(0)]],
    });

    // Fix: use authState observable instead of currentUser which may be null on init
    const authSub = authState(this.fireAuth).subscribe((user) => {
      if (!user) {
        this.router.navigate(['/login']);
        return;
      }
      this.uid.set(user.uid);

      const profileSub = this.userService.getUserProfile(user.uid).subscribe({
        next: (profile) => {
          this.userProfile.set(profile ?? null);
          this.accountForm.patchValue({
            displayName: profile?.displayName || '',
            email: profile?.email || user.email || '',
          });
          this.loading.set(false);
        },
        error: () => {
          this.errorMsg.set('Failed to load profile data.');
          this.loading.set(false);
        },
      });

      const catSub = this.categoryService.getCategories(user.uid).subscribe((cats) => {
        this.categories.set(cats);
      });

      this.subs.push(profileSub, catSub);
    });

    this.subs.push(authSub);
  }

  setTab(tab: Tab) {
    this.activeTab.set(tab);
    this.successMsg.set('');
    this.errorMsg.set('');
  }

  // ---- Account Info Tab ----
  async saveAccount() {
    if (this.accountForm.invalid || !this.uid()) return;
    this.saving.set(true);
    this.successMsg.set('');
    this.errorMsg.set('');
    try {
      await this.userService.updateUserProfile(this.uid()!, {
        displayName: this.accountForm.value.displayName,
      });
      this.successMsg.set('Profile updated successfully!');
    } catch (e: any) {
      this.errorMsg.set(e.message || 'Failed to save.');
    } finally {
      this.saving.set(false);
    }
  }

  // ---- Categories & Budgets Tab ----
  async addCategory() {
    if (this.categoryForm.invalid || !this.uid()) return;
    this.categorySaving.set(true);
    this.categoryError.set('');
    try {
      const val = this.categoryForm.value;
      await this.categoryService.addCategory({
        name: val.name,
        icon: val.icon,
        type: val.type,
        color: '#5865f2',
        uid: this.uid()!,
      });

      // If a budget limit was provided, save it to user profile
      if (val.budgetLimit > 0) {
        const existing = this.userProfile()?.monthlyBudgets || {};
        await this.userService.updateUserProfile(this.uid()!, {
          monthlyBudgets: { ...existing, [val.name]: val.budgetLimit } as any,
        });
      }

      this.categoryForm.reset({ icon: '💲', type: 'expense', budgetLimit: 0 });
      this.successMsg.set('Category added!');
    } catch (e: any) {
      this.categoryError.set(e.message || 'Failed to add category.');
    } finally {
      this.categorySaving.set(false);
    }
  }

  startEditCategory(cat: Category) {
    this.editingCategoryId.set(cat.id ?? null);
    const budget = (this.userProfile()?.monthlyBudgets as any)?.[cat.name] || 0;
    this.categoryForm.patchValue({
      name: cat.name,
      icon: cat.icon,
      type: cat.type,
      budgetLimit: budget,
    });
  }

  async saveEditCategory() {
    const id = this.editingCategoryId();
    if (!id || this.categoryForm.invalid || !this.uid()) return;
    this.categorySaving.set(true);
    this.categoryError.set('');
    try {
      const val = this.categoryForm.value;
      await this.categoryService.updateCategory(id, {
        name: val.name,
        icon: val.icon,
        type: val.type,
      });
      if (val.budgetLimit >= 0) {
        const existing = this.userProfile()?.monthlyBudgets || {};
        await this.userService.updateUserProfile(this.uid()!, {
          monthlyBudgets: { ...existing, [val.name]: val.budgetLimit } as any,
        });
      }
      this.cancelEdit();
      this.successMsg.set('Category updated!');
    } catch (e: any) {
      this.categoryError.set(e.message || 'Failed to update.');
    } finally {
      this.categorySaving.set(false);
    }
  }

  cancelEdit() {
    this.editingCategoryId.set(null);
    this.categoryForm.reset({ icon: '💲', type: 'expense', budgetLimit: 0 });
  }

  async deleteCategory(cat: Category) {
    if (!cat.id || !confirm(`Delete category "${cat.name}"?`)) return;
    await this.categoryService.deleteCategory(cat.id);
  }

  getBudgetLimit(catName: string): number {
    return (this.userProfile()?.monthlyBudgets as any)?.[catName] || 0;
  }

  async logout() {
    await signOut(this.fireAuth);
    this.router.navigate(['/login']);
  }

  ngOnDestroy(): void {
    this.subs.forEach((s) => s.unsubscribe());
  }
}
