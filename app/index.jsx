import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../constants/colors';
import { carregarIdiomaSalvo } from '../i18n';
import { restaurarSessao } from '../services/auth';
import { buscarUsuario } from '../services/usuario';
import { rotaInicialPorPerfil } from '../utils/responsavel';

export default function Index() {
  useEffect(() => {
    let ativo = true;

    async function verificarSessao() {
      await carregarIdiomaSalvo();
      try {
        const sessao = await restaurarSessao();
        if (!ativo) return;
        if (!sessao.autenticado) {
          router.replace('/login');
          return;
        }
        let role = sessao.role;
        if (!role) {
          try {
            const perfil = await buscarUsuario();
            role = perfil?.role ?? null;
          } catch {
            // fallback para motorista
          }
        }
        if (ativo) {
          router.replace(rotaInicialPorPerfil(role));
        }
      } catch {
        if (ativo) router.replace('/login');
      }
    }

    verificarSessao();
    return () => {
      ativo = false;
    };
  }, []);

  return (
    <View style={styles.container}>
      <View style={styles.logo}>
        <Ionicons name="bus-outline" size={36} color={colors.white} />
      </View>
      <ActivityIndicator size="small" color={colors.primary} style={styles.spinner} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
  logo: {
    width: 72,
    height: 72,
    borderRadius: 18,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  spinner: { marginTop: 20 },
});
