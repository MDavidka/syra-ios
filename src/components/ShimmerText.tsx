import React, { memo, useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, TextStyle, View } from 'react-native';
import MaskedView from '@react-native-masked-view/masked-view';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, motion } from '../theme';

/**
 * `background-clip: text` does not exist in React Native, so the web shimmers
 * are reproduced with a masked, translating linear gradient.
 *
 *  variant="tool"   → agent-ui.css `.an-text-shimmer` (tool row labels):
 *                     background-size 250%, 1.2s linear, position 100% → 0,
 *                     subtle #71717a → muted #8c8c8c @50% → subtle
 *  variant="marker" → glovix.css `.shimmer` (inline "Thinking..."):
 *                     background-size 200%, 1.8s ease-in-out, 100% → -100%,
 *                     rgba(156,163,175,.45) → #e5e5e5 @50% → rgba(...,.45)
 */
export type ShimmerVariant = 'tool' | 'marker';

const GRADIENTS: Record<ShimmerVariant, { colors: string[]; locations: number[] }> = {
  tool: {
    colors: [
      colors.an.foregroundSubtle,
      colors.an.foregroundSubtle,
      colors.an.foregroundMuted,
      colors.an.foregroundSubtle,
      colors.an.foregroundSubtle,
    ],
    locations: [0, 0.4, 0.5, 0.6, 1],
  },
  marker: {
    colors: [
      'rgba(156,163,175,0.45)',
      'rgba(156,163,175,0.45)',
      '#e5e5e5',
      'rgba(156,163,175,0.45)',
      'rgba(156,163,175,0.45)',
    ],
    locations: [0, 0.35, 0.5, 0.65, 1],
  },
};

type Props = {
  children: string;
  style?: TextStyle | TextStyle[];
  variant?: ShimmerVariant;
  /** Overrides the loop duration in ms (web passes `duration={1.2}` seconds). */
  duration?: number;
  numberOfLines?: number;
};

export const ShimmerText = memo(function ShimmerText({
  children,
  style,
  variant = 'tool',
  duration,
  numberOfLines = 1,
}: Props) {
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const measuredFor = useRef<string | null>(null);
  const progress = useRef(new Animated.Value(0)).current;

  const loopMs = duration ?? (variant === 'tool' ? motion.toolShimmer : motion.markerShimmer);

  useEffect(() => {
    if (!size) return;
    progress.setValue(0);
    const animation = Animated.loop(
      Animated.timing(progress, {
        toValue: 1,
        duration: loopMs,
        easing: variant === 'tool' ? Easing.linear : Easing.inOut(Easing.ease),
        useNativeDriver: true,
      }),
    );
    animation.start();
    return () => animation.stop();
  }, [size, loopMs, variant, progress]);

  if (!size || measuredFor.current !== children) {
    // First pass measures with the plain (subtle) colour so nothing jumps.
    return (
      <Text
        style={[styles.base, { color: GRADIENTS[variant].colors[0] }, style]}
        numberOfLines={numberOfLines}
        onLayout={(event) => {
          const { width, height } = event.nativeEvent.layout;
          if (!width || !height) return;
          measuredFor.current = children;
          setSize({ width: Math.ceil(width), height: Math.ceil(height) });
        }}
      >
        {children}
      </Text>
    );
  }

  const scale = variant === 'tool' ? 2.5 : 2;
  const gradientWidth = size.width * scale;
  const translateX = progress.interpolate({
    inputRange: [0, 1],
    outputRange:
      variant === 'tool'
        ? [-(gradientWidth - size.width), 0]
        : [-size.width, size.width],
  });

  return (
    <MaskedView
      style={{ width: size.width, height: size.height }}
      maskElement={
        <View style={styles.maskWrapper}>
          <Text style={[styles.base, style, styles.mask]} numberOfLines={numberOfLines}>
            {children}
          </Text>
        </View>
      }
    >
      <Animated.View
        style={{ width: gradientWidth, height: size.height, transform: [{ translateX }] }}
      >
        <LinearGradient
          colors={GRADIENTS[variant].colors as [string, string, ...string[]]}
          locations={GRADIENTS[variant].locations as [number, number, ...number[]]}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
    </MaskedView>
  );
});

const styles = StyleSheet.create({
  base: { includeFontPadding: false },
  maskWrapper: { backgroundColor: 'transparent' },
  mask: { color: '#000' },
});
