import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { AuthService } from '../../core/auth.service';
import { OperationsService } from '../../core/operations.service';
import { ServiceStateService } from '../../core/service-state.service';
import { ToastService } from '../../core/toast.service';
import { ServiceStatus } from '../../core/models';
import { ServiceCardComponent } from './service-card.component';

const service = (extra: Partial<ServiceStatus> = {}): ServiceStatus => ({
  name: 'paperless',
  label: 'paperless',
  description: '',
  icon: '',
  state: 'running',
  healthy: true,
  lastChecked: '',
  ...extra,
});

// Issue #37: reading the NPM access log is a dashboard action, so no console
// `docker exec` step is needed. Needs an exposed hostname and `audit:view`.
describe('ServiceCardComponent proxy log', () => {
  const setUp = async (extra: Partial<ServiceStatus>, canAudit = true) => {
    const operations = jasmine.createSpyObj('OperationsService', ['getServiceEnv', 'listAppBackups', 'getProxyLog']);
    operations.getServiceEnv.and.returnValue(of({ fields: [] }));
    operations.listAppBackups.and.returnValue(of({ items: [] }));
    operations.getProxyLog.and.returnValue(
      of({ hostname: 'paperless.example.com', lines: ['GET /one 200', 'GET /two 404'] }),
    );
    const auth = jasmine.createSpyObj('AuthService', ['hasCapability', 'isWebmaster']);
    auth.hasCapability.and.callFake((capability: string) => canAudit && capability === 'audit:view');
    auth.isWebmaster.and.returnValue(false);

    await TestBed.configureTestingModule({
      imports: [ServiceCardComponent],
      providers: [
        { provide: OperationsService, useValue: operations },
        { provide: AuthService, useValue: auth },
        { provide: ServiceStateService, useValue: jasmine.createSpyObj('ServiceStateService', ['refresh']) },
        { provide: ToastService, useValue: jasmine.createSpyObj('ToastService', ['success', 'error']) },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(ServiceCardComponent);
    fixture.componentRef.setInput('service', service(extra));
    fixture.detectChanges();
    return { fixture, operations };
  };

  const action = (root: HTMLElement) => root.querySelector('[data-testid="proxy-log-action"]');

  it('hides the action when the service has no exposedHostname', async () => {
    const { fixture } = await setUp({ exposedHostname: null });
    expect(action(fixture.nativeElement)).toBeNull();
  });

  it('hides the action without audit:view', async () => {
    const { fixture } = await setUp({ exposedHostname: 'paperless.example.com' }, false);
    expect(action(fixture.nativeElement)).toBeNull();
  });

  it('shows the action for an exposed service when the user has audit:view', async () => {
    const { fixture } = await setUp({ exposedHostname: 'paperless.example.com' });
    expect(action(fixture.nativeElement)).not.toBeNull();
  });

  it('opens the modal, calls the API and renders the lines', async () => {
    const { fixture, operations } = await setUp({ exposedHostname: 'paperless.example.com' });

    (action(fixture.nativeElement) as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(operations.getProxyLog).toHaveBeenCalledWith('paperless');
    const body = fixture.nativeElement.querySelector('[data-testid="proxy-log-body"]') as HTMLElement;
    expect(body.tagName).toBe('PRE');
    expect(body.textContent).toContain('GET /one 200');
    expect(body.textContent).toContain('GET /two 404');
  });
});
