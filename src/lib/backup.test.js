// Weekly backup, backup password and fake SMS rule. Only native modules are replaced.
import { Database } from 'bun:sqlite'
import { beforeEach, describe, expect, mock, test } from 'bun:test'
import * as node from 'node:crypto'
import { readFileSync } from 'node:fs'

const raw = new Database(':memory:')
mock.module('expo-sqlite', () => ({
  addDatabaseChangeListener: () => ({ remove() {} }),
  openDatabaseSync: () => ({
    execSync: (s) => raw.run(s),
    prepareSync: (s) => ({
      executeSync(params) {
        const { changes, lastInsertRowid } = raw.prepare(s).run(...params)
        return { changes, lastInsertRowId: Number(lastInsertRowid) }
      },
      executeForRawResultSync: (params) => {
        const rows = raw.prepare(s).values(...params)
        return { getAllSync: () => rows }
      },
    }),
  }),
}))
mock.module('react-native', () => ({ Platform: { OS: 'android', select: (o) => o.default ?? o.web } }))
let picked = null
mock.module('expo-document-picker', () => ({
  getDocumentAsync: async () => ({ canceled: !picked, assets: [{ uri: picked }] }),
}))
mock.module('expo-sharing', () => ({}))

const secure = new Map()
mock.module('expo-secure-store', () => ({
  getItemAsync: async (k) => secure.get(k) ?? null,
  setItemAsync: async (k, v) => void secure.set(k, v),
  deleteItemAsync: async (k) => void secure.delete(k),
}))

let slow = 0
const zip = { text: null, lost: 0, calls: [] }
mock.module('../../modules/sms-listener', () => ({
  default: {
    writeZip: async (uri, text, photos, key) => {
      zip.calls.push({ uri, photos, key })
      files.set(uri, text)
    },
    readZipText: async () => zip.text,
    restoreZipPhotos: async (uri, key) => {
      zip.calls.push({ restored: uri, key })
      return zip.lost
    },
  },
  pbkdf2: async (p, salt, rounds) => {
    slow++
    return node.pbkdf2Sync(p, Buffer.from(salt, 'base64'), rounds, 32, 'sha256').toString('hex')
  },
}))
mock.module('expo-crypto', () => ({
  getRandomBytes: (n) => new Uint8Array(node.randomBytes(n)),
  AESEncryptionKey: { import: async (hex) => Buffer.from(hex, 'hex') },
  AESSealedData: {
    // As on Android: only bytes. The library's types and its web version also allow base64 text.
    fromCombined: (bytes) => {
      if (!(bytes instanceof Uint8Array)) throw new Error('Cannot cast String to ByteArray')
      return Buffer.from(bytes)
    },
  },
  aesEncryptAsync: async (bytes, key) => {
    const iv = node.randomBytes(12)
    const c = node.createCipheriv('aes-256-gcm', key, iv)
    const all = Buffer.concat([iv, c.update(bytes), c.final(), c.getAuthTag()])
    return { combined: async () => all.toString('base64') }
  },
  aesDecryptAsync: async (all, key) => {
    const d = node.createDecipheriv('aes-256-gcm', key, all.subarray(0, 12))
    d.setAuthTag(all.subarray(-16))
    return new Uint8Array(Buffer.concat([d.update(all.subarray(12, -16)), d.final()]))
  },
}))

const DIR = 'content://docs/tree/primary%3AFinX'
const uriOf = (name) => `${DIR}/document/primary%3AFinX%2F${encodeURIComponent(name)}`
const files = new Map()
let broken = null
let onPhone = true
mock.module('expo-file-system', () => ({ File: class {} }))
mock.module('expo-file-system/legacy', () => ({
  writeAsStringAsync: async (uri, text) => {
    files.set(uri, text.slice(0, 5))
    if (broken === 'write') throw new Error('disk full')
    files.set(uri, text)
  },
  deleteAsync: async (uri) => void files.delete(uri),
  getInfoAsync: async () => ({ exists: onPhone }),
  StorageAccessFramework: {
    createFileAsync: async (dir, name) => {
      if (broken === 'folder' || dir !== DIR) throw new Error('no access')
      files.set(uriOf(name), '')
      return uriOf(name)
    },
    readDirectoryAsync: async () => [...files.keys()],
  },
}))

for (const e of JSON.parse(readFileSync('drizzle/meta/_journal.json', 'utf8')).entries)
  for (const s of readFileSync(`drizzle/${e.tag}.sql`, 'utf8').split('--> statement-breakpoint')) raw.run(s)

