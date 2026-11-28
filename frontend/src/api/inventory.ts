import { apiFetch } from './client'

export type ApprovalStatus = 'APPROVED' | 'REQUESTED' | 'CANCELED'

export type PersonSkill = {
    personId: number
    skillId: number
    skillProficiencyLevelId: number
    status: ApprovalStatus
}

// A skill from the catalog (/api/skills).
export type CatalogSkill = {
    skillId: number
    skillName: string
    skillDescription: string | null
    skillType: 'KNOWLEDGE' | 'EXPERIENCE' | 'TECHNOLOGY' | 'OTHER'
    status: ApprovalStatus
}

const BASE_URL = '/api/inventory'

// Uses the backend's error message when there is one.
async function errorFrom(response: Response, fallback: string): Promise<Error> {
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

export async function getPersonSkills(
    personId: number
): Promise<PersonSkill[]> {
    const response = await apiFetch(
        `${BASE_URL}/persons/${personId}`
    )

    if (!response.ok) {
        throw await errorFrom(response, 'Failed to load employee skills')
    }

    return response.json()
}

// New assignments start as REQUESTED. levelId is 1-5.
export async function assignSkillToPerson(
    personId: number,
    skillId: number,
    levelId: number
): Promise<PersonSkill> {
    const response = await apiFetch(
        `${BASE_URL}/persons/${personId}/skills`,
        jsonRequest('POST', { skillId, levelId })
    )

    if (!response.ok) {
        throw await errorFrom(response, 'Failed to assign skill')
    }

    return response.json()
}

// Changing the level sends the skill back to REQUESTED for review.
export async function updateProficiency(
    personId: number,
    skillId: number,
    levelId: number
): Promise<PersonSkill> {
    const response = await apiFetch(
        `${BASE_URL}/proficiency`,
        jsonRequest('PUT', { personId, skillId, levelId })
    )

    if (!response.ok) {
        throw await errorFrom(response, 'Failed to update proficiency')
    }

    return response.json()
}

// Approve or reject a pending skill (admin only).
export async function updateProficiencyStatus(
    personId: number,
    skillId: number,
    status: 'APPROVED' | 'CANCELED'
): Promise<PersonSkill> {
    const response = await apiFetch(
        `${BASE_URL}/proficiency/status`,
        jsonRequest('PUT', { personId, skillId, status })
    )

    if (!response.ok) {
        throw await errorFrom(response, 'Failed to update skill status')
    }

    return response.json()
}

// All catalog skills, used to look up names for any status and to fill the Assign dropdown.
export async function getCatalogSkills(): Promise<CatalogSkill[]> {
    const response = await apiFetch('/api/skills')

    if (!response.ok) {
        throw await errorFrom(response, 'Failed to load skills')
    }

    return response.json()
}

// The UI shows "Pending" where the backend says REQUESTED.
export const approvalStatusLabel: Record<ApprovalStatus, string> = {
    REQUESTED: 'Pending',
    APPROVED: 'Approved',
    CANCELED: 'Rejected',
}
