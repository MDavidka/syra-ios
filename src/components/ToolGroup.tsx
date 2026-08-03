import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import {
  formatElapsedTime,
  formatStreamCounts,
  summarizeNestedTools,
  toolRegistry,
  type ToolPart,
} from '../lib/actions';
import { colors, layout, motion } from '../theme';
import { GenericToolRow, ToolRowBase, animateCollapse } from './ToolRow';

/**
 * Port of `components/agent-elements/tools/tool-group.tsx`, including its
 * timings: nested rows reveal one per 450ms while pending, the panel opens
 * 60ms after the group becomes pending, auto-collapses when it finishes, and
 * the elapsed timer ticks every second.
 */
export const ToolGroup = memo(function ToolGroup({
  part,
  nestedTools = [],
  chatStatus,
  completeLabel,
  shimmerLabel,
  interruptedLabel,
  maxVisibleTools = 5,
  defaultOpen,
  showElapsed = true,
}: {
  part: ToolPart;
  nestedTools?: ToolPart[];
  chatStatus?: string;
  completeLabel: string;
  shimmerLabel?: string;
  interruptedLabel: string;
  maxVisibleTools?: number;
  defaultOpen?: boolean;
  showElapsed?: boolean;
}) {
  const isPending = part.state === 'input-streaming' || part.state === 'input-available';
  const isInterrupted = chatStatus !== 'streaming' && isPending;
  const description = String(part.input?.description || '');

  const [elapsedMs, setElapsedMs] = useState(0);
  const [expanded, setExpanded] = useState(defaultOpen ?? false);
  const [visibleCount, setVisibleCount] = useState(0);
  const wasPendingRef = useRef(isPending);
  const userToggledRef = useRef(false);

  const startedAt = part.startedAt;
  const hasNestedTools = nestedTools.length > 0;
  const streamKey = part.toolCallId ?? part.id ?? '';
  const outputDuration =
    (part.output?.totalDurationMs as number | undefined) ||
    (part.output?.duration as number | undefined) ||
    (part.output?.duration_ms as number | undefined);
  const maskThreshold = 4;
  const streamHeight = Math.max(1, maxVisibleTools) * layout.toolRowHeight;
  const visibleToolCount = isPending ? Math.max(visibleCount, 0) : nestedTools.length;

  useEffect(() => {
    if (isPending && startedAt) {
      setElapsedMs(Date.now() - startedAt);
      const interval = setInterval(() => setElapsedMs(Date.now() - startedAt), motion.tick);
      return () => clearInterval(interval);
    }
    return undefined;
  }, [isPending, startedAt]);

  useEffect(() => {
    const wasPending = wasPendingRef.current;
    let timer: ReturnType<typeof setTimeout> | null = null;
    if (isPending && !wasPending && !userToggledRef.current && defaultOpen !== false) {
      setExpanded(false);
      timer = setTimeout(() => {
        animateCollapse();
        setExpanded(true);
      }, motion.groupOpenDelay);
    }
    if (!isPending && wasPending) {
      animateCollapse();
      setExpanded(false);
      userToggledRef.current = false;
    }
    wasPendingRef.current = isPending;
    return () => {
      if (timer) clearTimeout(timer);
    };
  }, [defaultOpen, isPending]);

  useEffect(() => {
    if (!isPending || nestedTools.length === 0) {
      setVisibleCount(nestedTools.length);
      return undefined;
    }
    let index = 1;
    setVisibleCount(Math.min(index, nestedTools.length));
    const interval = setInterval(() => {
      index += 1;
      setVisibleCount(Math.min(index, nestedTools.length));
      if (index >= nestedTools.length) clearInterval(interval);
    }, motion.nestedReveal);
    return () => clearInterval(interval);
  }, [isPending, nestedTools.length, streamKey]);

  const visibleTools = useMemo(
    () => (isPending ? nestedTools.slice(0, Math.max(visibleCount, 0)) : nestedTools),
    [isPending, nestedTools, visibleCount],
  );

  const subtitle = useMemo(() => {
    if (isPending && hasNestedTools) return formatStreamCounts(visibleTools);
    if (!isPending && hasNestedTools) {
      const summary = summarizeNestedTools(nestedTools);
      if (summary) return summary;
    }
    if (!description) return '';
    return description.length > 60 ? `${description.slice(0, 57)}...` : description;
  }, [description, hasNestedTools, isPending, nestedTools, visibleTools]);

  const elapsedTimeDisplay = formatElapsedTime(
    !isPending && outputDuration ? outputDuration : elapsedMs,
  );

  if (isInterrupted && !part.output) {
    return <ToolRowBase completeLabel={interruptedLabel} isAnimating={false} />;
  }

  const showMask = isPending && expanded && visibleToolCount > maskThreshold;

  return (
    <ToolRowBase
      completeLabel={completeLabel}
      shimmerLabel={shimmerLabel}
      isAnimating={isPending}
      detail={subtitle}
      expandable={hasNestedTools}
      expanded={expanded}
      onToggleExpand={() => {
        userToggledRef.current = true;
        setExpanded((prev) => !prev);
      }}
      trailing={
        showElapsed && elapsedTimeDisplay ? (
          <Text style={styles.elapsed}>{elapsedTimeDisplay}</Text>
        ) : undefined
      }
    >
      <View style={styles.panel}>
        {showMask ? (
          <LinearGradient
            colors={[colors.an.background, 'transparent']}
            style={styles.mask}
            pointerEvents="none"
          />
        ) : null}
        <ScrollView
          style={showMask ? { height: streamHeight } : undefined}
          scrollEnabled={showMask}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={nestedTools.length > 1 ? styles.listGap : undefined}
        >
          {visibleTools.map((nestedPart, index) => {
            const derivedPart: ToolPart = isPending
              ? {
                  ...nestedPart,
                  state: index === visibleCount - 1 ? 'input-streaming' : 'output-available',
                }
              : nestedPart;
            const meta = toolRegistry[derivedPart.type];
            if (!meta) return null;
            const nestedIsPending =
              derivedPart.state === 'input-streaming' || derivedPart.state === 'input-available';
            return (
              <GenericToolRow
                key={`${derivedPart.id ?? index}`}
                icon={meta.icon}
                title={meta.title(derivedPart)}
                subtitle={meta.subtitle?.(derivedPart)}
                isPending={nestedIsPending && chatStatus === 'streaming'}
              />
            );
          })}
        </ScrollView>
      </View>
    </ToolRowBase>
  );
});

const styles = StyleSheet.create({
  panel: { position: 'relative' },
  mask: { position: 'absolute', left: 0, right: 0, top: 0, height: 40, zIndex: 10 },
  listGap: { gap: 8 },
  elapsed: {
    fontSize: 14,
    fontWeight: '400',
    color: colors.an.foregroundMuted60,
    fontVariant: ['tabular-nums'],
  },
});
