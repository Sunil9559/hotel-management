import { Component, OnInit, computed, effect, inject, signal } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatChipsModule } from '@angular/material/chips';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatTabsModule } from '@angular/material/tabs';
import { AppSettings, Category, CategoryKind, PAYMENT_METHODS, PaymentMethod, RevenueRecognitionRule } from '../../core/models';
import { CategoryRepository, SupplierRepository } from '../../core/repositories/repositories';
import { ConfirmService } from '../../core/services/confirm.service';
import { FinanceStore } from '../../core/services/finance-store.service';
import { NotificationService } from '../../core/services/notification.service';
import { PreferencesService } from '../../core/services/preferences.service';
import { SettingsService } from '../../core/services/settings.service';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { DATE_FORMATS, DateFormat, formatDate, todayISO } from '../../shared/utilities/date.utils';
import { AppValidators, errorMessage } from '../../shared/utilities/form.utils';
import { CURRENCIES, CurrencyCode, fromPaise, toPaise } from '../../shared/utilities/money.utils';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    FormsModule,
    RouterLink,
    MatTabsModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
    MatButtonToggleModule,
    MatSlideToggleModule,
    MatIconModule,
    MatChipsModule,
    PageHeaderComponent,
  ],
  templateUrl: './settings.component.html',
  styleUrl: './settings.component.scss',
})
export class SettingsComponent implements OnInit {
  readonly store = inject(FinanceStore);
  readonly prefs = inject(PreferencesService);
  private readonly settingsService = inject(SettingsService);
  private readonly categories = inject(CategoryRepository);
  private readonly suppliers = inject(SupplierRepository);
  private readonly notify = inject(NotificationService);
  private readonly confirm = inject(ConfirmService);
  private readonly fb = inject(FormBuilder);

  readonly months = MONTHS;
  readonly currencies = CURRENCIES;
  readonly methods = PAYMENT_METHODS;
  readonly dateFormats = DATE_FORMATS;
  readonly today = todayISO();
  readonly formatDate = formatDate;
  readonly saving = signal(false);

  readonly hotelForm = this.fb.nonNullable.group({
    hotelName: ['', [Validators.required, Validators.maxLength(80)]],
    address: ['', Validators.maxLength(250)],
    phone: ['', AppValidators.phone],
    email: ['', [Validators.email, Validators.maxLength(120)]],
    gstNumber: ['', [Validators.pattern(/^$|^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/i)]],
    logoDataUrl: [''],
  });

  readonly financeForm = this.fb.nonNullable.group({
    currency: ['INR' as CurrencyCode],
    taxPercent: [5 as number | null, [Validators.required, Validators.min(0), Validators.max(100)]],
    defaultPaymentMethod: ['Cash' as PaymentMethod],
    financialYearStartMonth: [4],
    dateFormat: ['dd/MM/yyyy' as DateFormat],
    openingCashBalance: [0 as number | null, [AppValidators.maxTwoDecimals]],
  });

  readonly rulesForm = this.fb.nonNullable.group({
    revenueRecognition: ['completed' as RevenueRecognitionRule],
    deductRefundsFromRevenue: [true],
    autoMarkPaidOnCompletion: [false],
  });

  readonly dashboardForm = this.fb.nonNullable.group({
    dashboardDefaultPeriod: ['this-month' as AppSettings['dashboardDefaultPeriod']],
    dashboardTrendMonths: [12, [Validators.min(3), Validators.max(36)]],
  });

  // Categories & suppliers
  newCategory: Record<CategoryKind, string> = { food: '', expense: '', product: '' };
  readonly newSupplier = signal({ name: '', phone: '' });
  readonly foodCats = computed(() => this.store.categories().filter((c) => c.kind === 'food'));
  readonly expenseCats = computed(() => this.store.categories().filter((c) => c.kind === 'expense'));
  readonly productCats = computed(() => this.store.categories().filter((c) => c.kind === 'product'));

  private loaded = false;

  constructor() {
    // Populate forms once settings have loaded.
    effect(() => {
      const s = this.store.settings();
      if (this.store.loaded() && !this.loaded) {
        this.loaded = true;
        this.patch(s);
      }
    });
  }

  ngOnInit(): void {
    if (this.store.loaded()) {
      this.loaded = true;
      this.patch(this.store.settings());
    }
  }