const repo = await import('../db/repo')
const { backupDue, oldAutoFiles, restoreBackup, runAutoBackup } = await import('./backup')
const lock = await import('./backup-lock')
const { detectFakeSms } = await import('./fake-sms')

const only = () => [...files.values()][0]
const DAY = 24 * 60 * 60 * 1000

beforeEach(async () => {
  for (const t of ['transactions', 'wallets', 'settings']) raw.run(`DELETE FROM ${t}`)
  files.clear()
  secure.clear()
  broken = null
  await repo.createWallet({ name: 'নগদ টাকা 💵', opening: 5000 })
  await repo.setSetting('auto_backup', '1')
  await repo.setSetting('export_dir', DIR)
})

describe('weekly backup', () => {
  test('is due after seven days, or when the clock moved back', () => {
    expect(backupDue(0)).toBe(true)
    expect(backupDue(1000, 1000 + 7 * DAY - 1)).toBe(false)
    expect(backupDue(1000, 1000 + 7 * DAY)).toBe(true)
    expect(backupDue(5000, 1000)).toBe(true)
  })

  test('two checks at once make one file, and the next check makes none', async () => {
    await Promise.all([runAutoBackup(), runAutoBackup()])
    await runAutoBackup()
    expect(files.size).toBe(1)
    expect(JSON.parse(only()).wallets[0].name).toBe('নগদ টাকা 💵')
    expect(Number(await repo.getSetting('auto_backup_at'))).toBeGreaterThan(0)
  })

  test('does nothing when off or when there are no wallets', async () => {
    await repo.setSetting('auto_backup', '0')
    await runAutoBackup()
    await repo.setSetting('auto_backup', '1')
    raw.run('DELETE FROM wallets')
    await runAutoBackup()
    expect(files.size).toBe(0)
  })

  test('keeps the newest four and never touches other files', async () => {
    const auto = [1, 2, 3, 4, 5].map((d) => uriOf(`finx-auto-2026-01-0${d}_10-00-00.json`))
    const others = ['finx-backup-2020-01-01_10-00-00.json', 'photo.jpg', 'my finx-auto-2026-01-01_10-00-00.json'].map(
      uriOf,
    )
    expect(oldAutoFiles([...others, ...auto], auto[4])).toEqual([auto[0]])
    for (const u of [...others, ...auto]) files.set(u, 'x')
    await runAutoBackup()
    for (const u of [...others, ...auto.slice(2)]) expect(files.has(u)).toBe(true)
    expect(files.has(auto[0]) || files.has(auto[1])).toBe(false)
  })

  test('files with a future date never push out the new backup', async () => {
    const future = [1, 2, 3, 4].map((d) => uriOf(`finx-auto-2099-01-0${d}_10-00-00.json`))
    for (const u of future) files.set(u, 'x')
    await runAutoBackup()
    expect(files.size).toBe(4)
    expect([...files.values()].some((text) => text.includes('"app": "finx"'))).toBe(true)
  })

  test.each(['folder', 'write'])('a %s problem is shown, leaves no half file and deletes nothing', async (kind) => {
    const old = [1, 2, 3, 4, 5].map((d) => uriOf(`finx-auto-2026-01-0${d}_10-00-00.json`))
    for (const u of old) files.set(u, 'x')
    broken = kind
    await runAutoBackup()
    expect([...files.keys()]).toEqual(old)
    expect(await repo.getSetting('auto_backup_error')).toBe('folder')
    broken = null
    await runAutoBackup()
    expect(await repo.getSetting('auto_backup_error')).toBe('')
  })
})

