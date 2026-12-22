import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons'
import { useEffect } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'

const SIZE = 168
const CLAY = '#C4623A'
const CLAY_DARK = '#9C4524'
const GOLD = '#F5B921'

/** The pot itself: a round clay bank with a coin slot, filled with gold from below. */
function Pot({ fill }: { fill: number }) {
  const level = useSharedValue(0)
  useEffect(() => {
    // Reanimated skips the movement when the phone asks for less motion.
    level.set(withTiming(Math.min(1, Math.max(0, fill)), { duration: 600 }))
  }, [fill, level])
  const gold = useAnimatedStyle(() => ({ height: `${level.get() * 100}%` }))
  return (
    <View style={styles.pot}>
      <View style={styles.knob} />
      <View style={styles.body}>
        <Animated.View style={[styles.gold, gold]} />
        <View style={styles.slot} />
        <View style={styles.shine} />
      </View>
    </View>
  )
}

/** A clay bank (matir bank). `fill` goes from 0 to 1. When `broken`, it lies open with its coins. */
export function ClayJar({ fill, broken, label }: { fill: number; broken: boolean; label: string }) {
  const open = useSharedValue(0)
  useEffect(() => {
    open.set(withTiming(broken ? 1 : 0, { duration: 500 }))
  }, [broken, open])
  const left = useAnimatedStyle(() => ({
    transform: [{ translateX: -26 * open.get() }, { rotate: `${-16 * open.get()}deg` }],
  }))
  const right = useAnimatedStyle(() => ({
    transform: [{ translateX: 26 * open.get() }, { rotate: `${16 * open.get()}deg` }],
  }))
  const coins = useAnimatedStyle(() => ({ opacity: open.get() }))

  return (
    <View style={styles.stage} accessible accessibilityRole="image" accessibilityLabel={label}>
      <Animated.View style={[styles.half, left]}>
        <Pot fill={broken ? 0 : fill} />
      </Animated.View>
      <Animated.View style={[styles.half, right]}>
        <View style={{ marginLeft: -SIZE / 2 }}>
          <Pot fill={broken ? 0 : fill} />
        </View>
      </Animated.View>
      <Animated.View style={[styles.coins, coins]}>
        <MaterialCommunityIcons name="circle-multiple" size={56} color={GOLD} />
      </Animated.View>
    </View>
  )
}

const styles = StyleSheet.create({
  stage: { height: SIZE + 40, flexDirection: 'row', justifyContent: 'center', alignItems: 'center' },
  half: { width: SIZE / 2, height: SIZE + 20, overflow: 'hidden' },
  pot: { width: SIZE, height: SIZE + 20, alignItems: 'center' },
  knob: { width: 34, height: 26, borderTopLeftRadius: 14, borderTopRightRadius: 14, backgroundColor: CLAY_DARK },
  body: {
    width: SIZE,
    height: SIZE - 6,
    borderRadius: SIZE / 2,
    borderWidth: 8,
    borderColor: CLAY_DARK,
    backgroundColor: CLAY,
    overflow: 'hidden',
    justifyContent: 'flex-end',
  },
  gold: { backgroundColor: GOLD, width: '100%' },
  slot: {
    position: 'absolute',
    top: 26,
    alignSelf: 'center',
    width: 54,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#4A1E0E',
  },
  shine: {
    position: 'absolute',
    left: 22,
    top: 44,
    width: 12,
    height: 44,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.22)',
  },
  coins: { position: 'absolute', bottom: 8, alignSelf: 'center' },
})