  private patch(s: AppSettings): void {
    this.hotelForm.reset({ hotelName: s.hotelName, address: s.address, phone: s.phone, email: s.email, gstNumber: s.gstNumber, logoDataUrl: s.logoDataUrl });
    this.financeForm.reset({
      currency: s.currency,
      taxPercent: s.taxPercent,
      defaultPaymentMethod: s.defaultPaymentMethod,
      financialYearStartMonth: s.financialYearStartMonth,
      dateFormat: s.dateFormat,
      openingCashBalance: fromPaise(s.openingCashBalance),
    });
    this.rulesForm.reset({ revenueRecognition: s.revenueRecognition, deductRefundsFromRevenue: s.deductRefundsFromRevenue, autoMarkPaidOnCompletion: s.autoMarkPaidOnCompletion });
    this.dashboardForm.reset({ dashboardDefaultPeriod: s.dashboardDefaultPeriod, dashboardTrendMonths: s.dashboardTrendMonths });
  }

  err(control: import('@angular/forms').AbstractControl | null, label: string): string {
    return errorMessage(control, label);
  }

  async saveHotel(): Promise<void> {
    this.hotelForm.markAllAsTouched();
    if (this.hotelForm.invalid) return;
    const v = this.hotelForm.getRawValue();
    await this.save({ ...v, hotelName: v.hotelName.trim(), gstNumber: v.gstNumber.trim().toUpperCase() }, this.hotelForm);
  }

  async saveFinance(): Promise<void> {
    this.financeForm.markAllAsTouched();
    if (this.financeForm.invalid) return;
    const v = this.financeForm.getRawValue();
    await this.save({ ...v, taxPercent: Number(v.taxPercent) || 0, openingCashBalance: toPaise(v.openingCashBalance) }, this.financeForm);
  }

  async saveRules(): Promise<void> {
    await this.save(this.rulesForm.getRawValue(), this.rulesForm);
  }

  async saveDashboard(): Promise<void> {
    if (this.dashboardForm.invalid) return;
    const v = this.dashboardForm.getRawValue();
    await this.save({ ...v, dashboardTrendMonths: Number(v.dashboardTrendMonths) || 12 }, this.dashboardForm);
  }

  private async save(changes: Partial<AppSettings>, form: { markAsPristine(): void }): Promise<void> {
    if (this.saving()) return;
    this.saving.set(true);
    try {
      await this.settingsService.save(changes);
      form.markAsPristine();
      this.notify.success('Settings saved. All figures have been recalculated.');
    } catch (err) {
      this.notify.error('Could not save settings.', err);
    } finally {
      this.saving.set(false);
    }
  }

  onLogo(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      this.notify.warning('Please choose a PNG, JPEG or WebP image.');
      return;
    }
    if (file.size > 300 * 1024) {
      this.notify.warning('Logo must be smaller than 300 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      this.hotelForm.controls.logoDataUrl.setValue(String(reader.result));
      this.hotelForm.markAsDirty();
    };
    reader.readAsDataURL(file);
  }

  removeLogo(): void {
    this.hotelForm.controls.logoDataUrl.setValue('');
    this.hotelForm.markAsDirty();
  }

  async addCategory(kind: CategoryKind): Promise<void> {
    const name = this.newCategory[kind].trim();
    if (!name) return;
    try {
      await this.categories.create(kind, name);
      this.newCategory[kind] = '';
      this.notify.success(`"${name}" added.`);
    } catch (err) {
      this.notify.error((err as Error).message || 'Could not add the category.');
    }
  }

  async removeCategory(c: Category): Promise<void> {
    const ok = await this.confirm.confirm({
      title: `Remove "${c.name}"?`,
      message: 'Existing records keep this category name; it will only disappear from the pick lists.',
      confirmText: 'Remove',
      tone: 'warning',
    });
    if (!ok) return;
    try {
      await this.categories.delete(c.id);
      this.notify.success('Removed.');
    } catch (err) {
      this.notify.error('Could not remove the category.', err);
    }
  }

  async addSupplier(): Promise<void> {
    const { name, phone } = this.newSupplier();
    if (!name.trim()) return;
    if (phone && AppValidators.phone({ value: phone } as never)) {
      this.notify.warning('Enter a valid 10-digit phone number.');
      return;
    }
    try {
      await this.suppliers.create({ name, phone, notes: '' });
      this.newSupplier.set({ name: '', phone: '' });
      this.notify.success('Supplier added.');
    } catch (err) {
      this.notify.error('Could not add the supplier (the name may already exist).', err);
    }
  }

  async removeSupplier(id: string, name: string): Promise<void> {
    if (!(await this.confirm.confirmDelete(`supplier "${name}"`, 'Existing purchases keep the supplier name.'))) return;
    await this.suppliers.delete(id);
    this.notify.success('Supplier removed.');
  }

  updateSupplierField(field: 'name' | 'phone', value: string): void {
    this.newSupplier.update((s) => ({ ...s, [field]: value }));
  }
}
