import { supabase } from '@/lib/supabase';

import { callInsights, type Invoke, type InsightsRequest, type InsightsResponse } from './api';

/** Asks the insights Edge Function. The Gemini key lives there, never in the app. */
export function fetchInsights(request: InsightsRequest): Promise<InsightsResponse> {
  return callInsights(
    supabase.functions.invoke.bind(supabase.functions) as unknown as Invoke,
    request,
  );
}

export type Fetcher = typeof fetchInsights;
