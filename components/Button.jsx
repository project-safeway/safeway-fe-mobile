import { forwardRef, useRef } from 'react';
import { Animated, Pressable, Text, StyleSheet, ActivityIndicator } from 'react-native';
import { colors } from '../constants/colors';

/**
 * @param {Object} props
 * @param {string} props.title
 * @param {() => void} [props.onPress]
 * @param {'primary' | 'outline' | 'soft'} [props.variant]
 * @param {boolean} [props.loading]
 * @param {boolean} [props.disabled]
 * @param {object} [props.style]
 */
export const Button = forwardRef(function Button(
  {
    title,
    onPress,
    variant = 'primary',
    loading = false,
    disabled = false,
    style,
  },
  ref
) {
  const isOutline = variant === 'outline';
  const isSoft = variant === 'soft';
  const isDisabled = disabled || loading;
  const scale = useRef(new Animated.Value(1)).current;

  const animar = (toValue) => {
    Animated.spring(scale, {
      toValue,
      useNativeDriver: true,
      speed: 38,
      bounciness: 6,
    }).start();
  };

  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Pressable
        ref={ref}
        style={[
          styles.base,
          variant === 'primary' && styles.primary,
          isOutline && styles.outline,
          isSoft && styles.soft,
          isDisabled && styles.disabled,
          style,
        ]}
        onPress={onPress}
        onPressIn={() => !isDisabled && animar(0.97)}
        onPressOut={() => animar(1)}
        disabled={isDisabled}
      >
        {loading ? (
          <ActivityIndicator color={isOutline || isSoft ? colors.primary : colors.white} />
        ) : (
          <Text
            style={[
              styles.text,
              isOutline && styles.textOutline,
              isSoft && styles.textSoft,
            ]}
          >
            {title}
          </Text>
        )}
      </Pressable>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  base: {
    minHeight: 54,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  primary: {
    backgroundColor: colors.primary,
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.28,
    shadowRadius: 10,
    elevation: 4,
  },
  outline: {
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: colors.primary,
  },
  soft: {
    backgroundColor: colors.primarySoft,
    borderRadius: 12,
    minHeight: 42,
    paddingHorizontal: 14,
  },
  disabled: {
    opacity: 0.55,
  },
  text: {
    color: colors.white,
    fontSize: 16,
    fontWeight: '700',
  },
  textOutline: {
    color: colors.primary,
  },
  textSoft: {
    color: colors.primaryDark,
    fontSize: 14,
    fontWeight: '600',
  },
});
