import { Component, OnInit, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { finalize, timeout } from 'rxjs';
import { AuthShellComponent } from '../../components/auth-shell/auth-shell.component';
import { OperationsService } from '../../core/operations.service';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { TranslateService } from '../../i18n/translate.service';

// A request that never answers would spin for ever; a TimeoutError has no `status`, so it reads as offline.
const REQUEST_TIMEOUT_MS = 15000;

/**
 * Public landing for the link in the subscription confirmation email
 * (audit Q16, issue #21): `{baseUrl}/confirm/:token`. Reachable signed out.
 * Opening the page changes nothing; the person presses one button and that
 * POSTs, because mail gateways open every link and a GET that activated
 * would subscribe someone who never pressed anything.
 */
@Component({
  selector: 'app-confirm-subscription',
  imports: [AuthShellComponent, TranslatePipe],
  templateUrl: './confirm-subscription.component.html',
})
export class ConfirmSubscriptionComponent implements OnInit {
  private readonly operations = inject(OperationsService);
  private readonly route = inject(ActivatedRoute);
  private readonly translate = inject(TranslateService);

  protected token = '';
  protected working = false;
  protected done = false;
  protected error = '';

  ngOnInit(): void {
    this.token = (this.route.snapshot.paramMap.get('token') ?? '').trim();
    if (!this.token) {
      this.error = this.translate.t('confirmSubscription.errors.missingToken');
    }
  }

  protected confirm(): void {
    // aria-disabled, not disabled, so a second press is ignored without the button vanishing from focus.
    if (this.working || this.done || !this.token) {
      return;
    }
    this.working = true;
    this.error = '';
    this.operations
      .confirmSubscription(this.token)
      .pipe(timeout(REQUEST_TIMEOUT_MS), finalize(() => (this.working = false)))
      .subscribe({
        next: () => (this.done = true),
        error: (err) => (this.error = this.failure(err)),
      });
  }

  /** Own words per cause, never the server's text (it is English and a gateway can answer with HTML). */
  private failure(err: { status?: number }): string {
    // A stopped backend reaches the browser as the frontend nginx's 502/503/504, never as status 0.
    const unreachable = !err.status || [502, 503, 504].includes(err.status);
    const key = err.status === 410 ? 'expired' : err.status === 429 ? 'rateLimited' : unreachable ? 'offline' : 'failed';
    return this.translate.t(`confirmSubscription.errors.${key}`);
  }
}
