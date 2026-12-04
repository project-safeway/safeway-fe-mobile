import { useRef } from 'react';
import { Animated, View, Text, StyleSheet, Pressable } from 'react-native';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { BarraRotaAtiva } from '../../components/BarraRotaAtiva';
import { colors } from '../../constants/colors';
import { ChamadaProvider } from '../../contexts/ChamadaContext';
import { FinanceiroProvider } from '../../contexts/FinanceiroContext';
import { useNotificacoesPush } from '../../hooks/useNotificacoesPush';

const tabs = [
  { name: 'index', chaveTitulo: 'abas.inicio', icon: 'home-outline', iconFocused: 'home' },
  { name: 'itinerarios', chaveTitulo: 'abas.rotas', icon: 'map-outline', iconFocused: 'map' },
  { name: 'assistente', chaveTitulo: 'abas.ia', icon: 'mic-outline', iconFocused: 'mic', central: true },
  { name: 'alunos', chaveTitulo: 'abas.alunos', icon: 'school-outline', iconFocused: 'school' },
  { name: 'financeiro', chaveTitulo: 'abas.financeiro', icon: 'wallet-outline', iconFocused: 'wallet' },
];

function BotaoCentralIA({ onPress, accessibilityState, accessibilityLabel }) {
  const { t } = useTranslation('inicio');
  const focado = Boolean(accessibilityState?.selected);
  const scale = useRef(new Animated.Value(1)).current;

  const animar = (toValue) => {
    Animated.spring(scale, {
      toValue,
      useNativeDriver: true,
      speed: 36,
      bounciness: 8,
    }).start();
  };

  return (
    <Pressable
      style={styles.centralWrap}
      onPress={onPress}
      onPressIn={() => animar(0.9)}
      onPressOut={() => animar(1)}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || t('abas.assistenteA11y')}
      accessibilityState={accessibilityState}
    >
      <Animated.View
        style={[styles.centralCirculo, focado && styles.centralCirculoAtivo, { transform: [{ scale }] }]}
      >
        <Ionicons name="mic" size={20} color={colors.white} />
      </Animated.View>
      <Text style={[styles.centralLabel, focado && styles.centralLabelAtivo]}>{t('abas.ia')}</Text>
    </Pressable>
  );
}

export default function AppLayout() {
  useNotificacoesPush();
  const { t } = useTranslation('inicio');
  const insets = useSafeAreaInsets();
  const bottomPad = Math.max(insets.bottom, 10);
  const tabBarHeight = 62 + bottomPad;

  return (
    <FinanceiroProvider>
      <ChamadaProvider>
        <View style={styles.container}>
          <Tabs
            backBehavior="history"
            screenOptions={{
              headerShown: false,
              tabBarActiveTintColor: colors.primary,
              tabBarInactiveTintColor: colors.tabInactive,
              tabBarStyle: {
                backgroundColor: colors.white,
                borderTopColor: colors.border,
                borderTopWidth: 1,
                height: tabBarHeight,
                paddingTop: 6,
                paddingBottom: bottomPad,
                shadowColor: colors.shadow,
                shadowOffset: { width: 0, height: -4 },
                shadowOpacity: 0.06,
                shadowRadius: 12,
                elevation: 8,
              },
              tabBarLabelStyle: {
                fontSize: 11,
                fontWeight: '700',
              },
            }}
          >
            {tabs.map((tab) => (
              <Tabs.Screen
                key={tab.name}
                name={tab.name}
                options={{
                  title: t(tab.chaveTitulo),
                  ...(tab.central
                    ? {
                        tabBarButton: (props) => <BotaoCentralIA {...props} />,
                      }
                    : {
                        tabBarIcon: ({ color, focused, size }) => (
                          <Ionicons
                            name={focused ? tab.iconFocused : tab.icon}
                            size={size ?? 22}
                            color={color}
                          />
                        ),
                      }),
                }}
              />
            ))}
            <Tabs.Screen
              name="perfil"
              options={{
                title: t('abas.perfil'),
                tabBarButton: () => null,
                tabBarItemStyle: { display: 'none' },
              }}
            />
          </Tabs>
          <BarraRotaAtiva bottomOffset={tabBarHeight} />
        </View>
      </ChamadaProvider>
    </FinanceiroProvider>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  centralWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centralCirculo: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.primaryDark,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 3,
  },
  centralCirculoAtivo: {
    backgroundColor: colors.primaryDark,
  },
  centralLabel: {
    marginTop: 2,
    fontSize: 11,
    fontWeight: '800',
    color: colors.tabInactive,
  },
  centralLabelAtivo: {
    color: colors.primaryDark,
  },
});
