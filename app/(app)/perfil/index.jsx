import { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  Image,
} from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useTranslation } from 'react-i18next';
import { Input } from '../../../components/Input';
import { Button } from '../../../components/Button';
import { BackHeader } from '../../../components/BackHeader';
import { KeyboardScreen } from '../../../components/KeyboardScreen';
import { EstadoCarregamento } from '../../../components/EstadoCarregamento';
import { SeletorIdioma } from '../../../components/SeletorIdioma';
import { colors } from '../../../constants/colors';
import {
  isValidEmail,
  isValidPhone,
  isRequired,
  isValidPlaca,
  isInRange,
} from '../../../utils/validators';
import { maskPhone, maskPlaca } from '../../../utils/formatters';
import {
  atualizarUsuario,
  buscarUsuario,
  atualizarFotoUsuario,
  removerFotoUsuario,
  carregarFotoUsuario,
  descartarFotoTemporaria,
} from '../../../services/usuario';
import { sair } from '../../../services/auth';

export default function PerfilScreen() {
  const { t } = useTranslation('perfil');
  const [usuario, setUsuario] = useState(null);
  const [erroCarregamento, setErroCarregamento] = useState(null);
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [telefone, setTelefone] = useState('');
  const [telefoneSecundario, setTelefoneSecundario] = useState('');
  const [chavePix, setChavePix] = useState('');
  const [veiculo, setVeiculo] = useState('');
  const [placa, setPlaca] = useState('');
  const [capacidade, setCapacidade] = useState('');
  const [fotoRemota, setFotoRemota] = useState(null);
  const [fotoSelecionada, setFotoSelecionada] = useState(null);
  const [fotoAlterada, setFotoAlterada] = useState(false);
  const [erroFoto, setErroFoto] = useState(false);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const fotoArquivoRef = useRef(null);
  const fotoCarregamentoRef = useRef(0);
  const montadoRef = useRef(true);
  const fonteFoto = fotoAlterada
    ? (fotoSelecionada ? { uri: fotoSelecionada.uri } : null)
    : fotoRemota;

  const preencher = (dados) => {
    setUsuario(dados);
    setNome(dados.name ?? '');
    setEmail(dados.email ?? '');
    setTelefone(maskPhone(dados.primaryPhoneNumber ?? ''));
    setTelefoneSecundario(maskPhone(dados.secondaryPhoneNumber ?? ''));
    setChavePix(dados.pixKey ?? '');
    setVeiculo(dados.transport?.model ?? '');
    setPlaca(maskPlaca(dados.transport?.licensePlate ?? ''));
    setCapacidade(
      dados.transport?.capacity !== null && dados.transport?.capacity !== undefined
        ? String(dados.transport.capacity)
        : ''
    );
    setFotoSelecionada(null);
    setFotoAlterada(false);
    setErroFoto(false);
  };

  const carregarFoto = async (temFoto) => {
    const carregamento = ++fotoCarregamentoRef.current;
    descartarFotoTemporaria(fotoArquivoRef.current);
    fotoArquivoRef.current = null;
    setFotoRemota(null);
    if (!temFoto) return;
    const arquivo = await carregarFotoUsuario();
    if (!montadoRef.current || carregamento !== fotoCarregamentoRef.current) {
      descartarFotoTemporaria(arquivo);
      return;
    }
    fotoArquivoRef.current = arquivo;
    setFotoRemota({ uri: arquivo.uri });
  };

  const carregar = () => {
    setErroCarregamento(null);
    buscarUsuario().then((dados) => {
      if (!montadoRef.current) return;
      preencher(dados);
      carregarFoto(dados.hasProfilePhoto).catch((erro) => {
        if (!montadoRef.current) return;
        setErroFoto(true);
        Alert.alert(t('foto.erroCarregar'), erro.message);
      });
    }).catch(setErroCarregamento);
  };

  useEffect(() => {
    montadoRef.current = true;
    carregar();
    return () => {
      montadoRef.current = false;
      fotoCarregamentoRef.current++;
      descartarFotoTemporaria(fotoArquivoRef.current);
    };
  }, []);

  const selecionarFoto = (asset) => {
    if (asset.fileSize > 5 * 1024 * 1024) {
      Alert.alert(t('foto.muitoGrandeTitulo'), t('foto.muitoGrandeMensagem'));
      return;
    }
    setFotoSelecionada(asset);
    setFotoAlterada(true);
    setErroFoto(false);
  };

  const pickFromLibrary = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert(t('foto.permissaoTitulo'), t('foto.permissaoGaleria'));
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (!result.canceled && result.assets?.[0]?.uri) {
      selecionarFoto(result.assets[0]);
    }
  };

  const takePhoto = async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert(t('foto.permissaoTitulo'), t('foto.permissaoCamera'));
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (!result.canceled && result.assets?.[0]?.uri) {
      selecionarFoto(result.assets[0]);
    }
  };

  const changePhoto = () => {
    if (loading) return;
    Alert.alert(t('foto.titulo'), t('foto.escolhaOpcao'), [
      { text: t('foto.tirar'), onPress: takePhoto },
      { text: t('foto.galeria'), onPress: pickFromLibrary },
      ...(fonteFoto || (usuario?.hasProfilePhoto && !fotoAlterada)
        ? [{
          text: t('foto.remover'),
          style: 'destructive',
          onPress: () => {
            setFotoSelecionada(null);
            setFotoAlterada(true);
            setErroFoto(false);
          },
        }]
        : []),
      { text: t('comum:acoes.cancelar'), style: 'cancel' },
    ]);
  };

  const save = async () => {
    const next = {};
    if (!isRequired(nome)) next.nome = t('erros.nome');
    if (!isValidEmail(email)) next.email = t('erros.email');
    if (!isValidPhone(telefone)) next.telefone = t('erros.telefone');
    if (telefoneSecundario && !isValidPhone(telefoneSecundario)) {
      next.telefoneSecundario = t('erros.telefone');
    }
    if (chavePix.trim().length > 140) {
      next.chavePix = t('erros.chavePix');
    }
    if (!isRequired(veiculo)) next.veiculo = t('erros.veiculo');
    if (!isValidPlaca(placa)) next.placa = t('erros.placa');
    if (!isRequired(capacidade) || !isInRange(capacidade, 1, 100)) {
      next.capacidade = t('erros.capacidade');
    }
    setErrors(next);
    if (Object.keys(next).length) return;

    setLoading(true);
    let dadosSalvos = false;
    try {
      const atualizado = await atualizarUsuario({
        name: nome.trim(),
        email: email.trim(),
        primaryPhoneNumber: telefone.replace(/\D/g, ''),
        secondaryPhoneNumber: telefoneSecundario.replace(/\D/g, '') || null,
        pixKey: chavePix.trim(),
        transport: {
          licensePlate: placa.replace(/[^A-Za-z0-9]/g, ''),
          model: veiculo.trim(),
          capacity: Number(capacidade),
        },
      });
      dadosSalvos = true;
      if (fotoAlterada) {
        if (fotoSelecionada) {
          await atualizarFotoUsuario(fotoSelecionada);
        } else {
          await removerFotoUsuario();
        }
      }
      const hasProfilePhoto = fotoAlterada ? !!fotoSelecionada : atualizado.hasProfilePhoto;
      preencher({
        ...atualizado,
        hasProfilePhoto,
      });
      await carregarFoto(hasProfilePhoto);
      Alert.alert(t('salvar.sucessoTitulo'), t('salvar.sucessoMensagem'));
    } catch (erro) {
      Alert.alert(
        dadosSalvos ? t('salvar.erroFoto') : t('salvar.erro'),
        erro.message
      );
    } finally {
      setLoading(false);
    }
  };

  const logout = () => {
    sair();
    router.replace('/login');
  };

  const voltar = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(app)');
    }
  };

  if (!usuario) {
    return (
      <KeyboardScreen edges={['top']}>
        <BackHeader title={t('tela.titulo')} subtitle={t('tela.subtituloCarregando')} onBack={voltar} />
        <EstadoCarregamento erro={erroCarregamento} onTentarNovamente={carregar} />
        <TouchableOpacity style={styles.logout} onPress={logout}>
          <Text style={styles.logoutText}>{t('tela.sair')}</Text>
        </TouchableOpacity>
      </KeyboardScreen>
    );
  }

  return (
    <KeyboardScreen edges={['top']}>
      <BackHeader
        title={t('tela.titulo')}
        subtitle={t('tela.subtitulo')}
        onBack={voltar}
      />

      <View style={styles.avatarWrap}>
        <TouchableOpacity
          onPress={changePhoto}
          disabled={loading}
          accessibilityLabel={t('foto.alterarA11y')}
          activeOpacity={0.85}
        >
          {fonteFoto && !erroFoto ? (
            <Image
              source={fonteFoto}
              style={styles.avatarImg}
              onError={(evento) => {
                console.warn('[perfil] Falha ao carregar foto:', evento.nativeEvent.error);
                setErroFoto(true);
                Alert.alert(t('foto.erroCarregar'), t('foto.tenteNovamente'), [
                  { text: t('comum:acoes.tentarNovamente'), onPress: carregar },
                  { text: t('comum:acoes.fechar'), style: 'cancel' },
                ]);
              }}
            />
          ) : (
            <View style={styles.avatar}>
              <Ionicons name="person" size={40} color={colors.white} />
            </View>
          )}
          <View style={styles.cameraBadge}>
            <Ionicons name="camera" size={14} color={colors.white} />
          </View>
        </TouchableOpacity>
        <Text style={styles.avatarHint}>{t('foto.dicaAlterar')}</Text>
        {erroFoto && !fotoAlterada && (
          <TouchableOpacity onPress={carregar} disabled={loading}>
            <Text style={styles.avatarHint}>{t('foto.recarregar')}</Text>
          </TouchableOpacity>
        )}
      </View>

      <Input
        label={t('campos.nome')}
        value={nome}
        onChangeText={setNome}
        leftIcon="person-outline"
        error={errors.nome}
      />
      <Input
        label={t('campos.email')}
        value={email}
        onChangeText={setEmail}
        leftIcon="mail-outline"
        keyboardType="email-address"
        autoCapitalize="none"
        error={errors.email}
      />
      <Input
        label={t('campos.telefone')}
        value={telefone}
        onChangeText={(v) => setTelefone(maskPhone(v))}
        leftIcon="call-outline"
        keyboardType="phone-pad"
        error={errors.telefone}
      />
      <Input
        label={t('campos.telefoneSecundario')}
        placeholder="(11) 99999-9999"
        value={telefoneSecundario}
        onChangeText={(v) => setTelefoneSecundario(maskPhone(v))}
        leftIcon="call-outline"
        keyboardType="phone-pad"
        error={errors.telefoneSecundario}
      />
      <Input
        label={t('campos.chavePix')}
        placeholder={t('campos.chavePixPlaceholder')}
        value={chavePix}
        onChangeText={setChavePix}
        leftIcon="qr-code-outline"
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={140}
        error={errors.chavePix}
      />
      <Input
        label={t('campos.veiculo')}
        value={veiculo}
        onChangeText={setVeiculo}
        leftIcon="car-outline"
        error={errors.veiculo}
      />
      <Input
        label={t('campos.placa')}
        value={placa}
        onChangeText={(v) => setPlaca(maskPlaca(v))}
        leftIcon="document-outline"
        autoCapitalize="characters"
        error={errors.placa}
      />
      <Input
        label={t('campos.capacidade')}
        placeholder={t('campos.capacidadePlaceholder')}
        value={capacidade}
        onChangeText={(v) => setCapacidade(v.replace(/\D/g, '').slice(0, 3))}
        leftIcon="people-outline"
        keyboardType="number-pad"
        error={errors.capacidade}
      />

      <Button title={t('salvar.botao')} onPress={save} loading={loading} style={styles.save} />

      <TouchableOpacity
        style={styles.lembretesCard}
        activeOpacity={0.85}
        onPress={() => router.push('/(app)/perfil/lembretes')}
        accessibilityRole="button"
        accessibilityLabel={t('cartaoLembretes.a11y')}
      >
        <View style={styles.lembretesIcon}>
          <Ionicons name="build-outline" size={20} color={colors.primary} />
        </View>
        <View style={styles.lembretesInfo}>
          <Text style={styles.lembretesTitle}>{t('cartaoLembretes.titulo')}</Text>
          <Text style={styles.lembretesDesc}>{t('cartaoLembretes.descricao')}</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
      </TouchableOpacity>

      <View style={styles.idiomaCard}>
        <View style={styles.idiomaTopo}>
          <View style={styles.lembretesIcon}>
            <Ionicons name="language-outline" size={20} color={colors.primary} />
          </View>
          <View style={styles.lembretesInfo}>
            <Text style={styles.lembretesTitle}>{t('comum:idioma.titulo')}</Text>
            <Text style={styles.lembretesDesc}>{t('comum:idioma.descricao')}</Text>
          </View>
        </View>
        <SeletorIdioma compacto style={styles.idiomaSeletor} />
      </View>

      <TouchableOpacity style={styles.logout} onPress={logout}>
        <Text style={styles.logoutText}>{t('tela.sair')}</Text>
      </TouchableOpacity>
    </KeyboardScreen>
  );
}

