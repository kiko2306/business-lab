
import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { extractErrorMessage } from '../../core/api';
import { ConfirmService } from '../../core/confirm.service';
import { OperationsService } from '../../core/operations.service';
import { ToastService } from '../../core/toast.service';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { TranslateService } from '../../i18n/translate.service';
import { AuthShellComponent } from '../../components/auth-shell/auth-shell.component';

@Component({
    selector: 'app-recovery',
    imports: [FormsModule, RouterLink, TranslatePipe, AuthShellComponent],
    templateUrl: './recovery.component.html',
    styleUrl: './recovery.component.css'
})
export class RecoveryComponent implements OnInit {
  private readonly operations = inject(OperationsService);
  private readonly toast = inject(ToastService);
  private readonly translate = inject(TranslateService);
  private readonly confirm = inject(ConfirmService);

  protected resetError = '';
  // True while a reset is confirmed or in flight; disables the button.
  protected resetting = false;

  protected enabled = false;
  // null until the status answers, so the controls start off and the notice
  // does not flash. False on a containerised install (plan.md §829).
  protected available: boolean | null = null;
  protected username = '';
  protected password = '';

  ngOnInit(): void {
    this.loadStatus();
  }

  loadStatus(): void {
    this.operations.getRecoveryStatus().subscribe({
      next: (response) => {
        this.enabled = response.enabled;
        this.available = response.available;
      },
      error: (error) => this.toast.error(extractErrorMessage(error, this.translate.t('recovery.errors.loadStatus'))),
    });
  }

  enable(): void {
    this.operations.enableRecoveryMode().subscribe({
      next: (response) => {
        this.enabled = response.enabled;
        this.toast.success(response.message);
      },
      error: (error) => this.toast.error(extractErrorMessage(error, this.translate.t('recovery.errors.enable'))),
    });
  }

  disable(): void {
    this.operations.disableRecoveryMode().subscribe({
      next: (response) => {
        this.enabled = response.enabled;
        this.toast.success(response.message);
      },
      error: (error) => this.toast.error(extractErrorMessage(error, this.translate.t('recovery.errors.disable'))),
    });
  }

  async resetPassword(): Promise<void> {
    // Set before any await so a second click returns before the confirm dialog opens.
    if (this.resetting) {
      return;
    }
    // Same limits as the backend passwordSchema: a password it would reject is never sent.
    this.resetError = this.validateReset();
    if (this.resetError) {
      return;
    }
    this.resetting = true;
    try {
      const confirmed = await this.confirm.ask({
        title: this.translate.t('recovery.confirm.title'),
        message: this.translate.t('recovery.confirm.message'),
        confirmText: this.translate.t('recovery.confirm.button'),
        danger: true,
      });
      if (!confirmed) {
        return;
      }
      const response = await firstValueFrom(this.operations.resetAdminPassword(this.username, this.password));
      this.password = '';
      this.toast.success(response.message);
    } catch (error) {
      this.toast.error(extractErrorMessage(error, this.translate.t('recovery.errors.resetPassword')));
    } finally {
      this.resetting = false;
    }
  }

  private validateReset(): string {
    if (!this.username.trim()) {
      return this.translate.t('recovery.errors.usernameRequired');
    }
    if (this.password.length < 8 || this.password.length > 128) {
      return this.translate.t('recovery.errors.passwordLength');
    }
    return '';
  }
}
