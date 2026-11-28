import * as FileSystem from 'expo-file-system/legacy';
import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { io, type Socket } from 'socket.io-client';

import type { RootStackParamList } from '../../../navigation/types';
import { getSocketBaseUrl } from '../../../shared/api/socket-url';
import { getAccessToken } from '../../../shared/storage/secure-store';
import { colors, spacing, typography } from '../../../shared/theme/tokens';
import { useAppSelector } from '../../../store/hooks';
import type { ChatMessage, ChatRoom, SupportQuickReply, WhatsAppEscalation } from '../domain/types';
import {
  ChatApiError,
  fetchChatMessages,
  fetchSupportCases,
  fetchSupportTemplates,
  fetchWhatsAppEscalation,
  openChatRoom,
  presignChatImage,
  sendChatMessage,
} from '../infrastructure/chat-api';

type Props = NativeStackScreenProps<RootStackParamList, 'SupportChat'>;

const SOCKET_JOIN_ROOM = 'join_room';
const SOCKET_CHAT_MESSAGE = 'chat_message';
const SOCKET_CHAT_ROOM_DISABLED = 'chat_room_disabled';
const SOCKET_CHAT_ERROR = 'chat_error';

export function SupportChatScreen(_props: Props) {
  const userId = useAppSelector((s) => s.auth.user?.id ?? null);

  const [room, setRoom] = useState<ChatRoom | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [templates, setTemplates] = useState<SupportQuickReply[]>([]);
  const [whatsapp, setWhatsapp] = useState<WhatsAppEscalation | null>(null);
  const [history, setHistory] = useState<ChatRoom[]>([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const socketRef = useRef<Socket | null>(null);
  const disabled = room?.status === 'disabled';

  const mergeMessages = useCallback((incoming: ChatMessage[]) => {
    setMessages((prev) => {
      const map = new Map<string, ChatMessage>();
      for (const item of [...incoming, ...prev]) {
        map.set(item.id, item);
      }
      return Array.from(map.values()).sort(
        (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
      );
    });
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function bootstrap() {
      setLoading(true);
      setError(null);
      try {
        const [opened, tpl, wa, cases] = await Promise.all([
          openChatRoom({ support: true, subject: 'Partner help request' }),
          fetchSupportTemplates(),
          fetchWhatsAppEscalation(),
          fetchSupportCases(),
        ]);
        if (cancelled) return;

        setRoom(opened);
        setTemplates(tpl);
        setWhatsapp(wa);
        setHistory(cases);

        const page = await fetchChatMessages(opened.id);
        if (cancelled) return;
        mergeMessages([...page.items].reverse());

        const token = await getAccessToken();
        if (!token || cancelled) return;

        const socket = io(getSocketBaseUrl(), {
          transports: ['websocket'],
          auth: { token },
          autoConnect: true,
        });
        socketRef.current = socket;

        socket.on('connect', () => {
          socket.emit(SOCKET_JOIN_ROOM, { roomId: opened.id, support: true });
        });

        socket.on(SOCKET_CHAT_MESSAGE, (payload: ChatMessage | { message: ChatMessage }) => {
          const msg = 'message' in payload ? payload.message : payload;
          if (msg?.roomId === opened.id) mergeMessages([msg]);
        });

        socket.on(SOCKET_CHAT_ROOM_DISABLED, () => {
          setRoom((prev) => (prev ? { ...prev, status: 'disabled' } : prev));
        });

        socket.on(SOCKET_CHAT_ERROR, (payload: { message?: string }) => {
          if (payload?.message) setError(payload.message);
        });
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof ChatApiError ? err.message : 'Unable to open support chat.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void bootstrap();
    return () => {
      cancelled = true;
      socketRef.current?.removeAllListeners();
      socketRef.current?.disconnect();
      socketRef.current = null;
    };
  }, [mergeMessages]);

  async function sendText(text: string) {
    if (!room || disabled || sending) return;
    const body = text.trim();
    if (!body) return;

    setSending(true);
    setError(null);
    try {
      const sent = await sendChatMessage(room.id, { bodyText: body });
      mergeMessages([sent]);
      setDraft('');
    } catch (err) {
      setError(err instanceof ChatApiError ? err.message : 'Failed to send.');
    } finally {
      setSending(false);
    }
  }

  async function onAttachImage() {
    if (!room || disabled || sending) return;
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setError('Photo library permission is required.');
      return;
    }
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.85,
    });
    if (picked.canceled || !picked.assets[0]) return;

    setSending(true);
    setError(null);
    try {
      const manipulated = await ImageManipulator.manipulateAsync(
        picked.assets[0].uri,
        [{ resize: { width: 1280 } }],
        { compress: 0.8, format: ImageManipulator.SaveFormat.JPEG },
      );
      const info = await FileSystem.getInfoAsync(manipulated.uri);
      const size =
        info.exists && 'size' in info && typeof info.size === 'number' ? info.size : 200_000;
      const presign = await presignChatImage({
        mimeType: 'image/jpeg',
        fileSizeBytes: size,
        fileName: `support-${Date.now()}.jpg`,
      });
      const put = await FileSystem.uploadAsync(presign.uploadUrl, manipulated.uri, {
        httpMethod: 'PUT',
        uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
        headers: presign.headers,
      });
      if (put.status < 200 || put.status >= 300) {
        throw new Error(`Upload failed (${put.status})`);
      }
      const sent = await sendChatMessage(room.id, {
        imageUrl: presign.publicUrl ?? undefined,
        imageStorageKey: presign.storageKey,
      });
      mergeMessages([sent]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Image share failed.');
    } finally {
      setSending(false);
    }
  }

  async function openWhatsApp() {
    if (!whatsapp?.deepLink) return;
    const can = await Linking.canOpenURL(whatsapp.deepLink);
    if (!can) {
      setError('WhatsApp is not available on this device.');
      return;
    }
    await Linking.openURL(whatsapp.deepLink);
  }

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={colors.brand.primary} />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={88}
    >
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Partner support</Text>
        <Text style={styles.headerMeta}>
          {room?.queueStatus === 'assigned'
            ? 'An agent is on this case'
            : room?.queueStatus === 'queued'
              ? 'Waiting in the support queue'
              : `Case status: ${room?.queueStatus ?? room?.status ?? '—'}`}
        </Text>
        <Pressable style={styles.whatsapp} onPress={() => void openWhatsApp()}>
          <Text style={styles.whatsappText}>Continue on WhatsApp</Text>
        </Pressable>
      </View>

      {history.length > 1 ? (
        <ScrollView horizontal style={styles.history} contentContainerStyle={styles.historyContent}>
          {history.map((item) => (
            <View
              key={item.id}
              style={[styles.historyChip, item.id === room?.id && styles.historyChipActive]}
            >
              <Text style={styles.historyChipText}>
                {(item.caseSubject ?? 'Case').slice(0, 18)} · {item.queueStatus ?? item.status}
              </Text>
            </View>
          ))}
        </ScrollView>
      ) : null}

      {error ? <Text style={styles.error}>{error}</Text> : null}

      {!disabled && templates.length > 0 ? (
        <ScrollView
          horizontal
          style={styles.templates}
          contentContainerStyle={styles.templatesContent}
          showsHorizontalScrollIndicator={false}
        >
          {templates.map((tpl) => (
            <Pressable
              key={tpl.id}
              style={styles.templateChip}
              disabled={sending}
              onPress={() => void sendText(tpl.bodyText)}
            >
              <Text style={styles.templateChipText}>{tpl.label}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}

      <FlatList
        style={styles.list}
        contentContainerStyle={styles.listContent}
        data={messages}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => {
          const mine = userId != null && item.senderUserId === userId;
          const agent = item.senderRole === 'support' || item.senderRole === 'system';
          return (
            <View
              style={[
                styles.bubble,
                mine ? styles.bubbleMine : agent ? styles.bubbleAgent : styles.bubbleTheirs,
              ]}
            >
              {!mine ? (
                <Text style={styles.sender}>
                  {agent ? 'Support' : (item.sender?.displayName ?? item.senderRole)}
                </Text>
              ) : null}
              {item.imageUrl ? (
                <Image source={{ uri: item.imageUrl }} style={styles.image} />
              ) : null}
              {item.bodyText ? (
                <Text style={[styles.bubbleText, mine && styles.bubbleTextMine]}>
                  {item.bodyText}
                </Text>
              ) : null}
              <Text style={[styles.time, mine && styles.timeMine]}>
                {new Date(item.createdAt).toLocaleTimeString()}
              </Text>
            </View>
          );
        }}
        ListEmptyComponent={
          <Text style={styles.empty}>Describe your issue or tap a quick reply.</Text>
        }
      />

      <View style={styles.composer}>
        <Pressable
          style={[styles.attach, (disabled || sending) && styles.disabled]}
          disabled={disabled || sending}
          onPress={() => void onAttachImage()}
        >
          <Text style={styles.attachText}>Photo</Text>
        </Pressable>
        <TextInput
          style={styles.input}
          value={draft}
          onChangeText={setDraft}
          placeholder={disabled ? 'Case closed — open a new request from Account' : 'Message support…'}
          placeholderTextColor={colors.brand.muted}
          editable={!disabled && !sending}
          multiline
        />
        <Pressable
          style={[styles.send, (disabled || sending || !draft.trim()) && styles.disabled]}
          disabled={disabled || sending || !draft.trim()}
          onPress={() => void sendText(draft)}
        >
          <Text style={styles.sendText}>{sending ? '…' : 'Send'}</Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.brand.surface },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.brand.surface,
  },
  header: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#D6D2CB',
  },
  headerTitle: { ...typography.title, color: colors.brand.ink, fontSize: 18 },
  headerMeta: { ...typography.caption, color: colors.brand.muted, marginTop: 4 },
  whatsapp: {
    alignSelf: 'flex-start',
    marginTop: spacing.sm,
    backgroundColor: '#25D366',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  whatsappText: { color: '#083B1F', fontWeight: '700', fontSize: 13 },
  history: { maxHeight: 44, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#D6D2CB' },
  historyContent: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm, gap: spacing.sm },
  historyChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#E8E4DD',
    marginRight: spacing.sm,
  },
  historyChipActive: { backgroundColor: colors.brand.primary },
  historyChipText: { ...typography.caption, color: colors.brand.ink, fontSize: 11 },
  templates: { maxHeight: 52 },
  templatesContent: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm, gap: spacing.sm },
  templateChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.brand.primary,
    backgroundColor: '#FFFFFF',
    marginRight: spacing.sm,
  },
  templateChipText: { ...typography.caption, color: colors.brand.primary, fontWeight: '600' },
  error: {
    ...typography.caption,
    color: colors.brand.danger,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  list: { flex: 1 },
  listContent: { padding: spacing.md, paddingBottom: spacing.lg },
  empty: { ...typography.body, color: colors.brand.muted, textAlign: 'center', marginTop: 40 },
  bubble: {
    maxWidth: '82%',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: spacing.sm,
  },
  bubbleMine: { alignSelf: 'flex-end', backgroundColor: colors.brand.primary },
  bubbleTheirs: {
    alignSelf: 'flex-start',
    backgroundColor: '#FFFFFF',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#D6D2CB',
  },
  bubbleAgent: {
    alignSelf: 'flex-start',
    backgroundColor: '#E7F0EC',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.brand.primary,
  },
  sender: { ...typography.caption, color: colors.brand.muted, marginBottom: 2 },
  bubbleText: { ...typography.body, color: colors.brand.ink },
  bubbleTextMine: { color: '#FFFFFF' },
  time: { ...typography.caption, color: colors.brand.muted, marginTop: 4, fontSize: 11 },
  timeMine: { color: 'rgba(255,255,255,0.75)' },
  image: {
    width: 180,
    height: 180,
    borderRadius: 10,
    marginBottom: 6,
    backgroundColor: '#E8E4DD',
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
    padding: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#D6D2CB',
    backgroundColor: '#FFFFFF',
  },
  attach: {
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: colors.brand.surface,
  },
  attachText: { ...typography.caption, color: colors.brand.primary, fontWeight: '700' },
  input: {
    flex: 1,
    minHeight: 40,
    maxHeight: 120,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#D6D2CB',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    color: colors.brand.ink,
    ...typography.body,
  },
  send: {
    backgroundColor: colors.brand.primary,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  sendText: { color: '#FFFFFF', fontWeight: '700' },
  disabled: { opacity: 0.45 },
});
