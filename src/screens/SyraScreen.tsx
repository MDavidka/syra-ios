import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';
import { useStore } from '../store';
import { useAgentRun } from '../hooks/useAgentRun';
import {
  fetchAvailableModelChoices,
  fetchProjects,
  getChatMessages,
  saveChatMessages,
} from '../lib/api';
import { answerProjectAgentQuestion } from '../lib/projectAgent';
import { STORAGE_KEYS, getBaseUrl, setBaseUrl } from '../lib/config';
import { groupMessages } from '../lib/grouping';
import { isUnauthorized } from '../lib/http';
import type { AgentQuestionAnswerValue, Message, MessageGroup, SycordProject } from '../lib/types';
import { colors, layout } from '../theme';
import { Composer, type SelectedDocument } from '../components/Composer';
import { MessageGroupView } from '../components/MessageGroupView';
import { AccountSheet, ProjectSheet, SignInSheet } from '../components/Sheets';
import { SyraHeader } from '../components/SyraHeader';
import type { SlashAction } from '../components/SlashMenu';

/**
 * The whole app is this one screen: only Syra is shown — no dashboard, sidebar,
 * workbench or preview pane, matching the embedded Syra shell the web renders at
 * /dashboard/sites/[id]/syra when `getHostProjectId()` is set.
 */
