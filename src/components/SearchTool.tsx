import React, { memo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { FileText } from 'lucide-react-native';
import type { SearchResult } from '../lib/actions';
import { colors, radii } from '../theme';
import { ToolRowBase } from './ToolRow';

/**
 * Port of `components/agent-elements/tools/search-tool.tsx` (SearchGroupRich):
 * row label "Searching..." → "Found N results", panel header
 * `Searched for "<query>"` on a 28px bar, then a 200px-max result list.
 */
export const SearchTool = memo(function SearchTool({
  query,
  results,
  isAnimating,
  defaultOpen,
}: {
  query: string;
  results: SearchResult[];
  isAnimating: boolean;
  defaultOpen?: boolean;
}) {
  const [expanded, setExpanded] = useState(!!defaultOpen);
  const totalResults = results.length;
  const hasExpandableContent = totalResults > 0;

  return (
    <ToolRowBase
      shimmerLabel="Searching..."
      completeLabel={`Found ${totalResults} results`}
      isAnimating={isAnimating}
      expandable={hasExpandableContent}
      expanded={expanded}
      onToggleExpand={() => setExpanded((prev) => !prev)}
    >
      <View style={styles.card}>
        <View style={styles.header}>
          <Text style={styles.headerLabel}>Searched for</Text>
          <Text style={styles.headerQuery} numberOfLines={1}>
            {`\u201C${query || 'searching...'}\u201D`}
          </Text>
        </View>
        <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
          <View style={styles.listInner}>
            {results.map((result, index) => (
              <View key={index} style={styles.row}>
                <FileText size={16} color={colors.mutedForeground} strokeWidth={1.8} />
                <Text style={styles.title} numberOfLines={1}>
                  {result.title}
                </Text>
                <Text style={styles.date} numberOfLines={1}>
                  {result.date || result.source}
                </Text>
              </View>
            ))}
          </View>
        </ScrollView>
      </View>
    </ToolRowBase>
  );
});

const styles = StyleSheet.create({
  card: {
    borderRadius: radii.tool,
    overflow: 'hidden',
    backgroundColor: colors.an.toolBackground,
    borderWidth: 1,
    borderColor: colors.an.borderColor,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 28,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.an.toolBorderColor,
  },
  headerLabel: { fontSize: 12, fontWeight: '500', color: colors.an.foreground },
  headerQuery: { fontSize: 12, color: colors.mutedForeground, flexShrink: 1 },
  list: { maxHeight: 200, backgroundColor: colors.bg },
  listInner: { padding: 4, gap: 4 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radii.sm,
  },
  title: { fontSize: 14, color: 'rgba(250,250,250,0.9)', flex: 1 },
  date: { fontSize: 12, color: colors.mutedForeground, flexShrink: 0 },
});
