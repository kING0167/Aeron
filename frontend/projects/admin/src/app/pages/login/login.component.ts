import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { PasswordModule } from 'primeng/password';
import { AuthService } from 'shared';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, InputTextModule, PasswordModule, CheckboxModule, ButtonModule, MessageModule],
  template: `
    <div class="login-shell">
      <aside class="brand-panel">
        <div class="brand-top">
          <div class="logo-mark" aria-hidden="true">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
              <path d="M12 2.5L21 20.5H16.8L12 10.6L7.2 20.5H3L12 2.5Z" fill="currentColor" />
              <path d="M9.4 16.5H14.6L15.7 19H8.3L9.4 16.5Z" fill="#D4AF37" />
            </svg>
          </div>
          <div>
            <div class="logo-title">Aeron</div>
            <div class="logo-sub">Admin · POS · Inventory · AI</div>
          </div>
        </div>

        <div class="brand-copy">
          <h1>Unified Store Operations Console</h1>
          <p>
            Real-time stock ledger synced across your physical counter POS, online storefront,
            delivery tracking, and local AI business assistant.
          </p>
        </div>

        <div class="feature-pills">
          <div class="f-pill"><i class="pi pi-warehouse" aria-hidden="true"></i> Locked Stock Ledger</div>
          <div class="f-pill"><i class="pi pi-calculator" aria-hidden="true"></i> Split-Payment POS</div>
          <div class="f-pill"><i class="pi pi-sparkles" aria-hidden="true"></i> Local Ollama AI</div>
        </div>
      </aside>

      <main class="form-panel">
        <div class="form-card">
          <div class="form-head">
            <h2>Owner Sign In</h2>
            <p>Enter your credentials to access the console</p>
          </div>

          <form [formGroup]="form" (ngSubmit)="onSubmit()" class="login-form">
            @if (errorMessage()) {
              <p-message severity="error" [text]="errorMessage()!" />
            }

            <div class="field">
              <label for="email">Email Address</label>
              <input
                pInputText
                id="email"
                type="email"
                formControlName="email"
                placeholder="name@example.com"
                autocomplete="username"
                autocapitalize="none"
                enterkeyhint="next"
                fluid
              />
            </div>

            <div class="field">
              <label for="password">Password</label>
              <p-password
                inputId="password"
                formControlName="password"
                [feedback]="false"
                [toggleMask]="true"
                placeholder="Enter your password"
                autocomplete="current-password"
                fluid
              />
            </div>

            <div class="remember-row">
              <p-checkbox inputId="rememberDevice" formControlName="remember" [binary]="true" />
              <label for="rememberDevice">
                <span>Remember this device</span>
                <small>Keep me signed in on this browser for 30 days</small>
              </label>
            </div>

            <p-button
              type="submit"
              label="Sign In to Console"
              icon="pi pi-arrow-right"
              iconPos="right"
              [loading]="submitting()"
              [disabled]="form.invalid || submitting()"
              fluid
            />
          </form>

          <p class="footer-note">Authorized store personnel only · Protected by Sanctum RBAC</p>
        </div>
      </main>
    </div>
  `,
  styles: `
    .login-shell { min-height: 100dvh; display: grid; grid-template-columns: 1.05fr 1fr; }
    @media (max-width: 860px) {
      .login-shell { grid-template-columns: 1fr; }
      .brand-panel { display: none; }
    }

    .brand-panel {
      background: radial-gradient(circle at 15% 15%, #1e3a8a 0%, #0b1120 68%);
      color: #f8fafc; padding: 3rem; display: flex; flex-direction: column; justify-content: space-between;
    }

    .brand-top { display: flex; align-items: center; gap: 0.85rem; }
    .logo-mark {
      width: 44px; height: 44px; border-radius: 11px;
      background: linear-gradient(135deg, #2563eb 0%, #1e40af 100%);
      border: 1px solid rgba(147, 197, 253, 0.35); color: #ffffff;
      font-family: var(--font-mono); font-weight: 700; font-size: 1.05rem;
      display: inline-flex; align-items: center; justify-content: center;
    }
    .logo-title { font-weight: 700; font-size: 1.1rem; }
    .logo-sub { font-size: 0.78rem; color: #94a3b8; }

    .brand-copy {
      max-width: 460px;
      h1 { margin: 0 0 0.85rem; font-size: 2.3rem; line-height: 1.14; letter-spacing: -0.02em; }
      p { margin: 0; color: #cbd5e1; font-size: 0.95rem; line-height: 1.65; }
    }

    .feature-pills { display: flex; flex-wrap: wrap; gap: 0.6rem; }
    .f-pill {
      display: inline-flex; align-items: center; gap: 0.45rem; padding: 0.45rem 0.85rem;
      border-radius: 999px; background: rgba(255, 255, 255, 0.07);
      border: 1px solid rgba(148, 163, 184, 0.22); font-size: 0.8rem; color: #e2e8f0;
      i { color: #60a5fa; }
    }

    .form-panel {
      background: var(--surface-ground); display: flex; align-items: center; justify-content: center;
      padding: 2rem 1.25rem;
    }

    .form-card {
      width: 100%; max-width: 420px; background: #ffffff;
      border: 1px solid var(--surface-border); border-radius: var(--radius-lg); padding: 2rem;
    }

    .form-head {
      margin-bottom: 1.5rem;
      h2 { margin: 0 0 0.25rem; font-size: 1.5rem; color: var(--text-primary); }
      p { margin: 0; font-size: 0.88rem; color: var(--text-secondary); }
    }

    .login-form { display: flex; flex-direction: column; gap: 1.1rem; }
    .field { display: flex; flex-direction: column; gap: 0.4rem; label { font-size: 0.84rem; font-weight: 600; color: #334155; } }
    .remember-row {
      display: flex; align-items: flex-start; gap: 0.65rem; padding: 0.25rem 0;
      label {
        display: flex; flex-direction: column; gap: 0.1rem; cursor: pointer; user-select: none;
        span { font-size: 0.86rem; font-weight: 600; color: #1e293b; line-height: 1.25; }
        small { font-size: 0.75rem; color: #64748b; line-height: 1.3; }
      }
    }
    .footer-note { text-align: center; margin: 1.35rem 0 0; font-size: 0.78rem; color: #64748b; }
  `,
})
export class LoginComponent {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  readonly submitting = signal(false);
  readonly errorMessage = signal<string | null>(null);

  private readonly rememberedEmail = this.authService.getRememberedEmail();

  readonly form = this.fb.nonNullable.group({
    email: [this.rememberedEmail, [Validators.required, Validators.email]],
    password: ['', [Validators.required]],
    remember: [Boolean(this.rememberedEmail)],
  });

  onSubmit(): void {
    if (this.form.invalid || this.submitting()) return;

    this.submitting.set(true);
    this.errorMessage.set(null);

    const { email, password, remember } = this.form.getRawValue();
    this.authService.login({ email, password, remember }).subscribe({
      next: () => {
        this.submitting.set(false);
        void this.router.navigate(['/']);
      },
      error: (err: HttpErrorResponse) => {
        this.submitting.set(false);
        const validationEmailError = err.error?.errors?.email?.[0];
        this.errorMessage.set(
          validationEmailError ||
            err.error?.message ||
            'Unable to sign in. Check that the backend API is running.',
        );
      },
    });
  }
}
