import { getReportsData } from './reports'

export type InventorySummary = {
  employeesRepresented: number
  skillsRepresented: number
  approvedAssignments: number
  departmentsRepresented: number
  periodLabel: string
}

// Organization-wide summary, built from the same data as the Data Reports page.
export async function getInventorySummary(): Promise<InventorySummary> {
  const reports = await getReportsData()
  return {
    employeesRepresented: reports.employeesRepresented,
    skillsRepresented: reports.skillsRepresented,
    approvedAssignments: reports.approvedAssignments,
    departmentsRepresented: reports.departments.filter((row) => row.employees > 0).length,
    periodLabel: reports.periodLabel,
  }
}