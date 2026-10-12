import { StyleSheet, View } from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import type { AnalysisView } from '@/db/analysis';
import { colors, fonts } from '@/theme/tokens';
import { useUnits } from '@/units/useUnits';
import { volumeUnit, volumeUnitWord } from '@/units/units';

import { formatPercent, formatTonnes, PRIOR_LABEL } from './chartData';

/** Volume, sessions and new PRs for the selected range (export "Summary"). */
export function SummaryTiles({ view }: { view: AnalysisView }) {
  const { totals, range } = view;
  const { unit } = useUnits();
  const delta = totals.volumeDeltaPct;
  const rounded = delta === null ? null : Math.round(delta);
  const per = (Math.round(totals.sessionsPerWeek * 10) / 10).toFixed(1);

  return (
    <View style={styles.row} accessibilityRole="summary">
      <Tile
        label="Volume"
        value={formatTonnes(totals.volumeKg, unit)}
        unit={` ${volumeUnit(unit)}`}
        spoken={`Volume ${formatTonnes(totals.volumeKg, unit)} ${volumeUnitWord(unit)}${rounded === null ? '' : `, ${rounded >= 0 ? 'up' : 'down'} ${Math.abs(rounded)} percent versus the ${PRIOR_LABEL[range]}`}`}
      >
        {rounded === null ? (
          <Text variant="caption">No earlier data</Text>
        ) : (
          <>
            <View style={styles.delta}>
              {rounded !== 0 ? (
                <Icon
                  name={rounded > 0 ? 'arrowUp' : 'arrowDown'}
                  size={12}
                  color={rounded > 0 ? colors.accent : colors.textPrimary}
                />
              ) : null}
              <Text tabular style={{ fontSize: 12 }}>
                {formatPercent(rounded)}
              </Text>
            </View>
            <Text variant="caption">vs {PRIOR_LABEL[range]}</Text>
          </>
        )}
      </Tile>
      <Tile
        label="Sessions"
        value={String(totals.sessions)}
        border
        spoken={`${totals.sessions} sessions, ${per} per week`}
      >
        <Text variant="caption" tabular>
          {per} / week
        </Text>
      </Tile>
      <Tile
        label="New PRs"
        value={String(totals.records)}
        border
        spoken={`${totals.records} new personal records across ${totals.recordLifts} lifts`}
      >
        <Text variant="caption">
          {totals.records === 0
            ? 'None yet'
            : `across ${totals.recordLifts} ${totals.recordLifts === 1 ? 'lift' : 'lifts'}`}
        </Text>
      </Tile>
    </View>
  );
}

function Tile({
  label,
  value,
  unit,
  border,
  spoken,
  children,
}: {
  label: string;
  value: string;
  unit?: string;
  border?: boolean;
  spoken: string;
  children: React.ReactNode;
}) {
  return (
    <View style={[styles.tile, border && styles.border]} accessible accessibilityLabel={spoken}>
      <Text variant="caption">{label}</Text>
      <Text tabular style={styles.value} adjustsFontSizeToFit numberOfLines={1}>
        {value}
        {unit ? <Text style={styles.unit}>{unit}</Text> : null}
      </Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.border,
  },
  tile: { flex: 1, minWidth: 0, paddingVertical: 16, paddingRight: 8, gap: 4 },
  border: { paddingLeft: 14, borderLeftWidth: 1, borderLeftColor: colors.border },
  value: { fontFamily: fonts.display600, fontSize: 22 },
  unit: { fontFamily: fonts.display500, fontSize: 13, color: colors.textMuted },
  delta: { flexDirection: 'row', alignItems: 'center', gap: 3 },
});
