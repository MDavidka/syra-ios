import React, { memo, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { formatElapsedTime, toolRegistry, type ToolPart } from '../lib/actions';
import { colors, motion } from '../theme';
import { GenericToolRow, ToolRowBase } from './ToolRow';

/** Port of `components/agent-elements/tools/subagent-tool.tsx`. */
const MAX_VISIBLE_TOOLS = 5;

export const SubagentTool = memo(function SubagentTool({
  part,
  nestedTools = [],
  chatStatus,
}: {
  part: ToolPart;
  nestedTools?: ToolPart[];
  chatStatus?: string;
}) {
  const isPending = part.state === 'input-streaming' || part.state === 'input-available';
  const isInterrupted = chatStatus !== 'streaming' && isPending;
  const description = String(part.input?.description || '');
  const [elapsedMs, setElapsedMs] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const startedAt = part.startedAt;
  const hasNestedTools = nestedTools.length > 0;
  const outputDuration =
    (part.output?.totalDurationMs as number | undefined) ||
    (part.output?.duration as number | undefined) ||
    (part.output?.duration_ms as number | undefined);

  useEffect(() => {
    if (isPending && startedAt) {
      setElapsedMs(Date.now() - startedAt);
      const interval = setInterval(() => setElapsedMs(Date.now() - startedAt), motion.tick);
      return () => clearInterval(interval);
    }
    return undefined;
  }, [isPending, startedAt]);

  const subtitle = (() => {
    if (isPending && hasNestedTools) {
      const lastTool = nestedTools[nestedTools.length - 1];
      const meta = lastTool ? toolRegistry[lastTool.type] : null;
      if (meta) {
        const title = meta.title(lastTool);
        const sub = meta.subtitle?.(lastTool);
        return sub ? `${title} ${sub}` : title;
      }
    }
    if (!description) return '';
    return description.length > 60 ? `${description.slice(0, 57)}...` : description;
  })();

  const elapsedTimeDisplay = formatElapsedTime(
    !isPending && outputDuration ? outputDuration : elapsedMs,
  );

  if (isInterrupted && !part.output) {
    return <ToolRowBase completeLabel="Subagent interrupted" isAnimating={false} />;
  }

  const showMask = isPending && nestedTools.length > MAX_VISIBLE_TOOLS;

  return (
    <ToolRowBase
      completeLabel="Completed Subagent"
      shimmerLabel="Running Subagent"
      isAnimating={isPending}
      detail={subtitle}
      expandable={hasNestedTools}
      expanded={expanded}
      onToggleExpand={() => setExpanded((prev) => !prev)}
      trailing={
        elapsedTimeDisplay ? <Text style={styles.elapsed}>{elapsedTimeDisplay}</Text> : undefined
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
          style={showMask ? styles.scroll : undefined}
          scrollEnabled={showMask}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={nestedTools.length > 1 ? styles.listGap : undefined}
        >
          {nestedTools.map((nestedPart, index) => {
            const meta = toolRegistry[nestedPart.type];
            if (!meta) {
              return (
                <ToolRowBase
                  key={index}
                  completeLabel={nestedPart.type?.replace('tool-', '') ?? 'Tool'}
                  isAnimating={false}
                />
              );
            }
            const nestedIsPending =
              nestedPart.state === 'input-streaming' || nestedPart.state === 'input-available';
            return (
              <GenericToolRow
                key={index}
                icon={meta.icon}
                title={meta.title(nestedPart)}
                subtitle={meta.subtitle?.(nestedPart)}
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
  mask: { position: 'absolute', left: 0, right: 0, top: 0, height: 32, zIndex: 10 },
  scroll: { maxHeight: 120 },
  listGap: { gap: 8 },
  elapsed: {
    fontSize: 14,
    fontWeight: '400',
    color: colors.an.foregroundMuted60,
    fontVariant: ['tabular-nums'],
  },
});
