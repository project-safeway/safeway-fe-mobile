import { Stack } from 'expo-router';
import { colors } from '../../../constants/colors';

export const unstable_settings = {
  anchor: 'index',
};

export default function AlunosLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
      }}
    />
  );
}
