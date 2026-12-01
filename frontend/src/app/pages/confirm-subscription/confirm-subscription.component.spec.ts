import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';
import { ConfirmSubscriptionComponent } from './confirm-subscription.component';
import { OperationsService } from '../../core/operations.service';
import { en } from '../../i18n/en';
import { ptPT } from '../../i18n/pt-pt';
import { TranslateService } from '../../i18n/translate.service';

// Audit Q16: opening the link confirms nobody. Mail gateways open links in a browser
// that runs scripts; only a press on the button does it.
describe('ConfirmSubscriptionComponent', () => {
  let fixture: ComponentFixture<ConfirmSubscriptionComponent>;
  let el: HTMLElement;
  let operations: jasmine.SpyObj<OperationsService>;

  const setUp = (token: string | null = 'tok123') => {
    operations = jasmine.createSpyObj('OperationsService', ['confirmSubscription']);
    operations.confirmSubscription.and.returnValue(of(undefined));
    TestBed.configureTestingModule({
      imports: [ConfirmSubscriptionComponent],
      providers: [
        provideRouter([]),
        { provide: OperationsService, useValue: operations },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => token } } } },
      ],
    });
    TestBed.inject(TranslateService).setLocale('en');
    fixture = TestBed.createComponent(ConfirmSubscriptionComponent);
    el = fixture.nativeElement;
    fixture.detectChanges();
  };
  const button = () => el.querySelector<HTMLButtonElement>('button.confirm-subscription__confirm');
  const text = () => el.textContent?.replace(/\s+/g, ' ') ?? '';

  it('makes no request on load, and offers one clear button', () => {
    setUp();
    expect(operations.confirmSubscription).not.toHaveBeenCalled();
    expect(button()?.textContent?.trim()).toBe(en['confirmSubscription.button']);
  });

  it('confirms only when the button is pressed, and says so in a live region', () => {
    setUp();
    button()!.click();
    fixture.detectChanges();
    expect(operations.confirmSubscription).toHaveBeenCalledOnceWith('tok123');
    expect(el.querySelector('[role="status"]')?.textContent).toContain(en['confirmSubscription.done']);
    expect(button()).toBeNull();
  });

  it('ignores a second press while the first is pending', () => {
    setUp();
    operations.confirmSubscription.and.returnValue(new Subject<void>());
    button()!.click();
    fixture.detectChanges();
    expect(button()?.getAttribute('aria-disabled')).toBe('true');
    button()!.click();
    expect(operations.confirmSubscription).toHaveBeenCalledTimes(1);
  });

  it('says an expired link is expired, and leaves the button to try again', () => {
    setUp();
    operations.confirmSubscription.and.returnValue(throwError(() => new HttpErrorResponse({ status: 410, error: '<html>Gone</html>' })));
    button()!.click();
    fixture.detectChanges();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain(en['confirmSubscription.errors.expired']);
    expect(text()).not.toContain('Gone');
    expect(button()?.textContent?.trim()).toBe(en['confirmSubscription.retry']);
  });

  it('reads a gateway error as unreachable and a 500 as failed', () => {
    setUp();
    operations.confirmSubscription.and.returnValue(throwError(() => new HttpErrorResponse({ status: 502 })));
    button()!.click();
    fixture.detectChanges();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain(en['confirmSubscription.errors.offline']);
    operations.confirmSubscription.and.returnValue(throwError(() => new HttpErrorResponse({ status: 500 })));
    button()!.click();
    fixture.detectChanges();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain(en['confirmSubscription.errors.failed']);
  });

  it('with no token, explains and offers no button', () => {
    setUp(null);
    expect(text()).toContain(en['confirmSubscription.errors.missingToken']);
    expect(button()).toBeNull();
  });

  it('has every string in both languages', () => {
    const keys = [
      'title', 'kicker', 'intro', 'button', 'working', 'done', 'retry',
      'errors.missingToken', 'errors.expired', 'errors.failed', 'errors.rateLimited', 'errors.offline',
    ].map((k) => `confirmSubscription.${k}`);
    for (const key of keys) {
      expect(en[key]).withContext(key).toBeTruthy();
      expect(ptPT[key]).withContext(key).toBeTruthy();
    }
  });
});
