import React, { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  CreditCard,
  FileUp,
  HelpCircle,
  Image as ImageIcon,
  Puzzle,
  Sparkles,
} from 'lucide-react-native';
import { colors, radii } from '../theme';

export type SlashAction = 'image' | 'file' | 'skills' | 'mcp' | 'help' | 'credit';

type Item = {
  action: SlashAction;
  icon: typeof ImageIcon;
  label: string;
  hint?: string;
  separatorBefore?: boolean;
};

/** Exact item order/labels/hints from Chat.tsx:3311-3423. */
const ITEMS: Item[] = [
  { action: 'image', icon: ImageIcon, label: 'Image upload', hint: '/image' },
  { action: 'file', icon: FileUp, label: 'File upload', hint: '/file' },
  { action: 'skills', icon: Sparkles, label: 'Skills', hint: '/skills', separatorBefore: true },
  { action: 'mcp', icon: Puzzle, label: 'MCP', hint: '/mcp' },
  { action: 'help', icon: HelpCircle, label: 'Help and support', separatorBefore: true },
  { action: 'credit', icon: CreditCard, label: 'Credit' },
];

export const SlashMenu = memo(function SlashMenu({
  onSelect,
}: {
  onSelect: (action: SlashAction) => void;
}) {
  return (
    <View style={styles.menu}>
      {ITEMS.map((item) => {
        const Icon = item.icon;
        return (
          <View key={item.action}>
            {item.separatorBefore ? <View style={styles.separator} /> : null}
            <Pressable style={styles.item} onPress={() => onSelect(item.action)}>
              <Icon size={16} color={colors.inputText} strokeWidth={1.8} style={styles.icon} />
              <Text style={styles.label}>{item.label}</Text>
              {item.hint ? <Text style={styles.hint}>{item.hint}</Text> : null}
            </Pressable>
          </View>
        );
      })}
    </View>
  );
});

const styles = StyleSheet.create({
  menu: {
    position: 'absolute',
    bottom: 44,
    left: 0,
    width: 280,
    maxWidth: '92%',
    borderRadius: radii.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 6,
    zIndex: 60,
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 40,
    paddingHorizontal: 10,
  },
  icon: { opacity: 0.7 },
  label: { fontSize: 13, color: colors.inputText },
  hint: { marginLeft: 'auto', fontSize: 10, color: colors.placeholder },
  separator: { height: 1, backgroundColor: colors.border, marginVertical: 4 },
});
