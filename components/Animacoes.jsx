import { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { colors } from '../constants/colors';

/**
 * Wrapper tátil que reage ao toque com uma leve compressão elástica (scale).
 * Mantém sensação responsiva sem atrasar o clique.
 *
 * @param {Object} props
 * @param {React.ReactNode} props.children
 * @param {() => void} [props.onPress]
 * @param {boolean} [props.disabled]
 * @param {number} [props.escalaAtiva=0.965]
 * @param {object} [props.style]
 * @param {object} [props.contentStyle]
 */
export function BotaoAnimado({
  children,
  onPress,
  disabled = false,
  escalaAtiva = 0.965,
  style,
  contentStyle,
  ...rest
}) {
  const scale = useRef(new Animated.Value(1)).current;

  const animar = (toValue) => {
    Animated.spring(scale, {
      toValue,
      useNativeDriver: true,
      speed: 36,
      bounciness: 6,
    }).start();
  };

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      onPressIn={() => !disabled && animar(escalaAtiva)}
      onPressOut={() => animar(1)}
      style={style}
      {...rest}
    >
      <Animated.View style={[contentStyle, { transform: [{ scale }] }]}>
        {children}
      </Animated.View>
    </Pressable>
  );
}

/**
 * Entrada suave (fade + pequeno deslocamento vertical) ao montar a seção.
 *
 * @param {Object} props
 * @param {React.ReactNode} props.children
 * @param {number} [props.delay=0]
 * @param {number} [props.distancia=10]
 * @param {number} [props.duracao=260]
 * @param {object} [props.style]
 */
export function EntradaSuave({
  children,
  delay = 0,
  distancia = 10,
  duracao = 260,
  style,
}) {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(distancia)).current;

  useEffect(() => {
    const anim = Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: duracao,
        delay,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: duracao,
        delay,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [delay, duracao, opacity, translateY]);

  return (
    <Animated.View style={[style, { opacity, transform: [{ translateY }] }]}>
      {children}
    </Animated.View>
  );
}

/**
 * Indicador circular com pulso calmo para estados "Ao vivo" / rota em andamento.
 *
 * @param {Object} props
 * @param {string} [props.cor]
 * @param {number} [props.tamanho=7]
 */
export function PontoPulsante({ cor = colors.success, tamanho = 7 }) {
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 1400,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 0,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  const haloScale = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 2.3],
  });
  const haloOpacity = pulse.interpolate({
    inputRange: [0, 0.7, 1],
    outputRange: [0.55, 0.15, 0],
  });

  const raio = tamanho / 2;

  return (
    <View style={[styles.pontoWrap, { width: tamanho + 4, height: tamanho + 4 }]}>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.pontoHalo,
          {
            width: tamanho,
            height: tamanho,
            borderRadius: raio,
            backgroundColor: cor,
            opacity: haloOpacity,
            transform: [{ scale: haloScale }],
          },
        ]}
      />
      <View
        style={{
          width: tamanho,
          height: tamanho,
          borderRadius: raio,
          backgroundColor: cor,
        }}
      />
    </View>
  );
}

/**
 * Barras sutis de onda sonora (animadas quando ativo, ou em respiração leve no modo ambiente).
 *
 * @param {Object} props
 * @param {boolean} [props.ativo=true]
 * @param {boolean} [props.suave=false]
 * @param {string} [props.cor]
 */
export function OndasVoz({ ativo = true, suave = false, cor = colors.primaryDark }) {
  const b1 = useRef(new Animated.Value(0.45)).current;
  const b2 = useRef(new Animated.Value(0.85)).current;
  const b3 = useRef(new Animated.Value(0.6)).current;
  const b4 = useRef(new Animated.Value(0.95)).current;

  useEffect(() => {
    const barras = [b1, b2, b3, b4];
    if (!ativo) {
      barras.forEach((b, i) => b.setValue([0.45, 0.85, 0.6, 0.9][i]));
      return undefined;
    }

    const duracoes = suave ? [900, 1100, 820, 1000] : [340, 420, 300, 380];
    const minimos = suave ? [0.4, 0.55, 0.45, 0.5] : [0.25, 0.3, 0.2, 0.35];

    const anims = barras.map((valor, i) =>
      Animated.loop(
        Animated.sequence([
          Animated.timing(valor, {
            toValue: 1,
            duration: duracoes[i],
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
          Animated.timing(valor, {
            toValue: minimos[i],
            duration: duracoes[i],
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
        ])
      )
    );

    anims.forEach((a) => a.start());
    return () => anims.forEach((a) => a.stop());
  }, [ativo, suave, b1, b2, b3, b4]);

  const alturas = [14, 20, 16, 20];
  const valores = [b1, b2, b3, b4];

  return (
    <View style={styles.ondasWrap} pointerEvents="none">
      {valores.map((valor, i) => (
        <Animated.View
          key={i}
          style={[
            styles.ondaBarra,
            {
              height: alturas[i],
              backgroundColor: cor,
              transform: [{ scaleY: valor }],
            },
          ]}
        />
      ))}
    </View>
  );
}

/**
 * Halo pulsante discreto para o botão de microfone durante a escuta por voz.
 *
 * @param {Object} props
 * @param {boolean} props.ativo
 * @param {string} [props.cor]
 * @param {React.ReactNode} props.children
 */
export function HaloPulso({ ativo, cor = colors.primaryHalo, children }) {
  const scale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!ativo) {
      Animated.spring(scale, { toValue: 1, useNativeDriver: true, speed: 24 }).start();
      return undefined;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(scale, {
          toValue: 1.12,
          duration: 550,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(scale, {
          toValue: 1,
          duration: 550,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [ativo, scale]);

  return (
    <Animated.View
      style={[
        styles.haloWrap,
        { backgroundColor: cor, transform: [{ scale }] },
      ]}
    >
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  pontoWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  pontoHalo: {
    position: 'absolute',
  },
  ondasWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    height: 22,
    paddingLeft: 4,
  },
  ondaBarra: {
    width: 3,
    borderRadius: 2,
    opacity: 0.8,
  },
  haloWrap: {
    padding: 4,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
