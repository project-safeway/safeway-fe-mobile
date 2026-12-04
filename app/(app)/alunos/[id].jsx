import { useState } from 'react';
import { Alert, Share, View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../components/Button';
import { Card } from '../../../components/Card';
import { BackHeader } from '../../../components/BackHeader';
import { KeyboardScreen } from '../../../components/KeyboardScreen';
import { EstadoCarregamento } from '../../../components/EstadoCarregamento';
import { colors } from '../../../constants/colors';
import { useCarregar } from '../../../hooks/useCarregar';
import {
  buscarAluno,
  definirResponsavelPrincipal,
  desvincularResponsavel,
} from '../../../services/alunos';
import { criarConviteResponsavel } from '../../../services/responsavel';
import { formatCurrency, formatDate, formatEndereco, formatPhone } from '../../../utils/formatters';
import { montarPayloadsDefinirPrincipal, responsavelPrincipal } from '../../../utils/alunoForm';
import { montarMensagemConvite } from '../../../utils/responsavel';

function InfoItem({ label, value }) {
  return (
    <View style={styles.infoItem}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value || '—'}</Text>
    </View>
  );
}

export default function AlunoDetalheScreen() {
  const { t } = useTranslation('alunos');
  const { id } = useLocalSearchParams();
  const { dados: aluno, erro, recarregar } = useCarregar(() => buscarAluno(id), [id]);
  const [alterandoPrincipalId, setAlterandoPrincipalId] = useState(null);
  const [gerandoConvite, setGerandoConvite] = useState(false);

  if (!aluno) {
    return (
      <KeyboardScreen>
        <BackHeader
          title={t('detalhe.titulo')}
          subtitle={t('detalhe.subtitulo')}
          onBack={() => router.back()}
        />
        <EstadoCarregamento erro={erro} onTentarNovamente={recarregar} />
      </KeyboardScreen>
    );
  }

  const responsaveis = aluno.guardians || [];
  const principalAtual = responsavelPrincipal(responsaveis);

  const marcarComoPrincipal = async (responsavel) => {
    const atualizacoes = montarPayloadsDefinirPrincipal(responsaveis, responsavel.id);
    if (!atualizacoes.length) return;
    setAlterandoPrincipalId(responsavel.id);
    try {
      await definirResponsavelPrincipal(atualizacoes);
      recarregar();
    } catch (e) {
      Alert.alert(t('detalhe.erroPrincipalTitulo'), e.message);
    } finally {
      setAlterandoPrincipalId(null);
    }
  };

  const confirmarDesvinculo = (responsavel) => {
    Alert.alert(
      t('detalhe.desvincularTitulo'),
      t('detalhe.desvincularMensagem', { responsavel: responsavel.name, aluno: aluno.name }),
      [
        { text: t('comum:acoes.cancelar'), style: 'cancel' },
        {
          text: t('detalhe.desvincular'),
          style: 'destructive',
          onPress: async () => {
            try {
              await desvincularResponsavel(aluno.id, responsavel.id);
              recarregar();
            } catch (e) {
              Alert.alert(t('detalhe.erroDesvincularTitulo'), e.message);
            }
          },
        },
      ]
    );
  };

  const gerarConviteApp = async () => {
    setGerandoConvite(true);
    try {
      const convite = await criarConviteResponsavel({
        studentId: aluno.id,
        guardianId: principalAtual?.id,
      });
      const mensagem = montarMensagemConvite({
        nomeAluno: aluno.name,
        token: convite.token,
      });
      await Share.share({ title: `Convite SafeWay — ${aluno.name}`, message: mensagem });
    } catch (e) {
      Alert.alert(t('detalhe.erroConviteTitulo'), e.message);
    } finally {
      setGerandoConvite(false);
    }
  };

  return (
    <KeyboardScreen>
      <BackHeader
        title={aluno.name}
        subtitle={t('detalhe.subtitulo')}
        onBack={() => router.back()}
      />

      <Button
        title={t('detalhe.editarCadastro')}
        variant="outline"
        onPress={() => router.push(`/(app)/alunos/editar/${aluno.id}`)}
        style={styles.editBtn}
      />

      <Button
        title={t('detalhe.convidarResponsavel')}
        variant="soft"
        onPress={gerarConviteApp}
        loading={gerandoConvite}
        style={styles.editBtn}
      />

      <Card>
        <Text style={styles.section}>{t('detalhe.secaoAluno')}</Text>
        <InfoItem label={t('detalhe.nome')} value={aluno.name} />
        <InfoItem
          label={t('detalhe.nascimento')}
          value={aluno.birthdate ? formatDate(aluno.birthdate) : null}
        />
        <InfoItem label={t('detalhe.serie')} value={aluno.grade} />
        <InfoItem label={t('detalhe.sala')} value={aluno.classroom} />
        <InfoItem label={t('detalhe.professor')} value={aluno.professor} />
      </Card>

      <Card>
        <Text style={styles.section}>{t('detalhe.secaoEscola')}</Text>
        <InfoItem label={t('detalhe.nome')} value={aluno.school?.name} />
        <InfoItem label={t('detalhe.endereco')} value={formatEndereco(aluno.school?.address)} />
      </Card>

      <Card>
        <Text style={styles.section}>{t('detalhe.secaoFinanceiro')}</Text>
        <InfoItem label={t('detalhe.mensalidade')} value={formatCurrency(aluno.monthlyFee)} />
        <InfoItem label={t('detalhe.diaVencimento')} value={aluno.dueDate} />
      </Card>

      <View style={styles.respHeader}>
        <Text style={styles.respTitle}>
          {t('detalhe.responsaveisTitulo', { total: responsaveis.length })}
        </Text>
        <TouchableOpacity
          style={styles.addRespBtn}
          onPress={() => router.push(`/(app)/alunos/responsavel-adicionar/${aluno.id}`)}
        >
          <Ionicons name="add" size={16} color={colors.primaryDark} />
          <Text style={styles.addRespText}>{t('comum:acoes.adicionar')}</Text>
        </TouchableOpacity>
      </View>

      {responsaveis.length === 0 ? (
        <Card>
          <Text style={styles.emptyResp}>{t('detalhe.nenhumResponsavel')}</Text>
        </Card>
      ) : (
        responsaveis.map((responsavel, index) => {
          const ehPrincipal = principalAtual?.id === responsavel.id;
          return (
            <Card key={responsavel.id}>
              <View style={styles.cardHeader}>
                <View style={styles.cardHeaderLeft}>
                  <Text style={styles.sectionNoBorder}>
                    {responsaveis.length > 1
                      ? t('detalhe.responsavelNumero', { numero: index + 1 })
                      : t('detalhe.responsavel')}
                  </Text>
                  {ehPrincipal ? (
                    <View style={styles.principalBadge}>
                      <Ionicons name="star" size={11} color={colors.success} />
                      <Text style={styles.principalBadgeText}>{t('detalhe.principal')}</Text>
                    </View>
                  ) : null}
                </View>
                {responsaveis.length > 1 ? (
                  <TouchableOpacity
                    style={styles.unlinkBtn}
                    onPress={() => confirmarDesvinculo(responsavel)}
                    hitSlop={8}
                  >
                    <Ionicons name="unlink-outline" size={14} color={colors.error} />
                    <Text style={styles.unlinkText}>{t('detalhe.desvincular')}</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
              <InfoItem label={t('detalhe.nome')} value={responsavel.name} />
              <InfoItem
                label={t('detalhe.telefone')}
                value={responsavel.primaryPhoneNumber ? formatPhone(responsavel.primaryPhoneNumber) : null}
              />
              {responsavel.secondaryPhoneNumber ? (
                <InfoItem
                  label={t('detalhe.telefoneSecundario')}
                  value={formatPhone(responsavel.secondaryPhoneNumber)}
                />
              ) : null}
              <InfoItem label={t('detalhe.email')} value={responsavel.email} />
              <InfoItem label={t('detalhe.endereco')} value={formatEndereco(responsavel.address)} />
              {responsaveis.length > 1 && !ehPrincipal && responsavel.address ? (
                <TouchableOpacity
                  style={styles.setPrincipalBtn}
                  onPress={() => marcarComoPrincipal(responsavel)}
                  disabled={Boolean(alterandoPrincipalId)}
                >
                  <Ionicons name="star-outline" size={15} color={colors.primaryDark} />
                  <Text style={styles.setPrincipalText}>
                    {alterandoPrincipalId === responsavel.id
                      ? t('detalhe.salvandoPrincipal')
                      : t('detalhe.definirPrincipal')}
                  </Text>
                </TouchableOpacity>
              ) : null}
            </Card>
          );
        })
      )}
    </KeyboardScreen>
  );
}

const styles = StyleSheet.create({
  editBtn: { marginBottom: 12, borderRadius: 12, minHeight: 46 },
  section: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.text,
    marginBottom: 12,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  respHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
    marginBottom: 10,
  },
  respTitle: { fontSize: 16, fontWeight: '700', color: colors.text },
  addRespBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  addRespText: { fontSize: 13, fontWeight: '700', color: colors.primaryDark },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  cardHeaderLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sectionNoBorder: { fontSize: 15, fontWeight: '700', color: colors.text },
  principalBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.successBg,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  principalBadgeText: { fontSize: 11, fontWeight: '700', color: colors.success },
  setPrincipalBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 6,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    backgroundColor: colors.primarySoft,
  },
  setPrincipalText: { fontSize: 12, fontWeight: '700', color: colors.primaryDark },
  unlinkBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  unlinkText: { fontSize: 12, fontWeight: '700', color: colors.error },
  emptyResp: { fontSize: 13, color: colors.textMuted, textAlign: 'center', paddingVertical: 4 },
  infoItem: { marginBottom: 10 },
  infoLabel: { fontSize: 12, color: colors.textMuted, marginBottom: 2 },
  infoValue: { fontSize: 14, fontWeight: '600', color: colors.text },
});
