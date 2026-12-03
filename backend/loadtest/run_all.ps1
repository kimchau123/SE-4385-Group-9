# Runs the load test 50 times at each user level, then averages the results.
$levels = 10, 50, 100
$runs = 50
$results = "loadtest/results/results.csv"

New-Item -ItemType Directory -Force loadtest/results | Out-Null
"users,run,avg_ms,p95_ms,max_ms,requests,failed" | Set-Content $results

foreach ($users in $levels) {
  foreach ($run in 1..$runs) {
    k6 run --quiet -e VUS=$users -e RUN=$run loadtest/loadtest.js
    Get-Content loadtest/results/last-run.csv | Add-Content $results
  }
}

node loadtest/summarize.js