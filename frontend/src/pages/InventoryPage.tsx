import { useEffect, useMemo, useState, type FormEvent } from 'react'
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
import {
  approvalStatusLabel,
  assignSkillToPerson,
  getCatalogSkills,
  getPersonSkills,
  updateProficiency,
  updateProficiencyStatus,
  type ApprovalStatus,
  type CatalogSkill,
  type PersonSkill,
} from '../api/inventory'

// The backend also sends each person's role, which the shared Person type leaves out.
type InventoryPerson = Person & { role?: string }

type FlatOrganization = { id: number; name: string; depth: number }

// Turns the org tree into a flat list for the dropdown, indenting sub-organizations.
function flattenOrganizations(nodes: OrganizationHierarchy[], depth = 0): FlatOrganization[] {
  return nodes.flatMap((node) => [
    { id: node.organizationID, name: node.organizationName, depth },
    ...flattenOrganizations(node.children ?? [], depth + 1),
  ])
}

const approvalBadgeClass: Record<ApprovalStatus, string> = {
  REQUESTED: 'pending',
  APPROVED: 'approved',
  CANCELED: 'expired',
}

function formatRole(role?: string) {
  if (!role) return 'Employee'
  return role.toLowerCase().split('_').map((word) => word[0].toUpperCase() + word.slice(1)).join(' ')
}

function initials(name: string) {
  return name.trim().split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase()
}

