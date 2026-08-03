import React, { memo, useEffect, useRef } from 'react';
import { Animated, Easing, Image, StyleSheet, Text, View } from 'react-native';
import { FileCode } from 'lucide-react-native';
import type { MessageGroup, StreamingAction } from '../lib/types';
import { colors, radii } from '../theme';
import { ActionsList } from './ActionsList';
import { Markdown } from './Markdown';
import { MessageMetaFooter } from './MessageMetaFooter';
import { ThinkingBlock } from './ThinkingBlock';

/**
 * One message group, matching Chat.tsx:2918-3092.
 *
 * Assistant groups render ordered segments (text → tools → text …) so a single
 * turn interleaves prose and the execution feed exactly like the web build.
 * Group entrance uses `animate-fade-in-up`
 * (fadeInUp 0.4s cubic-bezier(0.16, 1, 0.3, 1): opacity 0→1, translateY 10→0).
 */
export const MessageGroupView = memo(function MessageGroupView({
  group,
  isLast,
  isRunning,
  liveActions,
  currentThinking,
  thinkingStartTime,
  thinkingDuration,
}: {
  group: MessageGroup;
  isLast: boolean;
  isRunning: boolean;
  liveActions: StreamingAction[];
  currentThinking: string;
  thinkingStartTime: number | null;
  thinkingDuration: number;
}) {
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(anim, {
      toValue: 1,
      duration: 400,
      easing: Easing.bezier(0.16, 1, 0.3, 1),
      useNativeDriver: true,
    }).start();
  }, [anim]);

  const animatedStyle = {
    opacity: anim,
    transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }],
  };

  const live = isLast && isRunning;

  if (group.role === 'user') {
    return (
      <Animated.View style={[styles.group, animatedStyle]}>
        {group.attachments && group.attachments.length > 0 ? (
          <View style={styles.attachmentsRow}>
            <View style={styles.attachmentsStack}>
              {group.attachments.map((file, index) => (
                <View key={`${file.name}-${index}`} style={styles.attachment}>
                  <FileCode size={14} color={colors.dim} strokeWidth={1.8} />
                  <Text style={styles.attachmentName} numberOfLines={1}>
                    {file.name}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}
        <View style={styles.userRow}>
          <View style={styles.userBubble}>
            <UserContent content={group.content} />
          </View>
        </View>
      </Animated.View>
    );
  }

  const segments = group.segments?.length
    ? group.segments
    : group.content
      ? [{ type: 'text' as const, content: group.content }]
      : [];

  const thinkingText = live ? currentThinking || group.thinking || '' : group.thinking || '';
  const persistedActions = group.agentActions || [];
  const actions = live ? liveActions : persistedActions;
  const plainText = segments
    .filter((segment) => segment.type === 'text' && typeof segment.content === 'string')
    .map((segment) => segment.content as string)
    .join('\n\n');

  return (
    <Animated.View style={[styles.group, animatedStyle]}>
      {thinkingText || (live && isRunning && !actions.length) ? (
        <ThinkingBlock
          thinking={thinkingText}
          duration={live ? thinkingDuration : group.thinkingDuration}
          isLive={live}
          startTime={live ? thinkingStartTime : null}
        />
      ) : null}

      {segments.map((segment, index) => {
        if (segment.type === 'tools') {
          return null; // local tool calls are not used by the durable agent
        }
        const content = typeof segment.content === 'string' ? segment.content : '';
        if (!content.trim()) return null;
        return (
          <View key={`text-${index}`} style={styles.assistantRow}>
            <View style={styles.assistantBubble}>
              <Markdown content={content} />
            </View>
          </View>
        );
      })}

      {actions.length > 0 ? <ActionsList actions={actions} isLive={live} /> : null}

      {!live ? <MessageMetaFooter createdAt={group.createdAt} text={plainText} /> : null}
    </Animated.View>
  );
});

function UserContent({ content }: { content: MessageGroup['content'] }) {
  if (typeof content === 'string') {
    return <Text style={styles.userText}>{content}</Text>;
  }
  if (!Array.isArray(content)) return null;
  return (
    <View style={styles.userMultimodal}>
      {content.map((part, index) => {
        if (part.type === 'text') {
          return (
            <Text key={index} style={styles.userText}>
              {part.text}
            </Text>
          );
        }
        return (
          <Image
            key={index}
            source={{ uri: part.image_url.url }}
            style={styles.userImage}
            resizeMode="contain"
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  /* space-y-3 inside a group */
  group: { gap: 12 },
  userRow: { flexDirection: 'row', justifyContent: 'flex-end' },
  userBubble: {
    maxWidth: '85%',
    borderRadius: radii.message,
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: colors.white04,
    borderWidth: 1,
    borderColor: colors.white04,
  },
  userText: { fontSize: 14, lineHeight: 22.75, color: colors.white85 },
  userMultimodal: { gap: 8 },
  userImage: { width: '100%', height: 250, borderRadius: radii.md },
  assistantRow: { flexDirection: 'row', justifyContent: 'flex-start' },
  assistantBubble: {
    width: '100%',
    borderRadius: radii.message,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: colors.white02,
    borderWidth: 1,
    borderColor: colors.white03,
    overflow: 'hidden',
  },
  attachmentsRow: { flexDirection: 'row', justifyContent: 'flex-end', marginBottom: 4 },
  attachmentsStack: { gap: 6, alignItems: 'flex-end' },
  attachment: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 40,
    paddingHorizontal: 8,
    borderRadius: radii.md,
    backgroundColor: colors.attachment,
  },
  attachmentName: { fontSize: 11, color: '#999', maxWidth: 160 },
});
