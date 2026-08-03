import React, { memo, type ReactNode } from 'react';
import { LayoutAnimation, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  ChevronRight,
  Eye,
  FileCode2,
  FilePlus,
  FolderSearch,
  Globe,
  Search,
  Sparkles,
  Terminal,
} from 'lucide-react-native';
import { colors, motion, radii } from '../theme';
import { ShimmerText } from './ShimmerText';
import type { ToolIconName } from '../lib/actions';

/** `transition-all duration-150 ease-out` on the collapsible panel. */
export function animateCollapse() {
  LayoutAnimation.configureNext({
    duration: motion.collapse,
    update: { type: LayoutAnimation.Types.easeOut },
    create: { type: LayoutAnimation.Types.easeOut, property: LayoutAnimation.Properties.opacity },
    delete: { type: LayoutAnimation.Types.easeOut, property: LayoutAnimation.Properties.opacity },
  });
}

const ICONS: Record<ToolIconName, typeof Eye> = {
  sparkles: Sparkles,
  search: Search,
  folderSearch: FolderSearch,
  eye: Eye,
  fileCode: FileCode2,
  filePlus: FilePlus,
  terminal: Terminal,
  globe: Globe,
};

export function ToolIcon({ name, color = colors.mutedForeground }: { name: ToolIconName; color?: string }) {
  const Icon = ICONS[name] ?? Sparkles;
  return <Icon size={12} color={color} strokeWidth={2} />;
}

export type ToolRowBaseProps = {
  icon?: ReactNode;
  shimmerLabel?: string;
  completeLabel: string;
  isAnimating: boolean;
  detail?: string;
  trailing?: ReactNode;
  expandable?: boolean;
  expanded?: boolean;
  onToggleExpand?: () => void;
  children?: ReactNode;
};

/**
 * Port of `components/agent-elements/tools/tool-row-base.tsx`.
 * State is conveyed purely by the shimmering vs static label — there is no
 * per-row spinner or checkmark upstream, and there isn't one here either.
 */
export const ToolRowBase = memo(function ToolRowBase({
  icon,
  shimmerLabel,
  completeLabel,
  isAnimating,
  detail,
  trailing,
  expandable = false,
  expanded = false,
  onToggleExpand,
  children,
}: ToolRowBaseProps) {
  const canToggle = expandable && !!onToggleExpand;

  const row = (
    <View style={styles.row}>
      <View style={styles.inner}>
        {icon ? <View style={styles.iconBox}>{icon}</View> : null}
        {isAnimating && shimmerLabel ? (
          <ShimmerText style={styles.label} duration={motion.toolShimmer}>
            {shimmerLabel}
          </ShimmerText>
        ) : (
          <Text style={[styles.label, styles.labelColor]} numberOfLines={1}>
            {completeLabel}
          </Text>
        )}
        {detail ? (
          <Text style={styles.detail} numberOfLines={1} ellipsizeMode="tail">
            {detail}
          </Text>
        ) : null}
        {trailing}
      </View>
      {expandable ? (
        <View style={[styles.chevron, expanded && styles.chevronOpen]}>
          <ChevronRight size={12} color={colors.mutedForeground} strokeWidth={2} />
        </View>
      ) : null}
    </View>
  );

  if (!expandable) return <View style={styles.wrapper}>{row}</View>;

  return (
    <View style={styles.wrapperGap}>
      <Pressable
        onPress={() => {
          if (!canToggle) return;
          animateCollapse();
          onToggleExpand?.();
        }}
        disabled={!canToggle}
      >
        {row}
      </Pressable>
      {expanded ? <View>{children}</View> : null}
    </View>
  );
});

/** `GenericTool` — a nested row inside an expanded group. */
export const GenericToolRow = memo(function GenericToolRow({
  icon,
  title,
  subtitle,
  isPending,
}: {
  icon?: ToolIconName;
  title: string;
  subtitle?: string;
  isPending: boolean;
}) {
  return (
    <ToolRowBase
      icon={icon ? <ToolIcon name={icon} /> : undefined}
      shimmerLabel={title}
      completeLabel={title}
      isAnimating={isPending}
      detail={subtitle}
    />
  );
});

const styles = StyleSheet.create({
  wrapper: { flexDirection: 'column', gap: 4 },
  wrapperGap: { flexDirection: 'column', gap: 8, width: '100%' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    maxWidth: '100%',
    gap: 4,
    borderRadius: radii.tool,
  },
  inner: { flexDirection: 'row', alignItems: 'center', gap: 8, minWidth: 0, flexShrink: 1 },
  iconBox: { width: 12, height: 12, alignItems: 'center', justifyContent: 'center' },
  /* font-[450] — RN only exposes hundred-step weights, 500 is the nearest. */
  label: { fontSize: 14, fontWeight: '500' },
  labelColor: { color: colors.mutedForeground },
  detail: { fontSize: 14, fontWeight: '400', color: colors.an.foregroundMuted60, flexShrink: 1 },
  chevron: { transform: [{ rotate: '0deg' }] },
  chevronOpen: { transform: [{ rotate: '90deg' }] },
  minHeight: { minHeight: 28 },
});

export const toolRowStyles = styles;
