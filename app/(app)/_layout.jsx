import { useRef } from 'react';
import { Animated, View, Text, StyleSheet, Pressable } from 'react-native';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BarraRotaAtiva } from '../../components/BarraRotaAtiva';
import { colors } from '../../constants/colors';
import { ChamadaProvider } from '../../contexts/ChamadaContext';
import { FinanceiroProvider } from '../../contexts/FinanceiroContext';
import { useNotificacoesPush } from '../../hooks/useNotificacoesPush';

const tabs = [
  { name: 'index', title: 'Início', icon: 'home-outline', iconFocused: 'home' },
  { name: 'itinerarios', title: 'Rotas', icon: 'map-outline', iconFocused: 'map' },
  { name: 'assistente', title: 'IA', icon: 'mic-outline', iconFocused: 'mic', central: true },
  { name: 'alunos', title: 'Alunos', icon: 'school-outline', iconFocused: 'school' },
  { name: 'financeiro', title: 'Financeiro', icon: 'wallet-outline', iconFocused: 'wallet' },
];

function BotaoCentralIA({ onPress, accessibilityState, accessibilityLabel }) {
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
      accessibilityLabel={accessibilityLabel || 'Assistente IA'}
      accessibilityState={accessibilityState}
    >
      <Animated.View style={[styles.centralHalo, focado && styles.centralHaloAtivo, { transform: [{ scale }] }]}>
        <View style={[styles.centralCirculo, focado && styles.centralCirculoAtivo]}>
          <Ionicons name="mic" size={24} color={colors.white} />
        </View>
      </Animated.View>
      <Text style={[styles.centralLabel, focado && styles.centralLabelAtivo]}>IA</Text>
    </Pressable>
  );
}

export default function AppLayout() {
  useNotificacoesPush();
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
                  title: tab.title,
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
                title: 'Perfil',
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
    justifyContent: 'flex-end',
    top: -16,
  },
  centralHalo: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 4,
  },
  centralHaloAtivo: {
    backgroundColor: colors.primaryHalo,
  },
  centralCirculo: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.primaryDark,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 6,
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
