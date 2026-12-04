import { useRef } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { colors } from '../constants/colors';
import { STATUS_PRESENCA } from '../contexts/ChamadaContext';
import { STATUS_PRESENCA_INFO } from '../utils/presenca';
import { proximoStatusSwipeDireita } from '../utils/rotaAtiva';

/**
 * Card de parada (aluno ou escola) da tela de rota ao vivo.
 * Suporta gesto de swipe em paradas de aluno (direita: Presente/Entregue, esquerda: Ausente).
 *
 * @param {Object} props
 * @param {object} props.parada
 * @param {number} props.index
 * @param {'PRESENTE'|'AUSENTE'|'ENTREGUE'|undefined} props.statusAtual
 * @param {boolean} props.desabilitado
 * @param {boolean} [props.ehProxima] mostra o selo "Próxima" no card da lista
 * @param {string|null} [props.destaque] rótulo do card em destaque (ex.: "Próxima parada"); com ele o card fica maior
 * @param {(alunoId: string, status: string) => void} props.onMarcarPresenca
 * @param {(parada: object) => void} props.onNavegar
 * @param {(parada: object) => void} props.onAvisarChegando
 */
export function ParadaRotaCard({
  parada,
  index,
  statusAtual,
  desabilitado,
  ehProxima = false,
  destaque = null,
  onMarcarPresenca,
  onNavegar,
  onAvisarChegando,
}) {
  const { t } = useTranslation('itinerarios');
  const swipeableRef = useRef(null);
  const isEscola = parada.tipo === 'escola';
  const emDestaque = Boolean(destaque);
  const proximoDireita = proximoStatusSwipeDireita(statusAtual);
  const infoDireita = STATUS_PRESENCA_INFO[proximoDireita];

  const conteudo = (
    <View
      style={[
        styles.parada,
        isEscola && styles.paradaEscola,
        ehProxima && !emDestaque && styles.paradaProxima,
        emDestaque && styles.paradaDestaque,
      ]}
    >
      {emDestaque ? (
        <View style={styles.destaquePill}>
          <Ionicons name={isEscola ? 'school' : 'navigate-circle'} size={13} color={colors.primaryDark} />
          <Text style={styles.destaqueTexto}>
            {t('paradaCard.destaque', { numero: index + 1, rotulo: destaque })}
          </Text>
        </View>
      ) : null}

      <View style={styles.paradaTopo}>
        <View
          style={[
            styles.ordem,
            emDestaque && styles.ordemDestaque,
            isEscola ? styles.ordemEscola : styles.ordemAluno,
          ]}
        >
          {isEscola ? (
            <Ionicons name="school" size={emDestaque ? 18 : 16} color={colors.white} />
          ) : (
            <Text style={[styles.ordemText, emDestaque && styles.ordemTextDestaque]}>{index + 1}</Text>
          )}
        </View>

        <View style={styles.paradaInfo}>
          <View style={styles.nomeLinha}>
            <Text
              style={[
                styles.paradaNome,
                isEscola && styles.paradaNomeEscola,
                emDestaque && styles.paradaNomeDestaque,
              ]}
              numberOfLines={1}
            >
              {parada.nome}
            </Text>
            {ehProxima && !emDestaque ? (
              <View style={styles.proximaBadge}>
                <Text style={styles.proximaBadgeTexto}>{t('paradaCard.proxima')}</Text>
              </View>
            ) : null}
          </View>
          <Text style={[styles.paradaMeta, emDestaque && styles.paradaMetaDestaque]} numberOfLines={1}>
            {isEscola ? parada.endereco || parada.cidade : parada.endereco || parada.escola}
          </Text>
        </View>

        <View style={styles.atalhos}>
          {!isEscola ? (
            <TouchableOpacity
              style={[styles.atalhoBtn, emDestaque && styles.atalhoBtnDestaque, styles.atalhoWhatsapp]}
              onPress={() => onAvisarChegando(parada)}
              accessibilityRole="button"
              accessibilityLabel={t('paradaCard.avisarChegando', { nome: parada.nome })}
              hitSlop={4}
            >
              <Ionicons name="logo-whatsapp" size={emDestaque ? 18 : 15} color={colors.white} />
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity
            style={[styles.atalhoBtn, emDestaque && styles.atalhoBtnDestaque, styles.atalhoNav]}
            onPress={() => onNavegar(parada)}
            accessibilityRole="button"
            accessibilityLabel={t('paradaCard.abrirNavegacao', { nome: parada.nome })}
            hitSlop={4}
          >
            <Ionicons name="navigate" size={emDestaque ? 18 : 15} color={colors.primary} />
          </TouchableOpacity>
        </View>
      </View>

      {isEscola ? null : (
        <View style={styles.statusLinha} accessibilityRole="radiogroup">
          {STATUS_PRESENCA.map((status) => {
            const info = STATUS_PRESENCA_INFO[status];
            const ativo = statusAtual === status;
            return (
              <TouchableOpacity
                key={status}
                style={[
                  styles.statusBtn,
                  emDestaque && styles.statusBtnDestaque,
                  ativo && { backgroundColor: info.fundo, borderColor: info.cor },
                ]}
                onPress={() => !ativo && onMarcarPresenca(parada.id, status)}
                disabled={desabilitado}
                accessibilityRole="radio"
                accessibilityState={{ checked: ativo, disabled: desabilitado }}
                accessibilityLabel={`${parada.nome}: ${info.rotulo}`}
              >
                <Ionicons name={info.icone} size={emDestaque ? 18 : 16} color={ativo ? info.cor : colors.textMuted} />
                <Text
                  style={[
                    styles.statusTexto,
                    emDestaque && styles.statusTextoDestaque,
                    ativo && { color: info.cor },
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
          <Text style={styles.swipeText}>{t('comum:presenca.AUSENTE')}</Text>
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
  paradaEscola: { backgroundColor: colors.successSoft },
  paradaProxima: { borderColor: colors.primary, borderWidth: 1.5 },
  paradaDestaque: {
    borderColor: colors.primary,
    borderWidth: 2,
    borderRadius: 18,
    padding: 14,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
  },
  destaquePill: {
    flexDirection: 'row',
    alignSelf: 'flex-start',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.primarySoft,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  destaqueTexto: { fontSize: 11, fontWeight: '800', color: colors.primaryDark, textTransform: 'uppercase' },
  paradaTopo: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  ordem: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  ordemDestaque: { width: 38, height: 38, borderRadius: 19 },
  ordemAluno: { backgroundColor: colors.primary },
  ordemEscola: { backgroundColor: colors.success },
  ordemText: { color: colors.white, fontWeight: '700', fontSize: 13 },
  ordemTextDestaque: { fontSize: 15 },
  paradaInfo: { flex: 1 },
  nomeLinha: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  paradaNome: { flexShrink: 1, fontSize: 14, fontWeight: '700', color: colors.text },
  paradaNomeEscola: { color: colors.success },
  paradaNomeDestaque: { fontSize: 17, fontWeight: '800' },
  paradaMeta: { marginTop: 2, fontSize: 12, color: colors.textMuted },
  paradaMetaDestaque: { fontSize: 13, color: colors.textSecondary },
  proximaBadge: {
    backgroundColor: colors.primarySoft,
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  proximaBadgeTexto: { fontSize: 10, fontWeight: '700', color: colors.primaryDark },
  atalhos: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  atalhoBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  atalhoBtnDestaque: { width: 42, height: 42, borderRadius: 21 },
  atalhoWhatsapp: { backgroundColor: colors.whatsapp },
  atalhoNav: {
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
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
  statusBtnDestaque: { minHeight: 44, borderRadius: 12 },
  statusTexto: { fontSize: 12, fontWeight: '700', color: colors.textMuted },
  statusTextoDestaque: { fontSize: 13 },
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
