import * as FileSystem from 'expo-file-system/legacy';
import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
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
import type { ChatMessage, ChatRoom } from '../domain/types';
import {
  ChatApiError,
  fetchChatMessages,
  openChatRoom,
  presignChatImage,
  sendChatMessage,
} from '../infrastructure/chat-api';

type Props = NativeStackScreenProps<RootStackParamList, 'Chat'>;

const SOCKET_JOIN_ROOM = 'join_room';
const SOCKET_CHAT_MESSAGE = 'chat_message';
const SOCKET_CHAT_ROOM_DISABLED = 'chat_room_disabled';
const SOCKET_CHAT_ERROR = 'chat_error';

export function ChatScreen({ route }: Props) {
  const { leadId, bookingId, partnerId, title } = route.params;
  const userId = useAppSelector((s) => s.auth.user?.id ?? null);

  const [room, setRoom] = useState<ChatRoom | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const socketRef = useRef<Socket | null>(null);
  const roomIdRef = useRef<string | null>(null);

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
        const opened = await openChatRoom({ leadId, bookingId, partnerId });
        if (cancelled) return;
        setRoom(opened);
        roomIdRef.current = opened.id;

        const page = await fetchChatMessages(opened.id);
        if (cancelled) return;
        // API returns newest page first — reverse for chronological list
        mergeMessages([...page.items].reverse());
        setNextCursor(page.nextCursor);

        const token = await getAccessToken();
        if (!token || cancelled) return;

        const socket = io(getSocketBaseUrl(), {
          transports: ['websocket'],
          auth: { token },
          autoConnect: true,
        });
        socketRef.current = socket;

        socket.on('connect', () => {
          socket.emit(SOCKET_JOIN_ROOM, {
            roomId: opened.id,
            leadId,
            bookingId,
            partnerId,
          });
        });

        socket.on(SOCKET_CHAT_MESSAGE, (payload: ChatMessage | { message: ChatMessage }) => {
          const msg = 'message' in payload ? payload.message : payload;
          if (msg?.roomId === opened.id) {
            mergeMessages([msg]);
          }
        });

        socket.on(SOCKET_CHAT_ROOM_DISABLED, () => {
          setRoom((prev) => (prev ? { ...prev, status: 'disabled' } : prev));
        });

        socket.on(SOCKET_CHAT_ERROR, (payload: { message?: string }) => {
          if (payload?.message) setError(payload.message);
        });
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof ChatApiError ? err.message : 'Unable to open chat.');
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
  }, [bookingId, leadId, mergeMessages, partnerId]);

  async function loadOlder() {
    if (!room || !nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await fetchChatMessages(room.id, nextCursor);
      mergeMessages([...page.items].reverse());
      setNextCursor(page.nextCursor);
    } catch (err) {
      setError(err instanceof ChatApiError ? err.message : 'Failed to load older messages.');
    } finally {
      setLoadingMore(false);
    }
  }

  async function onSend() {
    if (!room || disabled || sending) return;
    const text = draft.trim();
    if (!text) return;

    setSending(true);
    setError(null);
    try {
      const sent = await sendChatMessage(room.id, { bodyText: text });
      mergeMessages([sent]);
      setDraft('');
    } catch (err) {
      setError(err instanceof ChatApiError ? err.message : 'Failed to send message.');
    } finally {
      setSending(false);
    }
  }

  async function onAttachImage() {
    if (!room || disabled || sending) return;

    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setError('Photo library permission is required to share images.');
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
      const asset = picked.assets[0];
      const manipulated = await ImageManipulator.manipulateAsync(
        asset.uri,
        [{ resize: { width: 1280 } }],
        { compress: 0.8, format: ImageManipulator.SaveFormat.JPEG },
      );
      const info = await FileSystem.getInfoAsync(manipulated.uri);
      const size =
        info.exists && 'size' in info && typeof info.size === 'number' ? info.size : 0;

      const presign = await presignChatImage({
        mimeType: 'image/jpeg',
        fileSizeBytes: size || 200_000,
        fileName: `chat-${Date.now()}.jpg`,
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
        bodyText: draft.trim() || undefined,
        imageUrl: presign.publicUrl ?? undefined,
        imageStorageKey: presign.storageKey,
      });
      mergeMessages([sent]);
      setDraft('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Image share failed.');
    } finally {
      setSending(false);
    }
  }

  const header = useMemo(
    () => title ?? (bookingId ? 'Booking chat' : 'Lead chat'),
    [bookingId, title],
  );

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
        <Text style={styles.headerTitle}>{header}</Text>
        {disabled ? (
          <Text style={styles.disabledBanner}>Chat closed — this lead/booking ended.</Text>
        ) : (
          <Text style={styles.headerMeta}>Phone numbers stay private unless you type them.</Text>
        )}
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <FlatList
        style={styles.list}
        contentContainerStyle={styles.listContent}
        data={messages}
        keyExtractor={(item) => item.id}
        onEndReachedThreshold={0.2}
        ListHeaderComponent={
          nextCursor ? (
            <Pressable style={styles.loadOlder} onPress={() => void loadOlder()} disabled={loadingMore}>
              <Text style={styles.loadOlderText}>
                {loadingMore ? 'Loading…' : 'Load earlier messages'}
              </Text>
            </Pressable>
          ) : undefined
        }
        renderItem={({ item }) => {
          const mine = userId != null && item.senderUserId === userId;
          return (
            <View style={[styles.bubble, mine ? styles.bubbleMine : styles.bubbleTheirs]}>
              {!mine ? (
                <Text style={styles.sender}>
                  {item.sender?.displayName ?? item.senderRole}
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
        ListEmptyComponent={<Text style={styles.empty}>No messages yet. Say hello.</Text>}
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
          placeholder={disabled ? 'Chat disabled' : 'Message…'}
          placeholderTextColor={colors.brand.muted}
          editable={!disabled && !sending}
          multiline
        />
        <Pressable
          style={[styles.send, (disabled || sending || !draft.trim()) && styles.disabled]}
          disabled={disabled || sending || !draft.trim()}
          onPress={() => void onSend()}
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
  disabledBanner: {
    ...typography.caption,
    color: colors.brand.danger,
    marginTop: 4,
    fontWeight: '600',
  },
  error: {
    ...typography.caption,
    color: colors.brand.danger,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  list: { flex: 1 },
  listContent: { padding: spacing.md, paddingBottom: spacing.lg },
  loadOlder: {
    alignSelf: 'center',
    paddingVertical: spacing.sm,
    marginBottom: spacing.sm,
  },
  loadOlderText: { ...typography.caption, color: colors.brand.primary, fontWeight: '600' },
  empty: { ...typography.body, color: colors.brand.muted, textAlign: 'center', marginTop: 40 },
  bubble: {
    maxWidth: '82%',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: spacing.sm,
  },
  bubbleMine: {
    alignSelf: 'flex-end',
    backgroundColor: colors.brand.primary,
  },
  bubbleTheirs: {
    alignSelf: 'flex-start',
    backgroundColor: '#FFFFFF',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#D6D2CB',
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
