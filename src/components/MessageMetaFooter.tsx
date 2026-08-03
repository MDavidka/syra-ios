import React, { memo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Check, Copy } from 'lucide-react-native';
import { colors, motion, radii } from '../theme';

/**
 * Port of `MessageMetaFooter` (Chat.tsx:3452-3501): right-aligned 24h timestamp
 * plus a copy button that flips to a check for 1.5s.
 */
export const MessageMetaFooter = memo(function MessageMetaFooter({
  createdAt,
  text,
}: {
  createdAt?: number;
  text: string;
}) {
  const [copied, setCopied] = useState(false);
  if (!text.trim()) return null;

  const time = createdAt
    ? new Date(createdAt).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      })
    : null;

  const onCopy = async () => {
    await Clipboard.setStringAsync(text);
    setCopied(true);
    setTimeout(() => setCopied(false), motion.copyConfirm);
  };

  return (
    <View style={styles.row}>
      {time ? <Text style={styles.time}>{time}</Text> : null}
      <Pressable onPress={onCopy} hitSlop={8} style={styles.button} accessibilityLabel="Copy message">
        {copied ? (
          <Check size={14} color={colors.white65} strokeWidth={2} />
        ) : (
          <Copy size={14} color={colors.white35} strokeWidth={1.8} />
        )}
      </Pressable>
    </View>
  );
});

const styles = StyleSheet.create({
  row: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
    paddingHorizontal: 4,
  },
  time: { fontSize: 12, color: colors.white35, fontVariant: ['tabular-nums'] },
  button: { width: 28, height: 28, borderRadius: radii.sm, alignItems: 'center', justifyContent: 'center' },
});
