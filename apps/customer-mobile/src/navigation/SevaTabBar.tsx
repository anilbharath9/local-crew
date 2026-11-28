import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { LineIcon } from '../shared/ui/LineIcon';

const ICONS = {
  Home: 'home',
  Search: 'search',
  Bookings: 'bookings',
  Account: 'account',
} as const;

export function SevaTabBar({ state, navigation, insets }: BottomTabBarProps) {
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 10) }]}>
      {state.routes.map((route, index) => {
        const focused = state.index === index;
        const onPress = () => {
          const event = navigation.emit({
            type: 'tabPress',
            target: route.key,
            canPreventDefault: true,
          });
          if (!focused && !event.defaultPrevented) {
            navigation.navigate(route.name as never);
          }
        };

        return (
          <Pressable
            key={route.key}
            onPress={onPress}
            accessibilityRole="button"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={route.name}
            style={[styles.item, focused && styles.itemActive]}
          >
            <LineIcon
              name={ICONS[route.name as keyof typeof ICONS] ?? 'home'}
              color={focused ? '#0E6B38' : '#5C6B63'}
              size={16}
            />
            <Text style={[styles.label, focused && styles.labelActive]}>{route.name}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    backgroundColor: '#FFFFFF',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#E6EBE8',
    paddingTop: 8,
    paddingHorizontal: 8,
  },
  item: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 18,
  },
  itemActive: {
    backgroundColor: '#E5F6EB',
  },
  label: {
    color: '#5C6B63',
    fontSize: 13,
    fontWeight: '600',
  },
  labelActive: {
    color: '#0E6B38',
    fontWeight: '800',
  },
});
