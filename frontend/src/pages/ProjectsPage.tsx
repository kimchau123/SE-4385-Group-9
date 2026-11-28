import { useEffect, useState, type FormEvent } from 'react'
import { Fact, Icon, PageIntro } from '../components/ui'
import { useAuth } from '../auth/useAuth'
import {
  getOrganizationHierarchy,
  getOrganizationMembers,
  getProficiencyLevels,
  type OrganizationHierarchy,
  type OrganizationProficiencyLevel,
  type Person,
} from '../api/organization'
import { approvalStatusLabel, getCatalogSkills, type ApprovalStatus, type CatalogSkill } from '../api/inventory'
import {
  addRequiredSkill,
  cancelProject,
  cancelRequiredSkill,
  createProject,
  getProjectAssignments,
  getProjects,
  getRequiredSkills,
  requestAssignment,
  reviewAssignment,
  updateProject,
  type Project,
  type ProjectAssignment,
  type ProjectInput,
  type ProjectSkillRequired,
  type RecordStatus,
} from '../api/projects'
import './ProjectsPage.css'

type FlatOrganization = { id: number; name: string; depth: number }
type Mode = 'view' | 'create' | 'edit'
type StatusFilter = 'ALL' | RecordStatus
type FormState = { name: string; orgId: string; start: string; end: string }
type Message = { text: string; isError: boolean }
type ActionResult<T> = { ok: true; value: T } | { ok: false }

const emptyForm: FormState = { name: '', orgId: '', start: '', end: '' }
const MAX_PERSON_MATCHES = 50

const recordLabel: Record<RecordStatus, string> = { APPROVED: 'Active', CANCELED: 'Canceled' }
const recordBadgeClass: Record<RecordStatus, string> = { APPROVED: 'approved', CANCELED: 'expired' }
const approvalBadgeClass: Record<ApprovalStatus, string> = {
  REQUESTED: 'pending',
  APPROVED: 'approved',
  CANCELED: 'expired',
}

// Turns the org tree into a flat list for the dropdowns, indenting sub-organizations.
function flattenOrganizations(nodes: OrganizationHierarchy[], depth = 0): FlatOrganization[] {
  return nodes.flatMap((node) => [
    { id: node.organizationID, name: node.organizationName, depth },
    ...flattenOrganizations(node.children ?? [], depth + 1),
  ])
}

