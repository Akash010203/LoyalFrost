const configuredApiBase = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/$/, "");
const API_BASE =
  configuredApiBase ||
  (typeof window !== "undefined" && window.location.hostname === "localhost"
    ? "http://localhost:8000"
    : "");

function getAdminSelectedStoreId(): string | null {
  if (typeof window === "undefined") return null;
  if (!window.location.pathname.startsWith("/dashboard")) return null;
  return new URLSearchParams(window.location.search).get("storeId");
}

export async function apiFetch<T = any>(
  path: string,
  options: RequestInit & { token?: string | null } = {}
): Promise<T> {
  const { token, headers, ...rest } = options;
  const finalHeaders: Record<string, string> = {
    ...(rest.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
    ...(headers as Record<string, string>),
  };
  if (token) {
    finalHeaders["Authorization"] = `Bearer ${token}`;
  }
  const selectedStoreId = path.startsWith("/api/v1/owner") || path.startsWith("/api/v1/messages") || path.startsWith("/api/v1/campaigns")
    ? getAdminSelectedStoreId()
    : null;
  if (selectedStoreId && !finalHeaders["X-Store-Id"]) {
    finalHeaders["X-Store-Id"] = selectedStoreId;
  }
  const res = await fetch(`${API_BASE}${path}`, {
    ...rest,
    headers: finalHeaders,
    cache: "no-store",
  });
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      detail = body.detail || body.message || detail;
    } catch {}
    throw new Error(detail);
  }
  if (res.status === 204) return {} as T;
  return res.json();
}

// =========================================================================
// PUBLIC CUSTOMER QR CAPTURE (/api/v1/stores, /api/v1/customers)
// =========================================================================
export interface PublicStoreInfo {
  id: string;
  slug: string;
  name: string;
  business_type: string;
  custom_business_type?: string | null;
  city?: string | null;
  google_review_url?: string | null;
  offer_headline: string;
  offer_subtext: string;
  min_discount: number;
  max_discount: number;
  coupon_expiry_minutes: number;
  capture_mode: "qr_scan" | "cashier_manual";
  gift_reward_mode: "better_luck_next_visit" | "weighted_custom" | "standard_current";
  next_visit_reward_percent: number;
  discount_mode: "weighted_default" | "custom_outcomes";
  unique_qr_token?: string | null;
  is_trial_demo?: boolean;
  trial_expires_at?: string | null;
  is_active: boolean;
}

export function getPublicStore(slug: string, qrToken?: string | null) {
  const qs = qrToken ? `?qr=${encodeURIComponent(qrToken)}` : "";
  return apiFetch<PublicStoreInfo>(`/api/v1/stores/${encodeURIComponent(slug)}${qs}`);
}

