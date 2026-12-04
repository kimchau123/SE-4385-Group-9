import http from 'k6/http'
import encoding from 'k6/encoding'
import { check, sleep } from 'k6'

const VUS = Number(__ENV.VUS || 10)
const RUN = Number(__ENV.RUN || 1)

export const options = {
  vus: VUS,
  duration: __ENV.DURATION || '30s',
  thresholds: {
    http_req_duration: ['p(95)<500'],
  },
}

const BASE = __ENV.BASE_URL || 'http://localhost:8080'
const USER = __ENV.USER_ID || '987'
const PASSWORD = __ENV.PASSWORD || 'demo123'
const params = {
  headers: { Authorization: `Basic ${encoding.b64encode(`${USER}:${PASSWORD}`)}` },
}

const endpoints = [
  '/api/skills',
  '/api/organizations/hierarchy',
  '/api/organizations/skills-capacity',
  '/api/inventory/persons/1',
  '/api/projects',
]

export default function () {
  for (const path of endpoints) {
    const res = http.get(`${BASE}${path}`, params)
    check(res, { 'status is 200': (r) => r.status === 200 })
  }
  sleep(1)
}

// Writes this run's results as one CSV row for run-all.ps1 to collect.
export function handleSummary(data) {
  const duration = data.metrics.http_req_duration.values
  const requests = data.metrics.http_reqs.values.count
  const failed = data.metrics.http_req_failed.values.passes
  const row = [VUS, RUN, duration.avg.toFixed(2), duration['p(95)'].toFixed(2), duration.max.toFixed(2), requests, failed]
  return {
    'loadtest/results/last-run.csv': `${row.join(',')}\n`,
    stdout: `users=${VUS} run=${RUN} p95=${duration['p(95)'].toFixed(1)}ms\n`,
  }
}