import { useEffect, useState } from 'react'
import { getOrganizationOptions, getReportsData, type OrganizationOption, type ReportsData } from '../api/reports'
import { MiniMetric, PageIntro, StatCard } from '../components/ui'
import { useAuth } from '../auth/useAuth'
import { DataOperationsPanel } from '../components/DataOperationsPanel'

export function ReportsPage() {
  const { isAdmin } = useAuth()
  const [organizations, setOrganizations] = useState<OrganizationOption[]>([])
  const [orgFilter, setOrgFilter] = useState('')
  const [reports, setReports] = useState<ReportsData | null>(null)
  const [loadError, setLoadError] = useState('')

  useEffect(() => {
    getOrganizationOptions().then(setOrganizations).catch(() => setOrganizations([]))
  }, [])

  useEffect(() => {
    let active = true
    getReportsData(orgFilter ? Number(orgFilter) : undefined)
      .then((data) => {
        if (active) {
          setReports(data)
          setLoadError('')
        }
      })
      .catch((error) => {
        if (active) setLoadError(error instanceof Error ? error.message : 'Failed to load reports')
      })
    return () => {
      active = false
    }
  }, [orgFilter])

  if (!reports) {
    return <>
      <PageIntro title="Data Reports" description={loadError || 'Loading reports…'} />
      {isAdmin && <DataOperationsPanel />}
    </>
  }

  const percent = (part: number, total: number, digits = 0) => total === 0 ? '0%' : `${(part / total * 100).toFixed(digits)}%`
  const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`
  const advancedExpert = reports.proficiencies.slice(-2).reduce((sum, item) => sum + item.assignments, 0)
  const advancedExpertShare = percent(advancedExpert, reports.approvedAssignments)
  const departmentTotal = reports.departments.reduce((sum, item) => sum + item.employees, 0)
  const departmentsBySize = [...reports.departments].sort((a, b) => b.employees - a.employees)
  const largestDepartment = departmentsBySize[0]
  const smallestDepartment = departmentsBySize[departmentsBySize.length - 1]
  const departmentsWithSkills = reports.departments.filter((row) => row.employees > 0).length
  const mostCommonLevel = [...reports.proficiencies].sort((a, b) => b.assignments - a.assignments)[0]
  const averagePerEmployee = reports.employeesRepresented === 0 ? '0.00' : (reports.approvedAssignments / reports.employeesRepresented).toFixed(2)
  const topAdvanced = [...reports.departments].sort((a, b) => b.advancedExpertPairs - a.advancedExpertPairs)[0]
  const compactTakeaway = largestDepartment.department === topAdvanced.department
    ? `${largestDepartment.department} has the largest employee base and the highest advanced/expert count.`
    : `${largestDepartment.department} has the largest employee base; ${topAdvanced.department} has the highest advanced/expert count.`

  return <>
    <PageIntro title="Data Reports" description="Read-only analytics for organizational leaders. This dashboard summarizes approved assignments, department coverage, and proficiency levels.">
      <span className="report-role">Access: {isAdmin ? 'Administrator' : 'Employee'}</span><span className="report-role">{reports.periodLabel}</span>
    </PageIntro>
    {loadError && <p className="inventory-message error" role="alert">{loadError}</p>}
    <div className="report-filters">
      <select aria-label="Department" value={orgFilter} onChange={(event) => setOrgFilter(event.target.value)}>
        <option value="">All departments</option>
        {organizations.map((org) => <option key={org.id} value={org.id}>{org.name}</option>)}
      </select>
    </div>
    <div className="stats-grid report-stats">
      <StatCard label="Employees with approved assignments" value={reports.employeesRepresented.toLocaleString()} note="Distinct employees with at least one approved skill" accent="blue" />
      <StatCard label="Distinct skills" value={reports.skillsRepresented.toLocaleString()} note="Unique skills present in approved employee assignments" accent="blue" />
      <StatCard label="Approved assignments" value={reports.approvedAssignments.toLocaleString()} note="Total approved employee–skill pairs" accent="blue" />
      <StatCard label="Advanced / Expert share" value={advancedExpertShare} note={`${advancedExpert} of ${reports.approvedAssignments} approved assignments are Advanced or Expert`} accent="blue" />
    </div>
    <div className="report-panels">
      <section className="panel report-panel">
        <h2>Department distribution</h2>
        <p>Unique employees with approved assignments by department. Values reconcile to the {departmentTotal} employees shown.</p>
        {reports.departments.map(({ department, employees }) => <div className="distribution-list-row" key={department}><span className="blue-square" /><strong>{department}</strong><span>{plural(employees, 'employee')}</span><b>{percent(employees, departmentTotal)}</b></div>)}
        {!orgFilter && <div className="mini-metrics">
          <MiniMetric label="Largest department" value={largestDepartment.department} note={plural(largestDepartment.employees, 'employee')} />
          <MiniMetric label="Smallest department" value={smallestDepartment.department} note={plural(smallestDepartment.employees, 'employee')} />
          <MiniMetric label="Department coverage" value={plural(reports.departments.length, 'department')} note={`${departmentsWithSkills} of ${reports.departments.length} have approved assignments`} />
        </div>}
      </section>
      <section className="panel report-panel">
        <h2>Proficiency distribution</h2>
        <p>Approved assignments by proficiency level. Totals reconcile to {reports.approvedAssignments} approved assignments.</p>
        {reports.proficiencies.map(({ level, assignments }) => <div className="distribution-list-row" key={level}><span className="blue-square" /><strong>{level}</strong><span>{assignments} approved assignments</span><b>{percent(assignments, reports.approvedAssignments, 1)}</b></div>)}
        <div className="mini-metrics">
          <MiniMetric label="Most common level" value={mostCommonLevel.level} note={`${mostCommonLevel.assignments} approved assignments`} />
          <MiniMetric label="Advanced / Expert share" value={advancedExpertShare} note={`${advancedExpert} of ${reports.approvedAssignments} approved assignments`} />
          <MiniMetric label="Coverage note" value={plural(reports.employeesRepresented, 'employee')} note={`${averagePerEmployee} approved assignments per employee on average`} />
        </div>
      </section>
    </div>
    <section className="panel coverage-panel">
      <h2>Skill coverage / capacity overview</h2>
      <p>Distinct employees with approved assignments and Advanced/Expert assignment counts by department.</p>
      <div className="table-scroll"><table><thead><tr><th>Department</th><th>Employees</th><th>Adv/Expert pairs</th></tr></thead><tbody>
        {reports.departments.map((row) => <tr key={row.department}><td><strong>{row.department}</strong></td><td>{row.employees}</td><td>{row.advancedExpertPairs}</td></tr>)}
      </tbody></table></div>
      <div className="mini-metrics">
        <MiniMetric label="Capacity note" value="Observed coverage only" note="" />
        {!orgFilter && <MiniMetric label="Compact takeaway" value={compactTakeaway} note="" />}
      </div>
    </section>
    {isAdmin && <DataOperationsPanel />}
  </>
}