export function captureCustomerQr(payload: {
  store_slug: string;
  qr_token?: string | null;
  name: string;
  phone: string;
  birth_month?: number | null;
  birth_day?: number | null;
  opted_in: boolean;
}) {
  return apiFetch<{
    customer_id: string;
    customer_name: string;
    masked_phone: string;
    coupon_id: string;
    coupon_code: string;
    discount_percent: number;
    is_jackpot: boolean;
    is_better_luck: boolean;
    label?: string | null;
    next_visit_coupon_code?: string | null;
    next_visit_discount_percent?: number | null;
    next_visit_valid_from?: string | null;
    visit_count: number;
    expiry_minutes: number;
    expires_at: string;
    already_claimed: boolean;
    whatsapp_status: string;
    whatsapp_preview: string;
    is_demo_mode: boolean;
    store_name: string;
    google_review_url?: string | null;
  }>("/api/v1/customers/capture", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

// =========================================================================
// 1-DAY OWNER FREE TRIAL DEMO (/api/v1/demo)
// =========================================================================
export function startOneDayTrial(payload: {
  shop_name: string;
  owner_email: string;
  owner_phone: string;
  business_type: string;
}) {
  return apiFetch<{
    store_id: string;
    slug: string;
    shop_name: string;
    unique_qr_token: string;
    default_cashier_pin: string;
    trial_expires_at: string;
    duration_hours: number;
    message: string;
  }>("/api/v1/demo/start-1day-trial", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

// =========================================================================
// CASHIER PIN QUICK-REDEEM & MANUAL CAPTURE (/api/v1/cashier)
// =========================================================================
export function cashierLoginByOwnerEmail(ownerEmail: string, pin: string) {
  return apiFetch<{
    access_token: string;
    store_id: string;
    store_name: string;
    slug: string;
    capture_mode: "qr_scan" | "cashier_manual";
  }>("/api/v1/cashier/login", {
    method: "POST",
    body: JSON.stringify({ owner_email: ownerEmail, pin }),
  });
}

export function cashierAuth(slug: string, pin: string) {
  return apiFetch<{
    access_token: string;
    store_id: string;
    store_name: string;
    slug: string;
    capture_mode: "qr_scan" | "cashier_manual";
  }>(`/api/v1/cashier/${encodeURIComponent(slug)}/auth`, {
    method: "POST",
    body: JSON.stringify({ pin }),
  });
}

export interface CashierCouponDetails {
  coupon_id: string;
  code: string;
  reward_type: "percent_discount" | "flat_gift_card" | "freebie_item";
  discount_percent?: number | null;
  flat_amount_inr?: number | null;
  min_bill_inr: number;
  freebie_label?: string | null;
  personal_note?: string | null;
  reward_badge: string;
  status: "valid" | "redeemed" | "expired" | "upcoming";
  is_redeemed: boolean;
  redeemed_at?: string | null;
  valid_from?: string | null;
  expires_at: string;
  bill_amount_inr?: number | null;
  discount_amount_inr?: number | null;
  final_payable_inr?: number | null;
  customer_name: string;
  masked_phone: string;
  visit_count: number;
}

export function verifyCashierCoupon(slug: string, cashierToken: string, query: string) {
  return apiFetch<CashierCouponDetails>(`/api/v1/cashier/${encodeURIComponent(slug)}/verify`, {
    method: "POST",
    token: cashierToken,
    body: JSON.stringify({ query }),
  });
}

export function redeemCashierCoupon(
  slug: string,
  cashierToken: string,
  couponId: string,
  billAmountInr?: number | null
) {
  return apiFetch<{
    success: boolean;
    code: string;
    reward_badge: string;
    bill_amount_inr?: number | null;
    discount_amount_inr?: number | null;
    final_payable_inr?: number | null;
    redeemed_at: string;
    new_visit_count: number;
  }>(`/api/v1/cashier/${encodeURIComponent(slug)}/redeem`, {
    method: "POST",
    token: cashierToken,
    body: JSON.stringify({ coupon_id: couponId, bill_amount_inr: billAmountInr ?? null }),
  });
}

export function getCashierToday(slug: string, cashierToken: string) {
  return apiFetch<{
    count: number;
    total_bill_inr: number;
    total_discount_inr: number;
    items: Array<{
      coupon_id: string;
      code: string;
      reward_badge: string;
      customer_name: string;
      masked_phone: string;
      bill_amount_inr?: number | null;
      discount_amount_inr?: number | null;
      final_payable_inr?: number | null;
      redeemed_at: string;
    }>;
  }>(`/api/v1/cashier/${encodeURIComponent(slug)}/today`, {
    token: cashierToken,
  });
}

export function getCashierManualCustomers(slug: string, cashierToken: string) {
  return apiFetch<{
    items: Array<{
      id: string;
      name: string;
      masked_phone: string;
      birth_month?: number | null;
      birth_day?: number | null;
      visit_count: number;
      last_visit_at: string;
    }>;
    total: number;
  }>(`/api/v1/cashier/${encodeURIComponent(slug)}/manual-customers`, {
    token: cashierToken,
  });
}

export function cashierManualCapture(
  slug: string,
  cashierToken: string,
  payload: { name: string; phone: string; birth_month: number; birth_day: number }
) {
  return apiFetch<{
    customer_id: string;
    customer_name: string;
    phone: string;
    masked_phone: string;
    birth_month?: number | null;
    birth_day?: number | null;
    visit_count: number;
    reward_issued: boolean;
    message: string;
    created_at: string;
  }>(`/api/v1/cashier/${encodeURIComponent(slug)}/manual-capture`, {
    method: "POST",
    token: cashierToken,
    body: JSON.stringify(payload),
  });
}

// =========================================================================
// STORE OWNER PORTAL (/api/v1/owner) — Clerk Auth or 4-Digit Demo PIN
// =========================================================================
export function ownerDemoAuth(pin: string) {
  return apiFetch<{
    access_token: string;
    token_type: string;
    store_name: string;
    demo_pin: string;
  }>("/api/v1/owner/demo-auth", {
    method: "POST",
    body: JSON.stringify({ pin }),
  });
}

export interface CustomRewardSlot {
  label: string;
  discount_percent: number;
  weight: number;
  is_jackpot: boolean;
  is_better_luck: boolean;
}

export interface OwnerAnalyticsResponse {
  store: {
    id: string;
    slug: string;
    name: string;
    business_type: string;
    custom_business_type?: string | null;
    unique_qr_token?: string | null;
    capture_mode: "qr_scan" | "cashier_manual";
    gift_reward_mode: "better_luck_next_visit" | "weighted_custom" | "standard_current";
    next_visit_reward_percent: number;
    discount_mode: "weighted_default" | "custom_outcomes";
    custom_reward_slots: CustomRewardSlot[];
    min_discount: number;
    max_discount: number;
    safe_cap: number;
    safe_weight: number;
    better_luck_weight?: number;
    daily_jackpot_limit: number;
    coupon_expiry_minutes: number;
    auto_retention_enabled: boolean;
    auto_birthday_enabled: boolean;
    auto_inactivity_enabled: boolean;
    auto_expiry_nudge_enabled: boolean;
    auto_include_discount: boolean;
    auto_link_custom_odds: boolean;
    auto_birthday_image_url?: string | null;
    auto_reminder_image_url?: string | null;
    birthday_advance_days: number;
    inactivity_trigger_days: number;
    max_auto_messages_per_month: number;
    min_days_between_any_promo: number;
    quiet_hours_start: number;
    quiet_hours_end: number;
    ai_brand_voice: string;
    is_demo_mode: boolean;
    is_trial_demo: boolean;
    trial_expires_at?: string | null;
    subscription_end_date?: string | null;
  };
  kpis: {
    total_customers: number;
    opted_in_customers: number;
    repeat_customers: number;
    coupons_issued: number;
    coupons_redeemed: number;
    redemption_rate_pct: number;
    repeat_revenue_inr: number;
    monthly_messages_sent: number;
    monthly_message_cap: number;
    meta_spend_inr: number;
  };
  discount_distribution: {
    safe_count: number;
    jackpot_count: number;
    safe_pct: number;
    jackpot_pct: number;
  };
  upcoming_birthdays: any[];
  capture_series_30d: Array<{ date: string; captures: number }>;
}

export function getOwnerOverview(token: string) {
  return apiFetch<OwnerAnalyticsResponse>("/api/v1/owner/overview", { token });
}

export function getOwnerCustomers(token: string) {
  return apiFetch<{ items: any[]; total: number }>("/api/v1/owner/customers?page_size=100", { token });
}

export async function downloadOwnerCustomersExcel(token: string, slug: string) {
  const selectedStoreId = getAdminSelectedStoreId();
  const res = await fetch(`${API_BASE}/api/v1/owner/customers/export.xlsx`, {
    headers: {
      Authorization: `Bearer ${token}`,
      ...(selectedStoreId ? { "X-Store-Id": selectedStoreId } : {}),
    },
  });
  if (!res.ok) throw new Error("Failed to download Excel file.");
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${slug}-customer-visits.xlsx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function checkSubscriptionAlert(token: string) {
  return apiFetch<{
    show_popup: boolean;
    days_remaining: number | null;
    subscription_end_date: string | null;
    message: string | null;
  }>("/api/v1/owner/subscription-alert", { token });
}

export function enhanceOwnerMessageWithAi(
  token: string,
  payload: { raw_message: string; offer_highlight?: string; image_url?: string }
) {
  return apiFetch<{
    original: string;
    enhanced_message: string;
    has_image: boolean;
    image_url?: string | null;
    variation_id: string;
  }>("/api/v1/owner/ai/enhance-message", {
    method: "POST",
    token,
    body: JSON.stringify(payload),
  });
}

export function uploadOwnerPromoImage(token: string, file: File) {
  const formData = new FormData();
  formData.append("file", file);
  return apiFetch<{ image_url: string; filename: string; content_type: string }>(
    "/api/v1/owner/media/upload",
    {
      method: "POST",
      token,
      body: formData,
    }
  );
}

export function updateOwnerSettings(token: string, payload: Record<string, any>) {
  return apiFetch("/api/v1/owner/settings", {
    method: "PATCH",
    token,
    body: JSON.stringify(payload),
  });
}

export function updateOwnerAutomationRules(token: string, payload: Record<string, any>) {
  return apiFetch("/api/v1/owner/automation-rules", {
    method: "PATCH",
    token,
    body: JSON.stringify(payload),
  });
}

export function previewAutoRetention(token: string, payload: Record<string, any>) {
  return apiFetch<{
    linked_discount_mode: string;
    auto_link_custom_odds: boolean;
    discount_range: string;
    birthday_preview: {
      text: string;
      image_url?: string | null;
      discount_percent?: number | null;
      is_jackpot: boolean;
      coupon_code?: string | null;
    };
    reminder_preview: {
      text: string;
      image_url?: string | null;
      discount_percent?: number | null;
      is_jackpot: boolean;
      coupon_code?: string | null;
    };
  }>("/api/v1/owner/auto-retention/preview", {
    method: "POST",
    token,
    body: JSON.stringify(payload),
  });
}

export function simulateOwnerDiscount(
  token: string,
  payload: {
    min_discount: number;
    max_discount: number;
    safe_cap: number;
    safe_weight: number;
    better_luck_weight?: number;
    discount_mode: "weighted_default" | "custom_outcomes";
    custom_reward_slots?: CustomRewardSlot[];
    visit_count?: number;
    daily_jackpot_limit?: number;
    trials?: number;
  }
) {
  return apiFetch<{
    trials: number;
    average_discount_percent: number;
    safe_zone_percent: number;
    jackpot_percent: number;
    better_luck_percent: number;
    samples: Array<{ discount_percent: number; is_jackpot: boolean; is_better_luck: boolean; label: string }>;
  }>("/api/v1/owner/simulate-discount", {
    method: "POST",
    token,
    body: JSON.stringify(payload),
  });
}

export function updateOwnerCashierPin(token: string, newPin: string) {
  return apiFetch("/api/v1/owner/cashier-pin", {
    method: "PUT",
    token,
    body: JSON.stringify({ new_pin: newPin }),
  });
}

export interface CashierStaffItem {
  id: string;
  store_id: string;
  name: string;
  phone_e164: string;
  email?: string | null;
  role: string;
  is_active: boolean;
  created_at: string;
}

export function listCashierStaff(token: string) {
  return apiFetch<CashierStaffItem[]>("/api/v1/owner/cashiers", { token });
}

export function addCashierStaff(
  token: string,
  payload: { name: string; phone: string; email?: string | null; role: string }
) {
  return apiFetch<CashierStaffItem>("/api/v1/owner/cashiers", {
    method: "POST",
    token,
    body: JSON.stringify(payload),
  });
}

export function toggleCashierStaff(token: string, staffId: string, isActive: boolean) {
  return apiFetch<CashierStaffItem>(`/api/v1/owner/cashiers/${staffId}`, {
    method: "PATCH",
    token,
    body: JSON.stringify({ is_active: isActive }),
  });
}

export function deleteCashierStaff(token: string, staffId: string) {
  return apiFetch(`/api/v1/owner/cashiers/${staffId}`, {
    method: "DELETE",
    token,
  });
}

export function getCashierInvite(token: string, staffId: string, frontendUrl: string) {
  return apiFetch<{
    staff_name: string;
    phone_e164: string;
    cashier_url: string;
    message_text: string;
    whatsapp_url: string;
  }>(`/api/v1/owner/cashiers/${staffId}/invite?frontend_url=${encodeURIComponent(frontendUrl)}`, { token });
}

// =========================================================================
// MANUAL WHATSAPP STUDIO & AI CAMPAIGNS (/api/v1/messages, /api/v1/campaigns)
// =========================================================================
export function previewManualDispatch(token: string, payload: Record<string, any>) {
  return apiFetch<{
    total_matched_customers: number;
    eligible_to_send_count: number;
    skipped_opted_out_count: number;
    skipped_antispam_count: number;
    antispam_explanation: string;
    estimated_meta_cost_inr: number;
    master_template_name: string;
    sample_whatsapp_bubble_text: string;
    sample_coupon_code?: string | null;
    image_url?: string | null;
  }>("/api/v1/messages/preview-dispatch", {
    method: "POST",
    token,
    body: JSON.stringify(payload),
  });
}

export function sendManualDispatch(token: string, payload: Record<string, any>) {
  return apiFetch<{
    dispatch_id: string;
    queued_count: number;
    skipped_antispam_count: number;
    estimated_cost_inr: number;
    master_template_name: string;
  }>("/api/v1/messages/send-manual", {
    method: "POST",
    token,
    body: JSON.stringify(payload),
  });
}

export function getManualHistory(token: string) {
  return apiFetch<{
    items: Array<{
      id: string;
      message_type: string;
      target_mode: string;
      target_segment?: string | null;
      message_headline: string;
      custom_body_note: string;
      image_url?: string | null;
      eligible_count: number;
      skipped_antispam_count: number;
      sent_count: number;
      redeemed_count: number;
      estimated_cost_inr: number;
      created_at: string;
    }>;
    total: number;
  }>("/api/v1/messages/manual-history", { token });
}

// =========================================================================
// SUPER ADMIN COCKPIT (/api/v1/admin) — Clerk Super-Admin Allowlist
// =========================================================================
export function getAdminOverview(token: string) {
  return apiFetch<{
    total_stores: number;
    active_stores: number;
    demo_stores: number;
    total_customers: number;
    monthly_messages_sent: number;
    estimated_agency_mrr_inr: number;
  }>("/api/v1/admin/overview", { token });
}

export function listAdminStores(token: string) {
  return apiFetch<{ items: any[]; total: number }>("/api/v1/admin/stores", { token });
}

export function createAdminStore(token: string, payload: Record<string, any>) {
  return apiFetch<any>("/api/v1/admin/stores", {
    method: "POST",
    token,
    body: JSON.stringify(payload),
  });
}

export function updateAdminStore(token: string, storeId: string, payload: Record<string, any>) {
  return apiFetch<any>(`/api/v1/admin/stores/${storeId}`, {
    method: "PATCH",
    token,
    body: JSON.stringify(payload),
  });
}

export function sendAdminOwnerInvite(token: string, storeId: string) {
  return apiFetch<{
    status: string;
    detail: string;
    owner_login_url: string;
    cashier_login_url: string;
  }>(`/api/v1/admin/stores/${storeId}/send-invite`, {
    method: "POST",
    token,
  });
}

export function deleteAdminStore(token: string, storeId: string) {
  return apiFetch<{ success: boolean; deleted_store_id: string }>(`/api/v1/admin/stores/${storeId}`, {
    method: "DELETE",
    token,
  });
}
