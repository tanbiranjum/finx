const { withMainActivity } = require('expo/config-plugins')

const START = 'override fun invokeDefaultOnBackPressed() {\n'
const LINE = '      if (moveTaskToBack(false)) return\n'

/**
 * Back on the first screen puts FinX in the background. Android does that by itself only for an app
 * opened from its icon. Opened by a link, such as "New note", it destroys the screen but keeps the JS
 * in memory. Expo Router then ignores the next link, and rebuilding the screens crashed once in testing.
 */
module.exports = (config) =>
  withMainActivity(config, (c) => {
    const code = c.modResults.contents
    if (code.includes(LINE)) return c
    if (!code.includes(START)) throw new Error('with-back-to-background: MainActivity has changed')
    c.modResults.contents = code.replace(START, START + LINE)
    return c
  })
