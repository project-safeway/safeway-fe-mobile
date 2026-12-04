import { useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { Link, router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Input } from '../components/Input';
import { Button } from '../components/Button';
import { SeletorIdioma } from '../components/SeletorIdioma';
import { colors } from '../constants/colors';
import { validateLoginForm } from '../utils/validators';
import { useKeyboardBottomInset } from '../hooks/useKeyboardBottomInset';
import { entrar } from '../services/auth';
import { buscarUsuario } from '../services/usuario';
import { extrairRoleDoJwt, rotaInicialPorPerfil } from '../utils/responsavel';

export default function LoginScreen() {
  const { t } = useTranslation('auth');
  const scrollRef = useRef(null);
  const fieldY = useRef({});
  const keyboardInset = useKeyboardBottomInset();
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);

  const registerFieldY = (key) => (e) => {
    fieldY.current[key] = e.nativeEvent.layout.y;
  };

  const focusField = (key) => () => {
    const y = fieldY.current[key];
    if (typeof y !== 'number') return;
    requestAnimationFrame(() => {
      scrollRef.current?.scrollTo({ y: Math.max(y - 24, 0), animated: true });
    });
  };

  const handleLogin = async () => {
    const result = validateLoginForm({ email, senha });
    setErrors(result.errors);
    if (!result.isValid) return;

    setLoading(true);
    try {
      const login = await entrar(email.trim(), senha);
      let role = extrairRoleDoJwt(login?.accessToken);
      if (!role) {
        try {
          const perfil = await buscarUsuario();
          role = perfil?.role ?? null;
        } catch {
          // fallback para motorista
        }
      }
      router.replace(rotaInicialPorPerfil(role));
    } catch (erro) {
      Alert.alert(t('login.erroEntrar'), erro.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior="padding"
        keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}
      >
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={[
            styles.content,
            { paddingBottom: 28 + (Platform.OS === 'android' ? keyboardInset : 0) },
          ]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
          automaticallyAdjustKeyboardInsets
        >
          <SeletorIdioma compacto style={styles.idioma} />

          <View style={styles.header}>
            <View style={styles.logo}>
              <Ionicons name="bus-outline" size={36} color={colors.white} />
            </View>
            <Text style={styles.title}>{t('login.titulo')}</Text>
            <Text style={styles.subtitle}>{t('login.subtitulo')}</Text>
          </View>

          <View style={styles.form}>
            <View onLayout={registerFieldY('email')}>
              <Input
                label={t('campos.email')}
                placeholder={t('campos.emailPlaceholder')}
                value={email}
                onChangeText={setEmail}
                leftIcon="mail-outline"
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                variant="pill"
                error={errors.email}
                onFocus={focusField('email')}
              />
            </View>
            <View onLayout={registerFieldY('senha')}>
              <Input
                label={t('campos.senha')}
                placeholder={t('login.senhaPlaceholder')}
                value={senha}
                onChangeText={setSenha}
                leftIcon="lock-closed-outline"
                isPassword
                variant="pill"
                error={errors.senha}
                onFocus={focusField('senha')}
              />
            </View>

            <TouchableOpacity
              style={styles.forgot}
              onPress={() => router.push('/forgot-password')}
            >
              <Text style={styles.forgotText}>{t('login.esqueceuSenha')}</Text>
            </TouchableOpacity>
          </View>

          <Button title={t('login.entrar')} onPress={handleLogin} loading={loading} />

          <View style={styles.footer}>
            <View style={styles.dividerRow}>
              <View style={styles.divider} />
              <Text style={styles.dividerText}>{t('login.ou')}</Text>
              <View style={styles.divider} />
            </View>
            <Link href="/register" asChild>
              <Button title={t('login.criarConta')} variant="outline" />
            </Link>
            <Link href="/convite" asChild>
              <Button title={t('login.souResponsavel')} variant="soft" />
            </Link>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  content: { flexGrow: 1, paddingHorizontal: 28, paddingTop: 16 },
  idioma: { alignSelf: 'flex-end', marginBottom: 20 },
  header: { alignItems: 'center', marginBottom: 36 },
  logo: {
    width: 72,
    height: 72,
    borderRadius: 18,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: colors.text,
    textAlign: 'center',
    marginBottom: 10,
  },
  subtitle: {
    fontSize: 15,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 22,
  },
  form: { marginBottom: 20 },
  forgot: { alignSelf: 'flex-end', marginTop: -4 },
  forgotText: {
    fontSize: 13,
    color: colors.textSecondary,
    textDecorationLine: 'underline',
  },
  footer: { marginTop: 16, gap: 16 },
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  divider: { flex: 1, height: 1, backgroundColor: colors.border },
  dividerText: { fontSize: 12, color: colors.textMuted, fontWeight: '600' },
});
