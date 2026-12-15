import { createClient as _create, type SupabaseClient } from '@supabase/supabase-js';

// Singleton — same client instance across all components, session in localStorage
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let _client: SupabaseClient<any> | null = null;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function createClient(): SupabaseClient<any> {
  if (!_client) {
    _client = _create(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      { auth: { persistSession: true, autoRefreshToken: true } },
    );
  }
  return _client;
}

export type Profile = {
  id: string;
  display_name: string | null;
  role: 'admin' | 'telecaller';
  is_active: boolean;
};

export type Lead = {
  id: string;
  name: string;
  phone: string;
  stage: string;
  source: string;
  campaign_name: string | null;
  adset_name: string | null;
  ad_name: string | null;
  assigned_to: string | null;
  contact_id: string | null;
  created_at: string;
  updated_at?: string;
  assigned_at?: string | null;
  first_response_at?: string | null;
  first_response_sla_due_at?: string | null;
  first_response_work_minutes?: number | null;
  first_response_sla_met?: boolean | null;
};

export type LeadActivity = {
  id: string;
  lead_id?: string;
  actor_id: string | null;
  activity_type?: string;
  kind?: string;
  summary?: string | null;
  note?: string | null;
  created_at: string;
  profiles?: { display_name: string | null };
};

export type FollowUp = {
  id: string;
  lead_id: string;
  due_at: string;
  status: string;
  note: string | null;
};

export type StoreVisit = {
  id: string;
  lead_id: string;
  visit_at: string;
  status: string;
  location: string | null;
  outcome: string | null;
  notes: string | null;
};

export const STAGES = [
  'incoming', 'screening', 'processing', 'pre_visit',
  'post_visit', 'deal_closed', 'general_enquiry', 'junk',
] as const;

export const STAGE_LABELS: Record<string, string> = {
  incoming: 'Incoming',
  screening: 'Screening',
  processing: 'Processing',
  pre_visit: 'Pre-Visit',
  post_visit: 'Post-Visit',
  deal_closed: 'Deal Closed',
  general_enquiry: 'General Enquiry',
  junk: 'Junk',
};

export const STAGE_COLORS: Record<string, string> = {
  incoming: 'bg-purple-100 text-purple-700',
  screening: 'bg-blue-100 text-blue-700',
  processing: 'bg-indigo-100 text-indigo-700',
  pre_visit: 'bg-amber-100 text-amber-700',
  post_visit: 'bg-orange-100 text-orange-700',
  deal_closed: 'bg-emerald-100 text-emerald-700',
  general_enquiry: 'bg-sky-100 text-sky-700',
  junk: 'bg-gray-100 text-gray-500',
};
