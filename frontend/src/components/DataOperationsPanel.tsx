import { useEffect, useState, type ChangeEvent } from 'react'
import { createBackup, downloadInventoryReport, importInventory, importSkills, restoreBackup, validateImport, validateInventoryImport, type BackupResult, type ImportResult, type ImportValidationResult, type InventoryImportResult } from '../api/dataops'
import { getOrganizationHierarchy, type OrganizationHierarchy } from '../api/organization'

type OrgOption = { id: number, name: string }
type Message = { text: string, isError: boolean }

function flatten(orgs: OrganizationHierarchy[]): OrgOption[] {
  return orgs.flatMap((org) => [{ id: org.organizationID, name: org.organizationName }, ...flatten(org.children)])
}

const errorText = (error: unknown) => error instanceof Error ? error.message : 'Something went wrong'

export function DataOperationsPanel() {
  const [file, setFile] = useState<File | null>(null)
  const [validation, setValidation] = useState<ImportValidationResult | null>(null)
  const [importResult, setImportResult] = useState<ImportResult | null>(null)
  const [inventoryFile, setInventoryFile] = useState<File | null>(null)
  const [inventoryValidation, setInventoryValidation] = useState<ImportValidationResult | null>(null)
  const [inventoryImportResult, setInventoryImportResult] = useState<InventoryImportResult | null>(null)
  const [orgs, setOrgs] = useState<OrgOption[]>([])
  const [orgId, setOrgId] = useState('')
  const [backup, setBackup] = useState<BackupResult | null>(null)
  const [restoreId, setRestoreId] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<Message | null>(null)

  useEffect(() => {
    getOrganizationHierarchy()
      .then((data) => {
        const options = flatten(data)
        setOrgs(options)
        if (options.length > 0) setOrgId(String(options[0].id))
      })
      .catch((error) => setMessage({ text: errorText(error), isError: true }))
  }, [])

  // Runs one action at a time and shows its success text or error.
  const run = async (action: () => Promise<string | void>) => {
    setBusy(true)
    setMessage(null)
    try {
      const text = await action()
      if (text) setMessage({ text, isError: false })
    } catch (error) {
      setMessage({ text: errorText(error), isError: true })
    } finally {
      setBusy(false)
    }
  }

  const chooseFile = (event: ChangeEvent<HTMLInputElement>) => {
    setFile(event.target.files?.[0] ?? null)
    setValidation(null)
    setImportResult(null)
  }

  const validate = () => run(async () => {
    if (file) setValidation(await validateImport(file))
  })

  const confirmImport = () => run(async () => {
    if (!file) return
    setImportResult(await importSkills(file))
    setValidation(null)
  })

  const chooseInventoryFile = (event: ChangeEvent<HTMLInputElement>) => {
    setInventoryFile(event.target.files?.[0] ?? null)
    setInventoryValidation(null)
    setInventoryImportResult(null)
  }

  const validateInventory = () => run(async () => {
    if (inventoryFile) {
      setInventoryImportResult(null)
      setInventoryValidation(await validateInventoryImport(inventoryFile))
    }
  })

  const confirmInventoryImport = () => run(async () => {
    if (!inventoryFile) return
    const result = await importInventory(inventoryFile)
    setInventoryImportResult(result)
    setInventoryValidation(null)
    return result.message
  })

  const exportReport = () => run(async () => {
    const blob = await downloadInventoryReport(Number(orgId))
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `inventory-org-${orgId}.csv`
    link.click()
    URL.revokeObjectURL(url)
  })

  const backUp = () => run(async () => {
    setBackup(await createBackup())
  })

  const restore = () => run(async () => {
    const id = Number(restoreId)
    if (!window.confirm(`Restore backup ${id}? This replaces the current data.`)) return
    await restoreBackup(id)
    return `Backup ${id} restored.`
  })

  return (
    <section className="panel dataops-panel">
      <h2>Data operations</h2>
      <p>Administrator tools for importing skills and inventory, exporting reports, and managing backups.</p>
      {message && <p className={`inventory-message ${message.isError ? 'error' : ''}`} role={message.isError ? 'alert' : 'status'}>{message.text}</p>}
      <div className="dataops-grid">
        <div className="dataops-card">
          <h3>Import skills catalog</h3>
          <small>CSV columns: skillName, skillDescription, skillType</small>
          <input type="file" accept=".csv" onChange={chooseFile} />
          <div className="form-actions">
            <button type="button" className="button button-secondary small" disabled={!file || busy} onClick={validate}>Validate</button>
            <button type="button" className="button button-primary small" disabled={!validation?.valid || busy} onClick={confirmImport}>Import</button>
          </div>
          {validation && (validation.valid
            ? <small>{validation.rowCount} rows are valid and ready to import.</small>
            : <>
                <ul className="dataops-errors">{validation.errors.map((error, index) => <li key={index}>{error}</li>)}</ul>
                <small>The file is imported only when every row is valid.</small>
              </>)}
          {importResult && <small>Import #{importResult.importId}: {importResult.importedCount} skills imported ({importResult.status}). {importResult.message}</small>}
        </div>
        <div className="dataops-card">
          <h3>Import skills inventory</h3>
          <small>CSV columns: personId, skillId, skillProficiencyLevelId, status. Existing people, approved skills, and levels 1–5 are required.</small>
          <input type="file" accept=".csv,text/csv" disabled={busy} onChange={chooseInventoryFile} />
          {inventoryFile && <small>Selected: {inventoryFile.name}</small>}
          <div className="form-actions">
            <button type="button" className="button button-secondary small" disabled={!inventoryFile || busy} onClick={validateInventory}>Validate</button>
            <button type="button" className="button button-primary small" disabled={!inventoryValidation?.valid || busy} onClick={confirmInventoryImport}>Import</button>
          </div>
          {inventoryValidation && (inventoryValidation.valid
            ? <small>{inventoryValidation.rowCount} rows are valid and ready to import.</small>
            : <>
                <ul className="dataops-errors">{inventoryValidation.errors.map((error, index) => <li key={index}>{error}</li>)}</ul>
                <small>The file is imported only when every row is valid.</small>
              </>)}
          {inventoryImportResult && <small>{inventoryImportResult.importedCount} inventory records imported ({inventoryImportResult.status}).</small>}
        </div>
        <div className="dataops-card">
          <h3>Export inventory report</h3>
          <small>Downloads a CSV of the selected organization's skills inventory.</small>
          <select aria-label="Organization" value={orgId} onChange={(event) => setOrgId(event.target.value)}>
            {orgs.map((org) => <option key={org.id} value={org.id}>{org.name}</option>)}
          </select>
          <div className="form-actions">
            <button type="button" className="button button-primary small" disabled={!orgId || busy} onClick={exportReport}>Download CSV</button>
          </div>
        </div>
        <div className="dataops-card">
          <h3>Backup and restore</h3>
          <small>Creates a full database backup, or restores one by its ID.</small>
          <div className="form-actions">
            <button type="button" className="button button-primary small" disabled={busy} onClick={backUp}>Create backup</button>
          </div>
          {backup && <small>Backup #{backup.backupId} created {new Date(backup.createdAt).toLocaleString()}.</small>}
          <input type="number" min="1" placeholder="Backup ID" aria-label="Backup ID" value={restoreId} onChange={(event) => setRestoreId(event.target.value)} />
          <div className="form-actions">
            <button type="button" className="button button-secondary small" disabled={!restoreId || busy} onClick={restore}>Restore</button>
          </div>
        </div>
      </div>
    </section>
  )
}