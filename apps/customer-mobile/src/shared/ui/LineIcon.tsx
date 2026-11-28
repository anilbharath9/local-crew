import { StyleSheet, View } from 'react-native';

type Name = 'home' | 'search' | 'bookings' | 'account' | 'calendar' | 'refresh';

type Props = {
  name: Name;
  color: string;
  size?: number;
};

export function LineIcon({ name, color, size = 18 }: Props) {
  if (name === 'home') {
    return (
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'flex-end' }}>
        <View
          style={{
            width: size * 0.62,
            height: size * 0.62,
            borderLeftWidth: 2,
            borderTopWidth: 2,
            borderColor: color,
            transform: [{ rotate: '45deg' }],
            marginBottom: -size * 0.22,
          }}
        />
        <View
          style={{
            width: size * 0.72,
            height: size * 0.42,
            borderWidth: 2,
            borderTopWidth: 0,
            borderColor: color,
          }}
        />
      </View>
    );
  }

  if (name === 'search') {
    return (
      <View style={{ width: size, height: size }}>
        <View
          style={{
            width: size * 0.62,
            height: size * 0.62,
            borderRadius: size,
            borderWidth: 2,
            borderColor: color,
          }}
        />
        <View
          style={{
            position: 'absolute',
            width: size * 0.34,
            height: 2,
            backgroundColor: color,
            right: 0,
            bottom: size * 0.12,
            transform: [{ rotate: '45deg' }],
          }}
        />
      </View>
    );
  }

  if (name === 'bookings') {
    return (
      <View style={{ width: size, height: size, justifyContent: 'center', gap: 3 }}>
        {[0, 1, 2].map((line) => (
          <View key={line} style={{ height: 2, borderRadius: 1, backgroundColor: color }} />
        ))}
      </View>
    );
  }

  if (name === 'account') {
    return (
      <View style={{ width: size, height: size, alignItems: 'center' }}>
        <View
          style={{
            width: size * 0.38,
            height: size * 0.38,
            borderRadius: size,
            borderWidth: 2,
            borderColor: color,
          }}
        />
        <View
          style={{
            width: size * 0.72,
            height: size * 0.36,
            borderTopLeftRadius: size,
            borderTopRightRadius: size,
            borderWidth: 2,
            borderBottomWidth: 0,
            borderColor: color,
            marginTop: 2,
          }}
        />
      </View>
    );
  }

  if (name === 'calendar') {
    return (
      <View
        style={{
          width: size,
          height: size * 0.86,
          borderWidth: 2,
          borderColor: color,
          borderRadius: 3,
          marginTop: 2,
        }}
      >
        <View style={{ height: 2, backgroundColor: color, marginTop: size * 0.22 }} />
      </View>
    );
  }

  return (
    <View
      style={[
        styles.refresh,
        {
          width: size * 0.72,
          height: size * 0.72,
          borderColor: color,
          borderRadius: size,
        },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  refresh: {
    borderWidth: 2,
    borderRightColor: 'transparent',
  },
});
