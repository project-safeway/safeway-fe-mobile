import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { colors } from '../../constants/colors';
import { useNotificacoesPush } from '../../hooks/useNotificacoesPush';

const tabs = [
  { name: 'index', titulo: 'abas.hoje', icon: 'bus-outline', iconFocused: 'bus' },
  { name: 'frequencia', titulo: 'abas.frequencia', icon: 'calendar-outline', iconFocused: 'calendar' },
  { name: 'mensalidades', titulo: 'abas.mensalidades', icon: 'wallet-outline', iconFocused: 'wallet' },
  { name: 'perfil', titulo: 'abas.perfil', icon: 'person-outline', iconFocused: 'person' },
];

export default function ResponsavelLayout() {
  useNotificacoesPush();
  const { t } = useTranslation('responsavel');
  const insets = useSafeAreaInsets();
  const bottomPad = Math.max(insets.bottom, 8);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.tabInactive,
        tabBarStyle: {
          backgroundColor: colors.white,
          borderTopColor: colors.border,
          borderTopWidth: 1,
          height: 60 + bottomPad,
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
            title: t(tab.titulo),
            tabBarIcon: ({ color, focused, size }) => (
              <Ionicons
                name={focused ? tab.iconFocused : tab.icon}
                size={size ?? 22}
                color={color}
              />
            ),
          }}
        />
      ))}
    </Tabs>
  );
}
