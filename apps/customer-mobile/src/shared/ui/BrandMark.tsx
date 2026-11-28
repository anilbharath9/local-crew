import { Image, StyleSheet, Text, View } from 'react-native';

import { colors } from '../theme/tokens';

const mark = require('../../../assets/brand/mark.jpg');

type Props = {
  size?: number;
  showWordmark?: boolean;
  tone?: 'light' | 'dark';
};

export function BrandMark({ size = 56, showWordmark = false, tone = 'dark' }: Props) {
  const ink = tone === 'light' ? colors.brand.white : colors.brand.ink;
  const muted = tone === 'light' ? '#D7E4DC' : colors.brand.muted;

  return (
    <View style={styles.row} accessibilityRole="image" accessibilityLabel="Local Crew">
      <Image source={mark} style={{ width: size, height: size, borderRadius: size * 0.28 }} />
      {showWordmark ? (
        <View>
          <Text style={[styles.word, { color: ink }]}>Local Crew</Text>
          <Text style={[styles.tag, { color: muted }]}>Home services, done properly</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  word: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  tag: {
    fontSize: 12,
    marginTop: 2,
  },
});
