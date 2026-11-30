import { apiFetch } from './client'
import type { ApprovalStatus } from './inventory'

export type RecordStatus = 'APPROVED' | 'CANCELED'

export type Project = {
    projectId: number
    projectName: string
    status: RecordStatus
    projectOwningOrganizationId: number
    projectStartDate: string // ISO date, e.g. 2026-01-31
    projectEndDate: string
}

// What the backend accepts for create and update. Status is set by the server.
export type ProjectInput = {
    projectName: string
    projectOwningOrganizationId: number
    projectStartDate: string
    projectEndDate: string
}

export type ProjectSkillRequired = {
    projectId: number
    skillId: number
    skillProficiencyLevelId: number
    status: RecordStatus
}

export type ProjectAssignment = {
    personId: number
    projectId: number
    status: ApprovalStatus
}

const PROJECTS_URL = '/api/projects'
const INVENTORY_URL = '/api/inventory'

// Uses the backend's error message when there is one.
async function errorFrom(response: Response, fallback: string): Promise<Error> {
    if (response.status === 403) {
        return new Error('Only administrators can do this.')
    }
    const body = await response.json().catch(() => null)
    return new Error(body?.message || fallback)
}

function jsonRequest(method: string, body: unknown): RequestInit {
    return {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
    }
}

// Projects. Pass an organization id to list only that organization's projects.
export async function getProjects(orgId?: number): Promise<Project[]> {
    const query = orgId === undefined ? '' : `?orgId=${orgId}`
    const response = await apiFetch(`${PROJECTS_URL}${query}`)
    if (!response.ok) {
        throw await errorFrom(response, 'Failed to load projects')
    }
    return response.json()
}

// Admin only. New projects are always APPROVED.
export async function createProject(input: ProjectInput): Promise<Project> {
    const response = await apiFetch(PROJECTS_URL, jsonRequest('POST', input))
    if (!response.ok) {
        throw await errorFrom(response, 'Failed to create project')
    }
    return response.json()
}

// Admin only. Changes name, organization and dates; status is unchanged.
export async function updateProject(id: number, input: ProjectInput): Promise<Project> {
    const response = await apiFetch(`${PROJECTS_URL}/${id}`, jsonRequest('PUT', input))
    if (!response.ok) {
        throw await errorFrom(response, 'Failed to update project')
    }
    return response.json()
}

// Admin only. Also cancels every required skill of the project.
export async function cancelProject(id: number): Promise<void> {
    const response = await apiFetch(`${PROJECTS_URL}/${id}/cancel`, { method: 'PUT' })
    if (!response.ok) {
        throw await errorFrom(response, 'Failed to cancel project')
    }
}

// Required skills.
export async function getRequiredSkills(projectId: number): Promise<ProjectSkillRequired[]> {
    const response = await apiFetch(`${PROJECTS_URL}/${projectId}/skills`)
    if (!response.ok) {
        throw await errorFrom(response, 'Failed to load required skills')
    }
    return response.json()
}

// Admin only. levelId is 1-5.
export async function addRequiredSkill(
    projectId: number,
    skillId: number,
    levelId: number
): Promise<ProjectSkillRequired> {
    const response = await apiFetch(
        `${PROJECTS_URL}/${projectId}/skills`,
        jsonRequest('POST', { skillId, levelId })
    )
    if (!response.ok) {
        throw await errorFrom(response, 'Failed to add required skill')
    }
    return response.json()
}

// Admin only. Cancels the skill at every level it was required.
export async function cancelRequiredSkill(projectId: number, skillId: number): Promise<void> {
    const response = await apiFetch(
        `${PROJECTS_URL}/${projectId}/skills/${skillId}/cancel`,
        { method: 'PUT' }
    )
    if (!response.ok) {
        throw await errorFrom(response, 'Failed to cancel required skill')
    }
}

// Assignments.
export async function getProjectAssignments(projectId: number): Promise<ProjectAssignment[]> {
    const response = await apiFetch(`${INVENTORY_URL}/projects/${projectId}/assignments`)
    if (!response.ok) {
        throw await errorFrom(response, 'Failed to load assignments')
    }
    return response.json()
}

// Any signed-in user can request. New assignments start as REQUESTED.
export async function requestAssignment(
    personId: number,
    projectId: number
): Promise<ProjectAssignment> {
    const response = await apiFetch(
        `${INVENTORY_URL}/assignments`,
        jsonRequest('POST', { personId, projectId })
    )
    if (!response.ok) {
        throw await errorFrom(response, 'Failed to request assignment')
    }
    return response.json()
}

// Admin only. Only REQUESTED assignments can be reviewed.
export async function reviewAssignment(
    personId: number,
    projectId: number,
    status: 'APPROVED' | 'CANCELED'
): Promise<ProjectAssignment> {
    const response = await apiFetch(
        `${INVENTORY_URL}/assignments/status`,
        jsonRequest('PUT', { personId, projectId, status })
    )
    if (!response.ok) {
        throw await errorFrom(response, 'Failed to review assignment')
    }
    return response.json()
}