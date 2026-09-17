const TOKEN_STORAGE_KEY = 'nss_admin_token';

let inMemoryToken: string | null = null;

export function getAuthToken(): string | null {
  if (inMemoryToken) return inMemoryToken;
  try {
    const saved = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (saved) {
      inMemoryToken = saved;
      return saved;
    }
  } catch {
    // localStorage may be unavailable in some restricted contexts
  }
  return null;
}

export function setAuthToken(token: string | null): void {
  inMemoryToken = token;
  try {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // ignore
  }
}

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  // Dual auth: Attach Bearer token header in addition to HttpOnly cookie
  // This guarantees reliable authentication in iframe previews and environments blocking third-party cookies
  const token = getAuthToken();
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(url, {
    ...options,
    headers,
    credentials: 'include' // Also sends HttpOnly cookies
  });

  const isJson = res.headers.get('content-type')?.includes('application/json');
  const data = isJson ? await res.json() : null;

  if (!res.ok) {
    if (res.status === 401 && url.startsWith('/api/admin') && !url.includes('/login')) {
      // If server rejected our token, clear stale client token
      setAuthToken(null);
    }
    const errorMsg = data?.error?.message || data?.message || `Request failed with status ${res.status}`;
    const err: any = new Error(errorMsg);
    err.status = res.status;
    err.code = data?.error?.code;
    err.errors = data?.error?.errors;
    throw err;
  }

  return data?.data !== undefined ? data.data : data;
}

export const api = {
  // Public
  getActiveEvent: () => request<any>('/api/events/active'),
  verifyVolunteer: (roll_no: string, email: string) =>
    request<any>('/api/volunteers/verify', {
      method: 'POST',
      body: JSON.stringify({ roll_no, email })
    }),
  register: (eventId: string, volunteerId: string, customData: Record<string, any>, coreData?: Record<string, any>) =>
    request<any>('/api/register', {
      method: 'POST',
      body: JSON.stringify({ eventId, volunteerId, customData, coreData })
    }),
  getRegistrationStatus: (eventId: string, volunteerId: string) =>
    request<any>(`/api/registration/status?eventId=${encodeURIComponent(eventId)}&volunteerId=${encodeURIComponent(volunteerId)}`),

  // Admin Auth
  adminLogin: async (username: string, password: string) => {
    const data = await request<any>('/api/admin/login', {
      method: 'POST',
      body: JSON.stringify({ username, password })
    });
    if (data?.token) {
      setAuthToken(data.token);
    }
    return data;
  },
  adminLogout: async () => {
    try {
      await request<any>('/api/admin/logout', { method: 'POST' });
    } finally {
      setAuthToken(null);
    }
  },
  adminMe: () => request<any>('/api/admin/me'),

  // Admin Dashboard
  getDashboard: () => request<any>('/api/admin/dashboard'),

  // Admin Volunteers
  getVolunteers: (params: Record<string, any>) => {
    const q = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') q.append(k, String(v));
    });
    return request<any>(`/api/admin/volunteers?${q.toString()}`);
  },
  createVolunteer: (data: any) =>
    request<any>('/api/admin/volunteers', {
      method: 'POST',
      body: JSON.stringify(data)
    }),
  updateVolunteer: (id: string, data: any) =>
    request<any>(`/api/admin/volunteers/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data)
    }),
  archiveVolunteer: (id: string) =>
    request<any>(`/api/admin/volunteers/${id}/archive`, {
      method: 'POST'
    }),

  // CSV
  previewCSV: (csvContent: string) =>
    request<any>('/api/admin/volunteers/csv-preview', {
      method: 'POST',
      body: JSON.stringify({ csvContent })
    }),
  commitCSV: (records: any[]) =>
    request<any>('/api/admin/volunteers/csv-commit', {
      method: 'POST',
      body: JSON.stringify({ records })
    }),

  // Admin Events
  getEvents: () => request<any>('/api/admin/events'),
  getEvent: (id: string) => request<any>(`/api/admin/events/${id}`),
  createEvent: (data: any) =>
    request<any>('/api/admin/events', {
      method: 'POST',
      body: JSON.stringify(data)
    }),
  updateEvent: (id: string, data: any) =>
    request<any>(`/api/admin/events/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data)
    }),
  deleteEvent: (id: string) =>
    request<any>(`/api/admin/events/${id}`, {
      method: 'DELETE'
    }),

  // Admin Registrations
  getRegistrations: (params: Record<string, any>) => {
    const q = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') q.append(k, String(v));
    });
    return request<any>(`/api/admin/registrations?${q.toString()}`);
  },
  updateSelection: (id: string, selected: boolean) =>
    request<any>(`/api/admin/registrations/${id}/selection`, {
      method: 'PATCH',
      body: JSON.stringify({ selected })
    }),
  bulkSelection: (ids: string[], selected: boolean) =>
    request<any>('/api/admin/registrations/bulk-selection', {
      method: 'POST',
      body: JSON.stringify({ ids, selected })
    }),

  // Export
  exportData: async (eventId: string, format: 'xlsx' | 'csv', filters?: any) => {
    const token = getAuthToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json'
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const res = await fetch('/api/admin/export', {
      method: 'POST',
      headers,
      credentials: 'include',
      body: JSON.stringify({ eventId, format, filters })
    });

    if (!res.ok) {
      const errJson = await res.json().catch(() => ({}));
      throw new Error(errJson?.error?.message || 'Export failed');
    }

    const blob = await res.blob();
    const disposition = res.headers.get('Content-Disposition');
    let filename = `NSS_Export_${Date.now()}.${format}`;
    if (disposition && disposition.includes('filename=')) {
      const match = disposition.match(/filename="?([^"]+)"?/);
      if (match && match[1]) filename = match[1];
    }

    // Trigger download in browser
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    window.URL.revokeObjectURL(url);
    document.body.removeChild(a);
  }
};
