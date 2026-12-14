import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  ApplicationConfig,
  provideBrowserGlobalErrorListeners,
  provideZoneChangeDetection,
} from '@angular/core';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { provideRouter } from '@angular/router';
import { definePreset } from '@primeuix/themes';
import Aura from '@primeuix/themes/aura';
import { ConfirmationService, MessageService } from 'primeng/api';
import { providePrimeNG } from 'primeng/config';
import { authInterceptor, provideApiBaseUrl, resolveRuntimeApiBaseUrl } from 'shared';
import { routes } from './app.routes';

const AdminCobaltPreset = definePreset(Aura, {
  semantic: {
    primary: {
      50: '#eff6ff',
      100: '#dbeafe',
      200: '#bfdbfe',
      300: '#93c5fd',
      400: '#60a5fa',
      500: '#1e40af',
      600: '#1d4ed8',
      700: '#1e3a8a',
      800: '#172554',
      900: '#0f172a',
      950: '#0b1120',
    },
  },
});

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(routes),
    provideAnimationsAsync(),
    provideHttpClient(withInterceptors([authInterceptor])),
    provideApiBaseUrl(resolveRuntimeApiBaseUrl('/api/v1')),
    MessageService,
    ConfirmationService,
    providePrimeNG({
      theme: {
        preset: AdminCobaltPreset,
        options: {
          darkModeSelector: '.dark-mode',
        },
      },
    }),
  ],
};
