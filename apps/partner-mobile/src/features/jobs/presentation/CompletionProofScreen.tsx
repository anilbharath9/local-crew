import { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImageManipulator from 'expo-image-manipulator';
import * as FileSystem from 'expo-file-system/legacy';
import { useMutation, useQueryClient } from '@tanstack/react-query';

import { colors, spacing, typography } from '../../../shared/theme/tokens';
import {
  JobsApiError,
  presignCompletionProof,
  transitionBooking,
  uploadCompletionProof,
} from '../infrastructure/jobs-api';
import type { JobsStackParamList } from './jobs-navigation.types';

type Props = NativeStackScreenProps<JobsStackParamList, 'CompletionProof'>;

export function CompletionProofScreen({ route, navigation }: Props) {
  const { bookingId } = route.params;
  const cameraRef = useRef<CameraView>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [previewUri, setPreviewUri] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const queryClient = useQueryClient();

  const upload = useMutation({
    mutationFn: async (localUri: string) => {
      const info = await FileSystem.getInfoAsync(localUri);
      const fileSizeBytes =
        info.exists && 'size' in info && typeof info.size === 'number' ? info.size : 500_000;

      const cropped = await ImageManipulator.manipulateAsync(
        localUri,
        [{ resize: { width: 1280 } }],
        { compress: 0.8, format: ImageManipulator.SaveFormat.JPEG },
      );

      const croppedInfo = await FileSystem.getInfoAsync(cropped.uri);
      const croppedSize =
        croppedInfo.exists && 'size' in croppedInfo && typeof croppedInfo.size === 'number'
          ? croppedInfo.size
          : fileSizeBytes;

      const presign = await presignCompletionProof({
        mimeType: 'image/jpeg',
        fileSizeBytes: croppedSize,
        fileName: `completion-${bookingId}.jpg`,
      });

      const put = await FileSystem.uploadAsync(presign.uploadUrl, cropped.uri, {
        httpMethod: 'PUT',
        uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
        headers: presign.headers,
      });
      if (put.status < 200 || put.status >= 300) {
        throw new Error(`Upload to storage failed (${put.status})`);
      }

      const imageUrl =
        presign.publicUrl ??
        `https://storage.localcrew.local/${presign.storageKey}`;

      await uploadCompletionProof(bookingId, {
        imageUrl,
        storageKey: presign.storageKey,
      });

      // After proof exists, partner can mark SERVICE_MARKED_COMPLETE from Active Job.
      // Optionally advance here if they confirm — leave transition on Active Job for clarity.
      return imageUrl;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['booking', bookingId] });
      await queryClient.invalidateQueries({ queryKey: ['partner-jobs'] });
      navigation.navigate('ActiveJob', { bookingId });
    },
    onError: (err) => {
      setError(err instanceof JobsApiError || err instanceof Error ? err.message : 'Upload failed');
    },
  });

  const capture = async () => {
    setError(null);
    try {
      const photo = await cameraRef.current?.takePictureAsync({
        quality: 0.85,
        skipProcessing: false,
      });
      if (!photo?.uri) {
        setError('Could not capture photo');
        return;
      }
      setPreviewUri(photo.uri);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Camera capture failed');
    }
  };

  if (!permission) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={colors.brand.primary} />
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <View style={styles.centered}>
        <Text style={styles.body}>Camera access is required for completion proof photos.</Text>
        <Pressable style={styles.button} onPress={() => void requestPermission()}>
          <Text style={styles.buttonText}>Grant camera permission</Text>
        </Pressable>
      </View>
    );
  }

  if (previewUri) {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>Review proof photo</Text>
        <Image source={{ uri: previewUri }} style={styles.preview} />
        <Pressable
          style={[styles.button, upload.isPending && styles.buttonDisabled]}
          disabled={upload.isPending}
          onPress={() => upload.mutate(previewUri)}
        >
          <Text style={styles.buttonText}>
            {upload.isPending ? 'Uploading…' : 'Upload & save proof'}
          </Text>
        </Pressable>
        <Pressable
          style={styles.secondary}
          disabled={upload.isPending}
          onPress={() => setPreviewUri(null)}
        >
          <Text style={styles.secondaryText}>Retake</Text>
        </Pressable>
        {upload.isPending ? <ActivityIndicator color={colors.brand.primary} /> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Completion proof</Text>
      <Text style={styles.body}>Capture a clear photo of completed work, then crop/upload.</Text>
      <CameraView ref={cameraRef} style={styles.camera} facing="back" />
      <Pressable style={styles.button} onPress={() => void capture()}>
        <Text style={styles.buttonText}>Capture photo</Text>
      </Pressable>
      <Pressable
        style={styles.secondary}
        onPress={() =>
          void (async () => {
            try {
              setError(null);
              const result = await transitionBooking(bookingId, 'SERVICE_MARKED_COMPLETE');
              if (result.queued) {
                setError(result.message);
                return;
              }
              navigation.navigate('ActiveJob', { bookingId });
            } catch (err) {
              setError(
                err instanceof JobsApiError
                  ? err.message
                  : 'Mark complete requires an uploaded proof first',
              );
            }
          })()
        }
      >
        <Text style={styles.secondaryText}>Already uploaded? Try mark complete</Text>
      </Pressable>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.brand.surface,
    padding: spacing.lg,
    gap: spacing.md,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    padding: spacing.lg,
    gap: spacing.md,
    backgroundColor: colors.brand.surface,
  },
  title: {
    ...typography.title,
    color: colors.brand.ink,
  },
  body: {
    ...typography.body,
    color: colors.brand.muted,
  },
  camera: {
    flex: 1,
    minHeight: 320,
    borderRadius: 12,
    overflow: 'hidden',
  },
  preview: {
    flex: 1,
    minHeight: 320,
    borderRadius: 12,
    backgroundColor: '#000',
  },
  button: {
    backgroundColor: colors.brand.primary,
    borderRadius: 10,
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  buttonDisabled: {
    opacity: 0.45,
  },
  buttonText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 16,
  },
  secondary: {
    alignItems: 'center',
    paddingVertical: spacing.sm,
  },
  secondaryText: {
    color: colors.brand.primary,
    fontWeight: '600',
  },
  error: {
    ...typography.body,
    color: colors.brand.danger,
  },
});
