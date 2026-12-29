// Builds data/cities.json from GeoNames (https://download.geonames.org/export/dump/, CC BY 4.0).
// Usage: node scripts/build-cities.mjs cities5000.txt pt.txt
// pt.txt is the Portuguese part of alternateNamesV2.txt: awk -F'\t' '$3=="pt"' alternateNamesV2.txt > pt.txt
import { readFileSync, writeFileSync } from 'node:fs'

const table = (path) => readFileSync(path, 'utf8').trim().split(/\r?\n/).map((line) => line.split('\t'))

const portuguese = new Map()
for (const [, id, , name, preferred, , colloquial, historic] of table(process.argv[3])) {
  if (colloquial === '1' || historic === '1') continue
  const names = portuguese.get(id) ?? []
  if (preferred === '1') names.unshift(name)
  else names.push(name)
  portuguese.set(id, names)
}

// GeoNames' Portuguese name is wrong, Brazilian or archaic for these.
const FIXES = { Amsterdam: 'Amesterdão', Baghdad: 'Bagdade' }
const KEEP = new Set(['Hong Kong', 'Oxford', 'Heerlen', 'Arnhem', 'Besançon', 'Dordrecht', 'Orléans', 'Rouen', 'Perpignan', 'Nijmegen', 'Leiden',
  'Tilburg', 'Utrecht', 'Maastricht', 'Lausanne', 'Pyongyang', 'Kinshasa', 'Alicante', 'Elche', 'Belém', 'Campo Pequeno'])

const rows = table(process.argv[2])
  .filter((f) => f[7] !== 'PPLX') // city districts
  .map((f) => {
    const pt = KEEP.has(f[1]) ? f[1] : FIXES[f[1]] ?? portuguese.get(f[0])?.[0]
    return [f[1], f[8], +(+f[4]).toFixed(2), +(+f[5]).toFixed(2), +f[14], ...(pt && pt !== f[1] ? [pt] : [])]
  })
writeFileSync('data/cities.json', JSON.stringify(rows))
console.log(`${rows.length} towns, ${rows.filter((r) => r[5]).length} with a different Portuguese name`)
