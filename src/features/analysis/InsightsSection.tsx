import { useEffect, useRef } from 'react';

import type { AnalysisView } from '@/db/analysis';
import { buildInsightStats } from '@/insights/stats';
import { fetchInsights, type Fetcher } from '@/insights/client';
import { useInsights } from '@/insights/useInsights';
import { haptic } from '@/motion/haptics';
import { useUnits } from '@/units/useUnits';
import { enoughData } from '../../../supabase/functions/_shared/insights';

import { InsightsCard } from './InsightsCard';

/**
 * The Insights card on the Analysis screen. Highlights load by themselves; full
 * insights only when asked. A Light haptic plays when new insights arrive after a wait
 * (moments 19 and 20), not when saved ones show straight away.
 */
export function InsightsSection({
  view,
  scope,
  canRegenerate,
  fetcher = fetchInsights,
}: {
  view: AnalysisView;
  /** The account id. */
  scope: string;
  /** False for the demo account, which can only see its saved insights. */
  canRegenerate: boolean;
  fetcher?: Fetcher;
}) {
  const { unit } = useUnits();
  const stats = buildInsightStats(view);
  const notEnough = !enoughData(stats);
  const insights = useInsights({
    scope,
    range: view.range,
    unit,
    stats,
    enabled: !notEnough,
    fetcher,
  });

  const waited = useRef(false);
  const shown = (insights.full?.length ?? 0) + (insights.highlights?.length ?? 0);
  const busy = insights.loading || insights.fullLoading;
  useEffect(() => {
    if (busy) {
      waited.current = true;
    } else if (waited.current && shown > 0) {
      waited.current = false;
      haptic.light();
    }
  }, [busy, shown]);

  return (
    <InsightsCard
      state={insights}
      canRegenerate={canRegenerate}
      notEnough={notEnough}
      onLoadFull={insights.loadFull}
      onRegenerate={insights.regenerate}
      onRetry={insights.retry}
    />
  );
}
