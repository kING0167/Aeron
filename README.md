# Vape E-Commerce, POS & Inventory Management System

Modular monolith built with **Laravel 12** (PostgreSQL, Sanctum, Spatie Permissions, Scramble, Pest) and an **Angular 20 + PrimeNG** workspace (`admin`, `storefront`, `shared`).

## Repository Structure

- `backend/` — Laravel 12 API & modular domain logic (`app/Modules/*`)
- `frontend/` — Angular 20 workspace
  - `projects/admin` — Owner Dashboard & POS
  - `projects/storefront` — Customer E-commerce Storefront
  - `projects/shared` — Shared models, auth, and API client

## Local Development

### Backend
```bash
cd backend
php artisan serve
```

### Frontend
```bash
cd frontend
ng serve admin --port 4201
ng serve storefront --port 4200
```
