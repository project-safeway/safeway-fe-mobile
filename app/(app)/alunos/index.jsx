import { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { BackHeader } from '../../../components/BackHeader';
import { Card } from '../../../components/Card';
import { EstadoCarregamento } from '../../../components/EstadoCarregamento';
import { colors } from '../../../constants/colors';
import { useCarregar } from '../../../hooks/useCarregar';
import { excluirEscola, listarEscolas } from '../../../services/escolas';
import { excluirAluno, listarAlunos } from '../../../services/alunos';
import { listarConvitesPendentes } from '../../../services/responsavel';

async function buscarEscolasComAlunos() {
  const [escolas, alunos, pendentes] = await Promise.all([
    listarEscolas(),
    listarAlunos(),
    listarConvitesPendentes().catch(() => []),
  ]);
  return {
    grupos: escolas.map((escola) => ({
      escola,
      alunos: alunos.filter((aluno) => aluno.school?.id === escola.id),
    })),
    pendentesCount: Array.isArray(pendentes) ? pendentes.length : 0,
  };
}

export default function ListaAlunosScreen() {
  const [busca, setBusca] = useState('');
  const [aberto, setAberto] = useState({});
  const { dados, setDados, erro, recarregar } = useCarregar(buscarEscolasComAlunos);

  const filtrar = (alunos) => {
    if (!busca.trim()) return alunos;
    return alunos.filter((a) => a.name?.toLowerCase().includes(busca.toLowerCase()));
  };

  const deleteEscola = (escolaId, nome, alunos) => {
    if (alunos?.length) {
      Alert.alert(
        'Não é possível excluir',
        `A escola "${nome}" possui ${alunos.length} aluno(s). Remova os alunos antes.`
      );
      return;
    }
    Alert.alert('Excluir Escola', `Excluir "${nome}"?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Excluir',
        style: 'destructive',
        onPress: async () => {
          try {
            await excluirEscola(escolaId);
            setDados((prev) =>
              prev ? { ...prev, grupos: prev.grupos.filter((i) => i.escola.id !== escolaId) } : prev
            );
          } catch (e) {
            Alert.alert('Não foi possível excluir', e.message);
          }
        },
      },
    ]);
  };

  const deleteAluno = (alunoId, nome) => {
    Alert.alert('Excluir Aluno', `Excluir "${nome}"?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Excluir',
        style: 'destructive',
        onPress: async () => {
          try {
            await excluirAluno(alunoId);
            setDados((prev) =>
              prev
                ? {
                    ...prev,
                    grupos: prev.grupos.map((item) => ({
                      ...item,
                      alunos: item.alunos.filter((a) => a.id !== alunoId),
                    })),
                  }
                : prev
            );
          } catch (e) {
            Alert.alert('Não foi possível excluir', e.message);
          }
        },
      },
    ]);
  };

  const grupos = dados?.grupos ?? [];
  const pendentesCount = dados?.pendentesCount ?? 0;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <FlatList
        data={grupos}
        ListEmptyComponent={
          dados ? (
            <Text style={styles.empty}>Nenhuma escola cadastrada. Comece cadastrando uma escola.</Text>
          ) : (
            <EstadoCarregamento erro={erro} onTentarNovamente={recarregar} />
          )
        }
        keyExtractor={(item) => String(item.escola.id)}
        contentContainerStyle={styles.content}
        ListHeaderComponent={
          <>
            <BackHeader
              title="Alunos"
              subtitle="Listagem de alunos agrupados por escola"
              showBack={false}
            />

            <View style={styles.search}>
              <Ionicons name="search-outline" size={18} color={colors.textMuted} />
              <TextInput
                style={styles.searchInput}
                placeholder="Buscar aluno por nome..."
                placeholderTextColor={colors.textMuted}
                value={busca}
                onChangeText={setBusca}
              />
            </View>

            <View style={styles.actions}>
              <TouchableOpacity
                style={styles.btnOutline}
                onPress={() => router.push('/(app)/alunos/escola-cadastrar')}
              >
                <Text style={styles.btnOutlineText}>+ Cadastrar Escola</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.btnPrimary}
                onPress={() => router.push('/(app)/alunos/cadastrar')}
              >
                <Text style={styles.btnPrimaryText}>+ Cadastrar Aluno</Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={styles.convitesBanner}
              onPress={() => router.push('/(app)/alunos/convites')}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel="Abrir convites e aprovações de responsáveis"
            >
              <View style={styles.convitesIcon}>
                <Ionicons name="mail-open-outline" size={18} color={colors.primaryDark} />
              </View>
              <View style={styles.convitesInfo}>
                <Text style={styles.convitesTitle}>Convites e aprovações</Text>
                <Text style={styles.convitesSub}>
                  {pendentesCount > 0
                    ? `${pendentesCount} ${pendentesCount === 1 ? 'responsável aguardando' : 'responsáveis aguardando'} aprovação`
                    : 'Gerar link para grupo e aprovar responsáveis'}
                </Text>
              </View>
              {pendentesCount > 0 ? (
                <View style={styles.convitesBadge}>
                  <Text style={styles.convitesBadgeText}>{pendentesCount}</Text>
                </View>
              ) : null}
              <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
            </TouchableOpacity>
          </>
        }
        renderItem={({ item }) => {
          const { escola, alunos } = item;
          const filtrados = filtrar(alunos);
          const isOpen = !!aberto[escola.id] || (!!busca.trim() && filtrados.length > 0);
          const alternar = () => setAberto((p) => ({ ...p, [escola.id]: !isOpen }));

          return (
            <Card style={styles.schoolCard}>
              <View style={[styles.schoolHead, !isOpen && styles.schoolHeadClosed]}>
                <TouchableOpacity style={styles.schoolInfo} onPress={alternar} activeOpacity={0.7}>
                  <Text style={styles.schoolName}>{escola.name}</Text>
                  <Text style={styles.schoolAddr}>
                    {escola.address?.street || escola.address?.city || 'Endereço não informado'}
                  </Text>
                  <Text style={styles.schoolCount}>
                    {alunos.length} {alunos.length === 1 ? 'aluno' : 'alunos'}
                  </Text>
                </TouchableOpacity>
                <View style={styles.schoolActions}>
                  <TouchableOpacity
                    style={styles.iconBtn}
                    onPress={() => router.push(`/(app)/alunos/escola-editar/${escola.id}`)}
                    accessibilityLabel={`Editar escola ${escola.name}`}
                  >
                    <Ionicons name="create-outline" size={18} color={colors.textSecondary} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.iconBtn}
                    onPress={() => deleteEscola(escola.id, escola.name, alunos)}
                    accessibilityLabel={`Excluir escola ${escola.name}`}
                  >
                    <Ionicons name="trash-outline" size={18} color={colors.textSecondary} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.iconBtn}
                    onPress={alternar}
                    accessibilityLabel={isOpen ? 'Recolher alunos' : 'Mostrar alunos'}
                  >
                    <Ionicons
                      name={isOpen ? 'chevron-up' : 'chevron-down'}
                      size={18}
                      color={colors.textSecondary}
                    />
                  </TouchableOpacity>
                </View>
              </View>

              {isOpen ? (
                <View style={styles.alunosWrap}>
                  {filtrados.length === 0 ? (
                    <Text style={styles.empty}>
                      {busca.trim()
                        ? 'Nenhum aluno encontrado com esse nome'
                        : 'Nenhum aluno cadastrado nesta escola'}
                    </Text>
                  ) : (
                    filtrados.map((aluno) => (
                      <TouchableOpacity
                        key={aluno.id}
                        style={styles.alunoRow}
                        onPress={() => router.push(`/(app)/alunos/${aluno.id}`)}
                      >
                        <View style={styles.alunoAvatar}>
                          <Ionicons name="person" size={18} color={colors.mapBlue} />
                        </View>
                        <View style={styles.alunoInfo}>
                          <Text style={styles.alunoName}>{aluno.name}</Text>
                          <Text style={styles.alunoMeta}>
                            {[aluno.grade && `Série ${aluno.grade}`, aluno.classroom && `Sala ${aluno.classroom}`]
                              .filter(Boolean)
                              .join(' • ')}
                          </Text>
                          {aluno.professor ? (
                            <Text style={styles.alunoProf}>Prof: {aluno.professor}</Text>
                          ) : null}
                        </View>
                        <TouchableOpacity
                          onPress={() => deleteAluno(aluno.id, aluno.name)}
                          hitSlop={8}
                        >
                          <Ionicons name="trash-outline" size={16} color={colors.textMuted} />
                        </TouchableOpacity>
                      </TouchableOpacity>
                    ))
                  )}
                </View>
              ) : null}
            </Card>
          );
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: 20, paddingBottom: 28 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    minHeight: 46,
    marginBottom: 12,
  },
  searchInput: { flex: 1, fontSize: 14, color: colors.text },
  actions: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  btnOutline: {
    flex: 1,
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.white,
  },
  btnOutlineText: { fontWeight: '600', color: colors.text, fontSize: 13 },
  btnPrimary: {
    flex: 1,
    minHeight: 44,
    borderRadius: 12,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnPrimaryText: { fontWeight: '700', color: colors.white, fontSize: 13 },
  convitesBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 11,
    marginBottom: 16,
  },
  convitesIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  convitesInfo: { flex: 1 },
  convitesTitle: { fontSize: 14, fontWeight: '700', color: colors.text },
  convitesSub: { marginTop: 1, fontSize: 12, color: colors.textSecondary },
  convitesBadge: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 6,
    backgroundColor: colors.primaryDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  convitesBadgeText: { fontSize: 11, fontWeight: '700', color: colors.white },
  schoolCard: { padding: 0, overflow: 'hidden' },
  schoolHead: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  schoolHeadClosed: { borderBottomWidth: 0 },
  schoolInfo: { flex: 1, marginRight: 8 },
  schoolName: { fontSize: 16, fontWeight: '700', color: colors.text },
  schoolAddr: { marginTop: 2, fontSize: 13, color: colors.textMuted },
  schoolCount: { marginTop: 4, fontSize: 12, fontWeight: '600', color: colors.primary },
  schoolActions: { flexDirection: 'row', gap: 4 },
  iconBtn: { padding: 8 },
  alunosWrap: { padding: 12, gap: 8 },
  empty: { textAlign: 'center', color: colors.textMuted, paddingVertical: 16 },
  alunoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.background,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.borderLight,
    padding: 12,
  },
  alunoAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#DBEAFE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  alunoInfo: { flex: 1 },
  alunoName: { fontSize: 15, fontWeight: '700', color: colors.text },
  alunoMeta: { marginTop: 2, fontSize: 12, color: colors.primary },
  alunoProf: { marginTop: 2, fontSize: 11, color: colors.textMuted },
});
