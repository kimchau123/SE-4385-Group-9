import { apiFetch } from './client'

export type ImportValidationResult = {
  valid: boolean
  rowCount: number
  errors: string[]
}

export type ImportResult = {
  importId: number
  importedCount: number
  status: string
  message: string
  createdAt: string
}

export type InventoryImportResult = {
  importedCount: number
  status: string
  message: string
}

export type BackupResult = {
  backupId: number
  createdAt: string
}

const BASE_URL = '/api/dataops'

// Uses the backend's error message when there is one.
async function errorFrom(response: Response, fallback: string): Promise<Error> {
  const body = await response.json().catch(() => null)
  return new Error(body?.message || fallback)
}

// Content-Type is left unset so the browser adds the multipart boundary.
function csvUpload(file: File): RequestInit {
  const form = new FormData()
  form.append('file', file)
  return { method: 'POST', body: form }
}

export async function validateImport(file: File): Promise<ImportValidationResult> {
  const response = await apiFetch(`${BASE_URL}/validate`, csvUpload(file))
  if (!response.ok) {
    throw await errorFrom(response, 'Failed to validate file')
  }
  return response.json()
}

export async function importSkills(file: File): Promise<ImportResult> {
  const response = await apiFetch(`${BASE_URL}/import`, csvUpload(file))
  if (!response.ok) {
    throw await errorFrom(response, 'Failed to import skills')
  }
  return response.json()
}

export async function validateInventoryImport(file: File): Promise<ImportValidationResult> {
  const response = await apiFetch(`${BASE_URL}/inventory/validate`, csvUpload(file))
  if (!response.ok) {
    throw await errorFrom(response, 'Failed to validate inventory file')
  }
  return response.json()
}

export async function importInventory(file: File): Promise<InventoryImportResult> {
  const response = await apiFetch(`${BASE_URL}/inventory/import`, csvUpload(file))
  if (!response.ok) {
    throw await errorFrom(response, 'Failed to import inventory')
  }
  return response.json()
}

export async function downloadInventoryReport(orgId: number): Promise<Blob> {
  const response = await apiFetch(`${BASE_URL}/report?orgId=${orgId}`)
  if (!response.ok) {
    throw await errorFrom(response, 'Failed to export report')
  }
  return response.blob()
}

export async function createBackup(): Promise<BackupResult> {
  const response = await apiFetch(`${BASE_URL}/backups`, { method: 'POST' })
  if (!response.ok) {
    throw await errorFrom(response, 'Failed to create backup')
  }
  return response.json()
}

export async function restoreBackup(backupId: number): Promise<void> {
  const response = await apiFetch(`${BASE_URL}/backups/${backupId}/restore`, { method: 'POST' })
  if (!response.ok) {
    throw await errorFrom(response, 'Failed to restore backup')
  }
}