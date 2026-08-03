import React, { memo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Check, Copy } from 'lucide-react-native';
import { colors, fonts, motion, radii } from '../theme';

/**
 * agent-ui.css `[data-streamdown="code-block"]`:
 *   card    → 1px #2a2a2a border, radius 10, transparent background
 *   header  → 28px tall, #141414, 12px label, bottom border, actions top-right
 *   body    → 8px vertical padding, 12px mono, horizontally scrollable
 *   line numbers are explicitly suppressed upstream
 */
export const CodeBlock = memo(function CodeBlock({ code, lang }: { code: string; lang: string }) {
  const [copied, setCopied] = useState(false);

  const onCopy = async () => {
    await Clipboard.setStringAsync(code);
    setCopied(true);
    setTimeout(() => setCopied(false), motion.copyConfirm);
  };

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.lang} numberOfLines={1}>
          {lang || 'text'}
        </Text>
        <Pressable onPress={onCopy} hitSlop={8} style={styles.action}>
          {copied ? (
            <Check size={14} color={colors.an.foregroundMuted} strokeWidth={2} />
          ) : (
            <Copy size={14} color={colors.an.foregroundMuted} strokeWidth={1.8} />
          )}
        </Pressable>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.body}
      >
        <Text style={styles.code}>{code}</Text>
      </ScrollView>
    </View>
  );
});

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderColor: colors.an.borderColor,
    borderRadius: radii.tool,
    backgroundColor: 'transparent',
    overflow: 'hidden',
    marginBottom: 8,
  },
  header: {
    height: 28,
    paddingLeft: 8,
    paddingRight: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.an.toolBackground,
    borderBottomWidth: 1,
    borderBottomColor: colors.an.toolBorderColor,
  },
  lang: {
    fontSize: 12,
    color: colors.an.toolColorMuted,
    fontFamily: fonts.mono,
  },
  action: { width: 20, height: 20, alignItems: 'center', justifyContent: 'center' },
  body: { paddingVertical: 8, paddingHorizontal: 10 },
  code: {
    fontSize: 12,
    lineHeight: 18,
    fontFamily: fonts.mono,
    color: colors.an.codeColor,
  },
});
