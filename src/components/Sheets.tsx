import React, { memo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { WebView } from 'react-native-webview';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check, X } from 'lucide-react-native';
import type { SycordProject } from '../lib/types';
import { getBaseUrl } from '../lib/config';
import { colors, radii } from '../theme';

/**
 * Sign-in uses a WebView with `sharedCookiesEnabled`, which writes the NextAuth
 * session cookie into the shared iOS cookie store that RN's fetch/XHR also read
 * — that is what makes every `/api/...` call in this app authenticate exactly
 * like the browser does (`getServerSession(authOptions)` server-side).
 */
export const SignInSheet = memo(function SignInSheet({
  visible,
  onClose,
  onSignedIn,
  signOut,
}: {
  visible: boolean;
  onClose: () => void;
  onSignedIn: () => void;
  signOut?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(true);
  const base = getBaseUrl();
  const uri = signOut ? `${base}/api/auth/signout` : `${base}/login`;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={[styles.sheet, { paddingTop: insets.top }]}>
        <View style={styles.sheetHeader}>
          <Text style={styles.sheetTitle}>{signOut ? 'Sign out' : 'Sign in to Sycord'}</Text>
          <Pressable onPress={onClose} hitSlop={8} style={styles.closeButton}>
            <X size={18} color={colors.muted} />
          </Pressable>
        </View>
        <View style={styles.webviewWrapper}>
          <WebView
            source={{ uri }}
            sharedCookiesEnabled
            thirdPartyCookiesEnabled
            javaScriptEnabled
            domStorageEnabled
            originWhitelist={['https://*']}
            onLoadEnd={() => setLoading(false)}
            onNavigationStateChange={(navState) => {
              if (signOut) return;
              // NextAuth lands on /dashboard (or /) once the session cookie is set.
              if (/\/dashboard(\/|$|\?)/.test(navState.url) && !navState.loading) {
                onSignedIn();
              }
            }}
            style={styles.webview}
          />
          {loading ? (
            <View style={styles.webviewLoading}>
              <ActivityIndicator color={colors.accent} />
            </View>
          ) : null}
        </View>
        <Pressable style={styles.primaryButton} onPress={signOut ? onClose : onSignedIn}>
          <Text style={styles.primaryButtonLabel}>{signOut ? 'Done' : "I'm signed in"}</Text>
        </Pressable>
      </View>
    </Modal>
  );
});

export const ProjectSheet = memo(function ProjectSheet({
  visible,
  projects,
  loading,
  selectedId,
  onSelect,
  onClose,
  onRefresh,
}: {
  visible: boolean;
  projects: SycordProject[];
  loading: boolean;
  selectedId?: string;
  onSelect: (project: SycordProject) => void;
  onClose: () => void;
  onRefresh: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={[styles.card, { paddingBottom: insets.bottom + 16 }]}>
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>Your websites</Text>
            <Pressable onPress={onClose} hitSlop={8} style={styles.closeButton}>
              <X size={18} color={colors.muted} />
            </Pressable>
          </View>
          {loading ? (
            <View style={styles.loadingBlock}>
              <ActivityIndicator color={colors.accent} />
            </View>
          ) : projects.length === 0 ? (
            <View style={styles.loadingBlock}>
              <Text style={styles.emptyText}>
                No websites yet. Create one on sycord.com, then pull to refresh.
              </Text>
              <Pressable style={styles.secondaryButton} onPress={onRefresh}>
                <Text style={styles.secondaryButtonLabel}>Refresh</Text>
              </Pressable>
            </View>
          ) : (
            <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
              {projects.map((project) => {
                const isActive = project._id === selectedId;
                return (
                  <Pressable
                    key={project._id}
                    style={[styles.projectRow, isActive && styles.projectRowActive]}
                    onPress={() => onSelect(project)}
                  >
                    <View style={styles.projectText}>
                      <Text style={styles.projectName} numberOfLines={1}>
                        {project.businessName || 'Untitled project'}
                      </Text>
                      <Text style={styles.projectMeta} numberOfLines={1}>
                        {project.domain || project.subdomain || project._id}
                      </Text>
                    </View>
                    {isActive ? <Check size={16} color={colors.accent} /> : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
});

export const AccountSheet = memo(function AccountSheet({
  visible,
  projectName,
  baseUrl,
  onChangeBaseUrl,
  onSwitchProject,
  onSignOut,
  onClose,
}: {
  visible: boolean;
  projectName?: string;
  baseUrl: string;
  onChangeBaseUrl: (url: string) => void;
  onSwitchProject: () => void;
  onSignOut: () => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [draftUrl, setDraftUrl] = useState(baseUrl);

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={[styles.card, { paddingBottom: insets.bottom + 16 }]}>
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>Syra</Text>
            <Pressable onPress={onClose} hitSlop={8} style={styles.closeButton}>
              <X size={18} color={colors.muted} />
            </Pressable>
          </View>

          {projectName ? <Text style={styles.projectMeta}>{projectName}</Text> : null}

          <Text style={styles.fieldLabel}>Sycord host</Text>
          <TextInput
            value={draftUrl}
            onChangeText={setDraftUrl}
            onBlur={() => onChangeBaseUrl(draftUrl)}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            placeholder="https://sycord.com"
            placeholderTextColor={colors.placeholder}
            style={styles.input}
          />

          <Pressable style={styles.secondaryButton} onPress={onSwitchProject}>
            <Text style={styles.secondaryButtonLabel}>Switch website</Text>
          </Pressable>
          <Pressable style={styles.dangerButton} onPress={onSignOut}>
            <Text style={styles.dangerButtonLabel}>Sign out</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
});

const styles = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: colors.bg },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  sheetTitle: { fontSize: 15, fontWeight: '600', color: colors.white90 },
  closeButton: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  webviewWrapper: { flex: 1 },
  webview: { flex: 1, backgroundColor: colors.bg },
  webviewLoading: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
  },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  card: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radii.card,
    borderTopRightRadius: radii.card,
    borderTopWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 16,
    maxHeight: '80%',
  },
  list: { maxHeight: 360 },
  loadingBlock: { paddingVertical: 24, alignItems: 'center', gap: 12 },
  emptyText: { fontSize: 13, color: colors.muted, textAlign: 'center' },
  projectRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: radii.lg,
  },
  projectRowActive: { backgroundColor: colors.white06 },
  projectText: { flex: 1 },
  projectName: { fontSize: 14, fontWeight: '500', color: colors.inputText },
  projectMeta: { fontSize: 12, color: colors.muted },
  fieldLabel: { marginTop: 16, fontSize: 12, color: colors.muted },
  input: {
    marginTop: 6,
    height: 44,
    borderRadius: radii.tool,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.questionInput,
    color: colors.inputText,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  primaryButton: {
    margin: 16,
    height: 48,
    borderRadius: radii.lg,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonLabel: { fontSize: 15, fontWeight: '600', color: '#000000' },
  secondaryButton: {
    marginTop: 16,
    height: 44,
    borderRadius: radii.lg,
    backgroundColor: colors.white06,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryButtonLabel: { fontSize: 14, fontWeight: '500', color: colors.inputText },
  dangerButton: {
    marginTop: 8,
    height: 44,
    borderRadius: radii.lg,
    backgroundColor: 'rgba(239,68,68,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dangerButtonLabel: { fontSize: 14, fontWeight: '500', color: colors.dangerText },
});
