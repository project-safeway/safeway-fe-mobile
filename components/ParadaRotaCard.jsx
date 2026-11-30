import { useRef } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../constants/colors';
import { STATUS_PRESENCA } from '../contexts/ChamadaContext';
import { STATUS_PRESENCA_INFO } from '../utils/presenca';
import { proximoStatusSwipeDireita } from '../utils/rotaAtiva';

/**
 * Card de parada (aluno ou escola) da tela de rota ao vivo.
 * Suporta gesto de swipe em paradas de aluno (direita: Presente/Entregue, esquerda: Ausente)
 * e layout de alta legibilidade/tema escuro no Modo Direção.
 *
 * @param {Object} props
 * @param {object} props.parada
 * @param {number} props.index
 * @param {'PRESENTE'|'AUSENTE'|'ENTREGUE'|undefined} props.statusAtual
 * @param {boolean} props.desabilitado
 * @param {boolean} props.modoDirecao
 * @param {boolean} props.ehProxima
 * @param {(alunoId: string, status: string) => void} props.onMarcarPresenca
 * @param {(parada: object) => void} props.onNavegar
 * @param {(parada: object) => void} props.onAvisarChegando
 */
export function ParadaRotaCard({
  parada,
  index,
  statusAtual,
  desabilitado,
  modoDirecao,
  ehProxima,
  onMarcarPresenca,
  onNavegar,
  onAvisarChegando,
}) {
  const swipeableRef = useRef(null);
  const isEscola = parada.tipo === 'escola';
  const proximoDireita = proximoStatusSwipeDireita(statusAtual);
  const infoDireita = STATUS_PRESENCA_INFO[proximoDireita];

  const conteudo = (
    <View
      style={[
        styles.parada,
        isEscola && styles.paradaEscola,
        modoDirecao && styles.paradaDark,
        modoDirecao && isEscola && styles.paradaEscolaDark,
        ehProxima && (modoDirecao ? styles.paradaProximaDark : styles.paradaProxima),
      ]}
    >
      <View style={styles.paradaTopo}>
        <View
          style={[
            styles.ordem,
            modoDirecao && styles.ordemDark,
            isEscola ? styles.ordemEscola : styles.ordemAluno,
          ]}
        >
          {isEscola ? (
            <Ionicons name="school" size={modoDirecao ? 20 : 16} color={colors.white} />
          ) : (
            <Text style={[styles.ordemText, modoDirecao && styles.ordemTextDark]}>{index + 1}</Text>
          )}
        </View>

        <View style={styles.paradaInfo}>
          <View style={styles.nomeLinha}>
            <Text
              style={[
                styles.paradaNome,
                isEscola && styles.paradaNomeEscola,
                modoDirecao && styles.paradaNomeDark,
                modoDirecao && isEscola && styles.paradaNomeEscolaDark,
              ]}
              numberOfLines={1}
            >
              {parada.nome}
            </Text>
            {ehProxima ? (
              <View style={[styles.proximaBadge, modoDirecao && styles.proximaBadgeDark]}>
                <Text style={styles.proximaBadgeTexto}>Próxima</Text>
              </View>
            ) : null}
          </View>
          <Text
            style={[styles.paradaMeta, modoDirecao && styles.paradaMetaDark]}
            numberOfLines={1}
          >
            {isEscola ? parada.endereco || parada.cidade : parada.endereco || parada.escola}
          </Text>
        </View>

        <View style={styles.atalhos}>
          {!isEscola ? (
            <TouchableOpacity
              style={[styles.atalhoBtn, styles.atalhoWhatsapp, modoDirecao && styles.atalhoBtnDark]}
              onPress={() => onAvisarChegando(parada)}
              accessibilityRole="button"
              accessibilityLabel={`Avisar chegando em 5 minutos para ${parada.nome}`}
              hitSlop={4}
            >
              <Ionicons name="logo-whatsapp" size={modoDirecao ? 18 : 15} color={colors.white} />
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity
            style={[styles.atalhoBtn, modoDirecao ? styles.atalhoNavDark : styles.atalhoNav]}
            onPress={() => onNavegar(parada)}
            accessibilityRole="button"
            accessibilityLabel={`Abrir navegação para ${parada.nome}`}
            hitSlop={4}
          >
            <Ionicons
              name="navigate"
              size={modoDirecao ? 18 : 15}
              color={modoDirecao ? colors.drivingPrimary : colors.primary}
            />
          </TouchableOpacity>
        </View>
      </View>

      {isEscola ? null : (
        <View style={styles.statusLinha} accessibilityRole="radiogroup">
          {STATUS_PRESENCA.map((status) => {
            const info = STATUS_PRESENCA_INFO[status];
            const ativo = statusAtual === status;
            const corAtiva = modoDirecao
              ? status === 'PRESENTE'
                ? colors.drivingSuccess
                : status === 'ENTREGUE'
                  ? colors.drivingInfo
                  : colors.drivingError
              : info.cor;
            return (
              <TouchableOpacity
                key={status}
                style={[
                  styles.statusBtn,
                  modoDirecao && styles.statusBtnDark,
                  ativo &&
                    (modoDirecao
                      ? { backgroundColor: corAtiva, borderColor: corAtiva }
                      : { backgroundColor: info.fundo, borderColor: info.cor }),
                ]}
                onPress={() => !ativo && onMarcarPresenca(parada.id, status)}
                disabled={desabilitado}
                accessibilityRole="radio"
                accessibilityState={{ checked: ativo, disabled: desabilitado }}
                accessibilityLabel={`${parada.nome}: ${info.rotulo}`}
              >
                <Ionicons
                  name={info.icone}
                  size={modoDirecao ? 20 : 16}
                  color={ativo ? (modoDirecao ? colors.drivingBg : info.cor) : modoDirecao ? colors.drivingTextSecondary : colors.textMuted}
                />
                <Text
                  style={[
                    styles.statusTexto,
                    modoDirecao && styles.statusTextoDark,
                    ativo && { color: modoDirecao ? colors.drivingBg : info.cor },
                  ]}
                >
                  {info.rotulo}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </View>
  );

  if (isEscola || desabilitado) return conteudo;

  return (
    <ReanimatedSwipeable
      ref={swipeableRef}
      friction={2}
      leftThreshold={60}
      rightThreshold={60}
      overshootLeft={false}
      overshootRight={false}
      renderLeftActions={() => (
        <View
          style={[
            styles.swipeAction,
            styles.swipeActionLeft,
            { backgroundColor: proximoDireita === 'ENTREGUE' ? colors.info : colors.success },
          ]}
        >
          <Ionicons name={infoDireita.icone} size={22} color={colors.white} />
          <Text style={styles.swipeText}>{infoDireita.rotulo}</Text>
        </View>
      )}
      renderRightActions={() => (
        <View style={[styles.swipeAction, styles.swipeActionRight, { backgroundColor: colors.error }]}>
          <Ionicons name="close-circle" size={22} color={colors.white} />
          <Text style={styles.swipeText}>Ausente</Text>
        </View>
      )}
      onSwipeableOpen={(direction) => {
        if (direction === 'right') {
          if (statusAtual !== proximoDireita) onMarcarPresenca(parada.id, proximoDireita);
        } else if (direction === 'left') {
          if (statusAtual !== 'AUSENTE') onMarcarPresenca(parada.id, 'AUSENTE');
        }
        swipeableRef.current?.close();
      }}
    >
      {conteudo}
    </ReanimatedSwipeable>
  );
}

const styles = StyleSheet.create({
  parada: {
    backgroundColor: colors.white,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.borderLight,
    padding: 12,
    gap: 10,
  },
  paradaDark: {
    backgroundColor: colors.drivingCard,
    borderColor: colors.drivingBorder,
    borderRadius: 16,
    padding: 16,
    gap: 12,
  },
  paradaEscola: { backgroundColor: colors.successSoft },
  paradaEscolaDark: { backgroundColor: colors.drivingCardAlt, borderColor: colors.drivingSuccess },
  paradaProxima: { borderColor: colors.primary, borderWidth: 1.5 },
  paradaProximaDark: { borderColor: colors.drivingPrimary, borderWidth: 2 },
  paradaTopo: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  ordem: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  ordemDark: { width: 40, height: 40, borderRadius: 20 },
  ordemAluno: { backgroundColor: colors.primary },
  ordemEscola: { backgroundColor: colors.success },
  ordemText: { color: colors.white, fontWeight: '700', fontSize: 13 },
  ordemTextDark: { fontSize: 16 },
  paradaInfo: { flex: 1 },
  nomeLinha: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  paradaNome: { flexShrink: 1, fontSize: 14, fontWeight: '700', color: colors.text },
  paradaNomeDark: { fontSize: 18, color: colors.drivingText },
  paradaNomeEscola: { color: colors.success },
  paradaNomeEscolaDark: { color: colors.drivingSuccess },
  paradaMeta: { marginTop: 2, fontSize: 12, color: colors.textMuted },
  paradaMetaDark: { marginTop: 3, fontSize: 14, color: colors.drivingTextSecondary },
  proximaBadge: {
    backgroundColor: colors.primarySoft,
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  proximaBadgeDark: { backgroundColor: colors.drivingPrimary },
  proximaBadgeTexto: { fontSize: 10, fontWeight: '700', color: colors.primaryDark },
  atalhos: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  atalhoBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  atalhoBtnDark: { width: 42, height: 42, borderRadius: 21 },
  atalhoWhatsapp: { backgroundColor: colors.whatsapp },
  atalhoNav: {
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
  },
  atalhoNavDark: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.drivingCardAlt,
    borderWidth: 1,
    borderColor: colors.drivingPrimary,
  },
  statusLinha: { flexDirection: 'row', gap: 6 },
  statusBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    minHeight: 36,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.backgroundAlt,
  },
  statusBtnDark: {
    minHeight: 50,
    borderRadius: 12,
    borderColor: colors.drivingBorder,
    backgroundColor: colors.drivingCardAlt,
    gap: 6,
  },
  statusTexto: { fontSize: 12, fontWeight: '700', color: colors.textMuted },
  statusTextoDark: { fontSize: 14, color: colors.drivingTextSecondary },
  swipeAction: {
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 18,
    borderRadius: 14,
    gap: 4,
    minWidth: 96,
  },
  swipeActionLeft: { marginRight: 6 },
  swipeActionRight: { marginLeft: 6 },
  swipeText: { color: colors.white, fontSize: 12, fontWeight: '700' },
});
