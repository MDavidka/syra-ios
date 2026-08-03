import React, { memo, useState } from 'react';
import { Image, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Expand, SquareTerminal } from 'lucide-react-native';
import type { StreamingAction } from '../lib/types';
import { absoluteUrl } from '../lib/config';
import { colors, radii } from '../theme';

/** Port of `ScreenshotCard` in glovix/components/ActionsList.tsx. */
export const ScreenshotCard = memo(function ScreenshotCard({
  action,
}: {
  action: StreamingAction;
}) {
  const [expanded, setExpanded] = useState(false);
  const shot = action.screenshots?.[0];
  const src = shot?.imageBase64 || (shot?.imageUrl ? absoluteUrl(shot.imageUrl) : undefined);

  return (
    <View style={styles.outer}>
      <View style={styles.card}>
        <View style={styles.padding}>
          <View style={styles.frame}>
            {src ? (
              <Image source={{ uri: src }} style={styles.image} resizeMode="contain" />
            ) : (
              <Text style={styles.placeholder}>Screenshot</Text>
            )}
          </View>
        </View>
        <View style={styles.footer}>
          <View style={styles.caption}>
            <SquareTerminal size={12} color={colors.an.toolColorMuted} strokeWidth={1.8} />
            <Text style={styles.captionText}>made a screenshot</Text>
          </View>
          <Pressable
            onPress={() => setExpanded(true)}
            style={styles.iconButton}
            accessibilityLabel="Expand screenshot"
            hitSlop={6}
          >
            <Expand size={14} color={colors.white55} strokeWidth={1.8} />
          </Pressable>
        </View>
      </View>

      <Modal visible={expanded && !!src} transparent animationType="fade">
        <Pressable style={styles.overlay} onPress={() => setExpanded(false)}>
          {src ? (
            <Image source={{ uri: src }} style={styles.fullImage} resizeMode="contain" />
          ) : null}
        </Pressable>
      </Modal>
    </View>
  );
});

const styles = StyleSheet.create({
  outer: { paddingHorizontal: 4, paddingVertical: 6 },
  card: {
    borderRadius: radii.tool,
    borderWidth: 1,
    borderColor: colors.an.toolBorderColor,
    backgroundColor: colors.an.toolBackground,
    overflow: 'hidden',
  },
  padding: { padding: 10 },
  frame: {
    minHeight: 120,
    maxHeight: 220,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.white10,
    backgroundColor: 'rgba(0,0,0,0.4)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  image: { width: '100%', height: 220 },
  placeholder: { fontSize: 14, color: colors.white35 },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingBottom: 10,
    gap: 8,
  },
  caption: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  captionText: { fontSize: 11, color: colors.an.toolColorMuted },
  iconButton: {
    width: 28,
    height: 28,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.white10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.9)',
    padding: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fullImage: { width: '100%', height: '100%' },
});
