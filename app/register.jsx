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
import { Checkbox } from '../components/Checkbox';
import { DocumentoLegalModal } from '../components/DocumentoLegalModal';
import { colors } from '../constants/colors';
import { validateRegisterForm, validatePassword, isValidPhone, validatePlaca } from '../utils/validators';
import { maskPhone, maskPlaca } from '../utils/formatters';
import { useKeyboardBottomInset } from '../hooks/useKeyboardBottomInset';
import { cadastrar } from '../services/auth';

export default function RegisterScreen() {
  const { t } = useTranslation('auth');
  const scrollRef = useRef(null);
  const fieldY = useRef({});
  const keyboardInset = useKeyboardBottomInset();
  const [form, setForm] = useState({
    nome: '',
    email: '',
    senha: '',
    telefone: '',
    placa: '',
    modelo: '',
    capacidade: '',
    aceiteTermos: true,
  });
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [documentoLegal, setDocumentoLegal] = useState(null);

  const registerFieldY = (key) => (event) => {
    fieldY.current[key] = event.nativeEvent.layout.y;
  };

  const focusField = (key) => () => {
    const y = fieldY.current[key];
    if (typeof y !== 'number') return;
    requestAnimationFrame(() => {
      scrollRef.current?.scrollTo({
        y: Math.max(y - 20, 0),
        animated: true,
      });
    });
  };

  const updateField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const handleSenhaChange = (value) => {
    updateField('senha', value);
    if (value.length > 0) {
      const result = validatePassword(value, {
        minLength: 6,
        requireSpecialChars: true,
        requireUppercase: true,
        requireLowercase: true,
      });
      setErrors((prev) => ({
        ...prev,
        senha: result.isValid ? undefined : result.message,
      }));
    }
  };

  const handleTelefoneChange = (value) => {
    const masked = maskPhone(value);
    updateField('telefone', masked);
    const clean = masked.replace(/\D/g, '');
    if (clean.length >= 10) {
      setErrors((prev) => ({
        ...prev,
        telefone: isValidPhone(masked) ? undefined : t('cadastro.telefoneInvalido'),
      }));
    }
  };

  const handlePlacaChange = (value) => {
    const masked = maskPlaca(value);
    updateField('placa', masked);
    if (masked.replace('-', '').length >= 7) {
      const result = validatePlaca(masked);
      setErrors((prev) => ({
        ...prev,
        placa: result.isValid ? undefined : result.message,
      }));
    }
  };

  const handleSubmit = async () => {
    const result = validateRegisterForm(form);
    setErrors(result.errors);
    if (!result.isValid) return;

    setLoading(true);
    try {
      await cadastrar({
        name: form.nome.trim(),
        email: form.email.trim(),
        password: form.senha,
        phoneNumber: form.telefone.replace(/\D/g, ''),
        transport: {
          licensePlate: form.placa.replace(/[^A-Za-z0-9]/g, '').toUpperCase(),
          model: form.modelo.trim(),
          capacity: Number(form.capacidade),
        },
      });
      Alert.alert(t('cadastro.sucessoTitulo'), t('cadastro.sucessoMensagem'), [
        { text: t('cadastro.entrar'), onPress: () => router.replace('/login') },
      ]);
    } catch (erro) {
      Alert.alert(t('cadastro.erroCadastrar'), erro.message);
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
        <View style={styles.topBar}>
          <TouchableOpacity
            style={styles.backBtn}
            onPress={() => router.back()}
            accessibilityLabel={t('comum:acoes.voltar')}
          >
            <Ionicons name="arrow-back" size={20} color={colors.text} />
          </TouchableOpacity>
          <Text style={styles.topTitle}>{t('cadastro.tituloTopo')}</Text>
          <View style={styles.backBtnPlaceholder} />
        </View>

        <ScrollView
          ref={scrollRef}
          contentContainerStyle={[
            styles.content,
            { paddingBottom: 140 + (Platform.OS === 'android' ? keyboardInset : 0) },
          ]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
          automaticallyAdjustKeyboardInsets
        >
          <Text style={styles.heading}>{t('cadastro.titulo')}</Text>
          <Text style={styles.subheading}>{t('cadastro.subtitulo')}</Text>

          <View onLayout={registerFieldY('nome')}>
            <Input
              label={t('cadastro.nome')}
              placeholder={t('cadastro.nomePlaceholder')}
              value={form.nome}
              onChangeText={(v) => updateField('nome', v)}
              leftIcon="person-outline"
              error={errors.nome}
              onFocus={focusField('nome')}
            />
          </View>
          <View onLayout={registerFieldY('email')}>
            <Input
              label={t('campos.email')}
              placeholder={t('campos.emailPlaceholder')}
              value={form.email}
              onChangeText={(v) => updateField('email', v)}
              leftIcon="mail-outline"
              keyboardType="email-address"
              autoCapitalize="none"
              error={errors.email}
              onFocus={focusField('email')}
            />
          </View>
          <View onLayout={registerFieldY('senha')}>
            <Input
              label={t('campos.senha')}
              placeholder={t('cadastro.senhaPlaceholder')}
              value={form.senha}
              onChangeText={handleSenhaChange}
              leftIcon="lock-closed-outline"
              isPassword
              error={errors.senha}
              onFocus={focusField('senha')}
            />
          </View>
          <View onLayout={registerFieldY('telefone')}>
            <Input
              label={t('campos.telefone')}
              placeholder={t('campos.telefonePlaceholder')}
              value={form.telefone}
              onChangeText={handleTelefoneChange}
              leftIcon="call-outline"
              keyboardType="phone-pad"
              error={errors.telefone}
              onFocus={focusField('telefone')}
            />
          </View>
          <View onLayout={registerFieldY('placa')}>
            <Input
              label={t('cadastro.placa')}
              placeholder="ABC1D23"
              value={form.placa}
              onChangeText={handlePlacaChange}
              leftIcon="car-outline"
              autoCapitalize="characters"
              error={errors.placa}
              onFocus={focusField('placa')}
            />
          </View>
          <View onLayout={registerFieldY('modelo')}>
            <Input
              label={t('cadastro.modelo')}
              placeholder={t('cadastro.modeloPlaceholder')}
              value={form.modelo}
              onChangeText={(v) => updateField('modelo', v)}
              leftIcon="bus-outline"
              error={errors.modelo}
              onFocus={focusField('modelo')}
            />
          </View>
          <View onLayout={registerFieldY('capacidade')}>
            <Input
              label={t('cadastro.capacidade')}
              placeholder={t('cadastro.capacidadePlaceholder')}
              value={form.capacidade}
              onChangeText={(v) => updateField('capacidade', v.replace(/\D/g, ''))}
              leftIcon="people-outline"
              keyboardType="number-pad"
              error={errors.capacidade}
              onFocus={focusField('capacidade')}
            />
          </View>

          <View style={styles.termsRow}>
            <Checkbox
              checked={form.aceiteTermos}
              onChange={(v) => updateField('aceiteTermos', v)}
            />
            <Text style={styles.termsText}>
              {t('cadastro.termosInicio')}{' '}
              <Text
                style={styles.termsLink}
                accessibilityRole="link"
                onPress={() => setDocumentoLegal('termos')}
              >
                {t('cadastro.termosUso')}
              </Text>{' '}
              {t('cadastro.termosMeio')}{' '}
              <Text
                style={styles.termsLink}
                accessibilityRole="link"
                onPress={() => setDocumentoLegal('privacidade')}
              >
                {t('cadastro.termosPrivacidade')}
              </Text>
              {t('cadastro.termosFim')}
            </Text>
          </View>
          {errors.aceiteTermos ? (
            <Text style={styles.termsError}>{errors.aceiteTermos}</Text>
          ) : null}

          <Button
            title={t('cadastro.finalizar')}
            onPress={handleSubmit}
            loading={loading}
            style={styles.submit}
          />

          <View style={styles.footer}>
            <Text style={styles.footerText}>{t('cadastro.jaTemConta')}</Text>
            <Link href="/login" asChild>
              <TouchableOpacity>
                <Text style={styles.footerLink}>{t('cadastro.entrar')}</Text>
              </TouchableOpacity>
            </Link>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <DocumentoLegalModal documento={documentoLegal} onClose={() => setDocumentoLegal(null)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.backgroundAlt,
  },
  flex: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 8,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backBtnPlaceholder: {
    width: 40,
  },
  topTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: colors.text,
  },
  content: {
    paddingHorizontal: 24,
    paddingBottom: 140,
    paddingTop: 8,
    flexGrow: 1,
  },
  heading: {
    fontSize: 28,
    fontWeight: '700',
    color: colors.text,
    marginBottom: 6,
  },
  subheading: {
    fontSize: 15,
    color: colors.textSecondary,
    marginBottom: 22,
  },
  termsRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginTop: 4,
    marginBottom: 8,
  },
  termsText: {
    flex: 1,
    fontSize: 13,
    color: colors.textSecondary,
    lineHeight: 20,
  },
  termsLink: {
    color: colors.primaryDark,
    textDecorationLine: 'underline',
    fontWeight: '600',
  },
  termsError: {
    color: colors.error,
    fontSize: 12,
    marginBottom: 8,
  },
  submit: {
    marginTop: 12,
    borderRadius: 16,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 20,
  },
  footerText: {
    fontSize: 14,
    color: colors.textSecondary,
  },
  footerLink: {
    fontSize: 14,
    color: colors.primaryDark,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
});