export function InventoryPage() {
  const { isAdmin } = useAuth()

  // Reference data loaded once.
  const [organizations, setOrganizations] = useState<FlatOrganization[]>([])
  const [levels, setLevels] = useState<OrganizationProficiencyLevel[]>([])
  const [catalogSkills, setCatalogSkills] = useState<CatalogSkill[]>([])
  const [loadError, setLoadError] = useState('')

  // Search panel.
  const [orgId, setOrgId] = useState<number | null>(null)
  const [members, setMembers] = useState<{ orgId: number; people: InventoryPerson[] } | null>(null)
  const [membersError, setMembersError] = useState('')
  const [query, setQuery] = useState('')
  const [selectedPersonId, setSelectedPersonId] = useState<number | null>(null)

  // Selected person's skills. reloadKey forces a refetch after a change.
  // Uses the inventory endpoint because the organization one only returns APPROVED skills.
  const [skills, setSkills] = useState<{ personId: number; rows: PersonSkill[] } | null>(null)
  const [skillsError, setSkillsError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  // Assign / edit / approve actions.
  const [showAssign, setShowAssign] = useState(false)
  const [assignSkillId, setAssignSkillId] = useState('')
  const [assignLevelId, setAssignLevelId] = useState('')
  const [editing, setEditing] = useState<{ skillId: number; levelId: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ text: string; isError: boolean } | null>(null)

  useEffect(() => {
    Promise.all([getOrganizationHierarchy(), getProficiencyLevels(), getCatalogSkills()])
      .then(([hierarchy, levelList, skillList]) => {
        const flat = flattenOrganizations(hierarchy)
        setOrganizations(flat)
        setLevels(levelList)
        setCatalogSkills([...skillList].sort((a, b) => a.skillName.localeCompare(b.skillName)))
        if (flat.length > 0) setOrgId(flat[0].id)
      })
      .catch((err: Error) => setLoadError(err.message))
  }, [])

  useEffect(() => {
    if (orgId === null) return
    let ignore = false
    getOrganizationMembers(orgId, true)
      .then((people) => {
        if (ignore) return
        setMembers({ orgId, people })
        setMembersError('')
      })
      .catch((err: Error) => { if (!ignore) setMembersError(err.message) })
    return () => { ignore = true }
  }, [orgId])

  useEffect(() => {
    if (selectedPersonId === null) return
    let ignore = false
    getPersonSkills(selectedPersonId)
      .then((rows) => {
        if (ignore) return
        setSkills({ personId: selectedPersonId, rows })
        setSkillsError('')
      })
      .catch((err: Error) => { if (!ignore) setSkillsError(err.message) })
    return () => { ignore = true }
  }, [selectedPersonId, reloadKey])

  const orgNames = useMemo(() => new Map(organizations.map((org) => [org.id, org.name])), [organizations])
  const membersLoading = orgId !== null && members?.orgId !== orgId && !membersError
  const people = members?.orgId === orgId ? members.people : []
  const filteredPeople = people.filter((person) =>
    `${person.personName} ${person.personId}`.toLowerCase().includes(query.trim().toLowerCase()),
  )
  const person = people.find((p) => p.personId === selectedPersonId) ?? null
  const skillsLoading = selectedPersonId !== null && skills?.personId !== selectedPersonId && !skillsError
  const skillNames = new Map(catalogSkills.map((skill) => [skill.skillId, skill.skillName]))
  const levelNames = new Map(levels.map((level) => [level.skillProficiencyLevelId, level.skillProficiencyLevelName]))
  const rows = (skills?.personId === selectedPersonId ? skills.rows : [])
    .map((row) => ({
      ...row,
      skillName: skillNames.get(row.skillId) ?? `Skill #${row.skillId}`,
      skillProficiencyLevelName: levelNames.get(row.skillProficiencyLevelId) ?? `Level ${row.skillProficiencyLevelId}`,
    }))
    .sort((a, b) => a.skillName.localeCompare(b.skillName))
  const assignedSkillIds = new Set(rows.map((row) => row.skillId))
  const assignableSkills = catalogSkills.filter((skill) => skill.status === 'APPROVED' && !assignedSkillIds.has(skill.skillId))
  const pendingCount = rows.filter((row) => row.status === 'REQUESTED').length

  function selectPerson(personId: number) {
    setSelectedPersonId(personId)
    setShowAssign(false)
    setEditing(null)
    setMessage(null)
  }

  // Runs a change, then reloads the table and shows the result.
  async function runAction(action: () => Promise<unknown>, successText: string) {
    setBusy(true)
    setMessage(null)
    try {
      await action()
      setMessage({ text: successText, isError: false })
      setReloadKey((key) => key + 1)
      return true
    } catch (err) {
      setMessage({ text: err instanceof Error ? err.message : 'Something went wrong', isError: true })
      return false
    } finally {
      setBusy(false)
    }
  }

  async function submitAssign(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!person || !assignSkillId || !assignLevelId) return
    const ok = await runAction(
      () => assignSkillToPerson(person.personId, Number(assignSkillId), Number(assignLevelId)),
      'Skill assigned and sent for review.',
    )
    if (ok) {
      setShowAssign(false)
      setAssignSkillId('')
      setAssignLevelId('')
    }
  }

  async function saveLevel(skillId: number) {
    if (!person || !editing) return
    const ok = await runAction(
      () => updateProficiency(person.personId, skillId, Number(editing.levelId)),
      'Proficiency updated and sent for review.',
    )
    if (ok) setEditing(null)
  }

  function review(skillId: number, status: 'APPROVED' | 'CANCELED') {
    if (!person) return
    runAction(
      () => updateProficiencyStatus(person.personId, skillId, status),
      status === 'APPROVED' ? 'Skill approved.' : 'Skill rejected.',
    )
  }

  return <>
    <PageIntro title="Skills Inventory" description="Assign, review, and manage employee skills against approved catalog definitions." />
    {loadError && <p className="inventory-message error" role="alert">{loadError}</p>}
    <div className="inventory-layout">
      <section className="panel resource-search">
        <h2>Search resource</h2>
        <p>Choose an organization, then find an employee by name or person ID.</p>
        <select aria-label="Organization" value={orgId ?? ''} onChange={(event) => { setOrgId(Number(event.target.value)); setSelectedPersonId(null); setMembersError('') }}>
          {organizations.map((org) => <option key={org.id} value={org.id}>{'  '.repeat(org.depth)}{org.name}</option>)}
        </select>
        <label className="search-field"><Icon name="search" size={15} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search employee" aria-label="Search employee" /></label>
        <div className="eyebrow matching-label">MATCHING RESOURCES</div>
        <div className="employee-list">
          {membersLoading && <p className="empty-state">Loading employees…</p>}
          {membersError && <p className="empty-state">{membersError}</p>}
          {!membersLoading && !membersError && filteredPeople.map((p) =>
            <button className={`employee-card ${p.personId === selectedPersonId ? 'selected' : ''}`} key={p.personId} type="button" onClick={() => selectPerson(p.personId)}>
              <div className="employee-title"><span className="avatar">{initials(p.personName)}</span><span><strong>{p.personName}</strong><small>Person ID {p.personId}</small></span></div>
              <div className="employee-meta"><span>Organization <b>{orgNames.get(p.memberOfOrganizationId ?? -1) ?? '—'}</b></span><span>Role <b>{formatRole(p.role)}</b></span></div>
            </button>)}
          {!membersLoading && !membersError && filteredPeople.length === 0 && <p className="empty-state">No employees found.</p>}
        </div>
      </section>

      <section className="panel inventory-detail">
        {!person && <p className="empty-state">Select an employee to see their skills.</p>}
        {person && <>
          <div className="inventory-person-heading">
            <div><h2>{person.personName}</h2><p>Person ID {person.personId}</p></div>
            <span className="count-pill">{rows.length} assigned skills</span>
            {pendingCount > 0 && <span className="count-pill">{pendingCount} pending</span>}
          </div>
          <div className="person-facts">
            <Fact label="Organization" value={orgNames.get(person.memberOfOrganizationId ?? -1) ?? '—'} />
            <Fact label="Role" value={formatRole(person.role)} />
          </div>

          <div className="section-heading compact">
            <h2>Assigned skills</h2>
            <div><button className="button button-primary small" type="button" disabled={busy} onClick={() => { setShowAssign((open) => !open); setMessage(null) }}>{showAssign ? 'Close' : 'Assign skill'}</button></div>
          </div>

          {showAssign && <form className="assign-form" onSubmit={submitAssign}>
            <select aria-label="Skill" value={assignSkillId} onChange={(event) => setAssignSkillId(event.target.value)} required>
              <option value="">Choose a skill</option>
              {assignableSkills.map((skill) => <option key={skill.skillId} value={skill.skillId}>{skill.skillName}</option>)}
            </select>
            <select aria-label="Proficiency level" value={assignLevelId} onChange={(event) => setAssignLevelId(event.target.value)} required>
              <option value="">Choose a level</option>
              {levels.map((level) => <option key={level.skillProficiencyLevelId} value={level.skillProficiencyLevelId}>{level.skillProficiencyLevelName}</option>)}
            </select>
            <button className="button button-primary small" type="submit" disabled={busy}>Assign</button>
          </form>}

          {message && <p className={`inventory-message ${message.isError ? 'error' : ''}`} role={message.isError ? 'alert' : 'status'}>{message.text}</p>}

          <div className="table-scroll"><table className="inventory-table">
            <thead><tr><th>Skill name</th><th>Proficiency</th><th>Approval</th><th>Actions</th></tr></thead>
            <tbody>
              {skillsLoading && <tr><td colSpan={4} className="empty-row">Loading skills…</td></tr>}
              {skillsError && <tr><td colSpan={4} className="empty-row">{skillsError}</td></tr>}
              {!skillsLoading && !skillsError && rows.length === 0 && <tr><td colSpan={4} className="empty-row">No skills assigned yet.</td></tr>}
              {!skillsLoading && !skillsError && rows.map((row) => {
                const status = row.status
                const isEditing = editing?.skillId === row.skillId
                return <tr key={row.skillId}>
                  <td><strong>{row.skillName}</strong></td>
                  <td>{isEditing
                    ? <select aria-label={`New level for ${row.skillName}`} value={editing.levelId} onChange={(event) => setEditing({ skillId: row.skillId, levelId: event.target.value })}>
                        {levels.map((level) => <option key={level.skillProficiencyLevelId} value={level.skillProficiencyLevelId}>{level.skillProficiencyLevelName}</option>)}
                      </select>
                    : <span className={`level-badge ${row.skillProficiencyLevelName.toLowerCase()}`}>{row.skillProficiencyLevelName}</span>}
                  </td>
                  <td><span className={`approval-badge ${approvalBadgeClass[status]}`}>{approvalStatusLabel[status]}</span></td>
                  <td className="row-actions">
                    {isEditing ? <>
                      <button className="button button-primary small" type="button" disabled={busy} onClick={() => saveLevel(row.skillId)}>Save</button>
                      <button className="button button-secondary small" type="button" disabled={busy} onClick={() => setEditing(null)}>Cancel</button>
                    </> : <>
                      <button className="row-action" type="button" aria-label={`Edit level for ${row.skillName}`} disabled={busy} onClick={() => { setEditing({ skillId: row.skillId, levelId: String(row.skillProficiencyLevelId) }); setMessage(null) }}>✎</button>
                      {isAdmin && status === 'REQUESTED' && <>
                        <button className="button button-primary small" type="button" disabled={busy} onClick={() => review(row.skillId, 'APPROVED')}>Approve</button>
                        <button className="button button-secondary small" type="button" disabled={busy} onClick={() => review(row.skillId, 'CANCELED')}>Reject</button>
                      </>}
                    </>}
                  </td>
                </tr>
              })}
            </tbody>
          </table></div>
          <p className="footnote">Assignments reference approved catalog skills only. New skills and level changes stay Pending until an administrator approves them.</p>
        </>}
      </section>
    </div>
  </>
}
