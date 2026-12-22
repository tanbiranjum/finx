# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

FinX is an offline personal finance tracker (Expo SDK 56, React Native, TypeScript). There is no server, account, or analytics. All data stays on the device, so do not add network calls that send user data. The shipped product is an Android APK. SMS import and the home-screen widget are Android only.

## Commands

The lockfile is `bun.lock`, so use bun.

```bash
bun install
bun run android        # native build and run (needed for SMS import and the widget)
bun run start          # Metro dev server
bun run lint           # Biome check on ./src
bun run format         # Biome check with fixes written
bunx tsc --noEmit      # type check (no package script for this)
bun run db:generate    # generate a migration after editing src/db/schema.ts
```

- `bun run test` runs `src/db/repo.test.js`, `src/lib/format.test.js` (money, dates, Bangla text, color contrast), `src/lib/backup.test.js` (weekly backup, backup password, fake SMS rule), `src/lib/budget.test.js` (safe today, meter, fiscal year, fees), `src/lib/deshi.test.js` (khata, taught SMS, shared costs, month story, tool form labels) `src/lib/note.test.js` (notes), `src/lib/daily.test.js` (evening reply, reminders, warranty, shared bank text) and `src/lib/quick.test.js` (one-line entry, Bangla number words, shops in SMS). It passes `--isolate`, which plain `bun test` does not, and the files fail without it. The first runs the real `repo.ts`, drizzle driver, and migrations against an in-memory database. Run one test with `bun run test -t "name"`. They are `.js` because `@types/bun` is not installed.
- Do not run `reset-project`. It is the Expo starter script and it moves or deletes `src/`.
- `/android` and `/ios` are generated and gitignored. Make native changes in `app.json` or `modules/`.
- A local Android build needs `ANDROID_HOME` (Homebrew: `/opt/homebrew/share/android-commandlinetools`), platform 36, build tools 35 and 36, NDK 27.1 and Java 17. Run `bunx expo prebuild --platform android --no-install` after changing `app.json` or `plugins/`, then `./gradlew :app:assembleRelease -PreactNativeArchitectures=arm64-v8a` in `android/`.
- Test on a real Android build before a release. The web version and the test mocks accept things Android refuses, for example `AESSealedData.fromCombined` takes only bytes there.
- `scripts/sign-release.sh [abi]` builds and signs a release with the private key into `dist/`. The key is in `~/.finx-signing`, the password is in the macOS Keychain (`finx-signing`). Never commit them. The app ID is `com.tanbiranjum.finx`. The upstream app is `com.shahriyardx.finx`, so the two install side by side, and people move over with backup and restore.
- A release bump changes `version` in both `app.json` and `package.json`, plus `android.versionCode` in `app.json`.

## Architecture

### Data flow

SQLite is the only store. Screens read with Drizzle's `useLiveQuery(db.select()...)`, so they refresh on their own after a write. All writes go through functions in `src/db/repo.ts`. No other file writes to the database.

Rules that keep money correct:

