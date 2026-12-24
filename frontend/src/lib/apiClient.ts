const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000";

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  token?: string
): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    cache: "no-store",
  });

  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const errJson = await res.json();
      detail = errJson.detail || errJson.message || detail;
    } catch {
      // ignore non-JSON error
    }
    throw new ApiError(detail, res.status);
  }

  return (await res.json()) as T;
}

export interface PublicPlatformStats {
  active_shops: number;
  total_customers: number;
  total_coupons_redeemed: number;
  avg_repeat_lift_pct: number;
}

export interface StorePublic {
  id: string;
  slug: string;
  name: string;
  business_type: string;
  logo_url?: string | null;
  brand_color: string;
  city?: string | null;
  address?: string | null;
  google_review_url?: string | null;
  offer_headline: string;
  offer_subtext: string;
  min_discount: number;
  max_discount: number;
  coupon_validity_days: number;
  is_demo_mode: boolean;
  is_active: boolean;
}

export interface StoreSettings extends StorePublic {
  safe_cap: number;
  safe_weight: number;
  reminder_interval_days: number;
  birthday_advance_days: number;
  avg_bill_value_inr: number;
  monthly_message_cap: number;
  whatsapp_phone_id?: string | null;
  whatsapp_waba_id?: string | null;
  has_whatsapp_token: boolean;
  auto_retention_enabled: boolean;
  inactivity_trigger_days: number;
  max_auto_messages_per_month: number;
  min_days_between_any_promo: number;
  quiet_hours_start: number;
  quiet_hours_end: number;
  ai_brand_voice: string;
}

export interface CustomerCaptureResponse {
  customer_id: string;
  customer_name: string;
  masked_phone: string;
  coupon_id: string;
  coupon_code: string;
  discount_percent: number;
  is_jackpot: boolean;
  already_claimed: boolean;
  expires_at: string;
  whatsapp_status: string;
  whatsapp_preview: string;
  is_demo_mode: boolean;
  store_name: string;
  google_review_url?: string | null;
}

export interface CouponDetails {
  coupon_id: string;
  code: string;
  reward_type: "percent_discount" | "flat_gift_card" | "freebie_item";
  discount_percent?: number | null;
  flat_amount_inr?: number | null;
  min_bill_inr: number;
  freebie_label?: string | null;
  personal_note?: string | null;
  reward_badge: string;
  is_jackpot: boolean;
  trigger_type: string;
  issued_by: string;
  status: "valid" | "redeemed" | "expired";
  is_redeemed: boolean;
  redeemed_at?: string | null;
  expires_at: string;
  bill_amount_inr?: number | null;
  customer_name: string;
  masked_phone: string;
  visit_count: number;
}

export interface SimulationStats {
  trials: number;
  safe_zone_pct: number;
  jackpot_zone_pct: number;
  expected_avg_discount: number;
  sample_10_rolls: { discount_percent: number; is_jackpot: boolean }[];
}