// Dates arrive as yyyy-mm-dd. Parsing the parts avoids a one-day shift from time zones.
function formatDate(iso: string) {
  const [year, month, day] = iso.split('-').map(Number)
  return new Date(year, month - 1, day).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

export function ProjectsPage() {
  const { isAdmin } = useAuth()

  // Reference data loaded once.
  const [organizations, setOrganizations] = useState<FlatOrganization[]>([])
  const [levels, setLevels] = useState<OrganizationProficiencyLevel[]>([])
  const [catalogSkills, setCatalogSkills] = useState<CatalogSkill[]>([])
  const [people, setPeople] = useState<Person[]>([])
  const [loadError, setLoadError] = useState('')

  // Project list. The organization filter is applied by the backend, the rest here.
  const [orgFilter, setOrgFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL')
  const [query, setQuery] = useState('')
  const [projects, setProjects] = useState<{ key: string; rows: Project[] } | null>(null)
  const [projectsError, setProjectsError] = useState('')
  const [listReload, setListReload] = useState(0)

  // Selected project, its required skills and assignments. detailReload forces a refetch.
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [detail, setDetail] = useState<{ projectId: number; skills: ProjectSkillRequired[]; assignments: ProjectAssignment[] } | null>(null)
  const [detailError, setDetailError] = useState('')
  const [detailReload, setDetailReload] = useState(0)

  // Create / edit form and the two "add" forms.
  const [mode, setMode] = useState<Mode>('view')
  const [form, setForm] = useState<FormState>(emptyForm)
  const [skillId, setSkillId] = useState('')
  const [levelId, setLevelId] = useState('')
  const [personQuery, setPersonQuery] = useState('')
  const [personId, setPersonId] = useState('')

  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<Message | null>(null)

  useEffect(() => {
    let ignore = false
    getOrganizationHierarchy()
      .then(async (hierarchy) => {
        const [levelList, skillList, groups] = await Promise.all([
          getProficiencyLevels(),
          getCatalogSkills(),
          // Members of every root organization, including everything beneath it, give us everyone.
          Promise.all(hierarchy.map((root) => getOrganizationMembers(root.organizationID, true))),
        ])
        if (ignore) return
        const everyone = new Map(groups.flat().map((person) => [person.personId, person]))
        setOrganizations(flattenOrganizations(hierarchy))
        setLevels(levelList)
        setCatalogSkills([...skillList].sort((a, b) => a.skillName.localeCompare(b.skillName)))
        setPeople([...everyone.values()].sort((a, b) => a.personName.localeCompare(b.personName)))
      })
      .catch((err: Error) => { if (!ignore) setLoadError(err.message) })
    return () => { ignore = true }
  }, [])

  useEffect(() => {
    let ignore = false
    getProjects(orgFilter === '' ? undefined : Number(orgFilter))
      .then((rows) => {
        if (ignore) return
        setProjects({ key: orgFilter, rows })
        setProjectsError('')
      })
      .catch((err: Error) => { if (!ignore) setProjectsError(err.message) })
    return () => { ignore = true }
  }, [orgFilter, listReload])

  useEffect(() => {
    if (selectedId === null) return
    let ignore = false
    Promise.all([getRequiredSkills(selectedId), getProjectAssignments(selectedId)])
      .then(([skills, assignments]) => {
        if (ignore) return
        setDetail({ projectId: selectedId, skills, assignments })
        setDetailError('')
      })
      .catch((err: Error) => { if (!ignore) setDetailError(err.message) })
    return () => { ignore = true }
  }, [selectedId, detailReload])

  const orgNames = new Map(organizations.map((org) => [org.id, org.name]))
  const skillNames = new Map(catalogSkills.map((skill) => [skill.skillId, skill.skillName]))
  const levelNames = new Map(levels.map((level) => [level.skillProficiencyLevelId, level.skillProficiencyLevelName]))
  const peopleById = new Map(people.map((person) => [person.personId, person]))

  const projectsLoading = projects?.key !== orgFilter && !projectsError
  const allProjects = projects?.key === orgFilter ? projects.rows : []
  const visibleProjects = allProjects
    .filter((project) =>
      (statusFilter === 'ALL' || project.status === statusFilter)
      && project.projectName.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => a.projectName.localeCompare(b.projectName))
  const countByStatus = (status: StatusFilter) =>
    status === 'ALL' ? allProjects.length : allProjects.filter((project) => project.status === status).length
  const project = allProjects.find((p) => p.projectId === selectedId) ?? null

  const detailLoading = project !== null && detail?.projectId !== project.projectId && !detailError
  const detailCurrent = detail?.projectId === selectedId ? detail : null
  const skillRows = (detailCurrent?.skills ?? [])
    .map((row) => ({
      ...row,
      skillName: skillNames.get(row.skillId) ?? `Skill #${row.skillId}`,
      levelName: levelNames.get(row.skillProficiencyLevelId) ?? `Level ${row.skillProficiencyLevelId}`,
    }))
    .sort((a, b) => a.skillName.localeCompare(b.skillName) || a.skillProficiencyLevelId - b.skillProficiencyLevelId)
  const assignmentRows = (detailCurrent?.assignments ?? [])
    .map((row) => ({ ...row, personName: peopleById.get(row.personId)?.personName ?? `Person #${row.personId}` }))
    .sort((a, b) => a.personName.localeCompare(b.personName))

  const activeSkillCount = skillRows.filter((row) => row.status === 'APPROVED').length
  const pendingAssignments = assignmentRows.filter((row) => row.status === 'REQUESTED').length
  const requiredSkillIds = new Set(skillRows.filter((row) => row.status === 'APPROVED').map((row) => row.skillId))
  const addableSkills = catalogSkills.filter((skill) => skill.status === 'APPROVED' && !requiredSkillIds.has(skill.skillId))
  const assignedPersonIds = new Set(assignmentRows.map((row) => row.personId))
  const personNeedle = personQuery.trim().toLowerCase()
  const personMatches = personNeedle === ''
    ? []
    : people
      .filter((person) => !assignedPersonIds.has(person.personId)
        && `${person.personName} ${person.personId}`.toLowerCase().includes(personNeedle))
      .slice(0, MAX_PERSON_MATCHES)

  function resetDetailInputs() {
    setSkillId('')
    setLevelId('')
    setPersonQuery('')
    setPersonId('')
  }

  function selectProject(next: Project) {
    setSelectedId(next.projectId)
    setMode('view')
    setMessage(null)
    setDetailError('')
    resetDetailInputs()
  }

  function startCreate() {
    setSelectedId(null)
    setMode('create')
    setMessage(null)
    setForm({ ...emptyForm, orgId: orgFilter || (organizations[0] ? String(organizations[0].id) : '') })
  }

  function startEdit() {
    if (!project) return
    setMode('edit')
    setMessage(null)
    setForm({
      name: project.projectName,
      orgId: String(project.projectOwningOrganizationId),
      start: project.projectStartDate,
      end: project.projectEndDate,
    })
  }

  function closeForm() {
    setMode('view')
    setMessage(null)
  }

  // After a save, make sure the project is not hidden by the current filters.
  function showInList(orgId: string) {
    if (orgFilter !== '' && orgFilter !== orgId) {
      setOrgFilter('')
      setProjectsError('')
    }
    setStatusFilter('ALL')
    setQuery('')
  }

  // Runs one change, shows the result, then reloads the list and the open project.
  async function runAction<T>(action: () => Promise<T>, successText: string): Promise<ActionResult<T>> {
    setBusy(true)
    setMessage(null)
    try {
      const value = await action()
      setMessage({ text: successText, isError: false })
      return { ok: true, value }
    } catch (err) {
      setMessage({ text: err instanceof Error ? err.message : 'Something went wrong', isError: true })
      return { ok: false }
    } finally {
      setListReload((key) => key + 1)
      setDetailReload((key) => key + 1)
      setBusy(false)
    }
  }

  async function submitForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = form.name.trim()
    if (!name) {
      setMessage({ text: 'Enter a project name.', isError: true })
      return
    }
    if (!form.orgId) {
      setMessage({ text: 'Choose an owning organization.', isError: true })
      return
    }
    if (!form.start || !form.end) {
      setMessage({ text: 'Enter a start date and an end date.', isError: true })
      return
    }
    if (form.end < form.start) {
      setMessage({ text: 'The end date must be on or after the start date.', isError: true })
      return
    }
    const input: ProjectInput = {
      projectName: name,
      projectOwningOrganizationId: Number(form.orgId),
      projectStartDate: form.start,
      projectEndDate: form.end,
    }
    if (mode === 'create') {
      const result = await runAction(() => createProject(input), `Project "${name}" created.`)
      if (result.ok) {
        showInList(form.orgId)
        setSelectedId(result.value.projectId)
        setMode('view')
        resetDetailInputs()
      }
    } else if (project) {
      const result = await runAction(() => updateProject(project.projectId, input), `Project "${name}" updated.`)
      if (result.ok) {
        showInList(form.orgId)
        setMode('view')
      }
    }
  }

  function cancelSelectedProject() {
    if (!project) return
    const confirmed = window.confirm(
      `Cancel "${project.projectName}"? Its required skills are canceled too. Existing assignments are not changed.`,
    )
    if (!confirmed) return
    runAction(() => cancelProject(project.projectId), `Project "${project.projectName}" canceled.`)
  }

  async function submitSkill(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!project || !skillId || !levelId) return
    const name = skillNames.get(Number(skillId)) ?? 'Skill'
    const result = await runAction(
      () => addRequiredSkill(project.projectId, Number(skillId), Number(levelId)),
      `${name} added as a required skill.`,
    )
    if (result.ok) {
      setSkillId('')
      setLevelId('')
    }
  }

  function cancelSkill(id: number, name: string) {
    if (!project) return
    runAction(() => cancelRequiredSkill(project.projectId, id), `${name} is no longer required.`)
  }

  async function submitAssignment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!project || !personId) return
    const name = peopleById.get(Number(personId))?.personName ?? `Person #${personId}`
    const result = await runAction(
      () => requestAssignment(Number(personId), project.projectId),
      `Assignment requested for ${name}. It stays pending until an administrator approves it.`,
    )
    if (result.ok) {
      setPersonQuery('')
      setPersonId('')
    }
  }

  function review(id: number, name: string, status: 'APPROVED' | 'CANCELED') {
    if (!project) return
    runAction(
      () => reviewAssignment(id, project.projectId, status),
      status === 'APPROVED' ? `Assignment for ${name} approved.` : `Assignment for ${name} rejected.`,
    )
  }

  const canManage = isAdmin && project?.status === 'APPROVED'

  return <>
    <PageIntro title="Projects" description="Plan projects, define the skills they require, and review who is assigned to them.">
      {isAdmin && <button className="button button-primary" type="button" disabled={busy} onClick={startCreate}><span>＋</span> New project</button>}
    </PageIntro>
    {!isAdmin && <p className="projects-notice">You have read-only access to project changes. Administrators create and edit projects, manage required skills, and review assignments. You can still request assignments.</p>}
    {loadError && <p className="inventory-message error" role="alert">{loadError}</p>}
    <div className="inventory-layout">
      <section className="panel resource-search">
        <h2>All projects</h2>
        <p>Filter by organization or status, or search by project name.</p>
        <select aria-label="Organization" value={orgFilter} onChange={(event) => { setOrgFilter(event.target.value); setSelectedId(null); setMode('view'); setProjectsError('') }}>
          <option value="">All organizations</option>
          {organizations.map((org) => <option key={org.id} value={org.id}>{'  '.repeat(org.depth)}{org.name}</option>)}
        </select>
        <label className="search-field"><Icon name="search" size={15} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search projects" aria-label="Search projects" /></label>
        <div className="filter-tabs">
          {([['ALL', 'All'], ['APPROVED', 'Active'], ['CANCELED', 'Canceled']] as [StatusFilter, string][]).map(([value, label]) =>
            <button key={value} type="button" className={statusFilter === value ? 'chosen' : ''} onClick={() => setStatusFilter(value)}>{label}<span>{countByStatus(value)}</span></button>)}
        </div>
        <div className="employee-list">
          {projectsLoading && <p className="empty-state">Loading projects…</p>}
          {projectsError && <p className="empty-state">{projectsError}</p>}
          {!projectsLoading && !projectsError && visibleProjects.map((p) =>
            <button key={p.projectId} type="button" className={`employee-card project-card ${p.projectId === selectedId ? 'selected' : ''}`} onClick={() => selectProject(p)}>
              <span className="project-card-top">
                <strong>{p.projectName}</strong>
                <span className={`approval-badge ${recordBadgeClass[p.status]}`}>{recordLabel[p.status]}</span>
              </span>
              <small>{orgNames.get(p.projectOwningOrganizationId) ?? `Organization ${p.projectOwningOrganizationId}`}</small>
              <small>{formatDate(p.projectStartDate)} – {formatDate(p.projectEndDate)}</small>
            </button>)}
          {!projectsLoading && !projectsError && visibleProjects.length === 0 && <p className="empty-state">{allProjects.length === 0 ? 'No projects yet.' : 'No projects match your filters.'}</p>}
        </div>
      </section>

      <section className="panel inventory-detail">
        {message && <p className={`inventory-message ${message.isError ? 'error' : ''}`} role={message.isError ? 'alert' : 'status'}>{message.text}</p>}

        {mode !== 'view' && isAdmin && <form className="project-form" onSubmit={submitForm}>
          <h2>{mode === 'create' ? 'New project' : 'Edit project'}</h2>
          <label>Project name
            <input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="e.g., Order Management" required />
          </label>
          <label>Owning organization
            <select value={form.orgId} onChange={(event) => setForm({ ...form, orgId: event.target.value })} required>
              <option value="" disabled>Choose an organization</option>
              {organizations.map((org) => <option key={org.id} value={org.id}>{'  '.repeat(org.depth)}{org.name}</option>)}
            </select>
          </label>
          <div className="project-form-dates">
            <label>Start date
              <input type="date" value={form.start} onChange={(event) => setForm({ ...form, start: event.target.value })} required />
            </label>
            <label>End date
              <input type="date" value={form.end} min={form.start || undefined} onChange={(event) => setForm({ ...form, end: event.target.value })} required />
            </label>
          </div>
          <div className="form-actions">
            <button className="button button-secondary" type="button" disabled={busy} onClick={closeForm}>Cancel</button>
            <button className="button button-primary" type="submit" disabled={busy}>{busy ? 'Saving…' : mode === 'create' ? 'Create project' : 'Save changes'}</button>
          </div>
        </form>}

        {mode === 'view' && !project && <p className="empty-state">{projectsLoading ? 'Loading projects…' : 'Select a project to see its required skills and assignments.'}</p>}

        {mode === 'view' && project && <>
          <div className="inventory-person-heading">
            <div><h2>{project.projectName}</h2><p>Project ID {project.projectId}</p></div>
            <span className={`approval-badge ${recordBadgeClass[project.status]}`}>{recordLabel[project.status]}</span>
            {canManage && <>
              <button className="button button-secondary small" type="button" disabled={busy} onClick={startEdit}>Edit</button>
              <button className="button button-secondary small" type="button" disabled={busy} onClick={cancelSelectedProject}>Cancel project</button>
            </>}
          </div>
          <div className="person-facts">
            <Fact label="Organization" value={orgNames.get(project.projectOwningOrganizationId) ?? `Organization ${project.projectOwningOrganizationId}`} />
            <Fact label="Start date" value={formatDate(project.projectStartDate)} />
            <Fact label="End date" value={formatDate(project.projectEndDate)} />
            <Fact label="Status" value={recordLabel[project.status]} />
          </div>
          {detailError && <p className="inventory-message error" role="alert">{detailError}</p>}

          <div className="section-heading compact">
            <h2>Required skills</h2>
            <span className="count-pill">{activeSkillCount} active</span>
          </div>
          {canManage && <form className="assign-form" onSubmit={submitSkill}>
            <select aria-label="Skill" value={skillId} onChange={(event) => setSkillId(event.target.value)} required>
              <option value="">Choose a skill</option>
              {addableSkills.map((skill) => <option key={skill.skillId} value={skill.skillId}>{skill.skillName}</option>)}
            </select>
            <select aria-label="Required level" value={levelId} onChange={(event) => setLevelId(event.target.value)} required>
              <option value="">Choose a level</option>
              {levels.map((level) => <option key={level.skillProficiencyLevelId} value={level.skillProficiencyLevelId}>{level.skillProficiencyLevelName}</option>)}
            </select>
            <button className="button button-primary small" type="submit" disabled={busy}>Add skill</button>
          </form>}
          <div className="table-scroll"><table className="inventory-table">
            <thead><tr><th>Skill</th><th>Required level</th><th>Status</th>{canManage && <th>Actions</th>}</tr></thead>
            <tbody>
              {detailLoading && <tr><td colSpan={4} className="empty-row">Loading required skills…</td></tr>}
              {!detailLoading && !detailError && skillRows.length === 0 && <tr><td colSpan={4} className="empty-row">No required skills yet.</td></tr>}
              {!detailLoading && skillRows.map((row) =>
                <tr key={`${row.skillId}-${row.skillProficiencyLevelId}`} className={row.status === 'CANCELED' ? 'row-muted' : ''}>
                  <td><strong>{row.skillName}</strong></td>
                  <td><span className={`level-badge ${row.levelName.toLowerCase()}`}>{row.levelName}</span></td>
                  <td><span className={`approval-badge ${recordBadgeClass[row.status]}`}>{recordLabel[row.status]}</span></td>
                  {canManage && <td className="row-actions">
                    {row.status === 'APPROVED' && <button className="button button-secondary small" type="button" disabled={busy} onClick={() => cancelSkill(row.skillId, row.skillName)}>Remove</button>}
                  </td>}
                </tr>)}
            </tbody>
          </table></div>
          <p className="footnote">Only approved catalog skills can be required. Removing a skill cancels it at every level it was required.</p>

          <div className="section-heading compact">
            <h2>Assignments</h2>
            <span className="count-pill">{assignmentRows.length} total{pendingAssignments > 0 ? `, ${pendingAssignments} pending` : ''}</span>
          </div>
          {project.status === 'APPROVED' && <form className="assign-form" onSubmit={submitAssignment}>
            <input aria-label="Search people" value={personQuery} onChange={(event) => { setPersonQuery(event.target.value); setPersonId('') }} placeholder="Search by name or person ID" />
            <select aria-label="Person" value={personId} onChange={(event) => setPersonId(event.target.value)} required disabled={personMatches.length === 0}>
              <option value="">{personNeedle === '' ? 'Search to find a person' : personMatches.length === 0 ? 'No people available' : 'Choose a person'}</option>
              {personMatches.map((person) => <option key={person.personId} value={person.personId}>{person.personName} (ID {person.personId})</option>)}
            </select>
            <button className="button button-primary small" type="submit" disabled={busy || !personId}>Request assignment</button>
          </form>}
          <div className="table-scroll"><table className="inventory-table">
            <thead><tr><th>Person</th><th>Person ID</th><th>Status</th>{isAdmin && <th>Actions</th>}</tr></thead>
            <tbody>
              {detailLoading && <tr><td colSpan={4} className="empty-row">Loading assignments…</td></tr>}
              {!detailLoading && !detailError && assignmentRows.length === 0 && <tr><td colSpan={4} className="empty-row">Nobody is assigned yet.</td></tr>}
              {!detailLoading && assignmentRows.map((row) =>
                <tr key={row.personId} className={row.status === 'CANCELED' ? 'row-muted' : ''}>
                  <td><strong>{row.personName}</strong></td>
                  <td>{row.personId}</td>
                  <td><span className={`approval-badge ${approvalBadgeClass[row.status]}`}>{approvalStatusLabel[row.status]}</span></td>
                  {isAdmin && <td className="row-actions">
                    {row.status === 'REQUESTED' && <>
                      <button className="button button-primary small" type="button" disabled={busy} onClick={() => review(row.personId, row.personName, 'APPROVED')}>Approve</button>
                      <button className="button button-secondary small" type="button" disabled={busy} onClick={() => review(row.personId, row.personName, 'CANCELED')}>Reject</button>
                    </>}
                  </td>}
                </tr>)}
            </tbody>
          </table></div>
          <p className="footnote">New assignments stay pending until an administrator approves them. Canceling a project leaves its existing assignments unchanged, so review them separately.</p>
        </>}
      </section>
    </div>
  </>
}