- Amounts are positive integer minor units (1 BDT = 100). `type` gives the direction. Use `parseMoney` and `formatMoney` in `src/lib/format.ts`. Dates are epoch milliseconds.
- `wallets.balance` is a stored running total, not computed from history. Any function that adds, edits, or removes a money movement must also adjust the balance.
- `db.transaction` callbacks must be synchronous: use `.run()`, `.get()`, or `.all()`, and never `await`. The expo-sqlite driver in drizzle-orm commits as soon as the callback returns, so an async callback runs outside the transaction and is not rolled back on failure.
- Transfers live in their own table and never count as income or expense.
- Debts and repayments move a wallet only when `walletId` is set. A null `walletId` means tracking only, or cash. In `recordPayment`, leaving `walletId` out falls back to the debt's wallet, so pass `null` for cash.
- An SMS entry goes through `addSmsTransaction`, which stores the bank's stated balance in `wallets.smsBalance` and adds the fee only when the balances prove it is on top of the amount.
- Tools keep their rows in `records` (`kind`, optional `parentId`, JSON `data`). Money moves only through the linked transaction: use `addRecord` with `entry`, and `deleteRecord`, which undoes that entry but not those of the rows inside.
- `splitRemittance` keeps the ids of its transfers in the record (`data.transfers`), and `deleteRecord` and `deleteTransaction` undo those too.
- `openNewKhata` closes a person's open loans and carries the rest into one new debt (`debts.carriedTo`). Payments of a carried debt cannot be deleted. Deleting the new debt opens the old ones again, and is refused while it has payments.
- Deleting a debt does not reverse wallet balances. This is intentional, and the confirm dialog says so. Deleting a transaction, transfer, or repayment does reverse them.
- For bulk deletes, keep `.where(sql\`1 = 1\`)`. A bare `DELETE` skips SQLite's update hook, so live queries would not refresh.
- `src/db/client.ts` turns on `PRAGMA foreign_keys`, which SQLite leaves off by default. `deleteWallet`, `deletePerson`, `deleteDebt`, and `resetData` rely on the cascades. Older app versions did not enforce them, so `importData` drops rows whose parent is missing.

### Schema changes

1. Edit `src/db/schema.ts`, then run `bun run db:generate`. Commit everything it changes in `drizzle/`. The `.sql` files are bundled through `babel.config.js` and `metro.config.js`.
2. Migrations run on app start in `src/app/_layout.tsx`, which blocks the UI until they finish. The headless tasks below call `ensureMigrated()` (`src/db/migrate.ts`), because after an update they can run before the app is opened.
3. Watch for generated migrations that rebuild a table (create new, copy, `DROP TABLE`). Migrations run inside a transaction, where `PRAGMA foreign_keys=OFF` does nothing, so dropping a parent table would cascade and delete its child rows. Turn foreign keys off before `useMigrations` runs, or avoid the rebuild.
4. `ALTER TABLE ... ADD ... REFERENCES` is generated without its `ON DELETE` rule. Add it to the `.sql` by hand (see `0008`).
5. For a new table, add it to `EXTRA_TABLES` in `src/db/repo.ts` (parents first), or backups will miss it.

### Entry points and background work

`index.js` is the custom entry. It starts expo-router and registers two headless handlers (JS that Android runs with no UI on screen):

