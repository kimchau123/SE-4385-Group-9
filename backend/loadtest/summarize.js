// Averages results.csv per user level and writes summary.csv.
const fs = require('fs')
const path = require('path')

const dir = path.join(__dirname, 'results')
const [, ...lines] = fs.readFileSync(path.join(dir, 'results.csv'), 'utf8').trim().split(/\r?\n/)
const rows = lines.map((line) => line.split(',').map(Number))

const mean = (values) => values.reduce((sum, value) => sum + value, 0) / values.length
const levels = [...new Set(rows.map((row) => row[0]))]

const summary = ['users,runs,avg_ms,p95_ms,max_ms,requests,failed,runs_under_500ms']
for (const users of levels) {
  const runs = rows.filter((row) => row[0] === users)
  summary.push([
    users,
    runs.length,
    mean(runs.map((row) => row[2])).toFixed(2),
    mean(runs.map((row) => row[3])).toFixed(2),
    mean(runs.map((row) => row[4])).toFixed(2),
    mean(runs.map((row) => row[5])).toFixed(0),
    runs.reduce((sum, row) => sum + row[6], 0),
    runs.filter((row) => row[3] < 500).length,
  ].join(','))
}

fs.writeFileSync(path.join(dir, 'summary.csv'), `${summary.join('\n')}\n`)
console.log(summary.join('\n'))