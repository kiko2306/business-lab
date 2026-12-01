import { HttpClient, HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { AuthService } from '../core/auth.service';
import { authInterceptor } from './auth.interceptor';

describe('authInterceptor', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;
  let authService: jasmine.SpyObj<AuthService>;

  beforeEach(() => {
    authService = jasmine.createSpyObj<AuthService>('AuthService', [
      'getAccessToken',
      'hasRefreshToken',
      'refreshAccessToken',
      'clearSession',
    ]);
    authService.getAccessToken.and.returnValue('old-token');
    authService.hasRefreshToken.and.returnValue(true);
    authService.refreshAccessToken.and.returnValue(of('new-token'));

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: authService },
      ],
    });

    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  // Sends a request that the server answers with 401 and returns the error the caller receives.
  function getWith401(url: string): HttpErrorResponse | undefined {
    let received: HttpErrorResponse | undefined;
    http.get(url).subscribe({ error: (e: HttpErrorResponse) => (received = e) });
    httpMock.expectOne(url).flush({}, { status: 401, statusText: 'Unauthorized' });
    return received;
  }

  describe('unauthenticated /auth endpoints', () => {
    const endpoints = ['/api/auth/login', '/api/auth/setup', '/api/auth/setup-status', '/api/auth/refresh'];

    for (const url of endpoints) {
      it(`does not refresh the token on a 401 from ${url}`, () => {
        const error = getWith401(url);

        expect(authService.refreshAccessToken).not.toHaveBeenCalled();
        expect(error?.status).toBe(401);
      });
    }
  });

  it('refreshes and retries a 401 on /api/auth/logout', () => {
    let done = false;
    http.post('/api/auth/logout', {}).subscribe(() => (done = true));

    httpMock.expectOne('/api/auth/logout').flush({}, { status: 401, statusText: 'Unauthorized' });

    expect(authService.refreshAccessToken).toHaveBeenCalledTimes(1);
    const retry = httpMock.expectOne((req) => req.url === '/api/auth/logout');
    expect(retry.request.headers.get('Authorization')).toBe('Bearer new-token');
    expect(retry.request.headers.get('X-Auth-Retry')).toBe('1');
    retry.flush({});
    expect(done).toBeTrue();
  });

  it('refreshes and retries a 401 on /api/services', () => {
    http.get('/api/services').subscribe();

    httpMock.expectOne('/api/services').flush({}, { status: 401, statusText: 'Unauthorized' });

    expect(authService.refreshAccessToken).toHaveBeenCalledTimes(1);
    const retry = httpMock.expectOne((req) => req.url === '/api/services');
    expect(retry.request.headers.get('Authorization')).toBe('Bearer new-token');
    retry.flush([]);
  });
});
