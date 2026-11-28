import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { useNavigation, type CompositeNavigationProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useQuery } from '@tanstack/react-query';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CatalogApiError, fetchCategories } from '../../catalog/infrastructure/catalog-api';
import type { CatalogCategory } from '../../catalog/domain/types';
import type { MainTabParamList, RootStackParamList } from '../../../navigation/types';
import { DEFAULT_LOCATION } from '../../search/application/search-defaults';
import { serviceArt } from './serviceArt';

const GREEN = '#0E6B38';
const GREEN_DEEP = '#0B5A2F';
const INK = '#173028';
const MUTED = '#66756E';

type HomeNav = CompositeNavigationProp<
  BottomTabNavigationProp<MainTabParamList, 'Home'>,
  NativeStackNavigationProp<RootStackParamList>
>;

export function HomeScreen() {
  const navigation = useNavigation<HomeNav>();
  const insets = useSafeAreaInsets();
  const query = useQuery({
    queryKey: ['catalog', 'categories'],
    queryFn: fetchCategories,
  });

  const categories = query.data ?? [];

  function openCategory(item: CatalogCategory) {
    navigation.navigate('CategorySearch', {
      categoryId: item.id,
      categorySlug: item.slug,
      categoryName: item.displayName.replace(/^\[DEMO\]\s*/i, ''),
    });
  }

  return (
    <View style={styles.screen}>
      <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
        <Text style={styles.headerTitle}>Services</Text>
        <Text style={styles.headerPlace}>{DEFAULT_LOCATION.label}</Text>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        {query.isLoading ? <ActivityIndicator color={GREEN} style={styles.loader} /> : null}
        {query.isError ? (
          <Text style={styles.error}>
            {query.error instanceof CatalogApiError
              ? query.error.message
              : 'Unable to load services.'}
          </Text>
        ) : null}
        {!query.isLoading && !query.isError && categories.length === 0 ? (
          <Text style={styles.empty}>Services will show here once they are published.</Text>
        ) : null}

        <View style={styles.grid}>
          {categories.map((item) => {
            const title = item.displayName.replace(/^\[DEMO\]\s*/i, '');
            const art = serviceArt(item.slug, item.displayName);
            const words = title.split(/\s+/).filter(Boolean);
            const mark =
              words.length > 1
                ? `${words[0]?.charAt(0) ?? ''}${words[1]?.charAt(0) ?? ''}`.toUpperCase()
                : title.slice(0, 2).toUpperCase();
            return (
              <Pressable
                key={item.id}
                style={styles.service}
                onPress={() => openCategory(item)}
                accessibilityRole="button"
                accessibilityLabel={`See partners for ${title}`}
              >
                <View style={styles.photoWrap}>
                  {art ? (
                    <Image source={art} style={styles.photo} />
                  ) : (
                    <View style={styles.monogram}>
                      <Text style={styles.monogramText}>{mark}</Text>
                    </View>
                  )}
                </View>
                <Text style={styles.serviceName} numberOfLines={2}>
                  {title}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#F7F8F7',
  },
  header: {
    backgroundColor: GREEN,
    paddingHorizontal: 16,
    paddingBottom: 14,
  },
  headerTitle: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '800',
  },
  headerPlace: {
    color: '#E7F6EC',
    fontSize: 13,
    marginTop: 2,
  },
  scroll: {
    paddingTop: 16,
    paddingBottom: 28,
  },
  loader: {
    marginBottom: 12,
  },
  error: {
    color: '#B42318',
    marginHorizontal: 16,
    marginBottom: 8,
  },
  empty: {
    color: MUTED,
    marginHorizontal: 16,
    marginBottom: 8,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 16,
    gap: 12,
  },
  service: {
    width: '31%',
    marginBottom: 8,
  },
  photoWrap: {
    height: 112,
    borderRadius: 16,
    backgroundColor: '#EEF1EF',
    overflow: 'hidden',
  },
  photo: {
    width: '100%',
    height: '100%',
  },
  monogram: {
    flex: 1,
    backgroundColor: '#E7F3EC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  monogramText: {
    color: GREEN_DEEP,
    fontSize: 22,
    fontWeight: '800',
  },
  serviceName: {
    marginTop: 8,
    color: INK,
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '700',
  },
});
