import { useEffect, useState } from 'react'
import { navItems, type Page } from './data'
import { Icon } from './components/ui'
import { AddSkillPage } from './pages/AddSkillPage'
import { CatalogPage } from './pages/CatalogPage'
import { HomePage } from './pages/HomePage'
import { InventoryPage } from './pages/InventoryPage'
import { OrganizationPage } from './pages/OrganizationPage'
import { ProjectsPage } from './pages/ProjectsPage'
import { ReportsPage } from './pages/ReportsPage'
import './App.css'
import { useAuth } from './auth/useAuth'
import { LoginPage } from './pages/LoginPage'

function App() {
  const { isAuthenticated } = useAuth()

  if (!isAuthenticated) {
    return <LoginPage />
  }

  return <Workspace />
}

function Workspace() {
  const { user, isAdmin, logout } = useAuth()

  const initials = user?.personName
    .trim()
    .split(/\s+/)
    .map(name => name[0])
    .slice(0, 2)
    .join('')
    .toUpperCase() || 'U'

  const [page, setPage] = useState<Page>('Home')
  const [employeeQuery, setEmployeeQuery] = useState('')
  const [selectedEmployee, setSelectedEmployee] = useState('Jordan Davis')
  const [selectedOrg, setSelectedOrg] = useState('Revenue Strategy')
  const [formMessage, setFormMessage] = useState('')

  useEffect(() => {
    if (!formMessage) return
    const timer = setTimeout(() => setFormMessage(''), 4500)
    return () => clearTimeout(timer)
  }, [formMessage])

  const navigate = (nextPage: Page) => {
    setPage(nextPage)
    setFormMessage('')
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <button className="brand" type="button" onClick={() => navigate('Home')} aria-label="Skills Hub home">
          <span className="brand-mark"><Icon name="cube" size={20} /></span>
          <span className="brand-copy"><strong>Skills Hub</strong><small>SABRE CORPORATION</small></span>
        </button>
        <div className="nav-label">WORKSPACE</div>
        <nav className="primary-nav" aria-label="Workspace">
          {navItems.map(({ page: item, icon }) => (
            <button key={item} type="button" className={`nav-item ${page === item || (page === 'Add Skill' && item === 'Skills Catalog') ? 'active' : ''}`} onClick={() => navigate(item)}>
              <Icon name={icon} /><span>{item}</span>
            </button>
          ))}
        </nav>
        <div className="workspace-profile">
          <div className="avatar avatar-dark">{initials}</div>
          <span>
            <strong>{user?.personName}</strong>
            <small>{isAdmin ? 'Administrator' : 'Employee'}</small>
          </span>
        </div>
      </aside>

      <main className="main-shell">
        <header className="topbar">
          <div className="breadcrumbs"><span>Workspace</span><span className="crumb-chevron">›</span><strong>{page === 'Add Skill' ? 'Skills Catalog　›　Add Skill' : page}</strong></div>
          <div className="topbar-actions"> <button type="button" className="icon-button" aria-label="Notifications" > <Icon name="bell" /> </button> <div className="profile-button"> <span className="avatar">{initials}</span> </div> <button type="button" className="logout-button" onClick={logout} > Sign out </button> </div>        </header>

        <div className="page-content">
          {page === 'Home' && <HomePage navigate={navigate} />}
          {page === 'Skills Catalog' && <CatalogPage navigate={navigate} notify={setFormMessage} />}
          {page === 'Add Skill' && <AddSkillPage onCreated={(skill) => { setPage('Skills Catalog'); setFormMessage(`${skill.skillName} submitted for review.`) }} onCancel={() => navigate('Skills Catalog')} />}
          {page === 'Skills Inventory' && <InventoryPage />}
          {page === 'Projects' && <ProjectsPage />}
          {page === 'Organization' && <OrganizationPage employeeQuery={employeeQuery} setEmployeeQuery={setEmployeeQuery} selectedOrg={selectedOrg} setSelectedOrg={setSelectedOrg} selectedEmployee={selectedEmployee} setSelectedEmployee={setSelectedEmployee} navigate={navigate} />}
          {page === 'Data Reports' && <ReportsPage />}
        </div>
      </main>
      {formMessage && <div className="toast" role="status">{formMessage}</div>}
    </div>
  )
}

export default App
