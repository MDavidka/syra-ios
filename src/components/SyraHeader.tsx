import React, { memo, useEffect, useRef } from 'react';
import { Animated, Easing, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import MaskedView from '@react-native-masked-view/masked-view';
import { ArrowLeft } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, layout, radii } from '../theme';

/**
 * Port of the embedded header in `glovix/components/Chat.tsx:2834-2907`:
 * a 56px bar over a three-layer progressive blur, absolutely centred "Syra"
 * title, a 6px pulsing blue dot while running, and a 36px avatar.
 *
 * iOS behaviour note: the web back button posts `syra-navigate-back` to the
 * hosting dashboard. There is no host here (the app *is* Syra), so the same
 * 40px slot opens the project switcher, and the avatar opens the account sheet.
 */
export const SyraHeader = memo(function SyraHeader({
  isRunning,
  avatarUrl,
  onPressLeft,
  onPressAvatar,
}: {
  isRunning: boolean;
  avatarUrl?: string | null;
  onPressLeft: () => void;
  onPressAvatar: () => void;
}) {
  const insets = useSafeAreaInsets();
  const pulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!isRunning) return undefined;
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 0.4,
          duration: 500,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 1,
          duration: 500,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );
    animation.start();
    return () => animation.stop();
  }, [isRunning, pulse]);

  const height = layout.headerHeight + insets.top;

  return (
    <View style={[styles.header, { height }]} pointerEvents="box-none">
      {/* layer 1 — backdrop-blur-[3px], mask black → 55% → transparent */}
      <MaskedView
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
        maskElement={
          <LinearGradient
            colors={['#000000', '#000000', 'transparent']}
            locations={[0, 0.55, 1]}
            style={StyleSheet.absoluteFill}
          />
        }
      >
        <BlurView intensity={12} tint="dark" style={StyleSheet.absoluteFill} />
      </MaskedView>

      {/* layer 2 — backdrop-blur-[10px], mask black → 35% → transparent @75% */}
      <MaskedView
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
        maskElement={
          <LinearGradient
            colors={['#000000', '#000000', 'transparent']}
            locations={[0, 0.35, 0.75]}
            style={StyleSheet.absoluteFill}
          />
        }
      >
        <BlurView intensity={40} tint="dark" style={StyleSheet.absoluteFill} />
      </MaskedView>

      {/* layer 3 — bg-gradient-to-b from-[#18191B] via-80% to-transparent */}
      <LinearGradient
        colors={[colors.bg, 'rgba(24,25,27,0.8)', 'transparent']}
        locations={[0, 0.55, 1]}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />

      <View style={[styles.bar, { marginTop: insets.top }]}>
        <Pressable
          onPress={onPressLeft}
          style={styles.iconButton}
          accessibilityLabel="Switch project"
          hitSlop={4}
        >
          <ArrowLeft size={20} color={colors.white60} strokeWidth={1.8} />
        </Pressable>

        <View style={styles.titleWrapper} pointerEvents="none">
          <Text style={styles.title}>Syra</Text>
          {isRunning ? (
            <Animated.View
              style={[styles.dot, { opacity: pulse }]}
              accessibilityLabel="Building"
            />
          ) : null}
        </View>

        <Pressable
          onPress={onPressAvatar}
          style={styles.avatar}
          accessibilityLabel="Account"
          hitSlop={4}
        >
          {avatarUrl ? (
            <Image source={{ uri: avatarUrl }} style={styles.avatarImage} />
          ) : (
            <Text style={styles.avatarFallback}>M</Text>
          )}
        </Pressable>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  header: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 30 },
  bar: {
    height: layout.headerHeight,
    maxWidth: layout.maxContentWidth,
    width: '100%',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: radii.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleWrapper: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  title: { fontSize: 15, fontWeight: '600', letterSpacing: -0.22, color: colors.white90 },
  dot: { width: 6, height: 6, borderRadius: radii.pill, backgroundColor: colors.accent },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: radii.lg,
    overflow: 'hidden',
    backgroundColor: colors.white08,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImage: { width: '100%', height: '100%' },
  avatarFallback: { fontSize: 14, fontWeight: '600', color: colors.white },
});
