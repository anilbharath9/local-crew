import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';

import { colors, spacing, typography } from '../../../shared/theme/tokens';

type Props = {
  disabled?: boolean;
  onTokenScanned: (qrToken: string) => void;
};

export function QrScanPanel({ disabled, onTokenScanned }: Props) {
  const [permission, requestPermission] = useCameraPermissions();
  const [locked, setLocked] = useState(false);

  const onBarcodeScanned = useCallback(
    (result: BarcodeScanningResult) => {
      if (disabled || locked) return;
      const raw = (result.data ?? '').trim();
      if (!raw) return;
      setLocked(true);
      onTokenScanned(raw);
    },
    [disabled, locked, onTokenScanned],
  );

  if (!permission) {
    return <Text style={styles.hint}>Checking camera permission…</Text>;
  }

  if (!permission.granted) {
    return (
      <View style={styles.permissionBox}>
        <Text style={styles.hint}>Camera access is needed to scan the customer QR code.</Text>
        <Text style={styles.link} onPress={() => void requestPermission()}>
          Grant camera permission
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.cameraWrap}>
      <CameraView
        style={styles.camera}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onBarcodeScanned={disabled || locked ? undefined : onBarcodeScanned}
      />
      <Text style={styles.overlayHint}>
        {locked ? 'QR captured — verifying…' : 'Point at the customer arrival QR'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  cameraWrap: {
    height: 280,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#000',
  },
  camera: {
    flex: 1,
  },
  overlayHint: {
    position: 'absolute',
    bottom: spacing.sm,
    left: spacing.sm,
    right: spacing.sm,
    textAlign: 'center',
    color: '#fff',
    ...typography.caption,
  },
  permissionBox: {
    padding: spacing.md,
    backgroundColor: '#fff',
    borderRadius: 12,
    gap: spacing.sm,
  },
  hint: {
    ...typography.body,
    color: colors.brand.muted,
  },
  link: {
    ...typography.body,
    color: colors.brand.primary,
    fontWeight: '600',
  },
});