export const apiClient = {
  baseUrl: API_BASE,

  // Public
  getPublicStats: () => request<PublicPlatformStats>("/api/v1/public/stats"),
  getPublicStore: (slug: string) =>
    request<StorePublic>(`/api/v1/stores/${encodeURIComponent(slug)}`),
  captureCustomer: (body: {
    store_slug: string;
    name: string;
    phone: string;
    birth_month?: number | null;
    birth_day?: number | null;
    opted_in: boolean;
  }) =>
    request<CustomerCaptureResponse>("/api/v1/customers/capture", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  // Cashier
  cashierAuth: (slug: string, pin: string) =>
    request<{
      access_token: string;
      store_id: string;
      store_name: string;
      slug: string;
    }>(`/api/v1/cashier/${encodeURIComponent(slug)}/auth`, {
      method: "POST",
      body: JSON.stringify({ pin }),
    }),
  cashierVerify: (slug: string, query: string, token: string) =>
    request<CouponDetails>(
      `/api/v1/cashier/${encodeURIComponent(slug)}/verify`,
      { method: "POST", body: JSON.stringify({ query }) },
      token
    ),
  cashierRedeem: (
    slug: string,
    body: { coupon_id: string; bill_amount_inr?: number | null },
    token: string
  ) =>
    request<any>(
      `/api/v1/cashier/${encodeURIComponent(slug)}/redeem`,
      { method: "POST", body: JSON.stringify(body) },
      token
    ),
  cashierToday: (slug: string, token: string) =>
    request<{ count: number; total_bill_inr: number; items: any[] }>(
      `/api/v1/cashier/${encodeURIComponent(slug)}/today`,
      {},
      token
    ),

  // Owner Dashboard
  getAnalytics: (token: string) =>
    request<any>("/api/v1/dashboard/analytics", {}, token),
  getSettings: (token: string) =>
    request<StoreSettings>("/api/v1/dashboard/settings", {}, token),
  updateSettings: (body: Record<string, any>, token: string) =>
    request<StoreSettings>(
      "/api/v1/dashboard/settings",
      { method: "PATCH", body: JSON.stringify(body) },
      token
    ),
  updateAutomationRules: (body: Record<string, any>, token: string) =>
    request<StoreSettings>(
      "/api/v1/dashboard/automation-rules",
      { method: "PATCH", body: JSON.stringify(body) },
      token
    ),
  simulateDiscount: (
    body: {
      min_discount: number;
      max_discount: number;
      safe_cap: number;
      safe_weight: number;
      trials?: number;
    },
    token: string
  ) =>
    request<SimulationStats>(
      "/api/v1/dashboard/simulate-discount",
      { method: "POST", body: JSON.stringify(body) },
      token
    ),
  getCustomers: (
    params: { search?: string; segment?: string; page?: number; page_size?: number },
    token: string
  ) => {
    const qs = new URLSearchParams();
    if (params.search) qs.set("search", params.search);
    if (params.segment) qs.set("segment", params.segment);
    if (params.page) qs.set("page", String(params.page));
    if (params.page_size) qs.set("page_size", String(params.page_size));
    return request<{ items: any[]; total: number; page: number; page_size: number }>(
      `/api/v1/dashboard/customers?${qs.toString()}`,
      {},
      token
    );
  },
  getLogs: (token: string, page = 1) =>
    request<{ items: any[]; total: number }>(
      `/api/v1/dashboard/logs?page=${page}`,
      {},
      token
    ),

  // AI Campaigns
  getCampaigns: (token: string) =>
    request<any[]>("/api/v1/campaigns", {}, token),
  generateCampaign: (body: Record<string, any>, token: string) =>
    request<any>(
      "/api/v1/campaigns/generate",
      { method: "POST", body: JSON.stringify(body) },
      token
    ),
  broadcastCampaign: (campaignId: string, segment: string, token: string) =>
    request<any>(
      `/api/v1/campaigns/${campaignId}/broadcast`,
      { method: "POST", body: JSON.stringify({ segment }) },
      token
    ),

  // Manual Messaging & Gift Card Studio
  aiAssistCopy: (body: Record<string, any>, token: string) =>
    request<{ options: { label: string; headline: string; body_note: string }[] }>(
      "/api/v1/messages/ai-assist",
      { method: "POST", body: JSON.stringify(body) },
      token
    ),
  previewManualDispatch: (body: Record<string, any>, token: string) =>
    request<any>(
      "/api/v1/messages/preview-dispatch",
      { method: "POST", body: JSON.stringify(body) },
      token
    ),
  sendManualDispatch: (body: Record<string, any>, token: string) =>
    request<any>(
      "/api/v1/messages/send-manual",
      { method: "POST", body: JSON.stringify(body) },
      token
    ),
  getManualHistory: (token: string) =>
    request<{ items: any[]; total: number }>(
      "/api/v1/messages/manual-history",
      {},
      token
    ),

  // Agency Super-Admin
  adminOverview: (token: string) =>
    request<any>("/api/v1/admin/overview", {}, token),
  adminListStores: (token: string) =>
    request<{ items: any[]; total: number }>("/api/v1/admin/stores", {}, token),
  adminCreateStore: (body: Record<string, any>, token: string) =>
    request<any>(
      "/api/v1/admin/stores",
      { method: "POST", body: JSON.stringify(body) },
      token
    ),
  adminUpdateStore: (storeId: string, body: Record<string, any>, token: string) =>
    request<any>(
      `/api/v1/admin/stores/${storeId}`,
      { method: "PATCH", body: JSON.stringify(body) },
      token
    ),
};


// --- Cashier PIN, Authorized Staff & WhatsApp Invite API Helpers ---
export interface CashierStaffItem {
  id: string;
  store_id: string;
  name: string;
  phone_e164: string;
  role: string;
  is_active: boolean;
  created_at: string;
}

export async function updateCashierPin(token: string, newPin: string) {
  return apiFetch("/api/v1/owner/cashier-pin", {
    method: "PUT",
    token,
    body: JSON.stringify({ new_pin: newPin }),
  });
}

export async function listCashierStaff(token: string) {
  return apiFetch<CashierStaffItem[]>("/api/v1/owner/cashiers", { token });
}

export async function addCashierStaff(token: string, payload: { name: string; phone: string; role: string }) {
  return apiFetch<CashierStaffItem>("/api/v1/owner/cashiers", {
    method: "POST",
    token,
    body: JSON.stringify(payload),
  });
}

export async function toggleCashierStaff(token: string, staffId: string, isActive: boolean) {
  return apiFetch<CashierStaffItem>(`/api/v1/owner/cashiers/${staffId}`, {
    method: "PATCH",
    token,
    body: JSON.stringify({ is_active: isActive }),
  });
}

export async function deleteCashierStaff(token: string, staffId: string) {
  return apiFetch(`/api/v1/owner/cashiers/${staffId}`, {
    method: "DELETE",
    token,
  });
}

export async function getCashierInvite(token: string, staffId: string, frontendUrl: string) {
  return apiFetch<{
    staff_name: string;
    phone_e164: string;
    cashier_url: string;
    message_text: string;
    whatsapp_url: string;
  }>(`/api/v1/owner/cashiers/${staffId}/invite?frontend_url=${encodeURIComponent(frontendUrl)}`, { token });
}
