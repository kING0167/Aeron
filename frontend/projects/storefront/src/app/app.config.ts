import { provideHttpClient } from '@angular/common/http';
import {
  ApplicationConfig,
  provideBrowserGlobalErrorListeners,
  provideZoneChangeDetection,
} from '@angular/core';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { provideRouter } from '@angular/router';
import { definePreset } from '@primeuix/themes';
import Aura from '@primeuix/themes/aura';
import { MessageService } from 'primeng/api';
import { providePrimeNG } from 'primeng/config';
import { provideApiBaseUrl } from 'shared';
import { routes } from './app.routes';

const StorefrontLuxuryPreset = definePreset(Aura, {
  semantic: {
    primary: {
      50: '#fefce8',
      100: '#fef9c3',
      200: '#fef08a',
      300: '#fde047',
      400: '#eab308',
      500: '#a16207',
      600: '#854d0e',
      700: '#713f12',
      800: '#422006',
      900: '#291504',
      950: '#1c1917',
    },
  },
});

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(routes),
    provideAnimationsAsync(),
    provideHttpClient(),
    provideApiBaseUrl(`http://${window.location.hostname}:8000/api/v1`),
    MessageService,
    providePrimeNG({
      theme: {
        preset: StorefrontLuxuryPreset,
        options: {
          darkModeSelector: '.dark-mode',
        },
      },
    }),
  ],
};