export function SyraScreen() {
  const insets = useSafeAreaInsets();
  const listRef = useRef<FlatList<MessageGroup>>(null);

  const authState = useStore((s) => s.authState);
  const setAuthState = useStore((s) => s.setAuthState);
  const project = useStore((s) => s.project);
  const setProject = useStore((s) => s.setProject);
  const projects = useStore((s) => s.projects);
  const setProjects = useStore((s) => s.setProjects);
  const projectsLoading = useStore((s) => s.projectsLoading);
  const setProjectsLoading = useStore((s) => s.setProjectsLoading);

  const messages = useStore((s) => s.messages);
  const setMessages = useStore((s) => s.setMessages);
  const addMessage = useStore((s) => s.addMessage);
  const isRunning = useStore((s) => s.isRunning);
  const actions = useStore((s) => s.actions);
  const currentThinking = useStore((s) => s.currentThinking);
  const thinkingStartTime = useStore((s) => s.thinkingStartTime);
  const thinkingDuration = useStore((s) => s.thinkingDuration);
  const pendingQuestion = useStore((s) => s.pendingQuestion);
  const questionSubmitting = useStore((s) => s.questionSubmitting);
  const questionError = useStore((s) => s.questionError);
  const selectedModel = useStore((s) => s.selectedModel);
  const setSelectedModel = useStore((s) => s.setSelectedModel);
  const modelChoices = useStore((s) => s.modelChoices);
  const setModelChoices = useStore((s) => s.setModelChoices);
  const modelsLoading = useStore((s) => s.modelsLoading);
  const setModelsLoading = useStore((s) => s.setModelsLoading);
  const modelsError = useStore((s) => s.modelsError);
  const setModelsError = useStore((s) => s.setModelsError);

  const projectId = project?._id ?? null;
  const { submit, stop, resumeIfNeeded, resetResume } = useAgentRun(projectId);

  const [input, setInput] = useState('');
  const [images, setImages] = useState<string[]>([]);
  const [documents, setDocuments] = useState<SelectedDocument[]>([]);
  const [showSlashMenu, setShowSlashMenu] = useState(false);
  const [showModelMenu, setShowModelMenu] = useState(false);
  const [showProjects, setShowProjects] = useState(false);
  const [showAccount, setShowAccount] = useState(false);
  const [showSignIn, setShowSignIn] = useState(false);
  const [signOutMode, setSignOutMode] = useState(false);
  const [loadingChat, setLoadingChat] = useState(false);
  const [baseUrl, setLocalBaseUrl] = useState(getBaseUrl());

  const groups = useMemo(() => groupMessages(messages), [messages]);

  /* ── boot: restore host + project, verify the session ─────────────── */
  useEffect(() => {
    (async () => {
      const [storedBase, storedProjectId, storedModel] = await Promise.all([
        AsyncStorage.getItem(STORAGE_KEYS.baseUrl),
        AsyncStorage.getItem(STORAGE_KEYS.projectId),
        AsyncStorage.getItem(STORAGE_KEYS.model),
      ]);
      if (storedBase) {
        setBaseUrl(storedBase);
        setLocalBaseUrl(storedBase);
      }
      if (storedModel) setSelectedModel(storedModel);

      await loadProjects(storedProjectId);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadProjects = useCallback(
    async (preferredId?: string | null) => {
      setProjectsLoading(true);
      try {
        const list = await fetchProjects();
        setProjects(list);
        setAuthState('signed-in');
        const preferred = preferredId
          ? list.find((entry) => entry._id === preferredId)
          : undefined;
        const next = preferred || list[0] || null;
        if (next) {
          setProject(next);
          await AsyncStorage.setItem(STORAGE_KEYS.projectId, next._id);
        } else {
          setProject(null);
        }
      } catch (error) {
        if (isUnauthorized(error)) {
          setAuthState('signed-out');
          setShowSignIn(true);
        } else {
          console.warn('[SyraScreen] Failed to load projects:', (error as Error)?.message);
          setAuthState('signed-out');
        }
      } finally {
        setProjectsLoading(false);
      }
    },
    [setAuthState, setProject, setProjects, setProjectsLoading],
  );

  /* ── models ───────────────────────────────────────────────────────── */
  const loadModels = useCallback(async () => {
    setModelsLoading(true);
    setModelsError(null);
    try {
      const choices = await fetchAvailableModelChoices();
      setModelChoices(choices);
      const current = useStore.getState().selectedModel;
      if (!choices.some((choice) => choice.modelType === current) && choices[0]) {
        setSelectedModel(choices[0].modelType);
      }
    } catch (error) {
      setModelsError((error as Error)?.message || 'Unable to load models');
      setModelChoices(null);
    } finally {
      setModelsLoading(false);
    }
  }, [setModelChoices, setModelsError, setModelsLoading, setSelectedModel]);

  useEffect(() => {
    if (authState === 'signed-in') void loadModels();
  }, [authState, loadModels]);

  /* ── chat history + resume when the project changes ───────────────── */
  useEffect(() => {
    if (!projectId) return;
    let cancelled = false;
    setLoadingChat(true);
    setMessages([]);
    (async () => {
      const { messages: restored } = await getChatMessages(projectId);
      if (cancelled) return;
      setMessages(Array.isArray(restored) ? restored : []);
      setLoadingChat(false);
      // Reattach to an open durable turn (the web does this ~immediately after mount).
      setTimeout(() => {
        if (!cancelled) void resumeIfNeeded();
      }, 400);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  /* ── background/foreground: save on leave, re-attach on return ────── */
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (next) => {
      const currentProjectId = useStore.getState().project?._id;
      if (!currentProjectId) return;
      if (next === 'active') {
        resetResume();
        void resumeIfNeeded();
        return;
      }
      // The web saves the chat in its unmount cleanup with keepalive:true.
      const stored = useStore.getState().messages;
      if (stored.length > 0) void saveChatMessages(currentProjectId, stored);
    });
    return () => subscription.remove();
  }, [resetResume, resumeIfNeeded]);

  /* ── keep the newest turn in view ─────────────────────────────────── */
  useEffect(() => {
    if (groups.length === 0) return;
    const timer = setTimeout(() => {
      listRef.current?.scrollToEnd({ animated: true });
    }, 60);
    return () => clearTimeout(timer);
  }, [groups.length, messages, actions.length]);

  const closeMenus = useCallback(() => {
    setShowSlashMenu(false);
    setShowModelMenu(false);
  }, []);

  /* ── attachments ──────────────────────────────────────────────────── */
  const pickImages = useCallback(async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) return;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      base64: true,
      quality: 0.8,
    });
    if (result.canceled) return;
    const next = result.assets
      .map((asset) =>
        asset.base64
          ? `data:${asset.mimeType || 'image/jpeg'};base64,${asset.base64}`
          : asset.uri,
      )
      .filter(Boolean);
    setImages((prev) => [...prev, ...next]);
  }, []);

  const pickDocuments = useCallback(async () => {
    const result = await DocumentPicker.getDocumentAsync({ multiple: true, copyToCacheDirectory: true });
    if (result.canceled) return;
    const loaded: SelectedDocument[] = [];
    for (const asset of result.assets) {
      try {
        const content = await FileSystem.readAsStringAsync(asset.uri);
        loaded.push({ name: asset.name, content, type: asset.mimeType || 'text/plain' });
      } catch {
        /* skip unreadable/binary files, same as the web text-only accept list */
      }
    }
    if (loaded.length > 0) setDocuments((prev) => [...prev, ...loaded]);
  }, []);

  const onSlashAction = useCallback(
    (action: SlashAction) => {
      setShowSlashMenu(false);
      if (input.trim().startsWith('/')) setInput('');
      if (action === 'image') void pickImages();
      else if (action === 'file') void pickDocuments();
      // 'skills' | 'mcp' | 'help' | 'credit' are dashboard library views on the
      // web; there is no such surface in the chat-only iOS app.
    },
    [input, pickDocuments, pickImages],
  );

  /* ── submit (Chat.tsx:handleSubmit) ───────────────────────────────── */
  const onSubmit = useCallback(async () => {
    if (!projectId) {
      setShowProjects(true);
      return;
    }
    if ((!input.trim() && images.length === 0 && documents.length === 0) || isRunning) return;

    const slashCmd = input.trim().toLowerCase();
    if (['/', '/skills', '/mcp', '/help', '/credit', '/credits'].includes(slashCmd)) {
      setShowSlashMenu(true);
      setInput('');
      return;
    }
    if (slashCmd === '/image') {
      setInput('');
      setShowSlashMenu(false);
      void pickImages();
      return;
    }
    if (['/document', '/doc', '/file'].includes(slashCmd)) {
      setInput('');
      setShowSlashMenu(false);
      void pickDocuments();
      return;
    }

    let aiText = input;
    if (documents.length > 0) {
      const docsContext = documents
        .map(
          (doc) =>
            `\n\n[User attached file: ${doc.name}]\n\`\`\`${doc.type.split('/')[1] || 'text'}\n${doc.content}\n\`\`\``,
        )
        .join('');
      aiText = input + docsContext;
    }

    const displayMessage: Message =
      images.length > 0
        ? {
            role: 'user',
            content: [
              { type: 'text', text: input },
              ...images.map((img) => ({ type: 'image_url' as const, image_url: { url: img } })),
            ],
            createdAt: Date.now(),
            attachments: documents.map((doc) => ({
              name: doc.name,
              type: doc.type,
              size: doc.content.length,
              content: doc.content,
            })),
          }
        : {
            role: 'user',
            content: input,
            createdAt: Date.now(),
            attachments:
              documents.length > 0
                ? documents.map((doc) => ({
                    name: doc.name,
                    type: doc.type,
                    size: doc.content.length,
                    content: doc.content,
                  }))
                : undefined,
          };

    const aiMessage: Message =
      images.length > 0
        ? {
            role: 'user',
            content: [
              { type: 'text', text: aiText },
              ...images.map((img) => ({ type: 'image_url' as const, image_url: { url: img } })),
            ],
          }
        : { role: 'user', content: aiText };

    addMessage(displayMessage);
    setInput('');
    setImages([]);
    setDocuments([]);
    closeMenus();

    await submit(aiMessage);
  }, [
    addMessage,
    closeMenus,
    documents,
    images,
    input,
    isRunning,
    pickDocuments,
    pickImages,
    projectId,
    submit,
  ]);

  const onAnswerQuestion = useCallback(
    async (answer: AgentQuestionAnswerValue) => {
      const store = useStore.getState();
      const question = store.pendingQuestion;
      if (!projectId || !question || store.questionSubmitting) return;
      store.setQuestionSubmitting(true);
      store.setQuestionError(null);
      const result = await answerProjectAgentQuestion(projectId, question.id, answer);
      if (!result.ok) {
        store.setQuestionError(result.message || 'Failed to submit answer.');
        store.setQuestionSubmitting(false);
        return;
      }
      store.setQuestionSubmitting(false);
      store.setPendingQuestion(null);
    },
    [projectId],
  );

  const onSelectProject = useCallback(
    async (next: SycordProject) => {
      setShowProjects(false);
      if (next._id === projectId) return;
      setProject(next);
      await AsyncStorage.setItem(STORAGE_KEYS.projectId, next._id);
    },
    [projectId, setProject],
  );

  const onChangeBaseUrl = useCallback(
    async (url: string) => {
      const trimmed = url.trim();
      if (!trimmed || trimmed === baseUrl) return;
      setBaseUrl(trimmed);
      setLocalBaseUrl(trimmed);
      await AsyncStorage.setItem(STORAGE_KEYS.baseUrl, trimmed);
      setProject(null);
      setProjects([]);
      setAuthState('signed-out');
      setShowAccount(false);
      setShowSignIn(true);
    },
    [baseUrl, setAuthState, setProject, setProjects],
  );

  const renderItem = useCallback(
    ({ item, index }: { item: MessageGroup; index: number }) => (
      <MessageGroupView
        group={item}
        isLast={index === groups.length - 1}
        isRunning={isRunning}
        liveActions={actions}
        currentThinking={currentThinking}
        thinkingStartTime={thinkingStartTime}
        thinkingDuration={thinkingDuration}
      />
    ),
    [actions, currentThinking, groups.length, isRunning, thinkingDuration, thinkingStartTime],
  );

  return (
    <View style={styles.root}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <FlatList
          ref={listRef}
          data={groups}
          keyExtractor={(_, index) => `group-${index}`}
          renderItem={renderItem}
          showsVerticalScrollIndicator={false}
          onScrollBeginDrag={closeMenus}
          contentContainerStyle={[
            styles.listContent,
            { paddingTop: insets.top + layout.listTopOffset },
          ]}
          ItemSeparatorComponent={ListSeparator}
          ListEmptyComponent={
            loadingChat ? (
              <View style={styles.center}>
                <ActivityIndicator color={colors.accent} />
              </View>
            ) : authState === 'signed-out' ? (
              <View style={styles.center}>
                <Text style={styles.emptyTitle}>Sign in to use Syra</Text>
                <Pressable style={styles.emptyButton} onPress={() => setShowSignIn(true)}>
                  <Text style={styles.emptyButtonLabel}>Sign in</Text>
                </Pressable>
              </View>
            ) : !projectId && !projectsLoading ? (
              <View style={styles.center}>
                <Text style={styles.emptyTitle}>No website selected</Text>
                <Pressable style={styles.emptyButton} onPress={() => setShowProjects(true)}>
                  <Text style={styles.emptyButtonLabel}>Choose website</Text>
                </Pressable>
              </View>
            ) : null
          }
        />

        <Composer
          input={input}
          onChangeInput={setInput}
          onSubmit={onSubmit}
          onStop={stop}
          isRunning={isRunning}
          images={images}
          documents={documents}
          onRemoveImage={(index) => setImages((prev) => prev.filter((_, i) => i !== index))}
          onRemoveDocument={(index) => setDocuments((prev) => prev.filter((_, i) => i !== index))}
          pendingQuestion={pendingQuestion}
          questionSubmitting={questionSubmitting}
          questionError={questionError}
          onAnswerQuestion={onAnswerQuestion}
          selectedModel={selectedModel}
          modelChoices={modelChoices}
          modelsLoading={modelsLoading}
          modelsError={modelsError}
          onSelectModel={(model) => {
            setSelectedModel(model);
            void AsyncStorage.setItem(STORAGE_KEYS.model, model);
          }}
          onRetryModels={() => void loadModels()}
          onSlashAction={onSlashAction}
          showSlashMenu={showSlashMenu}
          onToggleSlashMenu={setShowSlashMenu}
          showModelMenu={showModelMenu}
          onToggleModelMenu={setShowModelMenu}
        />
      </KeyboardAvoidingView>

      <SyraHeader
        isRunning={isRunning}
        avatarUrl={project?.profileImage}
        onPressLeft={() => setShowProjects(true)}
        onPressAvatar={() => setShowAccount(true)}
      />

      <ProjectSheet
        visible={showProjects}
        projects={projects}
        loading={projectsLoading}
        selectedId={projectId ?? undefined}
        onSelect={onSelectProject}
        onClose={() => setShowProjects(false)}
        onRefresh={() => void loadProjects(projectId)}
      />

      <AccountSheet
        visible={showAccount}
        projectName={project?.businessName}
        baseUrl={baseUrl}
        onChangeBaseUrl={onChangeBaseUrl}
        onSwitchProject={() => {
          setShowAccount(false);
          setShowProjects(true);
        }}
        onSignOut={() => {
          setShowAccount(false);
          setSignOutMode(true);
          setShowSignIn(true);
        }}
        onClose={() => setShowAccount(false)}
      />

      <SignInSheet
        visible={showSignIn}
        signOut={signOutMode}
        onClose={() => {
          setShowSignIn(false);
          if (signOutMode) {
            setSignOutMode(false);
            setAuthState('signed-out');
            setProject(null);
            setProjects([]);
            setMessages([]);
          }
        }}
        onSignedIn={() => {
          setShowSignIn(false);
          if (signOutMode) {
            setSignOutMode(false);
            return;
          }
          void loadProjects(projectId);
        }}
      />
    </View>
  );
}

function ListSeparator() {
  return <View style={styles.separator} />;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  listContent: {
    width: '100%',
    maxWidth: layout.maxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: 16,
    paddingBottom: 24,
  },
  /* space-y-6 between message groups */
  separator: { height: 24 },
  center: { paddingTop: 80, alignItems: 'center', gap: 16 },
  emptyTitle: { fontSize: 15, fontWeight: '600', color: colors.white80 },
  emptyButton: {
    height: 40,
    paddingHorizontal: 20,
    borderRadius: 12,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyButtonLabel: { fontSize: 14, fontWeight: '600', color: '#000000' },
});
