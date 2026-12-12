import { InjectionToken, Provider } from '@angular/core';

export const API_BASE_URL = new InjectionToken<string>('API_BASE_URL', {
  providedIn: 'root',
  factory: () => 'http://127.0.0.1:8000/api/v1',
});

export function provideApiBaseUrl(url: string): Provider {
  return {
    provide: API_BASE_URL,
    useValue: url,
  };
}
