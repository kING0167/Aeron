import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { PasswordModule } from 'primeng/password';
import { AuthService } from 'shared';

@Component({
  selector: 'app-login',
  imports: [
    ReactiveFormsModule,
    CardModule,
    InputTextModule,
    PasswordModule,
    ButtonModule,
    MessageModule,
  ],
  template: `
    <div class="login-page">
      <div class="login-container">
        <div class="brand-header">
          <div class="brand-icon">
            <i class="pi pi-shop"></i>
          </div>
          <h1>Vape System Admin</h1>
          <p>Sign in to manage inventory, POS, orders, and reports</p>
        </div>

        <p-card styleClass="login-card">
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
                placeholder="owner@vapesystem.local"
                autocomplete="username"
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

            <p-button
              type="submit"
              label="Sign In"
              icon="pi pi-sign-in"
              [loading]="submitting()"
              [disabled]="form.invalid || submitting()"
              fluid
            />
          </form>
        </p-card>

        <p class="footer-note">Authorized store personnel only.</p>
      </div>
    </div>
  `,
  styles: `
    .login-page {
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 1.5rem;
      background: linear-gradient(135deg, #0f172a 0%, #1e293b 100%);
    }

    .login-container {
      width: 100%;
      max-width: 420px;
    }

    .brand-header {
      text-align: center;
      color: #f8fafc;
      margin-bottom: 1.5rem;

      .brand-icon {
        width: 56px;
        height: 56px;
        margin: 0 auto 0.75rem;
        border-radius: 14px;
        background: rgba(16, 185, 129, 0.16);
        border: 1px solid rgba(16, 185, 129, 0.35);
        display: flex;
        align-items: center;
        justify-content: center;
        color: #34d399;
        font-size: 1.5rem;
      }

      h1 {
        margin: 0 0 0.25rem;
        font-size: 1.5rem;
        font-weight: 700;
      }

      p {
        margin: 0;
        color: #94a3b8;
        font-size: 0.9rem;
      }
    }

    .login-form {
      display: flex;
      flex-direction: column;
      gap: 1.1rem;
    }

    .field {
      display: flex;
      flex-direction: column;
      gap: 0.4rem;

      label {
        font-size: 0.875rem;
        font-weight: 600;
        color: #334155;
      }
    }

    .footer-note {
      text-align: center;
      margin-top: 1rem;
      color: #64748b;
      font-size: 0.8rem;
    }
  `,
})
export class LoginComponent {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  readonly submitting = signal(false);
  readonly errorMessage = signal<string | null>(null);

  readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required]],
  });

  onSubmit(): void {
    if (this.form.invalid || this.submitting()) {
      return;
    }

    this.submitting.set(true);
    this.errorMessage.set(null);

    const { email, password } = this.form.getRawValue();
    this.authService.login({ email, password, device_name: 'admin-web' }).subscribe({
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
