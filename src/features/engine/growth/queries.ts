import "server-only";
import { query } from "@/lib/db";

export type Marketplace = { id: number; name: string; code: string; connected: number; store_url: string | null; connected_at: string | null; has_key: number };
export async function listMarketplaces(uid: number): Promise<Marketplace[]> {
  return query<Marketplace>(
    `SELECT m.id, m.name, m.code, COALESCE(um.is_connected, 0) AS connected, um.store_url, um.connected_at, IF(um.api_key IS NULL OR um.api_key = '', 0, 1) AS has_key
     FROM marketplace_integrations m LEFT JOIN user_marketplace um ON um.marketplace_id = m.id AND um.user_id = ?
     WHERE m.is_active = 1 ORDER BY connected DESC, m.id`,
    [uid],
  );
}

export const AD_PLATFORMS = ["instagram", "facebook", "google", "amazon", "flipkart", "meesho"] as const;
export type Campaign = { id: number; name: string; platform: (typeof AD_PLATFORMS)[number] | null; type: string | null; budget: number; status: "draft" | "active" | "paused" | "completed" | "cancelled"; targeting: string | null; start_date: string | null; end_date: string | null };
export async function listCampaigns(uid: number): Promise<Campaign[]> {
  return query<Campaign>("SELECT id, name, platform, type, budget, status, targeting, start_date, end_date FROM ad_campaigns WHERE user_id = ? ORDER BY FIELD(status, 'active', 'draft', 'paused', 'completed', 'cancelled'), created_at DESC", [uid]);
}

export type FundingOption = { id: number; bank_name: string; plan_name: string; min_amount: number | null; max_amount: number | null; interest_rate: number | null; tenure_months: number | null; description: string | null };
export async function listFundingOptions(): Promise<FundingOption[]> {
  return query<FundingOption>("SELECT id, bank_name, plan_name, min_amount, max_amount, interest_rate, tenure_months, description FROM funding_options WHERE is_active = 1 ORDER BY min_amount");
}

export type FundingApp = { id: number; funding_option_id: number; plan_name: string; bank_name: string; amount: number; tenure: number | null; status: "pending" | "approved" | "rejected" | "disbursed"; applied_at: string; notes: string | null };
export async function listFundingApps(uid: number): Promise<FundingApp[]> {
  return query<FundingApp>(
    `SELECT uf.id, uf.funding_option_id, f.plan_name, f.bank_name, uf.amount, uf.tenure, uf.status, uf.applied_at, uf.notes
     FROM user_funding uf JOIN funding_options f ON f.id = uf.funding_option_id WHERE uf.user_id = ? ORDER BY uf.applied_at DESC`,
    [uid],
  );
}
