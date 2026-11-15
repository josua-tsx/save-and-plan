// Total memory footprint of the installed app's processes, for the 300 MB idle target.
// Run with the main window closed, after the app has sat idle for 5 minutes.
// Footprint is Activity Monitor's "Memory" column. Resident size counts the shared Electron
// framework once per process, so it reads high.
import { execFileSync } from 'node:child_process'

const APP = 'Save and Plan.app'

const pids = execFileSync('ps', ['-axo', 'pid=,command='], { encoding: 'utf8' })
  .split('\n')
  .map((line) => line.trim().match(/^(\d+)\s+(.*)$/))
  .filter((match) => match && match[2].includes(APP))
  .map((match) => match[1])

const UNITS = { KB: 1 / 1024, MB: 1, GB: 1024 }
let megabytes = 0
for (const pid of pids) {
  const out = execFileSync('footprint', ['-p', pid], { encoding: 'utf8' })
  const found = out.match(/Footprint: ([\d.]+) (KB|MB|GB)/)
  if (found) megabytes += Number(found[1]) * UNITS[found[2]]
}
console.log(`${pids.length} processes, ${Math.round(megabytes)} MB`)
