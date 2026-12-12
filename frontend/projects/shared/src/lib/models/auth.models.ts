export interface AuthUser {
  id: number;
  name: string;
  email: string;
  roles: string[];
  permissions: string[];
}

export interface LoginPayload {
  email: string;
  password: string;
  device_name?: string;
  remember?: boolean;
}

export interface LoginResponse {
  token: string;
  token_type: string;
  remember?: boolean;
  expires_at?: string;
  user: AuthUser;
}

export interface MeResponse {
  user: AuthUser;
}

export interface HealthResponse {
  status: string;
  service: string;
  database: string;
  timestamp: string;
}
