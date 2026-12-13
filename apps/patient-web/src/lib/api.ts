import type {
  AppointmentDto,
  AppointmentListResponse,
  CreateAppointmentInput,
  CreateAppointmentResponse,
  DoctorDetail,
  DoctorSearchResponse,
  DoctorSlotsResponse,
  LabDownloadResponse,
  LabListResponse,
  ReviewDto,
  WaitlistResponse,
} from '@shifobook/shared';
import { API_URL } from './env';
import { clearStoredSession, getStoredSession, refreshSession, type SessionUser } from './session';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  auth?: boolean;
  body?: unknown;
  signal?: AbortSignal;
}

interface ApiErrorBody {
  error?: { code?: string; message?: string };
}

async function parseBody(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) {
    return null;
  }
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

async function rawRequest(path: string, options: RequestOptions): Promise<Response> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  const isFormData = options.body instanceof FormData;
  if (options.body !== undefined && !isFormData) {
    headers['Content-Type'] = 'application/json';
  }
  const session = getStoredSession();
  if (options.auth && session) {
    headers.Authorization = `Bearer ${session.accessToken}`;
  }
  return fetch(`${API_URL}${path}`, {
    method: options.method ?? 'GET',
    headers,
    signal: options.signal,
    body:
      options.body === undefined
        ? undefined
        : isFormData
          ? (options.body as FormData)
          : JSON.stringify(options.body),
    cache: 'no-store',
  });
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  let response: Response;
  try {
    response = await rawRequest(path, options);
    if (response.status === 401 && options.auth) {
      const refreshed = await refreshSession();
      if (refreshed) {
        response = await rawRequest(path, options);
      } else {
        clearStoredSession();
      }
    }
  } catch {
    throw new ApiError(0, 'NETWORK', 'Could not reach the ShifoBook API');
  }

  const payload = await parseBody(response);
  if (!response.ok) {
    const body = payload as ApiErrorBody | null;
    throw new ApiError(
      response.status,
      body?.error?.code ?? 'generic',
      body?.error?.message ?? response.statusText,
    );
  }
  return payload as T;
}

/** Server-component fetch that never breaks rendering when the API is unavailable. */
export async function fetchPublic<T>(path: string): Promise<T | null> {
  try {
    const response = await fetch(`${API_URL}${path}`, {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });
    if (!response.ok) {
      return null;
    }
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresInSeconds: number;
  user: SessionUser;
}

export interface TelegramLinkRequired {
  requiresPhone: true;
  telegramLinkToken: string;
  telegram: {
    id: string;
    firstName: string;
    lastName: string | null;
    username: string | null;
  };
}

export type AuthResult = AuthTokens | TelegramLinkRequired;

export interface OtpSendResult {
  sent: true;
  expiresInSeconds: number;
  devCode?: string;
}

export type QueryValue = string | number | boolean | undefined | null;

export function buildQuery(params: Record<string, QueryValue>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') {
      continue;
    }
    search.set(key, String(value));
  }
  const query = search.toString();
  return query ? `?${query}` : '';
}

export const api = {
  searchDoctors(params: Record<string, QueryValue>): Promise<DoctorSearchResponse> {
    return apiRequest<DoctorSearchResponse>(`/doctors/search${buildQuery(params)}`);
  },

  getDoctor(doctorId: string): Promise<DoctorDetail> {
    return apiRequest<DoctorDetail>(`/doctors/${doctorId}`);
  },

  getDoctorSlots(doctorId: string, date: string): Promise<DoctorSlotsResponse> {
    return apiRequest<DoctorSlotsResponse>(`/doctors/${doctorId}/slots${buildQuery({ date })}`);
  },

  getDoctorReviews(doctorId: string): Promise<ReviewDto[]> {
    return apiRequest<ReviewDto[]>(`/doctors/${doctorId}/reviews`);
  },

  sendOtp(phone: string, language: string): Promise<OtpSendResult> {
    return apiRequest<OtpSendResult>('/auth/otp/send', {
      method: 'POST',
      body: { phone, language },
    });
  },

  verifyOtp(input: {
    phone: string;
    code: string;
    fullName?: string;
    language: string;
    telegramLinkToken?: string;
  }): Promise<AuthResult> {
    return apiRequest<AuthResult>('/auth/otp/verify', { method: 'POST', body: input });
  },

  loginWithTelegram(initData: string, language: string): Promise<AuthResult> {
    return apiRequest<AuthResult>('/auth/telegram', {
      method: 'POST',
      body: { initData, language },
    });
  },

  me(): Promise<{ user: SessionUser }> {
    return apiRequest<{ user: SessionUser }>('/auth/me', { auth: true });
  },

  async logout(refreshToken: string): Promise<void> {
    try {
      await apiRequest<{ success: true }>('/auth/logout', {
        method: 'POST',
        body: { refreshToken },
      });
    } catch {
      // Local session is cleared regardless.
    }
  },

  createAppointment(input: CreateAppointmentInput): Promise<CreateAppointmentResponse> {
    return apiRequest<CreateAppointmentResponse>('/appointments', {
      method: 'POST',
      auth: true,
      body: input,
    });
  },

  listAppointments(): Promise<AppointmentListResponse> {
    return apiRequest<AppointmentListResponse>('/appointments/my', { auth: true });
  },

  cancelAppointment(
    appointmentId: string,
    reason?: string,
  ): Promise<{ appointment: AppointmentDto; refunded: boolean }> {
    return apiRequest<{ appointment: AppointmentDto; refunded: boolean }>(
      `/appointments/${appointmentId}/cancel`,
      { method: 'POST', auth: true, body: reason ? { reason } : {} },
    );
  },

  rescheduleAppointment(appointmentId: string, slotStartAt: string): Promise<AppointmentDto> {
    return apiRequest<{ appointment: AppointmentDto }>(
      `/appointments/${appointmentId}/reschedule`,
      { method: 'PATCH', auth: true, body: { slotStartAt } },
    ).then((response) => response.appointment);
  },

  joinWaitlist(doctorId: string, targetDate: string): Promise<WaitlistResponse> {
    return apiRequest<WaitlistResponse>('/waitlist', {
      method: 'POST',
      auth: true,
      body: { doctorId, targetDate },
    });
  },

  listLabs(): Promise<LabListResponse> {
    return apiRequest<LabListResponse>('/labs/my', { auth: true });
  },

  getLabDownload(labId: string): Promise<LabDownloadResponse> {
    return apiRequest<LabDownloadResponse>(`/labs/${labId}/download`, { auth: true });
  },
};