const styles = StyleSheet.create({
  eyebrow: { fontSize: 13, color: colors.primary, fontWeight: '700', marginBottom: 4 },
  title: { fontSize: 26, fontWeight: '700', color: colors.text },
  subtitle: { marginTop: 4, marginBottom: 20, fontSize: 14, color: colors.textSecondary },
  avatarWrap: { alignItems: 'center', marginBottom: 24 },
  avatar: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImg: { width: 96, height: 96, borderRadius: 48 },
  cameraBadge: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.primaryDark,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.white,
  },
  avatarHint: { marginTop: 10, fontSize: 13, color: colors.textMuted },
  save: { marginTop: 8, borderRadius: 14 },
  lembretesCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 16,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    backgroundColor: colors.white,
  },
  lembretesIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lembretesInfo: { flex: 1 },
  lembretesTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
  lembretesDesc: { marginTop: 2, fontSize: 12, color: colors.textMuted },
  idiomaCard: {
    marginTop: 12,
    padding: 14,
    gap: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    backgroundColor: colors.white,
  },
  idiomaTopo: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  idiomaSeletor: { alignSelf: 'flex-start', marginLeft: 52 },
  logout: { marginTop: 20, alignItems: 'center', paddingVertical: 12 },
  logoutText: { color: colors.error, fontWeight: '600' },
});
