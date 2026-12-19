import { provideHttpClient } from '@angular/common/http';
import {
  ApplicationConfig,
  provideBrowserGlobalErrorListeners,
  provideZoneChangeDetection,
} from '@angular/core';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { provideRouter, withInMemoryScrolling } from '@angular/router';
import { definePreset } from '@primeuix/themes';
import Aura from '@primeuix/themes/aura';
import { MessageService } from 'primeng/api';
import { providePrimeNG } from 'primeng/config';
import { provideApiBaseUrl, resolveRuntimeApiBaseUrl } from 'shared';
import { routes } from './app.routes';

const AeronDarkPreset = definePreset(Aura, {
  semantic: {
    primary: {
      50: '#fdfaf0',
      100: '#faf0cc',
      200: '#f3de94',
      300: '#e8c75c',
      400: '#d4af37',
      500: '#c9a227',
      600: '#a8831a',
      700: '#856515',
      800: '#634b12',
      900: '#42320d',
      950: '#241b06',
    },
    colorScheme: {
      dark: {
        surface: {
          0: '#ffffff',
          50: '#f4f4f6',
          100: '#e4e4e7',
          200: '#d4d4d8',
          300: '#a1a1aa',
          400: '#71717a',
          500: '#52525b',
          600: '#3f3f46',
          700: '#27272a',
          800: '#18181d',
          900: '#111114',
          950: '#08080a',
        },
      },
    },
  },
});

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(
      routes,
      withInMemoryScrolling({
        scrollPositionRestoration: 'top',
        anchorScrolling: 'enabled',
      }),
    ),
    provideAnimationsAsync(),
    provideHttpClient(),
    provideApiBaseUrl(resolveRuntimeApiBaseUrl('/api/v1')),
    MessageService,
    providePrimeNG({
      theme: {
        preset: AeronDarkPreset,
        options: {
          darkModeSelector: '.aeron-dark',
        },
      },
    }),
  ],
};
