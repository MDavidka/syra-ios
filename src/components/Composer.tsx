import React, { memo, useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { ArrowUp, AudioLines, FileCode, Mic, Slash, X } from 'lucide-react-native';
import type { AgentQuestion, AgentQuestionAnswerValue, ModelChoice } from '../lib/types';
import { colors, layout, radii } from '../theme';
import { AgentQuestionCard } from './AgentQuestionCard';
import { ModelSelector } from './ModelSelector';
import { SlashMenu, type SlashAction } from './SlashMenu';

/** Exact placeholder copy from Chat.tsx:3262. */
export const COMPOSER_PLACEHOLDER =
  'Help you write code, debug and ship production-ready work. Type / for skills & MCP.';

export type SelectedDocument = { name: string; content: string; type: string };

export const Composer = memo(function Composer({
  input,
  onChangeInput,
  onSubmit,
  onStop,
  isRunning,
  images,
  documents,
  onRemoveImage,
  onRemoveDocument,
  pendingQuestion,
  questionSubmitting,
  questionError,
  onAnswerQuestion,
  selectedModel,
  modelChoices,
  modelsLoading,
  modelsError,
  onSelectModel,
  onRetryModels,
  onSlashAction,
  showSlashMenu,
  onToggleSlashMenu,
  showModelMenu,
  onToggleModelMenu,
}: {
  input: string;
  onChangeInput: (value: string) => void;
  onSubmit: () => void;
  onStop: () => void;
  isRunning: boolean;
  images: string[];
  documents: SelectedDocument[];
  onRemoveImage: (index: number) => void;
  onRemoveDocument: (index: number) => void;
  pendingQuestion: AgentQuestion | null;
  questionSubmitting: boolean;
  questionError: string | null;
  onAnswerQuestion: (answer: AgentQuestionAnswerValue) => void;
  selectedModel: string;
  modelChoices: ModelChoice[] | null;
  modelsLoading: boolean;
  modelsError: string | null;
  onSelectModel: (model: string) => void;
  onRetryModels: () => void;
  onSlashAction: (action: SlashAction) => void;
  showSlashMenu: boolean;
  onToggleSlashMenu: (next: boolean) => void;
  showModelMenu: boolean;
  onToggleModelMenu: (next: boolean) => void;
}) {
  const [inputHeight, setInputHeight] = useState(76);

  const hasAttachments = images.length > 0 || documents.length > 0;
  const sendDisabled = !!pendingQuestion || (!input.trim() && images.length === 0);

  return (
    <View style={styles.wrapper}>
      <View style={styles.inner}>
        {pendingQuestion ? (
          <View style={styles.questionWrapper}>
            <AgentQuestionCard
              question={pendingQuestion}
              submitting={questionSubmitting}
              error={questionError}
              onSubmit={onAnswerQuestion}
            />
          </View>
        ) : null}

        <View style={styles.form}>
          {hasAttachments ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.attachmentStrip}
              contentContainerStyle={styles.attachmentStripContent}
            >
              {images.map((uri, index) => (
                <View key={`image-${index}`} style={styles.attachmentItem}>
                  <Image source={{ uri }} style={styles.thumb} />
                  <Pressable style={styles.removeBadge} onPress={() => onRemoveImage(index)}>
                    <X size={10} color={colors.white} strokeWidth={2.5} />
                  </Pressable>
                </View>
              ))}
              {documents.map((doc, index) => (
                <View key={`doc-${index}`} style={styles.attachmentItem}>
                  <View style={styles.docChip}>
                    <FileCode size={14} color="#555" strokeWidth={1.8} />
                    <Text style={styles.docName} numberOfLines={1}>
                      {doc.name}
                    </Text>
                  </View>
                  <Pressable style={styles.removeBadge} onPress={() => onRemoveDocument(index)}>
                    <X size={10} color={colors.white} strokeWidth={2.5} />
                  </Pressable>
                </View>
              ))}
            </ScrollView>
          ) : null}

          <View style={styles.composerBox}>
            {!pendingQuestion ? (
              <TextInput
                value={input}
                onChangeText={(value) => {
                  onChangeInput(value);
                  if (value === '/') {
                    onToggleSlashMenu(true);
                    onToggleModelMenu(false);
                  }
                }}
                placeholder={COMPOSER_PLACEHOLDER}
                placeholderTextColor={colors.placeholder}
                style={[styles.input, { height: Math.min(120, Math.max(76, inputHeight)) }]}
                onContentSizeChange={(event) =>
                  setInputHeight(event.nativeEvent.contentSize.height + 18)
                }
                multiline
                textAlignVertical="top"
                keyboardAppearance="dark"
              />
            ) : null}

            <View style={[styles.toolbar, pendingQuestion && styles.toolbarTight]}>
              <View style={styles.slashWrapper}>
                <Pressable
                  style={styles.slashButton}
                  onPress={() => {
                    onToggleSlashMenu(!showSlashMenu);
                    onToggleModelMenu(false);
                  }}
                  accessibilityLabel="Open slash menu"
                >
                  <Slash size={14} color={colors.muted} strokeWidth={2} />
                </Pressable>
                {showSlashMenu ? <SlashMenu onSelect={onSlashAction} /> : null}
              </View>

              <ModelSelector
                selectedModel={selectedModel}
                choices={modelChoices}
                loading={modelsLoading}
                error={modelsError}
                showMenu={showModelMenu}
                onToggleMenu={() => {
                  onToggleModelMenu(!showModelMenu);
                  onToggleSlashMenu(false);
                }}
                onSelect={(model) => {
                  onSelectModel(model);
                  onToggleModelMenu(false);
                }}
                onRetry={onRetryModels}
              />

              <View style={styles.spacer} />

              <Pressable style={styles.iconButton} accessibilityLabel="Voice input">
                <Mic size={20} color={colors.muted} strokeWidth={1.8} />
              </Pressable>
              <Pressable style={styles.iconButton} accessibilityLabel="Audio">
                <AudioLines size={20} color={colors.muted} strokeWidth={1.8} />
              </Pressable>

              {isRunning ? (
                <Pressable style={styles.stopButton} onPress={onStop} accessibilityLabel="Stop">
                  <View style={styles.stopSquare} />
                </Pressable>
              ) : (
                <Pressable
                  style={[styles.sendButton, sendDisabled && styles.sendButtonDisabled]}
                  onPress={onSubmit}
                  disabled={sendDisabled}
                  accessibilityLabel="Send message"
                >
                  <ArrowUp
                    size={20}
                    color={sendDisabled ? colors.white35 : '#000000'}
                    strokeWidth={2.5}
                  />
                </Pressable>
              )}
            </View>
          </View>
        </View>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  wrapper: { paddingHorizontal: 16, paddingBottom: 16 },
  inner: { width: '100%', maxWidth: layout.maxComposerWidth, alignSelf: 'center' },
  questionWrapper: { marginBottom: 10 },
  form: { gap: 10 },
  attachmentStrip: {
    borderRadius: radii.message,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    maxHeight: 60,
  },
  attachmentStripContent: { paddingHorizontal: 12, paddingVertical: 8, gap: 8 },
  attachmentItem: { position: 'relative' },
  thumb: { width: 40, height: 40, borderRadius: radii.md },
  docChip: {
    height: 40,
    paddingHorizontal: 8,
    borderRadius: radii.md,
    backgroundColor: colors.docChip,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  docName: { fontSize: 11, color: '#999', maxWidth: 60 },
  removeBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    backgroundColor: colors.danger,
    borderRadius: radii.pill,
    padding: 2,
  },
  composerBox: {
    borderRadius: radii.composer,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: 8,
    paddingTop: 6,
    paddingBottom: 8,
  },
  input: {
    fontSize: 16,
    lineHeight: 24,
    color: colors.inputText,
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 8,
  },
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4 },
  toolbarTight: { paddingHorizontal: 2 },
  slashWrapper: { position: 'relative' },
  slashButton: {
    width: 32,
    height: 32,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderFocus,
    alignItems: 'center',
    justifyContent: 'center',
  },
  spacer: { flex: 1 },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: radii.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendButton: {
    width: 40,
    height: 40,
    borderRadius: radii.pill,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendButtonDisabled: { backgroundColor: colors.white15 },
  stopButton: {
    width: 40,
    height: 40,
    borderRadius: radii.pill,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stopSquare: { width: 12, height: 12, borderRadius: 2, backgroundColor: '#000000' },
});
