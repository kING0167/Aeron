# Vape E-Commerce, POS & Inventory Management System

Complete retail platform combining a **Customer Storefront**, **Owner Admin Dashboard & In-Store POS**, **Traceable Inventory Ledger**, **Semaphore SMS Queue**, **Live Delivery Tracking**, and a **Private Local AI Business Assistant (Ollama + Qwen)**.

## Tech Stack
- **Backend:** Laravel 12 (Modular Monolith), PostgreSQL 17, Laravel Sanctum, Spatie Laravel Permission, Scramble OpenAPI, Pest
- **Frontend:** Angular 20 workspace (`admin`, `storefront`, `shared`), PrimeNG 20 (Aura theme), Leaflet + OpenStreetMap
- **AI Assistant:** Ollama (local tool-calling with approval-gated actions)
- **SMS:** Semaphore (queued via Laravel database queue during dev; ready to switch to Redis with `QUEUE_CONNECTION=redis`)

## Quick Start (Local Development)

### 1. Backend API (`http://127.0.0.1:8000`)
```powershell
cd C:\Users\kings\Projects\vape-system\backend
php artisan serve
```
Run the queue worker in another terminal to dispatch queued SMS notifications:
```powershell
cd C:\Users\kings\Projects\vape-system\backend
php artisan queue:work
```
- **API Docs (Scramble OpenAPI):** `http://127.0.0.1:8000/docs/api`
- **Default Owner Login:** `owner@vapesystem.local` / `ChangeMe123!` (change in `.env` or password reset)

### 2. Admin & POS Dashboard (`http://localhost:4201`)
```powershell
cd C:\Users\kings\Projects\vape-system\frontend
npm run start:admin
```

### 3. Customer Storefront (`http://localhost:4200`)
```powershell
cd C:\Users\kings\Projects\vape-system\frontend
npm run start:storefront
```

### 4. Local AI Assistant (Ollama on RTX 4050)
Pull a Qwen tool-calling model (or select an installed model like `llama3.1:8b` in Admin → Settings):
```powershell
ollama pull qwen3:4b
```

### 5. Semaphore SMS (Optional)
Add your Semaphore credentials to `backend/.env` when ready to send real SMS (without a key, SMS messages are safely simulated and logged in `sms_logs`):
```env
SEMAPHORE_API_KEY=your_api_key
SEMAPHORE_SENDER_NAME=YOUR_SENDER
```

## Running Tests & Production Builds
```powershell
# Backend Pest test suite (uses PostgreSQL vape_system_test)
cd C:\Users\kings\Projects\vape-system\backend
.\vendor\bin\pest

# Frontend production builds (admin + storefront)
cd C:\Users\kings\Projects\vape-system\frontend
npm run build:all
```