describe('backup password', () => {
  test('locks the file, and only the right password opens it', async () => {
    await lock.saveBackupKey(await lock.makeKey('আমার পাস ১২৩'))
    await runAutoBackup()
    expect(only()).not.toContain('নগদ')
    const file = JSON.parse(only())
    expect(lock.isLockedFile(file)).toBe(true)
    expect(file.rounds).toBe(600000)
    expect((await lock.unlockFile(file, 'আমার পাস 123')).data.wallets[0].name).toBe('নগদ টাকা 💵')
    await expect(lock.unlockFile(file, 'আমার পাস 124')).rejects.toThrow()
    const damaged = Buffer.from(file.data, 'base64')
    damaged[40] ^= 1
    await expect(lock.unlockFile({ ...file, data: damaged.toString('base64') }, 'আমার পাস 123')).rejects.toThrow()
  })

  test('refuses a file with silly rounds before doing any slow work', async () => {
    slow = 0
    for (const rounds of [1, 5_000_001, 1e12, '600000', undefined])
      await expect(
        lock.unlockFile({ app: 'finx', locked: 1, rounds, salt: 'AAAA', data: 'AAAA' }, 'x'),
      ).rejects.toThrow()
    expect(slow).toBe(0)
  })

  test('a lost key never gives an unlocked file', async () => {
    await lock.saveBackupKey(await lock.makeKey('password'))
    secure.clear()
    await runAutoBackup()
    expect(files.size).toBe(0)
    expect(await repo.getSetting('auto_backup_error')).toBe('password')
  })

  test('opening an old plain backup keeps weekly backup and the password on', async () => {
    const old = { ...(await repo.exportData()), settings: [{ key: 'look', value: 'sky' }] }
    await lock.saveBackupKey(await lock.makeKey('password'))
    await restoreBackup(old)
    expect(await repo.getSetting('look')).toBe('sky')
    expect(await repo.getSetting('auto_backup')).toBe('1')
    expect(await repo.getSetting('backup_locked')).toBe('1')
    expect(lock.isLockedFile(JSON.parse(only()))).toBe(true)
  })

  test('on a new phone the password of the opened file stays on, and the folder is asked for', async () => {
    await repo.setSetting('export_dir', 'content://old-phone')
    await lock.saveBackupKey(await lock.makeKey('password'))
    const file = JSON.parse(await lock.lockText(JSON.stringify(await repo.exportData()), await lock.loadBackupKey()))
    secure.clear()
    raw.run('DELETE FROM settings')
    const { data, key } = await lock.unlockFile(file, 'password')
    await restoreBackup(data, key)
    expect(await lock.loadBackupKey()).toEqual(key)
    expect(await repo.getSetting('auto_backup')).toBe('1')
    expect(await repo.getSetting('auto_backup_error')).toBe('folder')
  })

  test('opening a plain backup after the key is lost still never saves an unlocked file', async () => {
    const old = { ...(await repo.exportData()), settings: [] }
    await lock.saveBackupKey(await lock.makeKey('password'))
    secure.clear()
    await restoreBackup(old)
    expect(files.size).toBe(0)
    expect(await repo.getSetting('backup_locked')).toBe('1')
    expect(await repo.getSetting('auto_backup_error')).toBe('password')
  })

  test('a damaged key asks for the password, not the folder', async () => {
    await lock.saveBackupKey(await lock.makeKey('password'))
    secure.set('finx_backup_key', '{broken')
    await runAutoBackup()
    expect(files.size).toBe(0)
    expect(await repo.getSetting('auto_backup_error')).toBe('password')
  })

  test('if the key cannot be saved after opening, backups stay locked', async () => {
    const data = { ...(await repo.exportData()), settings: [] }
    secure.set = () => {
      throw new Error('no key store')
    }
    try {
      expect((await restoreBackup(data, await lock.makeKey('password'))).wallets).toBe(1)
    } finally {
      delete secure.set
    }
    expect(files.size).toBe(0)
    expect(await repo.getSetting('backup_locked')).toBe('1')
  })

  test('a file that is not a backup changes nothing', async () => {
    await expect(restoreBackup({ hello: 1 })).rejects.toThrow()
    expect((await repo.exportData()).wallets).toHaveLength(1)
    expect(await repo.getSetting('auto_backup')).toBe('1')
  })
})

