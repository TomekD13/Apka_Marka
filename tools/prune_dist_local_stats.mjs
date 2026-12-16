import { readdir, rm } from 'node:fs/promises'
import { join } from 'node:path'

// Lokalne bazy statystyk sa w public/stat dla lokalnego podgladu,
// ale Vite kopiuje public/ do dist/. Usuwamy je przed publikacja buildu.
// Pliki, ktore zyja tylko na serwerze - lokalna kopia nadpisalaby tam haslo panelu albo sol limitu.
for (const path of ['stat/config.php', 'kontakt/limity.json', 'kontakt/sol.php']) {
  await rm(join(process.cwd(), 'dist', path), { force: true })
}

const statsDir = join(process.cwd(), 'dist', 'stat')

try {
  const files = await readdir(statsDir, { withFileTypes: true })
  const localDatabases = files
    .filter((entry) => entry.isFile() && /^dane.*\.sqlite(?:[-.].*)?$/i.test(entry.name))

  for (const entry of localDatabases) {
    await rm(join(statsDir, entry.name))
    console.log(`Usunieto lokalna baze z buildu: dist/stat/${entry.name}`)
  }
} catch (error) {
  if (error?.code !== 'ENOENT') throw error
}
