import React, { memo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Check, ChevronDown } from 'lucide-react-native';
import type { ModelChoice } from '../lib/types';
import { colors, radii } from '../theme';
import { SpiralLoader } from './SpiralLoader';

/**
 * Port of the local `ModelSelector` in `glovix/components/Chat.tsx:237-352`.
 * The web trigger shows a provider logo from /model-logos with a 2-letter
 * initials fallback; on iOS we always use the initials path (SVG logos are not
 * renderable by RN's <Image>).
 */
export const ModelSelector = memo(function ModelSelector({
  selectedModel,
  choices,
  loading,
  error,
  showMenu,
  onToggleMenu,
  onSelect,
  onRetry,
}: {
  selectedModel: string;
  choices: ModelChoice[] | null;
  loading: boolean;
  error: string | null;
  showMenu: boolean;
  onToggleMenu: () => void;
  onSelect: (modelType: string) => void;
  onRetry: () => void;
}) {
  const active = choices?.find((choice) => choice.modelType === selectedModel);
  const displayModel = active?.apiModel || selectedModel;
  const shortModel = displayModel.split('-').slice(0, 2).join('-');

  return (
    <View style={styles.wrapper}>
      <Pressable
        style={styles.trigger}
        onPress={() => {
          if (error) {
            onRetry();
            return;
          }
          if (loading) return;
          onToggleMenu();
        }}
      >
        {loading ? (
          <SpiralLoader size={16} color={colors.white55} />
        ) : (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{initials(displayModel)}</Text>
          </View>
        )}
        <Text style={styles.label} numberOfLines={1}>
          {loading ? 'Loading models…' : error ? 'Models unavailable' : shortModel}
        </Text>
        {!loading && !error ? <ChevronDown size={14} color={colors.white30} /> : null}
      </Pressable>

      {showMenu && choices && choices.length > 0 ? (
        <View style={styles.menu}>
          <Text style={styles.menuHeader}>Available models</Text>
          <ScrollView style={styles.menuScroll} showsVerticalScrollIndicator={false}>
            {choices.map((choice) => {
              const isActive = choice.modelType === selectedModel;
              return (
                <Pressable
                  key={choice.id}
                  style={[styles.row, isActive && styles.rowActive]}
                  onPress={() => onSelect(choice.modelType)}
                >
                  <View style={styles.rowBadge}>
                    <Text style={styles.badgeText}>{initials(choice.apiModel)}</Text>
                  </View>
                  <View style={styles.rowText}>
                    <Text style={styles.rowTitle} numberOfLines={1}>
                      {choice.label}
                    </Text>
                    <Text style={styles.rowSubtitle} numberOfLines={1}>
                      {choice.apiModel}
                    </Text>
                  </View>
                  {isActive ? <Check size={16} color={colors.accent} /> : null}
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      ) : null}
    </View>
  );
});

function initials(model: string): string {
  return model.replace(/[^a-z0-9]/gi, '').slice(0, 2).toUpperCase() || 'AI';
}

const styles = StyleSheet.create({
  wrapper: { position: 'relative' },
  trigger: {
    height: 36,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: radii.lg,
    paddingHorizontal: 8,
    borderWidth: 1,
    borderColor: colors.white06,
  },
  badge: {
    width: 20,
    height: 20,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.white06,
  },
  badgeText: { fontSize: 12, fontWeight: '600', color: colors.muted },
  label: { fontSize: 13, fontWeight: '500', color: colors.white80, maxWidth: 120 },
  menu: {
    position: 'absolute',
    bottom: 44,
    left: 0,
    width: 250,
    borderRadius: radii.message,
    backgroundColor: colors.modelMenu,
    borderWidth: 1,
    borderColor: colors.white08,
    paddingVertical: 6,
    paddingHorizontal: 6,
    zIndex: 60,
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
  },
  menuHeader: {
    fontSize: 10,
    fontWeight: '500',
    textTransform: 'uppercase',
    letterSpacing: 1,
    color: colors.white20,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  menuScroll: { maxHeight: 260 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: radii.lg,
  },
  rowActive: { backgroundColor: colors.white08 },
  rowBadge: {
    width: 32,
    height: 32,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.white06,
  },
  rowText: { flex: 1 },
  rowTitle: { fontSize: 13, fontWeight: '500', color: colors.white80 },
  rowSubtitle: { fontSize: 11, color: colors.white30 },
});
