import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';
import { HomeComponent } from './home.component';
import { AuthService } from '../../core/auth.service';
import { Capability } from '../../core/capabilities';
import { BackupLastAppDataDump, HealthStatus, SelfUpdateStatus, ServiceSummary } from '../../core/models';
import { OperationsService } from '../../core/operations.service';
import { ServiceStateService } from '../../core/service-state.service';
import { en } from '../../i18n/en';
import { ptPT } from '../../i18n/pt-pt';

// Plan.md §776/§781: Home answers "is everything OK?" before it lists areas,
// every tile leads to a real page, and no two tiles share a destination.
describe('HomeComponent', () => {
  let fixture: ComponentFixture<HomeComponent>;
  let el: HTMLElement;
  let summary$: BehaviorSubject<ServiceSummary>;
  let state: jasmine.SpyObj<ServiceStateService>;
  let operations: jasmine.SpyObj<OperationsService>;

  const okHealth: HealthStatus = {
    status: 'ok',
    database: 'ok',
    disks: [{ name: 'docker', path: '/', percentUsed: 20, totalBytes: 500e9, usedBytes: 100e9, availableBytes: 400e9 }],
    cpu: { percentUsed: 13 },
    memory: { percentUsed: 42, totalBytes: 16 * 1024 ** 3, usedBytes: 6.72 * 1024 ** 3 },
    load: { oneMinute: 0.5, loadPerCpu: 0.25 },
    thresholds: { diskPercent: 85, memoryPercent: 90, loadPerCpu: 1.5 },
    alerts: [],
    timestamp: '2026-10-06T10:00:00Z',
  };
  const neutralSelfUpdate: SelfUpdateStatus = { appVersion: '1.0.0', check: null, lastCheckError: null, latestRun: null };

  const setUp = (
    capabilities: Capability[] | 'all',
    opts?: { commitsBehind?: number; lastSuccessfulAppData?: BackupLastAppDataDump | null }
  ) => {
    summary$ = new BehaviorSubject<ServiceSummary>({ total: 0, running: 0, stopped: 0, error: 0, starting: 0 });
    state = jasmine.createSpyObj('ServiceStateService', ['startPolling', 'stopPolling'], { summary$ });
    operations = jasmine.createSpyObj('OperationsService', ['getSelfUpdateStatus', 'getLastSuccessfulBackup', 'getHealth']);
    operations.getHealth.and.returnValue(of(okHealth));
    operations.getSelfUpdateStatus.and.returnValue(
      of(
        opts?.commitsBehind !== undefined
          ? { ...neutralSelfUpdate, check: { currentCommit: 'a', remoteCommit: 'b', commitsBehind: opts.commitsBehind, checkedAt: '', branch: 'beta' } }
          : neutralSelfUpdate
      )
    );
    operations.getLastSuccessfulBackup.and.returnValue(of({ lastSuccessfulAppData: opts?.lastSuccessfulAppData ?? null }));
    TestBed.configureTestingModule({
      imports: [HomeComponent],
      providers: [
        provideRouter([]),
        { provide: ServiceStateService, useValue: state },
        { provide: OperationsService, useValue: operations },
        {
          provide: AuthService,
          useValue: { hasCapability: (c: Capability) => capabilities === 'all' || capabilities.includes(c) },
        },
      ],
    });
    fixture = TestBed.createComponent(HomeComponent);
    el = fixture.nativeElement;
    fixture.detectChanges();
  };

  const links = () => Array.from(el.querySelectorAll<HTMLAnchorElement>('a.menu-tile')).map((a) => a.getAttribute('href'));

  it('has one tile per destination, all of them real pages', () => {
    setUp('all');
    const hrefs = links();
    expect(new Set(hrefs).size).toBe(hrefs.length);
    expect(hrefs).toContain('/updates');
    expect(el.querySelector('.menu-tile__badge')).toBeNull();
  });

  // plan.md §841 fix 3: Utils is gone — health is on Home, the scan is in Settings.
  it('has no Utils tile, and the bento grid still divides into even rows of three', () => {
    setUp('all');
    expect(links()).not.toContain('/utils');
    const cells = el.querySelectorAll('a.menu-tile').length + el.querySelectorAll('a.menu-tile--wide').length;
    expect(cells % 3).toBe(0);
  });

  it('shows a short initials avatar per tile, not an emoji (plan.md §761/§789)', () => {
    setUp('all');
    const icons = Array.from(el.querySelectorAll('.menu-tile__icon')).map((i) => i.textContent?.trim());
    expect(icons.length).toBe(8);
    // Every icon is plain letters — no emoji, which renders as a missing-glyph
    // box on a system without a colour-emoji font (found live in §777's audit).
    for (const icon of icons) {
      expect(icon).withContext(icon ?? '').toMatch(/^[A-Z]{1,2}$/);
    }
    expect(new Set(icons).size).toBe(icons.length); // distinct per tile
  });

  it('still shows Settings to a role that only holds exposure:settings', () => {
    setUp(['exposure:settings']);
    expect(links()).toEqual(['/settings', '/account']); // Account has no capability gate
  });

  // Issue #23: the Content page tile is gated on settings:manage, like its route.
  it('shows a Content tile to a role with settings:manage', () => {
    setUp(['settings:manage']);
    expect(links()).toContain('/content');
  });

  it('hides the Content tile from a role without settings:manage', () => {
    setUp(['account' as Capability]);
    expect(links()).not.toContain('/content');
  });

  it('says how the box is doing, from the live summary', () => {
    setUp('all');
    summary$.next({ total: 36, running: 30, stopped: 6, error: 0, starting: 0 });
    fixture.detectChanges();
    expect(el.querySelector('.home-status')?.textContent).toContain('All 36 apps are fine.');

    summary$.next({ total: 36, running: 30, stopped: 3, error: 3, starting: 0 });
    fixture.detectChanges();
    const status = el.querySelector('.home-status');
    expect(status?.textContent).toContain('3 of 36 apps need you.');
    expect(status?.querySelector('a')?.getAttribute('href')).toBe('/apps');
  });

  it('shows no status, and does not poll, for a role that cannot control apps', () => {
    setUp(['account' as Capability]);
    expect(el.querySelector('.home-status')).toBeNull();
    expect(state.startPolling).not.toHaveBeenCalled();
  });

  // plan.md §841: server health moved here from the Utils page.
  it('shows the server-health read-out to a role that can control apps', () => {
    setUp('all');
    expect(el.querySelector('app-health-summary')).not.toBeNull();
    expect(el.textContent).toContain('Everything is running normally.');
  });

  it('shows no health, and does not read it, for a role that cannot control apps', () => {
    setUp(['account' as Capability]);
    expect(el.querySelector('app-health-summary')).toBeNull();
    expect(operations.getHealth).not.toHaveBeenCalled();
  });

  it('polls while it is on screen and stops when it leaves', () => {
    setUp('all');
    expect(state.startPolling).toHaveBeenCalledTimes(1);
    fixture.destroy();
    expect(state.stopPolling).toHaveBeenCalledTimes(1);
  });

  it('badges the Updates tile when an update is pending', () => {
    setUp('all', { commitsBehind: 3 });
    const badge = el.querySelector('a[href="/updates"] .menu-tile__badge');
    expect(badge).not.toBeNull();
    expect(badge?.textContent).toContain('Update available');
  });

  it('does not badge Updates when already current', () => {
    setUp('all', { commitsBehind: 0 });
    expect(el.querySelector('a[href="/updates"] .menu-tile__badge')).toBeNull();
  });

  it('badges the Backups tile with how long ago the last successful backup ran', () => {
    const threeDaysAgo = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();
    setUp('all', { lastSuccessfulAppData: { at: threeDaysAgo, result: 'success', dumped: 5, failed: 0, trigger: 'schedule', failures: [] } });
    const badge = el.querySelector('a[href="/backups"] .menu-tile__badge');
    expect(badge?.textContent).toContain('3');
  });

  // plan.md §933: "Backed up today" wore the same yellow as "Update available",
  // so good news read as a warning. Backups run daily; two days means one was missed.
  it('shows a backup from today as good news', () => {
    setUp('all', { lastSuccessfulAppData: { at: new Date().toISOString(), result: 'success', dumped: 5, failed: 0, trigger: 'schedule', failures: [] } });
    expect(el.querySelector('a[href="/backups"] .menu-tile__badge')?.classList).toContain('menu-tile__badge--ok');
  });

  it('keeps the warning colour for a backup days old', () => {
    const threeDaysAgo = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();
    setUp('all', { lastSuccessfulAppData: { at: threeDaysAgo, result: 'success', dumped: 5, failed: 0, trigger: 'schedule', failures: [] } });
    expect(el.querySelector('a[href="/backups"] .menu-tile__badge')?.classList).not.toContain('menu-tile__badge--ok');
  });

  it('does not badge Backups when there is no successful backup yet', () => {
    setUp('all', { lastSuccessfulAppData: null });
    expect(el.querySelector('a[href="/backups"] .menu-tile__badge')).toBeNull();
  });

  it('does not fetch update or backup state for a role without those capabilities', () => {
    setUp(['account' as Capability]);
    expect(operations.getSelfUpdateStatus).not.toHaveBeenCalled();
    expect(operations.getLastSuccessfulBackup).not.toHaveBeenCalled();
  });

  it('has plain copy in both languages and no leftover stub strings', () => {
    for (const dict of [en, ptPT]) {
      expect(dict['home.tiles.networking.title']).toBeUndefined();
      expect(dict['home.pendingBadge']).toBeUndefined();
      expect(dict['home.tiles.settings.description']).toBeTruthy();
      expect(dict['home.tiles.utils.title']).toBeUndefined();
      expect(dict['shell.nav.utils']).toBeUndefined();
    }
    const jargon = /registry|tunnel|provisioning|ntfy|snapshot|stack|image updates/i;
    for (const key of Object.keys(en).filter((k) => k.startsWith('home.'))) {
      expect(en[key]).withContext(key).not.toMatch(jargon);
    }
  });
});
