import React, { memo, useEffect, useRef } from 'react';
import { Animated, Easing, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { colors } from '../theme';

/**
 * The web build renders a Lottie spiral (`spiral-loader.tsx`, 4 fast + 2 slow
 * loops). Bundling Lottie for a 14px glyph is not worth the native weight, so
 * this reuses agent-elements' own `IconSpinner` geometry (24-viewBox, stroke 3,
 * 20% base ring + a 90° arc) with the same continuous `animate-spin` timing.
 */
export const SpiralLoader = memo(function SpiralLoader({
  size = 14,
  color = colors.white55,
}: {
  size?: number;
  color?: string;
}) {
  const spin = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const animation = Animated.loop(
      Animated.timing(spin, {
        toValue: 1,
        duration: 1000,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    animation.start();
    return () => animation.stop();
  }, [spin]);

  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });

  return (
    <Animated.View style={{ width: size, height: size, transform: [{ rotate }] }}>
      <Svg viewBox="0 0 24 24" width={size} height={size} fill="none">
        <Circle
          cx="12"
          cy="12"
          r="10"
          stroke={color}
          strokeWidth="3"
          strokeLinecap="round"
          fill="none"
          opacity={0.2}
        />
        <Path
          d="M12 2C6.48 2 2 6.48 2 12"
          stroke={color}
          strokeWidth="3"
          strokeLinecap="round"
          fill="none"
        />
      </Svg>
    </Animated.View>
  );
});

/** 14px spacer used where the web renders `<span className="size-3.5" />`. */
export function LoaderSpacer({ size = 14 }: { size?: number }) {
  return <View style={{ width: size, height: size }} />;
}
