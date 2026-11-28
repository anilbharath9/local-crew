import { useMutation, useQuery } from '@tanstack/react-query';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import type { RootStackParamList } from '../../../navigation/types';
import { colors, spacing, typography } from '../../../shared/theme/tokens';
import {
  clearLeadDraft,
  loadLeadDraft,
  saveLeadDraft,
} from '../application/lead-draft-store';
import {
  activeSafetyMessages,
  createIdempotencyKey,
  estimateRemainingSeconds,
  visibleFields,
  type LeadAttachment,
  type QuestionField,
} from '../domain/types';
import {
  attachmentsForApi,
  createLead,
  fetchCategoryDetail,
  LeadsApiError,
  presignLeadAttachment,
} from '../infrastructure/leads-api';

type Props = NativeStackScreenProps<RootStackParamList, 'LeadCreate'>;
type Phase = 'questions' | 'attachments' | 'preview' | 'done';

export function LeadCreateScreen({ route, navigation }: Props) {
  const {
    categoryId,
    categorySlug,
    categoryName,
    listingId,
    partnerDisplayName,
  } = route.params;

  const [answers, setAnswers] = useState<Record<string, unknown>>({});
  const [attachments, setAttachments] = useState<LeadAttachment[]>([]);
  const [stepIndex, setStepIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>('questions');
  const [idempotencyKey] = useState(() => {
    const existing = loadLeadDraft(categorySlug, listingId);
    return existing?.idempotencyKey ?? createIdempotencyKey();
  });
  const [error, setError] = useState<string | null>(null);
  const [createdLeadId, setCreatedLeadId] = useState<string | null>(null);
  const [draftSavedMessage, setDraftSavedMessage] = useState<string | null>(null);
  const [draftRestored, setDraftRestored] = useState(false);
  const [beforeAfterPermission, setBeforeAfterPermission] = useState(false);

  const categoryQuery = useQuery({
    queryKey: ['catalog', 'category', categoryId],
    queryFn: () => fetchCategoryDetail(categoryId),
  });

  const schema = categoryQuery.data?.activePolicy?.questionSchema ?? null;
  const fields = useMemo(() => visibleFields(schema, answers), [schema, answers]);
  const currentField: QuestionField | undefined = fields[stepIndex];
  const etaSeconds = estimateRemainingSeconds(schema, answers, stepIndex);
  const safetyMessages = useMemo(
    () => activeSafetyMessages(schema, answers),
    [schema, answers],
  );

  useEffect(() => {
    if (draftRestored) return;
    const draft = loadLeadDraft(categorySlug, listingId);
    if (!draft) {
      setDraftRestored(true);
      return;
    }
    setAnswers(draft.answers ?? {});
    setAttachments(draft.attachments ?? []);
    setDraftRestored(true);
  }, [categorySlug, draftRestored, listingId]);

  useEffect(() => {
    if (!draftRestored) return;
    saveLeadDraft({
      categoryId,
      categorySlug,
      categoryName,
      listingId,
      partnerDisplayName,
      answers,
      attachments,
      idempotencyKey,
      updatedAt: new Date().toISOString(),
    });
  }, [
    answers,
    attachments,
    categoryId,
    categoryName,
    categorySlug,
    draftRestored,
    idempotencyKey,
    listingId,
    partnerDisplayName,
  ]);

  const photosAllowed = schema?.allowPhotos !== false;

  function goAfterQuestions() {
    setPhase(photosAllowed ? 'attachments' : 'preview');
  }

  // If answers change and hide the current step, clamp index.
  useEffect(() => {
    if (phase !== 'questions') return;
    if (fields.length === 0) {
      goAfterQuestions();
      return;
    }
    if (stepIndex >= fields.length) {
      setStepIndex(Math.max(fields.length - 1, 0));
    }
  }, [fields.length, phase, photosAllowed, stepIndex]);

  const submitMutation = useMutation({
    mutationFn: async (submitNow: boolean) => {
      const needsPermission =
        schema?.beforeAfterMediaRequiresPermission === true && attachments.length > 0;
      if (needsPermission && !beforeAfterPermission) {
        throw new LeadsApiError(
          400,
          'Please confirm permission to share before/after media before submitting.',
        );
      }
      return createLead(
        {
          categoryId,
          listingId,
          answers,
          attachments: attachmentsForApi(attachments),
          beforeAfterMediaPermission: needsPermission ? true : undefined,
          submit: submitNow,
        },
        idempotencyKey,
      );
    },
    onSuccess: (result, submitNow) => {
      setCreatedLeadId(result.id);
      if (submitNow) {
        clearLeadDraft(categorySlug, listingId);
        setPhase('done');
        return;
      }
      setDraftSavedMessage('Draft saved on server. Idempotency key reused on retry.');
    },
    onError: (err) => {
      setError(err instanceof LeadsApiError ? err.message : 'Unable to save lead.');
    },
  });

  async function onPickImage() {
    setError(null);
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setError('Photo library permission is required to attach images.');
      return;
    }

    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 1,
      allowsMultipleSelection: false,
    });
    if (picked.canceled || !picked.assets[0]) return;

    try {
      const asset = picked.assets[0];
      const manipulated = await ImageManipulator.manipulateAsync(
        asset.uri,
        [{ resize: { width: 1280 } }],
        { compress: 0.8, format: ImageManipulator.SaveFormat.JPEG },
      );
      const info = await FileSystem.getInfoAsync(manipulated.uri);
      const fileSizeBytes =
        info.exists && 'size' in info && typeof info.size === 'number' ? info.size : 400_000;

      const presign = await presignLeadAttachment({
        mimeType: 'image/jpeg',
        fileSizeBytes,
        fileName: `lead-${categorySlug}.jpg`,
      });

      const put = await FileSystem.uploadAsync(presign.uploadUrl, manipulated.uri, {
        httpMethod: 'PUT',
        uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
        headers: presign.headers,
      });
      if (put.status < 200 || put.status >= 300) {
        throw new Error(`Upload failed (${put.status})`);
      }

      setAttachments((prev) => [
        ...prev,
        {
          localUri: manipulated.uri,
          storageKey: presign.storageKey,
          publicUrl: presign.publicUrl ?? null,
          mimeType: 'image/jpeg',
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Image upload failed.');
    }
  }

  function setCurrentAnswer(value: unknown) {
    if (!currentField) return;
    setAnswers((prev) => ({ ...prev, [currentField.name]: value }));
  }

  function validateCurrent(): boolean {
    if (!currentField) return true;
    const value = answers[currentField.name];
    if (!currentField.required) return true;
    if (currentField.type === 'boolean') return typeof value === 'boolean';
    if (currentField.type === 'number') return typeof value === 'number' && Number.isFinite(value);
    return typeof value === 'string' && value.trim().length > 0;
  }

  function onNextQuestion() {
    setError(null);
    if (!validateCurrent()) {
      setError('Please answer this question to continue.');
      return;
    }
    const nextVisible = visibleFields(schema, answers);
    if (stepIndex >= nextVisible.length - 1) {
      goAfterQuestions();
      return;
    }
    setStepIndex((idx) => idx + 1);
  }

  function onBack() {
    setError(null);
    if (phase === 'attachments') {
      setPhase('questions');
      setStepIndex(Math.max(fields.length - 1, 0));
      return;
    }
    if (phase === 'preview') {
      setPhase(photosAllowed ? 'attachments' : 'questions');
      if (!photosAllowed) {
        setStepIndex(Math.max(fields.length - 1, 0));
      }
      return;
    }
    if (phase === 'questions' && stepIndex > 0) {
      setStepIndex((idx) => idx - 1);
      return;
    }
    navigation.goBack();
  }

  if (categoryQuery.isLoading || !draftRestored) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={colors.brand.primary} />
      </View>
    );
  }

  if (categoryQuery.isError) {
    return (
      <View style={styles.centered}>
        <Text style={styles.error}>
          {categoryQuery.error instanceof LeadsApiError
            ? categoryQuery.error.message
            : 'Unable to load questionnaire.'}
        </Text>
      </View>
    );
  }

  if (phase === 'done') {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>Lead submitted</Text>
        <Text style={styles.body}>
          Your request for {categoryName}
          {partnerDisplayName ? ` with ${partnerDisplayName}` : ''} is in.
        </Text>
        {createdLeadId ? (
          <Text style={styles.meta}>Lead ID: {createdLeadId}</Text>
        ) : null}
        <Pressable
          style={styles.button}
          onPress={() => navigation.navigate('MainTabs', { screen: 'Bookings' })}
        >
          <Text style={styles.buttonText}>Go to Bookings</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Text style={styles.eyebrow}>{categoryName}</Text>
      <Text style={styles.title}>
        {phase === 'questions'
          ? 'Tell us what you need'
          : phase === 'attachments'
            ? 'Add photos (optional)'
            : 'Preview & submit'}
      </Text>
      {partnerDisplayName ? (
        <Text style={styles.body}>Provider: {partnerDisplayName}</Text>
      ) : null}

      {phase === 'questions' && currentField ? (
        <View>
          <Text style={styles.progress}>
            Question {stepIndex + 1} of {Math.max(fields.length, 1)} · ~{Math.ceil(etaSeconds / 60)} min left
          </Text>
          <Text style={styles.label}>{currentField.label ?? currentField.name}</Text>
          {safetyMessages.length > 0 ? (
            <View style={styles.safetyStack}>
              {safetyMessages.map((item) => (
                <View
                  key={item.id}
                  style={[
                    styles.safetyBanner,
                    item.severity === 'high' && styles.safetyBannerHigh,
                  ]}
                >
                  <Text style={styles.safetyText}>{item.message}</Text>
                </View>
              ))}
            </View>
          ) : null}
          {currentField.type === 'select' ? (
            <View style={styles.chips}>
              {(currentField.options ?? []).map((option) => {
                const selected = answers[currentField.name] === option;
                return (
                  <Pressable
                    key={option}
                    style={[styles.chip, selected && styles.chipSelected]}
                    onPress={() => setCurrentAnswer(option)}
                  >
                    <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                      {option}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
          {currentField.type === 'text' ? (
            <TextInput
              style={styles.input}
              value={typeof answers[currentField.name] === 'string' ? String(answers[currentField.name]) : ''}
              onChangeText={setCurrentAnswer}
              placeholder="Type your answer"
              placeholderTextColor={colors.brand.muted}
              multiline
            />
          ) : null}
          {currentField.type === 'number' ? (
            <TextInput
              style={styles.input}
              value={
                typeof answers[currentField.name] === 'number'
                  ? String(answers[currentField.name])
                  : ''
              }
              onChangeText={(text) => {
                const n = Number(text);
                setCurrentAnswer(text.trim() === '' || Number.isNaN(n) ? undefined : n);
              }}
              keyboardType="numeric"
              placeholder="Enter a number"
              placeholderTextColor={colors.brand.muted}
            />
          ) : null}
          {currentField.type === 'boolean' ? (
            <View style={styles.chips}>
              {[true, false].map((option) => {
                const selected = answers[currentField.name] === option;
                return (
                  <Pressable
                    key={String(option)}
                    style={[styles.chip, selected && styles.chipSelected]}
                    onPress={() => setCurrentAnswer(option)}
                  >
                    <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                      {option ? 'Yes' : 'No'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </View>
      ) : null}

      {phase === 'attachments' ? (
        <View>
          <Text style={styles.body}>Attach photos to help partners understand the job.</Text>
          <Pressable style={styles.secondaryButton} onPress={onPickImage}>
            <Text style={styles.secondaryButtonText}>Add photo</Text>
          </Pressable>
          <View style={styles.thumbs}>
            {attachments.map((item) => (
              <Image
                key={item.storageKey}
                source={{ uri: item.localUri ?? item.publicUrl ?? undefined }}
                style={styles.thumb}
              />
            ))}
          </View>
          {schema?.beforeAfterMediaRequiresPermission ? (
            <Pressable
              style={styles.secondaryButton}
              onPress={() => setBeforeAfterPermission((v) => !v)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: beforeAfterPermission }}
            >
              <Text style={styles.secondaryButtonText}>
                {beforeAfterPermission ? '✓ ' : ''}I permit before/after media capture for this job
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {phase === 'preview' ? (
        <View>
          <Text style={styles.label}>Answers</Text>
          {Object.entries(answers).map(([key, value]) => (
            <Text key={key} style={styles.meta}>
              {key}: {String(value)}
            </Text>
          ))}
          <Text style={styles.label}>Attachments</Text>
          <Text style={styles.meta}>{attachments.length} photo(s)</Text>
          <Text style={styles.meta}>Idempotency key held for retries</Text>
        </View>
      ) : null}

      {draftSavedMessage ? <Text style={styles.meta}>{draftSavedMessage}</Text> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}

      <View style={styles.actions}>
        <Pressable style={styles.secondaryButton} onPress={onBack}>
          <Text style={styles.secondaryButtonText}>Back</Text>
        </Pressable>

        {phase === 'questions' ? (
          <Pressable style={styles.button} onPress={onNextQuestion}>
            <Text style={styles.buttonText}>Continue</Text>
          </Pressable>
        ) : null}

        {phase === 'attachments' ? (
          <Pressable style={styles.button} onPress={() => setPhase('preview')}>
            <Text style={styles.buttonText}>Preview</Text>
          </Pressable>
        ) : null}

        {phase === 'preview' ? (
          <>
            <Pressable
              style={styles.secondaryButton}
              disabled={submitMutation.isPending}
              onPress={() => {
                setError(null);
                submitMutation.mutate(false);
              }}
            >
              <Text style={styles.secondaryButtonText}>
                {submitMutation.isPending ? 'Saving…' : 'Save draft'}
              </Text>
            </Pressable>
            <Pressable
              style={styles.button}
              disabled={submitMutation.isPending}
              onPress={() => {
                setError(null);
                submitMutation.mutate(true);
              }}
            >
              {submitMutation.isPending ? (
                <ActivityIndicator color={colors.brand.surface} />
              ) : (
                <Text style={styles.buttonText}>Submit lead</Text>
              )}
            </Pressable>
          </>
        ) : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.brand.surface,
    padding: spacing.lg,
  },
  container: {
    flexGrow: 1,
    backgroundColor: colors.brand.surface,
    padding: spacing.lg,
  },
  safetyStack: {
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  safetyBanner: {
    backgroundColor: '#FFF4E5',
    borderColor: '#E0A800',
    borderWidth: 1,
    borderRadius: 8,
    padding: spacing.sm,
  },
  safetyBannerHigh: {
    backgroundColor: '#FDECEC',
    borderColor: '#C62828',
  },
  safetyText: {
    ...typography.body,
    color: colors.brand.ink,
  },
  eyebrow: {
    ...typography.caption,
    color: colors.brand.primary,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: spacing.xs,
  },
  title: {
    ...typography.title,
    color: colors.brand.ink,
    marginBottom: spacing.sm,
  },
  body: {
    ...typography.body,
    color: colors.brand.muted,
    marginBottom: spacing.md,
  },
  progress: {
    ...typography.caption,
    color: colors.brand.muted,
    marginBottom: spacing.md,
  },
  label: {
    ...typography.body,
    fontWeight: '700',
    color: colors.brand.ink,
    marginBottom: spacing.sm,
  },
  input: {
    borderWidth: 1,
    borderColor: '#C9D1CC',
    borderRadius: 8,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 4,
    fontSize: 16,
    color: colors.brand.ink,
    backgroundColor: '#fff',
    minHeight: 48,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  chip: {
    borderWidth: 1,
    borderColor: '#C9D1CC',
    borderRadius: 8,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: '#fff',
  },
  chipSelected: {
    borderColor: colors.brand.primary,
    backgroundColor: '#E7F0EC',
  },
  chipText: {
    ...typography.body,
    color: colors.brand.ink,
  },
  chipTextSelected: {
    color: colors.brand.primary,
    fontWeight: '700',
  },
  thumbs: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  thumb: {
    width: 72,
    height: 72,
    borderRadius: 8,
    backgroundColor: '#C9D1CC',
  },
  meta: {
    ...typography.caption,
    color: colors.brand.muted,
    marginBottom: spacing.xs,
  },
  error: {
    ...typography.caption,
    color: colors.brand.danger,
    marginVertical: spacing.md,
  },
  actions: {
    marginTop: spacing.lg,
    gap: spacing.sm,
  },
  button: {
    backgroundColor: colors.brand.primary,
    borderRadius: 8,
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  buttonText: {
    color: colors.brand.surface,
    fontSize: 16,
    fontWeight: '600',
  },
  secondaryButton: {
    borderWidth: 1,
    borderColor: colors.brand.primary,
    borderRadius: 8,
    paddingVertical: spacing.md,
    alignItems: 'center',
    backgroundColor: '#fff',
  },
  secondaryButtonText: {
    color: colors.brand.primary,
    fontSize: 16,
    fontWeight: '600',
  },
});
