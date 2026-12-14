import { InjectionToken, Provider } from '@angular/core';

interface AeronRuntimeWindow extends Window {
  __AERON_API_BASE_URL__?: string;
  __AERON_STOREFRONT_URL__?: string;
}

export const API_BASE_URL = new InjectionToken<string>('API_BASE_URL', {
  providedIn: 'root',
  factory: () => resolveRuntimeApiBaseUrl('/api/v1'),
});

export function resolveRuntimeApiBaseUrl(fallback = '/api/v1'): string {
  if (typeof window !== 'undefined') {
    const raw = (window as AeronRuntimeWindow).__AERON_API_BASE_URL__?.trim();
    if (raw) {
      return raw.replace(/\/+$/, '');
    }
  }
  return fallback;
}

export function resolveRuntimeStorefrontUrl(): string {
  if (typeof window !== 'undefined') {
    const raw = (window as AeronRuntimeWindow).__AERON_STOREFRONT_URL__?.trim();
    if (raw) {
      return raw.replace(/\/+$/, '');
    }
    return `http://${window.location.hostname}:4200`;
  }
  return 'http://localhost:4200';
}

export function provideApiBaseUrl(url: string): Provider {
  return {
    provide: API_BASE_URL,
    useValue: url,
  };
}
