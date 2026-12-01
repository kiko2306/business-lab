import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Subject, of } from 'rxjs';
import { ConfirmService } from '../../core/confirm.service';
import { OperationsService } from '../../core/operations.service';
import { ToastService } from '../../core/toast.service';
import { RecoveryComponent } from './recovery.component';

// plan.md §829: on a containerised install every browser is a non-loopback
// caller, so Enable and Reset always answered 403 "only from localhost" and the
// page never said what to do instead.
describe('RecoveryComponent', () => {
  let fixture: ComponentFixture<RecoveryComponent>;
  let operations: jasmine.SpyObj<OperationsService>;
  let confirm: jasmine.SpyObj<ConfirmService>;
  const host = () => fixture.nativeElement as HTMLElement;

  function mount(status: { enabled: boolean; available: boolean }): void {
    operations.getRecoveryStatus.and.returnValue(of(status));
    fixture.detectChanges();
  }

  beforeEach(async () => {
    operations = jasmine.createSpyObj('OperationsService', ['getRecoveryStatus', 'enableRecoveryMode', 'disableRecoveryMode', 'resetAdminPassword']);
    confirm = jasmine.createSpyObj('ConfirmService', ['ask']);
    await TestBed.configureTestingModule({
      imports: [RecoveryComponent],
      providers: [
        { provide: OperationsService, useValue: operations },
        { provide: ConfirmService, useValue: confirm },
        { provide: ToastService, useValue: jasmine.createSpyObj('ToastService', ['success', 'error']) },
        provideRouter([]),
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(RecoveryComponent);
  });

  describe('where the dashboard runs in a container (the normal install)', () => {
    beforeEach(() => mount({ enabled: false, available: false }));

    it('says it works only on the box itself, and names the commands', () => {
      const notice = host().querySelector('.recovery-unavailable') as HTMLElement;
      expect(notice.getAttribute('role')).toBe('status');
      expect(notice.textContent).toContain('./start.sh recover reset-password');
      expect(notice.textContent).toContain('./start.sh recover disable-2fa');
    });

    it('turns the buttons and fields off rather than let them answer 403', async () => {
      // ngModel applies [disabled] to its input a microtask after the render.
      await fixture.whenStable();
      fixture.detectChanges();
      const off = host().querySelectorAll('button.btn-outline-warning, button.btn-danger, #recovery-username, #recovery-password');
      expect(off.length).toBe(4);
      expect(Array.from(off).every((el) => (el as HTMLButtonElement).disabled)).toBeTrue();
    });
  });

  describe('where it can work (a bare-metal install)', () => {
    beforeEach(() => mount({ enabled: false, available: true }));

    it('shows no notice and leaves Enable usable', () => {
      expect(host().querySelector('.recovery-unavailable')).toBeNull();
      expect((host().querySelector('button.btn-outline-warning') as HTMLButtonElement).disabled).toBeFalse();
    });
  });

  it('shows nothing and leaves the controls off until the status is known', () => {
    operations.getRecoveryStatus.and.returnValue(new (class { subscribe() { return { unsubscribe() {} }; } })() as never);
    fixture.detectChanges();

    expect(host().querySelector('.recovery-unavailable')).toBeNull();
    expect((host().querySelector('button.btn-outline-warning') as HTMLButtonElement).disabled).toBeTrue();
  });

  it('tells a password manager the username is a username', () => {
    mount({ enabled: false, available: true });

    const field = host().querySelector('#recovery-username') as HTMLInputElement;
    expect(field.type).toBe('text');
    expect(field.getAttribute('autocomplete')).toBe('username');
  });

  it('sits in the shared auth shell, alone: one card, one h1', () => {
    mount({ enabled: false, available: true });

    expect(host().querySelector('app-auth-shell')).not.toBeNull();
    expect(host().querySelectorAll('h1').length).toBe(1);
    expect(host().querySelectorAll('.card .card').length).toBe(0);
  });

  it('keeps the way back to the menu', () => {
    mount({ enabled: false, available: true });

    expect(host().querySelector('a[href="/home"]')?.textContent).toContain('Back to menu');
  });

  describe('resetting the admin password', () => {
    const submitButton = () => host().querySelector('button.btn-danger') as HTMLButtonElement;

    // Typed values go through the component fields, as ngModel would set them.
    function fill(username: string, password: string): void {
      fixture.componentInstance['username'] = username;
      fixture.componentInstance['password'] = password;
      fixture.detectChanges();
    }

    beforeEach(() => {
      mount({ enabled: true, available: true });
      confirm.ask.and.resolveTo(true);
      operations.resetAdminPassword.and.returnValue(of({ message: 'Password reset' }));
    });

    it('rejects a password under 8 characters: no confirm, no API call, an error shown', async () => {
      fill('admin', 'short');
      submitButton().click();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(confirm.ask).not.toHaveBeenCalled();
      expect(operations.resetAdminPassword).not.toHaveBeenCalled();
      expect(host().querySelector('[role="alert"]')?.textContent?.trim()).toBeTruthy();
    });

    it('rejects an empty username: no API call, an error shown', async () => {
      fill('', 'longenough1');
      submitButton().click();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(operations.resetAdminPassword).not.toHaveBeenCalled();
      expect(host().querySelector('[role="alert"]')?.textContent?.trim()).toBeTruthy();
    });

    it('sends one request when the button is clicked twice while the first is in flight', async () => {
      const pending = new Subject<{ message: string }>();
      operations.resetAdminPassword.and.returnValue(pending.asObservable());
      fill('admin', 'longenough1');

      // Two clicks before the first request settles: the guard must hold synchronously.
      submitButton().click();
      submitButton().click();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(operations.resetAdminPassword).toHaveBeenCalledTimes(1);
      expect(submitButton().disabled).toBeTrue();
      pending.next({ message: 'ok' });
      pending.complete();
    });

    it('sends nothing when the confirmation is declined', async () => {
      confirm.ask.and.resolveTo(false);
      fill('admin', 'longenough1');
      submitButton().click();
      await fixture.whenStable();

      expect(confirm.ask).toHaveBeenCalled();
      expect(operations.resetAdminPassword).not.toHaveBeenCalled();
    });

    it('sends exactly one request after the confirmation is accepted', async () => {
      operations.resetAdminPassword.and.returnValue(of({ message: 'Password reset' }));
      fill('admin', 'longenough1');
      submitButton().click();
      await fixture.whenStable();

      expect(confirm.ask).toHaveBeenCalledTimes(1);
      expect(operations.resetAdminPassword).toHaveBeenCalledTimes(1);
      expect(operations.resetAdminPassword).toHaveBeenCalledWith('admin', 'longenough1');
    });
  });
});
