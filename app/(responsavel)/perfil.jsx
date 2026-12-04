import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Card } from '../../components/Card';
import { EstadoCarregamento } from '../../components/EstadoCarregamento';
import { ScreenHeader } from '../../components/ScreenHeader';
import { SeletorIdioma } from '../../components/SeletorIdioma';
import { colors } from '../../constants/colors';
import { useCarregar } from '../../hooks/useCarregar';
import { sair } from '../../services/auth';
import { buscarUsuario } from '../../services/usuario';
import { formatPhone } from '../../utils/formatters';

export default function ResponsavelPerfilScreen() {
  const { t } = useTranslation('responsavel');
  const { dados: usuario, erro, recarregar } = useCarregar(buscarUsuario);

  const logout = () => {
    sair();
    router.replace('/login');
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <ScreenHeader
          eyebrow={t('perfil.eyebrow')}
          title={t('perfil.titulo')}
          subtitle={t('perfil.subtitulo')}
        />

        {!usuario ? (
          <EstadoCarregamento erro={erro} onTentarNovamente={recarregar} />
        ) : (
          <Card style={styles.card}>
            <View style={styles.avatar}>
              <Ionicons name="person" size={30} color={colors.white} />
            </View>
            <Text style={styles.nome}>{usuario.name}</Text>
            <Text style={styles.meta}>{usuario.email}</Text>
            {usuario.primaryPhoneNumber ? (
              <Text style={styles.meta}>{formatPhone(usuario.primaryPhoneNumber)}</Text>
            ) : null}
          </Card>
        )}

        <Card style={styles.idiomaCard}>
          <Text style={styles.idiomaTitulo}>{t('comum:idioma.titulo')}</Text>
          <Text style={styles.idiomaDescricao}>{t('comum:idioma.descricao')}</Text>
          <SeletorIdioma style={styles.idiomaSeletor} />
        </Card>

        <TouchableOpacity style={styles.logout} onPress={logout}>
          <Ionicons name="log-out-outline" size={18} color={colors.error} />
          <Text style={styles.logoutText}>{t('perfil.sair')}</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 28 },
  card: { alignItems: 'center', paddingVertical: 24, gap: 4 },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  nome: { fontSize: 18, fontWeight: '700', color: colors.text },
  meta: { fontSize: 13, color: colors.textSecondary },
  idiomaCard: { gap: 4 },
  idiomaTitulo: { fontSize: 15, fontWeight: '700', color: colors.text },
  idiomaDescricao: { fontSize: 13, color: colors.textSecondary },
  idiomaSeletor: { marginTop: 8 },
  logout: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 20,
    paddingVertical: 14,
  },
  logoutText: { color: colors.error, fontWeight: '700', fontSize: 15 },
});
