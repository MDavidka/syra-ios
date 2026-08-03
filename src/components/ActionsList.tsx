import React, { memo, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ChevronDown } from 'lucide-react-native';
import {
  actionToNestedPart,
  formatWorkedFor,
  getFilePaths,
  getSearchTerm,
  getThinkingText,
  groupActions,
  displayFileName,
  normalizeSearchResults,
  phaseCopy,
  planSummaryFromActions,
  GROUP_LABELS,
  type ActionGroup,
} from '../lib/actions';
import type { StreamingAction } from '../lib/types';
import { colors } from '../theme';
import { Markdown } from './Markdown';
import { PlanTool } from './PlanTool';
import { ScreenshotCard } from './ScreenshotCard';
import { SearchTool } from './SearchTool';
import { SpiralLoader, LoaderSpacer } from './SpiralLoader';
import { SubagentTool } from './SubagentTool';
import { ToolGroup } from './ToolGroup';
import { animateCollapse } from './ToolRow';

/** Port of `glovix/components/ActionsList.tsx`. */
const ToolStack = memo(function ToolStack({
  group,
  chatStatus,
}: {
  group: ActionGroup;
  chatStatus: string;
}) {
  if (group.kind === 'screenshot') {
    return (
      <View style={styles.stackGap}>
        {group.actions.map((action) => (
          <ScreenshotCard key={action.id} action={action} />
        ))}
      </View>
    );
  }

  if (group.kind === 'plan') {
    const plan = planSummaryFromActions(group.actions);
    const pending = group.actions.some((a) => a.status === 'running' || a.status === 'pending');
    return (
      <PlanTool
        plan={{ id: plan.id, title: plan.title, summary: plan.summary || 'Plan ready.' }}
        isPending={pending && chatStatus === 'streaming'}
      />
    );
  }

  if (group.kind === 'subagent') {
    return (
      <View style={styles.subagentGap}>
        {group.actions.map((action) => (
          <SubagentTool
            key={action.id}
            part={actionToNestedPart(action)}
            nestedTools={(action.nestedActions || []).map(actionToNestedPart)}
            chatStatus={chatStatus}
          />
        ))}
      </View>
    );
  }

  if (group.kind === 'search') {
    const primary = group.actions[0];
    const results = group.actions.flatMap(normalizeSearchResults);
    const active = group.actions.some((a) => a.status === 'running' || a.status === 'pending');
    return (
      <SearchTool
        query={getSearchTerm(primary)}
        results={results}
        isAnimating={active && chatStatus === 'streaming'}
        defaultOpen={results.length > 0 && results.length <= 6}
      />
    );
  }

  if (group.kind === 'thinking') {
    const active = group.actions.some((a) => a.status === 'running' || a.status === 'pending');
    const text = group.actions.map(getThinkingText).filter(Boolean).join('\n\n');
    return (
      <View style={styles.thinking}>
        <View style={styles.thinkingHeader}>
          {active ? <SpiralLoader size={14} color={colors.an.toolColorMuted} /> : null}
          <Text style={styles.thinkingLabel}>{active ? 'Thinking' : 'Thought'}</Text>
        </View>
        {text ? (
          <View style={styles.thinkingBody}>
            <Markdown content={text} baseColor={colors.an.toolColorMuted} />
          </View>
        ) : null}
      </View>
    );
  }

  const active = group.actions.some(
    (action) => action.status === 'running' || action.status === 'pending',
  );
  const nestedTools = group.actions.map(actionToNestedPart);
  const [shimmer, complete] = GROUP_LABELS[group.kind] || ['Working', 'Done'];

  const startedAts = group.actions.map((a) => a.startedAt || Date.now());
  const completedAts = group.actions.map((a) => a.completedAt || a.startedAt || 0);

  return (
    <ToolGroup
      part={{
        id: group.actions[0]?.id,
        toolCallId: group.actions[0]?.toolCallId || group.actions[0]?.id,
        type: 'tool-Skill',
        state: active ? 'input-streaming' : 'output-available',
        startedAt: group.actions[0]?.startedAt,
        input: {
          description: group.actions
            .flatMap(getFilePaths)
            .slice(0, 3)
            .map(displayFileName)
            .join(', '),
        },
        output: active
          ? undefined
          : {
              success: true,
              totalDurationMs: Math.max(
                0,
                Math.max(...completedAts) - Math.min(...startedAts),
              ),
            },
      }}
      nestedTools={nestedTools}
      chatStatus={chatStatus}
      completeLabel={complete}
      shimmerLabel={shimmer}
      interruptedLabel="Interrupted"
      maxVisibleTools={group.kind === 'read' || group.kind === 'edit' ? 4 : 5}
      defaultOpen={active}
      showElapsed
    />
  );
});

