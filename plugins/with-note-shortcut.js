const { AndroidConfig, withAndroidManifest, withDangerousMod } = require('expo/config-plugins')
const fs = require('node:fs')
const path = require('node:path')

const label = (text) =>
  `<?xml version="1.0" encoding="utf-8"?>\n<resources><string name="shortcut_new_note">${text}</string></resources>\n`

const files = (pkg) => ({
  'values/shortcuts.xml': label('New note'),
  'values-bn/shortcuts.xml': label('নতুন নোট'),
  'drawable/shortcut_note.xml': `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="48dp" android:height="48dp" android:viewportWidth="48" android:viewportHeight="48">
  <path android:fillColor="#163300" android:pathData="M24,2a22,22 0,1 1,0 44a22,22 0,1 1,0 -44z"/>
  <path android:fillColor="#FFFFFF" android:pathData="M15,29.25V33h3.75L29.81,21.94l-3.75,-3.75L15,29.25zM32.71,19.04c0.39,-0.39 0.39,-1.02 0,-1.41l-2.34,-2.34c-0.39,-0.39 -1.02,-0.39 -1.41,0l-1.83,1.83 3.75,3.75 1.83,-1.83z"/>
</vector>
`,
  'xml/shortcuts.xml': `<?xml version="1.0" encoding="utf-8"?>
<shortcuts xmlns:android="http://schemas.android.com/apk/res/android">
  <shortcut android:shortcutId="new_note" android:enabled="true" android:icon="@drawable/shortcut_note" android:shortcutShortLabel="@string/shortcut_new_note">
    <intent android:action="android.intent.action.VIEW" android:data="finx:///modals/note" android:targetPackage="${pkg}" android:targetClass="expo.modules.smslistener.ShortcutActivity"/>
  </shortcut>
</shortcuts>
`,
})

/** Hold the FinX icon on the phone's home screen for "New note". The label follows the phone's language. */
module.exports = (config) => {
  config = withAndroidManifest(config, (c) => {
    const activity = AndroidConfig.Manifest.getMainActivityOrThrow(c.modResults)
    const name = 'android.app.shortcuts'
    activity['meta-data'] = [
      ...(activity['meta-data'] ?? []).filter((m) => m.$['android:name'] !== name),
      { $: { 'android:name': name, 'android:resource': '@xml/shortcuts' } },
    ]
    return c
  })
  return withDangerousMod(config, [
    'android',
    (c) => {
      const res = path.join(c.modRequest.platformProjectRoot, 'app/src/main/res')
      for (const [file, text] of Object.entries(files(c.android.package))) {
        fs.mkdirSync(path.dirname(path.join(res, file)), { recursive: true })
        fs.writeFileSync(path.join(res, file), text)
      }
      return c
    },
  ])
}
