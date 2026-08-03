import React, { memo, useMemo } from 'react';
import { Image, Linking, ScrollView, StyleSheet, Text, TextStyle, View } from 'react-native';
import { parseMarkdown, type InlineToken, type MdBlock } from '../lib/markdown';
import { colors, fonts, radii } from '../theme';
import { CodeBlock } from './CodeBlock';

/**
 * Element styles mirror `components/agent-elements/markdown.tsx` 1:1:
 *   h1/h2 16px semibold (mt 12 / mb 6) · h3 14px semibold · h4 14px medium
 *   p/li  14px, line-height 1.625, colour an-foreground/80
 *   ul pl-16 disc · ol pl-20 decimal · gap 2 · mb 8
 *   blockquote 2px left border + italic · hr my-16
 *   table bordered, radius 10, header bg #242424
 */
export const Markdown = memo(function Markdown({
  content,
  baseColor = colors.an.foreground80,
}: {
  content: string;
  baseColor?: string;
}) {
  const blocks = useMemo(() => parseMarkdown(content), [content]);
  return (
    <View style={styles.root}>
      {blocks.map((block, index) => (
        <Block key={index} block={block} baseColor={baseColor} />
      ))}
    </View>
  );
});

function Block({ block, baseColor }: { block: MdBlock; baseColor: string }) {
  switch (block.type) {
    case 'heading': {
      const style =
        block.level <= 2 ? styles.h1 : block.level === 3 ? styles.h3 : styles.h4;
      return (
        <Text style={[style, { color: colors.an.foreground }]}>
          <Inline tokens={block.tokens} baseColor={colors.an.foreground} />
        </Text>
      );
    }
    case 'paragraph':
      return (
        <Text style={[styles.paragraph, { color: baseColor }]}>
          <Inline tokens={block.tokens} baseColor={baseColor} />
        </Text>
      );
    case 'code':
      return <CodeBlock code={block.code} lang={block.lang} />;
    case 'list':
      return (
        <View style={[styles.list, block.ordered ? styles.listOrdered : styles.listUnordered]}>
          {block.items.map((item, index) => (
            <View key={index} style={styles.listItem}>
              <Text style={[styles.listMarker, { color: baseColor }]}>
                {block.ordered ? `${block.start + index}.` : '\u2022'}
              </Text>
              <Text style={[styles.paragraph, styles.listText, { color: baseColor }]}>
                <Inline tokens={item} baseColor={baseColor} />
              </Text>
            </View>
          ))}
        </View>
      );
    case 'quote':
      return (
        <View style={styles.quote}>
          <Text style={[styles.paragraph, styles.quoteText]}>
            <Inline tokens={block.tokens} baseColor={colors.an.foreground70} />
          </Text>
        </View>
      );
    case 'hr':
      return <View style={styles.hr} />;
    case 'image':
      return (
        <Image
          source={{ uri: block.url }}
          style={styles.image}
          resizeMode="contain"
          accessibilityLabel={block.alt}
        />
      );
    case 'table':
      return (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tableScroll}>
          <View style={styles.table}>
            <View style={styles.tableHeaderRow}>
              {block.header.map((cell, index) => (
                <View key={index} style={styles.tableCell}>
                  <Text style={[styles.tableHeaderText]}>
                    <Inline tokens={cell} baseColor={colors.an.foreground} />
                  </Text>
                </View>
              ))}
            </View>
            {block.rows.map((row, rowIndex) => (
              <View key={rowIndex} style={styles.tableRow}>
                {row.map((cell, cellIndex) => (
                  <View key={cellIndex} style={styles.tableCell}>
                    <Text style={[styles.tableText, { color: baseColor }]}>
                      <Inline tokens={cell} baseColor={baseColor} />
                    </Text>
                  </View>
                ))}
              </View>
            ))}
          </View>
        </ScrollView>
      );
    default:
      return null;
  }
}

function Inline({ tokens, baseColor }: { tokens: InlineToken[]; baseColor: string }) {
  return (
    <>
      {tokens.map((token, index) => {
        const style: TextStyle[] = [];
        if (token.bold) style.push(styles.strong);
        if (token.italic) style.push(styles.italic);
        if (token.strike) style.push(styles.strike);
        if (token.code) style.push(styles.inlineCode);
        if (token.href) style.push(styles.link);
        if (token.bold && !token.code) style.push({ color: colors.an.foreground });
        return (
          <Text
            key={index}
            style={[{ color: baseColor }, ...style]}
            onPress={
              token.href
                ? () => {
                    Linking.openURL(token.href!).catch(() => undefined);
                  }
                : undefined
            }
          >
            {token.text}
          </Text>
        );
      })}
    </>
  );
}

const styles = StyleSheet.create({
  root: { width: '100%' },
  h1: { fontSize: 16, fontWeight: '600', marginTop: 12, marginBottom: 6 },
  h3: { fontSize: 14, fontWeight: '600', marginTop: 8, marginBottom: 4 },
  h4: { fontSize: 14, fontWeight: '500', marginTop: 8, marginBottom: 4 },
  paragraph: { fontSize: 14, lineHeight: 22.75 },
  list: { marginBottom: 8, gap: 2 },
  listUnordered: { paddingLeft: 16 },
  listOrdered: { paddingLeft: 20 },
  listItem: { flexDirection: 'row', gap: 6 },
  listMarker: { fontSize: 14, lineHeight: 22.75, minWidth: 14 },
  listText: { flex: 1 },
  strong: { fontWeight: '500' },
  italic: { fontStyle: 'italic' },
  strike: { textDecorationLine: 'line-through' },
  link: { color: colors.an.primary },
  inlineCode: {
    fontFamily: fonts.mono,
    fontSize: 13,
    color: colors.an.codeColor,
    backgroundColor: colors.an.backgroundSecondary,
  },
  quote: {
    borderLeftWidth: 2,
    borderLeftColor: colors.an.borderColor,
    paddingLeft: 12,
    marginBottom: 8,
  },
  quoteText: { fontStyle: 'italic', color: colors.an.foreground70 },
  hr: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.an.borderColor,
    marginVertical: 16,
  },
  image: { width: '100%', height: 200, borderRadius: radii.md, marginBottom: 8 },
  tableScroll: { marginVertical: 12 },
  table: {
    borderWidth: 1,
    borderColor: colors.an.borderColor,
    borderRadius: radii.tool,
    overflow: 'hidden',
  },
  tableHeaderRow: { flexDirection: 'row', backgroundColor: colors.an.backgroundSecondary },
  tableRow: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: colors.an.borderColor },
  tableCell: { paddingHorizontal: 12, paddingVertical: 8, minWidth: 96 },
  tableHeaderText: { fontSize: 14, fontWeight: '500', color: colors.an.foreground },
  tableText: { fontSize: 14, lineHeight: 20 },
});
