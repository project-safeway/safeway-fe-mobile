import { Stack } from 'expo-router';
import { colors } from '../../../constants/colors';

export const unstable_settings = {
  initialRouteName: 'index',
};

export default function PerfilLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
      }}
    />
  );
}
