import { useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  Vibration,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Button } from './Button';
import { Checkbox } from './Checkbox';
import { colors } from '../constants/colors';
import { useLeituraEmVoz } from '../hooks/useLeituraEmVoz';

/**
 * Modal de segurança ("Nenhum aluno para trás") exibido ao tentar finalizar uma chamada
 * com alunos ainda marcados como PRESENTE (embarcados e ainda não entregues).
 *
 * @param {Object} props
 * @param {boolean} props.visible
 * @param {{ id: string, nome: string }[]} props.alunosNaVan
 * @param {boolean} props.enviando
 * @param {(alunoId: string) => void} props.onMarcarEntregue
 * @param {() => void} props.onConfirmarFinalizacao
 * @param {() => void} props.onFechar
 */
export function ChecklistFinalizacaoModal({
  visible,
  alunosNaVan,
  enviando,
  onMarcarEntregue,
  onConfirmarFinalizacao,
  onFechar,
}) {
  const insets = useSafeAreaInsets();
  const leitura = useLeituraEmVoz();
  const [confirmado, setConfirmado] = useState(false);

  const quantidade = alunosNaVan.length;

  useEffect(() => {
    if (!visible) {
      setConfirmado(false);
      leitura.parar();
      Vibration.cancel();
      return;
    }

    setConfirmado(false);
    if (quantidade > 0) {
      Vibration.vibrate([0, 260, 120, 260]);
      const aviso =
        quantidade === 1
          ? `Atenção! ${alunosNaVan[0].nome} ainda está marcado como presente na van. Confira o veículo antes de finalizar a chamada.`
          : `Atenção! Ainda há ${quantidade} alunos marcados como presentes na van. Confira o veículo antes de finalizar a chamada.`;
      leitura.falar(aviso);
    }
    // Dispara o alerta sonoro/háptico apenas na abertura do modal.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const fechar = () => {
    if (enviando) return;
    leitura.parar();
    Vibration.cancel();
    onFechar();
  };

  const podeFinalizar = quantidade === 0 || confirmado;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={fechar}>
      <Pressable style={styles.overlay} onPress={fechar}>
        <Pressable
          style={[styles.sheet, { paddingBottom: 20 + insets.bottom }]}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={styles.header}>
            <View style={[styles.iconWrap, quantidade === 0 && styles.iconWrapOk]}>
              <Ionicons
                name={quantidade > 0 ? 'warning' : 'checkmark-circle'}
                size={24}
                color={quantidade > 0 ? colors.error : colors.success}
              />
            </View>
            <View style={styles.headerText}>
              <Text style={styles.title}>
                {quantidade > 0 ? 'Atenção: aluno na van!' : 'Tudo conferido!'}
              </Text>
              <Text style={styles.subtitle}>
                {quantidade > 0
                  ? `${quantidade === 1 ? '1 aluno ainda está marcado' : `${quantidade} alunos ainda estão marcados`} como presente e não entregue.`
                  : 'Todos os alunos embarcados já foram marcados como entregues.'}
              </Text>
            </View>
          </View>

          {quantidade > 0 ? (
            <>
              <ScrollView style={styles.lista} contentContainerStyle={styles.listaContent}>
                {alunosNaVan.map((aluno) => (
                  <View key={aluno.id} style={styles.item}>
                    <View style={styles.itemInfo}>
                      <Ionicons name="person-circle-outline" size={20} color={colors.error} />
                      <Text style={styles.itemNome} numberOfLines={1}>
                        {aluno.nome}
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={styles.entregueBtn}
                      onPress={() => onMarcarEntregue(aluno.id)}
                      disabled={enviando}
                      accessibilityRole="button"
                      accessibilityLabel={`Marcar ${aluno.nome} como entregue`}
                    >
                      <Ionicons name="checkmark-done" size={14} color={colors.info} />
                      <Text style={styles.entregueTexto}>Entregue</Text>
                    </TouchableOpacity>
                  </View>
                ))}
              </ScrollView>

              <TouchableOpacity
                style={styles.checkRow}
                activeOpacity={0.8}
                onPress={() => setConfirmado((atual) => !atual)}
                disabled={enviando}
              >
                <Checkbox checked={confirmado} onChange={setConfirmado} />
                <Text style={styles.checkTexto}>
                  Confirmo que verifiquei fisicamente todos os bancos da van e nenhum aluno permaneceu no veículo.
                </Text>
              </TouchableOpacity>
            </>
          ) : null}

          <View style={styles.actions}>
            <Button
              title="Voltar"
              variant="outline"
              onPress={fechar}
              disabled={enviando}
              style={styles.actionBtn}
            />
            <Button
              title={quantidade > 0 ? 'Finalizar assim' : 'Finalizar Rota'}
              onPress={onConfirmarFinalizacao}
              loading={enviando}
              disabled={!podeFinalizar}
              style={[styles.actionBtn, quantidade > 0 && styles.dangerBtn]}
            />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 20,
    gap: 14,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.errorBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWrapOk: {
    backgroundColor: colors.successBg,
  },
  headerText: { flex: 1 },
  title: { fontSize: 18, fontWeight: '700', color: colors.text },
  subtitle: { marginTop: 3, fontSize: 13, lineHeight: 18, color: colors.textSecondary },
  lista: { maxHeight: 220 },
  listaContent: { gap: 8 },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: colors.backgroundAlt,
    borderWidth: 1,
    borderColor: colors.errorBg,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  itemInfo: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  itemNome: { flex: 1, fontSize: 14, fontWeight: '700', color: colors.text },
  entregueBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.infoBg,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  entregueTexto: { fontSize: 12, fontWeight: '700', color: colors.info },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: colors.warningBg,
    borderRadius: 12,
    padding: 12,
  },
  checkTexto: { flex: 1, fontSize: 13, lineHeight: 18, fontWeight: '600', color: colors.text },
  actions: { flexDirection: 'row', gap: 10, marginTop: 4 },
  actionBtn: { flex: 1, borderRadius: 14 },
  dangerBtn: { backgroundColor: colors.error, shadowColor: colors.error },
});