export const ActionsList = memo(function ActionsList({
  actions,
  isLive = false,
}: {
  actions: StreamingAction[];
  isLive?: boolean;
}) {
  const [phaseOpen, setPhaseOpen] = useState(isLive);
  const groups = useMemo(() => groupActions(actions), [actions]);
  const phase = useMemo(() => phaseCopy(actions, isLive), [actions, isLive]);
  const workedFor = useMemo(() => formatWorkedFor(actions), [actions]);
  const running = actions.some(
    (action) => action.status === 'running' || action.status === 'pending',
  );
  const chatStatus = isLive && running ? 'streaming' : 'ready';

  useEffect(() => {
    setPhaseOpen(isLive);
  }, [isLive]);

  if (actions.length === 0) return null;

  if (!isLive) {
    return (
      <View style={styles.sectionCollapsed}>
        <Pressable
          onPress={() => {
            animateCollapse();
            setPhaseOpen((prev) => !prev);
          }}
          style={styles.phaseTrigger}
        >
          <Text style={styles.workedFor}>{workedFor}</Text>
          <View style={phaseOpen ? styles.chevronOpen : styles.chevronClosed}>
            <ChevronDown size={14} color={colors.white35} />
          </View>
        </Pressable>
        <View style={styles.hairline} />
        {phaseOpen ? (
          <View style={styles.groups}>
            {groups.map((group, index) => (
              <ToolStack
                key={`${group.kind}-${group.actions[0].id}-${index}`}
                group={group}
                chatStatus={chatStatus}
              />
            ))}
          </View>
        ) : null}
      </View>
    );
  }

  return (
    <View style={styles.sectionLive}>
      <View style={styles.phaseHeader}>
        {running ? <SpiralLoader size={14} /> : <LoaderSpacer size={14} />}
        <Text style={styles.phaseTitle}>{phase.title}</Text>
      </View>
      <View style={styles.groupsLive}>
        {groups.map((group, index) => (
          <ToolStack
            key={`${group.kind}-${group.actions[0].id}-${index}`}
            group={group}
            chatStatus={chatStatus}
          />
        ))}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  sectionLive: { marginVertical: 8 },
  sectionCollapsed: { marginVertical: 12 },
  phaseHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 4,
    paddingVertical: 4,
  },
  phaseTitle: { fontSize: 14, fontWeight: '500', color: colors.white75 },
  phaseTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 4,
    paddingVertical: 4,
    borderRadius: 6,
  },
  workedFor: { fontSize: 14, color: colors.white55 },
  chevronClosed: { transform: [{ rotate: '-90deg' }] },
  chevronOpen: { transform: [{ rotate: '0deg' }] },
  hairline: { marginTop: 6, height: 1, width: '100%', backgroundColor: colors.white10 },
  groups: { marginTop: 6, gap: 6, paddingLeft: 4 },
  groupsLive: { marginTop: 4, gap: 6, paddingLeft: 4 },
  stackGap: { gap: 6 },
  subagentGap: { gap: 8 },
  thinking: { paddingHorizontal: 4, paddingVertical: 4 },
  thinkingHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  thinkingLabel: { fontSize: 14, fontWeight: '500', color: colors.an.toolColor },
  thinkingBody: { marginTop: 6, maxHeight: 120, overflow: 'hidden' },
});
