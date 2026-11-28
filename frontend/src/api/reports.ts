import { getOrganizationHierarchy, getOverallSkillCapacity, getSkillCapacity, type OrganizationHierarchy } from './organization'

export type OrganizationOption = { id: number, name: string }
export type DepartmentRow = { department: string, employees: number, advancedExpertPairs: number }
export type ProficiencyCount = { level: string, assignments: number }

export type ReportsData = {
  employeesRepresented: number
  skillsRepresented: number
  approvedAssignments: number
  proficiencies: ProficiencyCount[]
  departments: DepartmentRow[]
  periodLabel: string
}

export function flattenOrganizations(orgs: OrganizationHierarchy[]): OrganizationOption[] {
  return orgs.flatMap((org) => [{ id: org.organizationID, name: org.organizationName }, ...flattenOrganizations(org.children)])
}

export async function getOrganizationOptions(): Promise<OrganizationOption[]> {
  return flattenOrganizations(await getOrganizationHierarchy())
}

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)

// Levels come back lowest to highest, so the last two are Advanced and Expert.
export const advancedExpertCount = (counts: Record<string, number>) => sum(Object.values(counts).slice(-2))

// Approved assignments only. Pass an organization id to narrow the report to it.
export async function getReportsData(orgId?: number): Promise<ReportsData> {
  const organizations = await getOrganizationOptions()
  const selected = orgId === undefined ? organizations : organizations.filter((org) => org.id === orgId)
  const [overall, ...departmentCapacities] = await Promise.all([
    orgId === undefined ? getOverallSkillCapacity() : getSkillCapacity(orgId),
    ...selected.map((org) => getSkillCapacity(org.id)),
  ])
  const proficiencies = Object.entries(overall.proficiencyDistribution)
    .map(([level, assignments]) => ({ level, assignments }))

  return {
    employeesRepresented: overall.employeesWithSkills,
    skillsRepresented: overall.distinctSkills,
    approvedAssignments: sum(proficiencies.map((item) => item.assignments)),
    proficiencies,
    departments: selected.map((org, index) => ({
      department: org.name,
      employees: departmentCapacities[index].employeesWithSkills,
      advancedExpertPairs: advancedExpertCount(departmentCapacities[index].proficiencyDistribution),
    })),
    periodLabel: `As of ${new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}`,
  }
}