import React, { memo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { ChevronsDown, ChevronsUp, FileText } from 'lucide-react-native';
import { colors, radii } from '../theme';
import { Markdown } from './Markdown';
import { SpiralLoader } from './SpiralLoader';
import { animateCollapse } from './ToolRow';

/**
 * Port of `components/agent-elements/tools/plan-tool.tsx`.
 * `ActionsList` hard-codes `approved: true`, so the Approve button is never
 * rendered — matching the web behaviour (no manual approval flow yet).
 */
export const PlanTool = memo(function PlanTool({
  plan,
  isPending,
}: {
  plan: { id?: string; title: string; summary?: string };
  isPending: boolean;
}) {
  const [isExpanded, setIsExpanded] = useState(false);

  const fileName = getPlanFileName(plan);
  const summary = plan.summary?.trim() ?? '';
  const hasSummary = summary.length > 0;

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          {isPending ? (
            <SpiralLoader size={12} color={colors.an.toolColorMuted} />
          ) : (
            <FileText size={14} color={colors.an.toolColorMuted} strokeWidth={1.8} />
          )}
          <Text style={styles.fileName} numberOfLines={1}>
            {fileName}
          </Text>
        </View>
        <Pressable
          onPress={() => {
            animateCollapse();
            setIsExpanded((prev) => !prev);
          }}
          hitSlop={8}
          style={styles.toggle}
          accessibilityLabel={isExpanded ? 'Collapse plan' : 'Expand plan'}
        >
          {isExpanded ? (
            <ChevronsUp size={14} color={colors.an.toolColorMuted} />
          ) : (
            <ChevronsDown size={14} color={colors.an.toolColorMuted} />
          )}
        </Pressable>
      </View>

      <View style={styles.body}>
        <Text style={styles.title}>{plan.title}</Text>

        {hasSummary ? (
          <View style={styles.summaryWrapper}>
            <View style={[styles.summary, !isExpanded && styles.summaryCollapsed]}>
              <Markdown content={summary} baseColor={colors.an.toolColorMuted} />
            </View>
            {!isExpanded ? (
              <View style={styles.fade} pointerEvents="box-none">
                <LinearGradient
                  colors={['transparent', colors.bg]}
                  locations={[0, 0.5]}
                  style={StyleSheet.absoluteFill}
                  pointerEvents="none"
                />
                <Pressable
                  onPress={() => {
                    animateCollapse();
                    setIsExpanded(true);
                  }}
                  style={styles.readButton}
                >
                  <Text style={styles.readButtonText}>Read detailed plan</Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        ) : (
          <Text style={styles.noSummary}>No plan summary provided.</Text>
        )}
      </View>

      {isExpanded || !hasSummary ? (
        <View style={styles.footer}>
          <Pressable
            onPress={() => {
              animateCollapse();
              setIsExpanded((prev) => !prev);
            }}
            style={styles.readButton}
          >
            <Text style={styles.readButtonText}>
              {isExpanded ? 'Hide detailed plan' : 'Read detailed plan'}
            </Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
});

function getPlanFileName(plan: { id?: string }) {
  const rawId = plan.id?.trim();
  if (!rawId) return 'plan-working.md';
  if (rawId.endsWith('.md')) return rawId;
  return `plan-${rawId}.md`;
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radii.tool,
    borderWidth: 1,
    borderColor: colors.an.borderColor,
    backgroundColor: colors.an.toolBackground,
    overflow: 'hidden',
  },
  header: {
    height: 28,
    paddingLeft: 12,
    paddingRight: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 },
  fileName: { fontSize: 12, color: colors.an.toolColorMuted, flexShrink: 1 },
  toggle: { width: 20, height: 20, alignItems: 'center', justifyContent: 'center' },
  body: {
    borderTopWidth: 1,
    borderTopColor: colors.an.borderColor,
    backgroundColor: colors.bg,
    paddingTop: 8,
    gap: 6,
  },
  title: { fontSize: 14, color: colors.an.toolColor, paddingHorizontal: 12 },
  summaryWrapper: { position: 'relative' },
  summary: { paddingHorizontal: 12 },
  summaryCollapsed: { maxHeight: 94, overflow: 'hidden' },
  fade: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 64,
    paddingBottom: 8,
    paddingLeft: 14,
    paddingRight: 8,
    justifyContent: 'flex-end',
  },
  readButton: { height: 20, paddingHorizontal: 6, borderRadius: radii.xs, justifyContent: 'center' },
  readButtonText: { fontSize: 12, color: colors.mutedForeground },
  noSummary: { fontSize: 12, color: colors.an.toolColorMuted, paddingHorizontal: 12 },
  footer: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 6,
    paddingBottom: 8,
    paddingLeft: 14,
    paddingRight: 8,
    borderTopWidth: 1,
    borderTopColor: colors.an.borderColor,
    backgroundColor: colors.an.toolBackground,
  },
});