describe('fake SMS', () => {
  const real =
    'You have received Tk 5,000.00 from 01700000000. Fee Tk 0.00. Balance Tk 7,135.57. TrxID ABC123XYZ at 22/12/2026'
  test.each([
    ['+8801712345678', real, { amount: 500000, number: '01712345678', brand: null }],
    ['01712345678', 'bKash: Cash In Tk 1,500 successful', { amount: 150000, number: '01712345678', brand: 'bKash' }],
    ['8801912345678', 'Nagad: 2,000 Tk credited. TxnID 7X', { amount: 200000, number: '01912345678', brand: 'Nagad' }],
    ['০১৭১২৩৪৫৬৭৮', 'আপনি ৫,০০০ টাকা পেয়েছেন। ব্যালেন্স ৭,০০০ টাকা', { amount: 500000, number: '01712345678', brand: null }],
    ['01712-345678', 'বিকাশে টাকা ৫০০ জমা হয়েছে', { amount: 50000, number: '01712345678', brand: 'bKash' }],
    ['01712345678', 'আপনি বিকাশে ৫০০ টাকা পে\u09DFেছেন', { amount: 50000, number: '01712345678', brand: 'bKash' }],
    [
      '01712345678',
      'Balance Tk 7,000. You have received Tk 5,000. TrxID8A7B',
      { amount: 500000, number: '01712345678', brand: null },
    ],
    ['01712345678', 'You have received Tk 900. TrxID8A7B', { amount: 90000, number: '01712345678', brand: null }],
    ['01712345678', '৳৭০০ ক্রেডিট হয়েছে। ব্যালেন্স ৳৯০০', { amount: 70000, number: '01712345678', brand: null }],
    [
      '01712345678',
      'BDT 33,000.00 was credited to Acc. ending xxx3901. Available balance is now BDT 39,181.30',
      { amount: 3300000, number: '01712345678', brand: null },
    ],
  ])('warns: %s %s', (sender, body, result) => {
    expect(detectFakeSms({ sender, body })).toEqual(result)
  })

  test.each([
    ['bKash', real],
    ['16216', real],
    ['CITY BANK', real],
    ['01712345678', 'I received Tk 500, thanks'],
    ['01712345678', 'I have received Tk 500 in bKash, thanks'],
    ['01712345678', 'Did you receive 500 tk in bKash?'],
    ['01712345678', 'ভাই বিকাশে ৫০০ টাকা পাঠিয়েছি, পেয়েছেন কি?'],
    ['CITY BANK', 'CITYTOUCH TXN\nTk. 8,053 Deposit\nTk. 18,167 Balance'],
    ['StanChartBD', 'BDT 1,250.00 has been credited to card. Available credit: BDT 61262.16'],
    ['01712345678', 'I already received 500 tk in bkash'],
    ['01712345678', 'You have not received Tk 500 bkash'],
    ['01712345678', 'ভাই বিকাশে ৫০০ টাকা এসেছে, ধন্যবাদ'],
    ['01712345678', '৫০০ টাকা নগদ জমা হয়েছে'],
    ['01712345678', 'Send me 500 tk on bKash please'],
    ['01712345678', 'You have received a new balance offer from bKash'],
    ['01712345678', ''],
  ])('stays quiet: %s %s', (sender, body) => {
    expect(detectFakeSms({ sender, body })).toBeNull()
  })
})

describe('photos in a backup', () => {
  const addNote = (path) => repo.addRecord({ kind: 'note', data: { text: 'a', photos: [path] } })

  test('with a photo the file is a zip, and it is tidied up like the others', async () => {
    zip.calls.length = 0
    await addNote('notes/17-ab_c.jpg')
    raw.run("update records set data = json_set(data, '$.x', 'file:///data/user/0/a/files/avatars/9.png')")
    await runAutoBackup()
    const [{ uri, photos, key }] = zip.calls
    expect(decodeURIComponent(uri)).toMatch(/finx-auto-[\d_-]+\.zip/)
    expect([photos, key]).toEqual([['notes/17-ab_c.jpg', 'avatars/9.png'], null])
    const old = [1, 2, 3, 4].map((d) => uriOf(`finx-auto-2026-01-0${d}_10-00-00.zip`))
    expect(oldAutoFiles([...old, uri], uri)).toEqual([old[0]])
  })

  test('photos come back after the data, with the password of the file', async () => {
    const { pickBackupFile } = await import('./backup')
    zip.calls.length = 0
    await addNote('notes/1.jpg')
    zip.text = JSON.stringify(await repo.exportData())
    picked = 'file:///cache/x.zip'
    const data = await pickBackupFile()
    zip.lost = 2
    const key = { key: 'ab', salt: 's', rounds: 600000 }
    expect((await restoreBackup(data, key)).lostPhotos).toBe(2)
    expect(zip.calls.find((c) => c.restored)).toEqual({ restored: picked, key: 'ab' })
    // The next plain backup must not bring those photos again.
    zip.calls.length = 0
    zip.text = null
    zip.lost = 0
    expect((await restoreBackup(data)).lostPhotos).toBe(0)
    expect(zip.calls.some((c) => c.restored)).toBe(false)
    onPhone = false
    expect((await restoreBackup(data)).lostPhotos).toBe(3) // all notes of this group
    onPhone = true
  })

  test('an SMS leaves a backup with photos to the app', async () => {
    zip.calls.length = 0
    await addNote('notes/1.jpg')
    await runAutoBackup({ photos: false })
    expect(zip.calls).toEqual([])
    await runAutoBackup()
    expect(zip.calls).toHaveLength(1)
  })
})
