import * as Haptics from 'expo-haptics'
import { Platform, Pressable, type PressableProps, type StyleProp, StyleSheet, type ViewStyle } from 'react-native'
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated'

const AnimatedPressable = Animated.createAnimatedComponent(Pressable)

type Props = Omit<PressableProps, 'style'> & { style?: StyleProp<ViewStyle> }

/**
 * Everything that can be tapped. It shrinks and dims under the finger, springs back, and gives the
 * phone's own key tick (which follows the phone's touch vibration setting). Use React Native's
 * Pressable only for the dark area behind a sheet.
 */
export function Press({ style, onPress, onPressIn, onPressOut, ...rest }: Props) {
  const down = useSharedValue(0)
  const still = useReducedMotion()
  const opacity = Number(StyleSheet.flatten(style)?.opacity ?? 1)
  const feedback = useAnimatedStyle(() => ({
    opacity: opacity * (1 - down.get() * 0.3),
    transform: [{ scale: still ? 1 : 1 - down.get() * 0.04 }],
  }))
  return (
    <AnimatedPressable
      {...rest}
      onPress={
        onPress
          ? (e) => {
              if (Platform.OS === 'android')
                Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Virtual_Key).catch(() => {})
              onPress(e)
            }
          : undefined
      }
      onPressIn={(e) => {
        down.set(withTiming(1, { duration: 70 }))
        onPressIn?.(e)
      }}
      onPressOut={(e) => {
        down.set(withSpring(0, { damping: 14, stiffness: 260 }))
        onPressOut?.(e)
      }}
      style={[style, feedback]}
    />
  )
}
