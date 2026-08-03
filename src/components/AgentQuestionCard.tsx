import React, { memo, useMemo, useState } from 'react';
import {
  LayoutChangeEvent,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Check } from 'lucide-react-native';
import type { AgentQuestion, AgentQuestionAnswerValue } from '../lib/types';
import { colors, radii } from '../theme';
import { SpiralLoader } from './SpiralLoader';

/**
 * Port of `glovix/components/AgentQuestionCard.tsx`.
 * Rendered above the composer; while it is visible the web build unmounts the
 * textarea and disables Send — the Composer does the same here.
 */
export const AgentQuestionCard = memo(function AgentQuestionCard({
  question,
  submitting,
  error,
  onSubmit,
}: {
  question: AgentQuestion;
  submitting: boolean;
  error: string | null;
  onSubmit: (answer: AgentQuestionAnswerValue) => void;
}) {
  const [textValue, setTextValue] = useState(
    typeof question.defaultValue === 'string' ? question.defaultValue : '',
  );
  const [multiValue, setMultiValue] = useState<string[]>(
    Array.isArray(question.defaultValue) ? question.defaultValue : [],
  );
  const min = question.min ?? 0;
  const max = question.max ?? 100;
  const step = question.step && question.step > 0 ? question.step : 1;
  const [sliderValue, setSliderValue] = useState(
    typeof question.defaultValue === 'number' ? question.defaultValue : min,
  );
  const [trackWidth, setTrackWidth] = useState(0);

  const confirmLabel =
    question.questionType === 'answer'
      ? 'Continue'
      : question.questionType === 'input'
        ? 'Submit'
        : 'Confirm';

  const ticks = useMemo(() => {
    const count = Math.min(10, Math.max(0, Math.round((max - min) / step)));
    return Array.from({ length: count }, (_, index) => index);
  }, [max, min, step]);

  const clampToStep = (value: number) => {
    const stepped = Math.round((value - min) / step) * step + min;
    return Math.min(max, Math.max(min, Number(stepped.toFixed(6))));
  };

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (event) => {
          if (!trackWidth) return;
          const ratio = Math.min(1, Math.max(0, event.nativeEvent.locationX / trackWidth));
          setSliderValue(clampToStep(min + ratio * (max - min)));
        },
        onPanResponderMove: (event, gesture) => {
          if (!trackWidth) return;
          const x = event.nativeEvent.locationX + gesture.dx * 0;
          const ratio = Math.min(1, Math.max(0, x / trackWidth));
          setSliderValue(clampToStep(min + ratio * (max - min)));
        },
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [trackWidth, min, max, step],
  );

  const onTrackLayout = (event: LayoutChangeEvent) => setTrackWidth(event.nativeEvent.layout.width);
  const ratio = max > min ? (sliderValue - min) / (max - min) : 0;

  const submit = () => {
    if (submitting) return;
    if (question.questionType === 'input') {
      const trimmed = textValue.trim();
      if (!trimmed) return;
      onSubmit(trimmed);
      return;
    }
    if (question.questionType === 'multi_choice') {
      if (multiValue.length === 0) return;
      onSubmit(multiValue);
      return;
    }
    if (question.questionType === 'slider') {
      onSubmit(sliderValue);
      return;
    }
    onSubmit('ok');
  };

  return (
    <View style={styles.card}>
      <Text style={styles.prompt}>{question.prompt}</Text>

      {question.questionType === 'input' ? (
        <TextInput
          value={textValue}
          onChangeText={setTextValue}
          placeholder={question.placeholder || 'Type your answer…'}
          placeholderTextColor={colors.placeholder}
          style={styles.input}
          onSubmitEditing={submit}
          returnKeyType="send"
          editable={!submitting}
        />
      ) : null}

      {question.questionType === 'choice' && question.options ? (
        <View style={styles.choices}>
          {question.options.map((option) => (
            <Pressable
              key={option.value}
              style={styles.choiceRow}
              disabled={submitting}
              onPress={() => onSubmit(option.value)}
            >
              <Text style={styles.choiceLabel} numberOfLines={2}>
                {option.label}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      {question.questionType === 'multi_choice' && question.options ? (
        <View style={styles.chips}>
          {question.options.map((option) => {
            const active = multiValue.includes(option.value);
            return (
              <Pressable
                key={option.value}
                style={[styles.chip, active && styles.chipActive]}
                disabled={submitting}
                onPress={() =>
                  setMultiValue((prev) =>
                    prev.includes(option.value)
                      ? prev.filter((value) => value !== option.value)
                      : [...prev, option.value],
                  )
                }
              >
                <Text
                  style={[styles.chipLabel, active && styles.chipLabelActive]}
                  numberOfLines={3}
                >
                  {option.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {question.questionType === 'slider' ? (
        <View style={styles.sliderWrapper}>
          <View style={styles.sliderHit} {...panResponder.panHandlers}>
            <View style={styles.track} onLayout={onTrackLayout}>
              <View style={styles.ticks} pointerEvents="none">
                {ticks.map((tick) => (
                  <View key={tick} style={styles.tick} />
                ))}
              </View>
              <View
                style={[
                  styles.thumb,
                  { left: Math.max(0, Math.min(trackWidth - 36, ratio * trackWidth - 18)) },
                ]}
              />
            </View>
          </View>
          <View style={styles.sliderValues}>
            <Text style={styles.sliderEdge}>{min}</Text>
            <Text style={styles.sliderCurrent}>{sliderValue}</Text>
            <Text style={styles.sliderEdge}>{max}</Text>
          </View>
        </View>
      ) : null}

      {question.questionType !== 'choice' ? (
        <Pressable style={styles.confirm} onPress={submit} disabled={submitting}>
          {submitting ? (
            <SpiralLoader size={14} color="#000000" />
          ) : (
            <Check size={14} color="#000000" strokeWidth={2} />
          )}
          <Text style={styles.confirmLabel}>{confirmLabel}</Text>
        </Pressable>
      ) : null}

      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
});

const styles = StyleSheet.create({
  card: {
    width: '100%',
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  prompt: {
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 20,
    letterSpacing: -0.2,
    color: colors.white,
  },
  input: {
    marginTop: 12,
    height: 44,
    borderRadius: radii.tool,
    fontSize: 14,
    color: colors.inputText,
    backgroundColor: colors.questionInput,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
  },
  choices: { marginTop: 12, gap: 8 },
  choiceRow: {
    minHeight: 44,
    justifyContent: 'center',
    borderRadius: radii.tool,
    paddingHorizontal: 12,
    backgroundColor: colors.questionInput,
    borderWidth: 1,
    borderColor: colors.border,
  },
  choiceLabel: { fontSize: 14, color: colors.inputText },
  chips: { marginTop: 12, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 44,
    minWidth: 44,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    justifyContent: 'center',
    backgroundColor: 'rgba(42,43,46,0.7)',
  },
  chipActive: { backgroundColor: colors.question },
  chipLabel: { fontSize: 13, fontWeight: '500', lineHeight: 18, color: colors.inputText },
  chipLabelActive: { color: colors.white },
  sliderWrapper: { marginTop: 14 },
  sliderHit: { height: 28, justifyContent: 'center' },
  track: {
    height: 10,
    borderRadius: radii.pill,
    backgroundColor: colors.border,
    justifyContent: 'center',
  },
  ticks: {
    position: 'absolute',
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  tick: { width: 1, height: 10, backgroundColor: colors.white15 },
  thumb: {
    position: 'absolute',
    width: 36,
    height: 24,
    borderRadius: radii.pill,
    backgroundColor: colors.question,
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
  },
  sliderValues: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sliderEdge: { fontSize: 12, color: colors.muted, fontVariant: ['tabular-nums'] },
  sliderCurrent: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.inputText,
    fontVariant: ['tabular-nums'],
  },
  confirm: {
    marginTop: 12,
    height: 36,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: radii.lg,
    paddingHorizontal: 16,
    backgroundColor: colors.white,
  },
  confirmLabel: { fontSize: 13, fontWeight: '500', color: '#000000' },
  error: { marginTop: 8, fontSize: 12, color: colors.dangerText },
});
