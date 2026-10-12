import { View } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { useLiveQuery } from '@/data/DataProvider';
import { loadAnalysis } from '@/db/analysis';
import { AnalysisContent } from '@/features/analysis/AnalysisContent';
import { InsightsSection } from '@/features/analysis/InsightsSection';
import { useInitialLoad } from '@/sync/SyncProvider';
import { colors } from '@/theme/tokens';

/**
 * Analysis tab: range selector, summary, strength and volume charts, AI insights and
 * recent records. The data reloads after every committed write (including sync), so new
 * sessions appear without leaving the screen.
 */
export default function Analysis() {
  const { userId, isDemo } = useAuth();
  const loading = useInitialLoad();
  const base = useLiveQuery((db) => loadAnalysis(db), []);
  if (!base || !userId) return <View style={{ flex: 1, backgroundColor: colors.background }} />;
  return (
    <AnalysisContent
      base={base}
      loading={loading}
      renderInsights={(view) => (
        <InsightsSection view={view} scope={userId} canRegenerate={!isDemo} />
      )}
    />
  );
}
