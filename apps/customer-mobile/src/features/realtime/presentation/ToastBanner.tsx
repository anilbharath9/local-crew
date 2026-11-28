import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useAppDispatch, useAppSelector } from '../../../store/hooks';
import { colors, spacing, typography } from '../../../shared/theme/tokens';
import { clearToast } from '../application/toastSlice';

export function ToastBanner() {
  const toast = useAppSelector((state) => state.toast.current);
  const dispatch = useAppDispatch();

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => dispatch(clearToast()), 4500);
    return () => clearTimeout(timer);
  }, [dispatch, toast]);

  if (!toast) return null;

  return (
    <View style={styles.wrap} pointerEvents="box-none">
      <Pressable style={styles.banner} onPress={() => dispatch(clearToast())}>
        <Text style={styles.title}>{toast.title}</Text>
        <Text style={styles.body}>{toast.body}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    top: 52,
    left: spacing.md,
    right: spacing.md,
    zIndex: 100,
  },
  banner: {
    backgroundColor: colors.brand.ink,
    borderRadius: 10,
    padding: spacing.md,
  },
  title: {
    ...typography.caption,
    color: colors.brand.accent,
    fontWeight: '700',
    marginBottom: 2,
  },
  body: {
    ...typography.body,
    color: colors.brand.surface,
  },
});
