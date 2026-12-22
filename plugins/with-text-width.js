const { AndroidConfig, withAndroidStyles } = require('expo/config-plugins')

/**
 * From Android 15 the system draws text a little wider than React Native measured it, so the last
 * word wraps away and is lost. Bangla has it on many buttons ("পিন সরান" became "পিন"). This makes
 * Android draw with the measured width again. Remove it once React Native turns on
 * `fixTextClippingAndroid15useBoundsForWidth` by default.
 */
module.exports = (config) =>
  withAndroidStyles(config, (c) => {
    const { assignStylesValue, getAppThemeGroup } = AndroidConfig.Styles
    const style = { name: 'FinxText', parent: 'Widget.AppCompat.TextView' }
    c.modResults = assignStylesValue(c.modResults, {
      add: true,
      parent: style,
      name: 'android:useBoundsForWidth',
      value: 'false',
    })
    c.modResults = assignStylesValue(c.modResults, {
      add: true,
      parent: getAppThemeGroup(),
      name: 'android:textViewStyle',
      value: '@style/FinxText',
    })
    return c
  })
