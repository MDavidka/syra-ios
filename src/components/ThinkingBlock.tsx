import React, { memo, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Brain, ChevronRight } from 'lucide-react-native';
import { colors, motion, radii } from '../theme';
import { countThoughtBlocks } from '../lib/markdown';
import { ShimmerText } from './ShimmerText';
import { SpiralLoader } from './SpiralLoader';
import { animateCollapse } from './ToolRow';

/**
 * Port of the local `ThinkingBlock` in `glovix/components/Chat.tsx:3514-3578`.
 *
 * Live  → Marker: 14px spiral + shimmering "Thinking..."
 * Saved → collapsible card: Brain glyph, "Thought N times", elapsed seconds,
 *         3-line clamped body, chevron that rotates 90° when open.
 */
export const ThinkingBlock = memo(function ThinkingBlock({
  thinking,
  duration,
  isLive,
  startTime,
}: {
  thinking: string;
  duration?: number;
  isLive: boolean;
  startTime: number | null;
}) {
  const [expanded, setExpanded] = useState(false);
  const [liveSeconds, setLiveSeconds] = useState(0);

  useEffect(() => {
    if (!isLive || !startTime) return undefined;
    setLiveSeconds(Math.max(0, Math.round((Date.now() - startTime) / 1000)));
    const interval = setInterval(() => {
      setLiveSeconds(Math.max(0, Math.round((Date.now() - startTime) / 1000)));
    }, motion.tick);
    return () => clearInterval(interval);
  }, [isLive, startTime]);

  const text = (thinking || '').trim();

  if (isLive && !text) {
    return (
      <View style={styles.marker}>
        <SpiralLoader size={14} />
        <ShimmerText style={styles.markerText} variant="marker">
          Thinking...
        </ShimmerText>
      </View>
    );
  }

  if (!text) return null;

  const blocks = countThoughtBlocks(text);
  const title = isLive
    ? 'Thinking'
    : blocks <= 1
      ? 'Thought 1 time'
      : `Thought ${blocks} times`;
  const displayTime = isLive ? liveSeconds : duration ?? 0;

  return (
    <View style={styles.wrapper}>
      <Pressable
        onPress={() => {
          animateCollapse();
          setExpanded((prev) => !prev);
        }}
        style={styles.trigger}
      >
        <View style={styles.iconBox}>
          <Brain size={16} color={colors.white65} strokeWidth={1.8} />
        </View>
        <View style={styles.content}>
          <View style={styles.titleRow}>
            <Text style={styles.title}>{title}</Text>
            {displayTime ? <Text style={styles.time}>{`${displayTime}s`}</Text> : null}
          </View>
          <Text style={styles.body} numberOfLines={expanded ? undefined : 3}>
            {text}
          </Text>
        </View>
        <View style={expanded ? styles.chevronOpen : undefined}>
          <ChevronRight size={16} color={colors.white35} />
        </View>
      </Pressable>
    </View>
  );
});

const styles = StyleSheet.create({
  marker: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
    paddingHorizontal: 4,
    minHeight: 16,
  },
  markerText: { fontSize: 14 },
  wrapper: { marginBottom: 12, paddingHorizontal: 4 },
  trigger: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    minHeight: 44,
    borderRadius: radii.md,
    paddingVertical: 8,
  },
  iconBox: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
  content: { flex: 1 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontSize: 14, fontWeight: '600', color: colors.white80 },
  time: { fontSize: 12, fontWeight: '400', color: colors.white35 },
  body: { marginTop: 4, fontSize: 14, lineHeight: 24, color: colors.white60 },
  chevronOpen: { transform: [{ rotate: '90deg' }] },
});
