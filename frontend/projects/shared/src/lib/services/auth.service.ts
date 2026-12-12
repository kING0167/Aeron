import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { catchError, map, Observable, of, tap } from 'rxjs';
import { API_BASE_URL } from '../api.config';
import {
  AuthUser,
  HealthResponse,
  LoginPayload,
  LoginResponse,
  MeResponse,
} from '../models/auth.models';

const TOKEN_STORAGE_KEY = 'vape_system_token';
const REMEMBERED_EMAIL_KEY = 'vape_system_remembered_email';

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly apiBaseUrl = inject(API_BASE_URL);

  private readonly _token = signal<string | null>(this.readStoredToken());
  private readonly _user = signal<AuthUser | null>(null);
  private readonly _initialized = signal<boolean>(false);

  readonly token = this._token.asReadonly();
  readonly user = this._user.asReadonly();
  readonly initialized = this._initialized.asReadonly();
  readonly isAuthenticated = computed(() => Boolean(this._token() && this._user()));

  login(payload: LoginPayload): Observable<LoginResponse> {
    const remember = Boolean(payload.remember);
    const body: LoginPayload = {
      ...payload,
      remember,
      device_name: payload.device_name || this.detectDeviceName(),
    };

    return this.http.post<LoginResponse>(`${this.apiBaseUrl}/auth/login`, body).pipe(
      tap((response) => {
        this.storeToken(response.token, remember, payload.email);
        this._user.set(response.user);
        this._initialized.set(true);
      }),
    );
  }

  getRememberedEmail(): string {
    try {
      return localStorage.getItem(REMEMBERED_EMAIL_KEY) ?? '';
    } catch {
      return '';
    }
  }

  detectDeviceName(): string {
    if (typeof navigator === 'undefined') return 'admin-web';
    const ua = navigator.userAgent;
    const os = /iPhone|iPad|iPod/i.test(ua)
      ? 'iOS'
      : /Android/i.test(ua)
        ? 'Android'
        : /Windows/i.test(ua)
          ? 'Windows'
          : /Mac OS X/i.test(ua)
            ? 'macOS'
            : /Linux/i.test(ua)
              ? 'Linux'
              : 'Device';
    const browser = /Edg\//i.test(ua)
      ? 'Edge'
      : /Chrome\//i.test(ua) && !/Edg\//i.test(ua)
        ? 'Chrome'
        : /Safari\//i.test(ua) && !/Chrome\//i.test(ua)
          ? 'Safari'
          : /Firefox\//i.test(ua)
            ? 'Firefox'
            : 'Browser';
    return `${browser} on ${os}`;
  }

  loadCurrentUser(): Observable<AuthUser | null> {
    const token = this._token();
    if (!token) {
      this._user.set(null);
      this._initialized.set(true);
      return of(null);
    }

    return this.http.get<MeResponse>(`${this.apiBaseUrl}/auth/me`).pipe(
      map((res) => res.user),
      tap((user) => {
        this._user.set(user);
        this._initialized.set(true);
      }),
      catchError(() => {
        this.clearSession();
        return of(null);
      }),
    );
  }

  logout(): Observable<void> {
    const token = this._token();
    if (!token) {
      this.clearSession();
      return of(void 0);
    }

    return this.http.post<void>(`${this.apiBaseUrl}/auth/logout`, {}).pipe(
      catchError(() => of(void 0)),
      tap(() => this.clearSession()),
    );
  }

  checkHealth(): Observable<HealthResponse> {
    return this.http.get<HealthResponse>(`${this.apiBaseUrl}/health`);
  }

  hasRole(role: string): boolean {
    return this._user()?.roles.includes(role) ?? false;
  }

  hasPermission(permission: string): boolean {
    return this._user()?.permissions.includes(permission) ?? false;
  }

  clearSession(): void {
    this._token.set(null);
    this._user.set(null);
    this._initialized.set(true);
    try {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    } catch {
      // Ignore storage access errors in restricted environments
    }
  }

  private storeToken(token: string, remember: boolean, email?: string): void {
    this._token.set(token);
    try {
      if (remember) {
        localStorage.setItem(TOKEN_STORAGE_KEY, token);
        sessionStorage.removeItem(TOKEN_STORAGE_KEY);
        if (email) {
          localStorage.setItem(REMEMBERED_EMAIL_KEY, email.trim().toLowerCase());
        }
      } else {
        sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
        localStorage.removeItem(TOKEN_STORAGE_KEY);
        localStorage.removeItem(REMEMBERED_EMAIL_KEY);
      }
    } catch {
      // Ignore storage access errors in restricted environments
    }
  }

  private readStoredToken(): string | null {
    try {
      return sessionStorage.getItem(TOKEN_STORAGE_KEY) || localStorage.getItem(TOKEN_STORAGE_KEY);
    } catch {
      return null;
    }
  }
}