- **Widget:** `src/widgets/task-handler.tsx` renders the balance widget from the database. While the app is open, `WidgetUpdater` pushes updates.
- **Evening reply:** `ReplyReceiver.kt` (a subclass of Expo's `NotificationsService`, so View and Undo still reach Expo), then `SmsHeadlessTaskService.kt` with `task=EveningTask`, then `eveningTask` in `src/lib/evening.ts`. Nobody looks at this entry before it is saved, so `parseMany` must never guess: anything unclear becomes a note. `addReply` saves all of it or nothing. Do not use expo-task-manager for this, it would also start on SMS buttons.
- **Bank SMS:** `SmsReceiver.kt`, then `SmsHeadlessTaskService.kt` (both in `modules/sms-listener`), then the `SmsImportTask` JS task, then `importSms` in `src/lib/sms-import.ts`. This one path handles the app being open, in the background, or killed. The module's `addSmsListener` is currently unused. `importSms` skips a repeat of the same message body within 2 minutes.

Code reached from these handlers cannot use React context or hooks.

`smsImportTask` must end with `finishSms(startId)`. React Native 0.85 does not register the module that reports a finished task, so without it the service stays awake for 30 seconds and Android can deliver the same SMS twice. The Undo button on the notification must open the app, because a closed app only gets the last tapped button.

To support a new bank, add a parser in `src/lib/sms-parser.ts`, then extend `BankId` and `BANKS` in `src/lib/banks.ts`. `senderAliases` must be uppercase letters only, because senders are normalized that way before matching. Supported now: City Bank, Standard Chartered, bKash. People can also teach a format (`src/lib/sms-format.ts`, Tools). Those are `records` of kind `sms_format`, are tried when the built-in parser finds nothing, must have the same signal words (credited, failed and so on), and link to a wallet as `own:<SENDER>`. A phone number is never accepted as a sender. A wallet links to a bank through `wallets.smsSender`, which holds the bank id, not the raw sender name.

`_layout.tsx` also mounts UI-less components: `SmsImporter` (asks for permissions only), `RecurringRunner` (posts due recurring rules on launch and on return to the foreground), and `NotificationRouter` (View and Undo on SMS notifications).

### Backups

- `src/lib/backup.ts` saves, shares and restores. Restore through `restoreBackup`, not `importData`: a backup replaces every settings row, and `restoreBackup` puts this phone's own backup settings back.
- The weekly backup (`runAutoBackup`) runs when the app opens or returns, and after each SMS. It does not use expo-background-task, which needs a network. It must never open a picker. It keeps the newest four `finx-auto-*.json` files and never deletes others.
- A backup with photos is a zip (`PhotoZip.kt`): `backup.json` and the files, one at a time, each locked when there is a password. Without photos it is plain JSON, as before. `photosIn` finds the paths in the data, so a new photo folder must be added there and to `PHOTO` in `PhotoZip.kt`. An SMS never starts a backup with photos (`photos: false`), because Android allows it 30 seconds.
- `src/lib/backup-lock.ts` locks files with AES-GCM. The key comes from the password through `pbkdf2` in `modules/sms-listener` (Kotlin, because expo-crypto has none). The key is in SecureStore. The `backup_locked` setting stays on if the key is lost, so a backup is never silently saved unlocked.
- `src/lib/fake-sms.ts` warns about "you got money" SMS from normal mobile numbers. It must never say a message is safe, and the message is not stored.

### Lock screen

The PIN is optional. Its salted hash is in SecureStore, not SQLite, so it is not part of backups. `LockOverlay` covers the navigator instead of unmounting it, so half-filled forms survive a re-lock. Keep it that way. The app re-locks after 5 minutes in the background.

### UI conventions

- Routes are in `src/app` (typed routes on). Forms are modal routes in `src/app/modals`. Register new non-tab screens in `_layout.tsx` for their title and presentation.
- Colors are `Colors[look][mode]` in `src/constants/theme.ts`. Use `useTheme()` (`src/hooks/use-theme.ts`), `Spacing` (`src/constants/theme.ts`) for spacing, `useConfirm()` for dialogs instead of `Alert` (`info: true` for a message with only OK), and `<Money>` or `useFormat()` for amounts, dates and digits. `<Money hideable>` obeys the hide-amounts setting.
- All UI text lives in `src/i18n/en.ts` and `src/i18n/bn.ts` (same keys, checked by the types). Read it with `useT()`, or `strings(lang)` outside React. Never use `toLocaleString`: Android formats Bangla differently between phones.
- Use `TextInput` from `src/components/ui/text-input.tsx`, not React Native's, so the font loads. Read typed numbers through `parseMoney` or `asciiDigits`, because people type Bangla digits.
- Everything tappable is `<Press>` (`src/components/ui/press.tsx`), which shrinks under the finger and gives a tick. React Native's `Pressable` is only for the dark area behind a sheet. On/off settings are `<SwitchRow>`, so the whole row can be tapped. Lists on a screen with a text field need `keyboardShouldPersistTaps="handled"`, or the first tap only closes the keyboard.
- Put a screen's one main button in `<Footer>` at the bottom. Wrap forms in `<FormScreen>`, or the keyboard covers that button. Live queries start as an empty list, so check `updatedAt` before showing an empty message.
- Amma mode (`simple_mode` setting) replaces the tabs with `AmmaHome` in `(tabs)/_layout.tsx` and forces Bangla in `parsePreferences`. Its screens are `modals/amma-entry` and `modals/amma-list`.
- App preferences are string key/value rows in the `settings` table. Display ones (look, mode, language, hide amounts, currency) come from `usePreferences()`, or `loadPreferences()` in headless code. For the rest, components use `useLiveQuery` and other code `getSetting`, and all writes use `setSetting`. The biometric toggle is in SecureStore instead.
- Categories: entries store a built-in key or `c<id>` for one the user made. Read names and icons with `useCategories()`, not `categoryLabel`, or own categories show as a raw key.
- Extra features are tools: add them to `TOOLS` in `src/lib/tools.ts` with a group, a screen at `src/app/tools/<key>.tsx`, and texts under `tools.items`. Build the screens from `src/components/ui/kit.tsx`. Add and edit forms of tool records come from `RECORD_FORMS` in `src/lib/record-forms.ts`, shown by `modals/record-form`. A record with its own page is that tool's screen with `?id=`: set `page: true`, so deleting it leaves the page too. Shared costs are split with `splitAmount` (`src/lib/split.ts`), which never loses a poisha.
- Notes are `records` of kind `note` (`NoteData` in `src/lib/note.ts`). `text` is always the plain words, `html` is there only when the note has styling, photos are files in `notes/`. `remindAt` is its reminder. The editor is `react-native-enriched-html`. It is not controlled, saves when the page or app is left, and `patches/` stops it from fetching pasted web pictures. `modals/note` sends a note to a form with `quick` (or `preset`) and `noteId`. The form calls `finishNote(noteId)` after it saved, never before. That removes only a quick note (`isQuickNote`: nothing but text), any other note stays. `plugins/with-note-shortcut.js` adds "New note" to the app icon, and `ShortcutActivity.kt` opens it without closing the open screens. `plugins/with-back-to-background.js` keeps the activity alive on Back, because rebuilding it loses the link and crashed once in testing.
- Home is `BalanceHero`, two month cards and `QuickActions` (the fixed buttons plus starred tools; `HOME_TOOLS` always have a button). `wallets.kind` is null until the person picks one, so read it with `walletKind()`.
- Category budgets are one JSON setting (`category_budgets`). Change them with `setCategoryBudget`. `notifyBudgets` tells about 80% and 100% once a month each, from `WidgetUpdater` and the SMS task.
- The bazar list is `records` of kind `bazar`. `finishBazar` turns ticked, priced items into one expense and `price` records. Its price field is not controlled, because a controlled one dropped digits when typing fast.
- The PDF report is `reportHtml` (escapes all text) and `sharePdf`. It is made on the phone.
- Category, tool and wallet icons are `<Icon>` (`src/components/ui/icon.tsx`), never `MaterialCommunityIcons` directly. It draws a picture from `assets/pictures` for a known name, or the line icon. A new one needs a 168 px `.webp` there (Fluent Emoji, MIT) and a line in `pictures`. Buttons such as arrows and the tab bar stay line icons.
- Use `useToday()` for anything that depends on the date. React Compiler caches a `Date.now()` made during render.
- Receipts are stored as paths relative to the document directory. Load them with `resolveReceipt()`. Avatars are stored as absolute paths, so they can break after a reinstall. New photos go through `persistPhoto`, which makes them smaller.
- `plugins/with-text-width.js` stops Android 15 and newer from dropping the last word of Bangla text. Check Bangla on such a phone after a React Native upgrade.
- Reminders (notes, warranties, the evening question) are worked out from the data by `wantedReminders`. `syncReminders` makes the phone's list match, so never schedule one elsewhere. It leaves a reminder alone while the phone is late with it. If the phone is off at that time, Expo drops the reminder. `useAllowReminders` asks for the permissions.
- `src/app/+native-intent.ts` gets every link. It also repairs the first one: expo-router waits only 0.15 seconds for it, so a slow start (always right after an install) opened Home. Links from the widget use the scheme `com.tanbiranjum.finx`, because the upstream app also owns `finx://`.
- Things shared from other apps open `modals/share`. Read them with `getSharedPayloads`, not the resolved version, which opens shared links on the internet. A shared bank text has no sender, so `readShared` names a bank only when it is sure.
- React Compiler is enabled in `app.json`.
