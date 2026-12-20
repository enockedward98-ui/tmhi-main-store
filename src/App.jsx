import { useEffect, useState } from 'react'
import './App.css'

const navItems = [
  ['dashboard', 'Dashboard'],
  ['inventory', 'Inventory'],
  ['receipts', 'Goods Received'],
  ['issues', 'Medicine Issues'],
  ['reports', 'Reports'],
]

function App() {
  const [activeView, setActiveView] = useState('dashboard')
  const [showForm, setShowForm] = useState(false)
  const [search, setSearch] = useState('')
  const [data, setData] = useState({
    medicines: [],
    transactions: [],
    summary: { totalItems: 0, units: 0, lowStock: 0, expiringSoon: 0 },
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  async function loadData() {
    try {
      const response = await fetch('/api/dashboard')
      if (!response.ok) throw new Error('Unable to load store data')
      setData(await response.json())
      setError('')
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { loadData() }, [])

  async function addMedicine(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const payload = Object.fromEntries(form.entries())
    try {
      const response = await fetch('/api/medicines', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) {
        setError(result.error || 'Could not add medicine')
        return
      }
      event.currentTarget.reset()
      setShowForm(false)
      await loadData()
    } catch (err) {
      setError(err.message || 'Network error while adding medicine')
    }
  }

  const filtered = data.medicines.filter(item =>
    `${item.name} ${item.category} ${item.batch}`.toLowerCase().includes(search.toLowerCase()),
  )

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">+</div>
          <div>
            <strong>TMHI</strong>
            <span>Main Store</span>
          </div>
        </div>
        <nav>
          {navItems.map(([id, label]) => (
            <button
              key={id}
              className={activeView === id ? 'nav-item active' : 'nav-item'}
              onClick={() => setActiveView(id)}
            >
              <span className={`nav-icon ${id}`} />
              {label}
            </button>
          ))}
        </nav>
        <div className="sidebar-footer">
          <div className="avatar">AD</div>
          <div><strong>Admin</strong><span>Store Manager</span></div>
        </div>
      </aside>

      <main>
        <header className="topbar">
          <div>
            <p className="eyebrow">Main Pharmacy Store</p>
            <h1>{navItems.find(item => item[0] === activeView)?.[1]}</h1>
          </div>
          <button className="primary-button" onClick={() => setShowForm(true)}>+ Add Medicine</button>
        </header>

        {error && <div className="error-banner">{error}</div>}

        {loading ? (
          <div className="loading">Loading store records...</div>
        ) : (
          <>
            {activeView === 'dashboard' && (
              <Dashboard data={data} setActiveView={setActiveView} />
            )}
            {activeView === 'inventory' && (
              <Inventory
                medicines={filtered}
                search={search}
                setSearch={setSearch}
              />
            )}
            {activeView === 'receipts' && <Receipts />}
            {activeView === 'issues' && <Issues />}
            {activeView === 'reports' && <Reports data={data} />}
          </>
        )}
      </main>

      {showForm && (
        <div className="modal-backdrop" onMouseDown={() => setShowForm(false)}>
          <div className="modal" onMouseDown={event => event.stopPropagation()}>
            <div className="modal-header">
              <div><p className="eyebrow">Inventory</p><h2>Add Medicine</h2></div>
              <button className="close-button" onClick={() => setShowForm(false)}>×</button>
            </div>
            <form onSubmit={addMedicine}>
              <div className="form-grid">
                <label>Medicine Name<input name="name" required placeholder="e.g. Amoxicillin 500mg" /></label>
                <label>Category
                  <select name="category">
                    <option>Antibiotic</option><option>Analgesic</option><option>Antimalarial</option>
                    <option>Hormone</option><option>Electrolyte</option><option>Other</option>
                  </select>
                </label>
                <label>Batch Number<input name="batch" required placeholder="BATCH-2026-001" /></label>
                <label>Expiry Date<input name="expiryDate" type="date" required /></label>
                <label>Quantity<input name="quantity" type="number" min="0" required /></label>
                <label>Reorder Level<input name="reorderLevel" type="number" min="0" defaultValue="50" /></label>
                <label>Unit
                  <select name="unit">
                    <option>tablet</option><option>capsule</option><option>vial</option><option>sachet</option><option>bottle</option><option>unit</option>
                  </select>
                </label>
              </div>
              <div className="modal-actions">
                <button type="button" className="secondary-button" onClick={() => setShowForm(false)}>Cancel</button>
                <button type="submit" className="primary-button">Save Medicine</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

function Dashboard({ data, setActiveView }) {
  const cards = [
    ['Total Medicines', data.summary.totalItems, 'medicine'],
    ['Units in Stock', data.summary.units.toLocaleString(), 'stock'],
    ['Low Stock', data.summary.lowStock, 'low'],
    ['Expiring in 60 Days', data.summary.expiringSoon, 'expiry'],
  ]
  return (
    <div className="content">
      <section className="stat-grid">
        {cards.map(([label, value, type]) => (
          <article className={`stat-card ${type}`} key={label}>
            <div className="stat-icon">{type === 'low' ? '!' : type === 'expiry' ? '◇' : '+'}</div>
            <div><span>{label}</span><strong>{value}</strong></div>
          </article>
        ))}
      </section>
      <section className="panel">
        <div className="panel-header">
          <div><h2>Low Stock Alerts</h2><p>Medicines that need replenishment</p></div>
          <button className="text-button" onClick={() => setActiveView('inventory')}>View inventory →</button>
        </div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Medicine</th><th>Batch</th><th>Available</th><th>Reorder Level</th><th>Status</th></tr></thead>
            <tbody>
              {data.medicines.filter(item => item.quantity <= (item.reorderLevel || 30)).slice(0, 5).map(item => (
                <tr key={item.id}>
                  <td><strong>{item.name}</strong><span>{item.category}</span></td>
                  <td>{item.batch}</td>
                  <td>{item.quantity} {item.unit}</td>
                  <td>{item.reorderLevel || 30}</td>
                  <td><span className="status-pill low">Low stock</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className="panel">
        <div className="panel-header">
          <div><h2>Recent Transactions</h2><p>Latest stock movements</p></div>
        </div>
        <div className="transaction-list">
          {data.transactions.slice(0, 5).map(transaction => (
            <div className="transaction" key={transaction.id}>
              <div className={`transaction-icon ${transaction.type}`}>{transaction.type === 'dispensed' ? '−' : '+'}</div>
              <div><strong>{transaction.medicine}</strong><span>{transaction.reference || 'Stock update'}</span></div>
              <b className={transaction.type === 'dispensed' ? 'negative' : 'positive'}>
                {transaction.type === 'dispensed' ? '−' : '+'}{transaction.quantity}
              </b>
              <time>{transaction.date}</time>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}

function Inventory({ medicines, search, setSearch }) {
  return (
    <div className="content">
      <section className="panel">
        <div className="panel-header inventory-header">
          <div><h2>Medicine Inventory</h2><p>Current batch and quantity records</p></div>
          <input className="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search medicine or batch..." />
        </div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Medicine</th><th>Batch</th><th>Available</th><th>Expiry</th><th>Status</th></tr></thead>
            <tbody>
              {medicines.map(item => (
                <tr key={item.id}>
                  <td><strong>{item.name}</strong><span>{item.category}</span></td>
                  <td>{item.batch}</td>
                  <td>{item.quantity} {item.unit}</td>
                  <td>{item.expiryDate || item.expiry_date}</td>
                  <td><span className={`status-pill ${item.status === 'available' ? 'available' : 'low'}`}>{item.status === 'available' ? 'Available' : 'Low stock'}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}

function Receipts() {
  return <EmptyPage title="Goods Received" text="Record supplier deliveries and generate Goods Received Notes." />
}
function Issues() {
  return <EmptyPage title="Medicine Issues" text="Issue medicines to wards, departments and patients." />
}
function Reports({ data }) {
  return (
    <div className="content">
      <section className="panel">
        <div className="panel-header"><div><h2>Store Summary</h2><p>Current inventory report</p></div></div>
        <div className="report-grid">
          <div><span>Medicine types</span><strong>{data.summary.totalItems}</strong></div>
          <div><span>Total units</span><strong>{data.summary.units}</strong></div>
          <div><span>Low stock items</span><strong>{data.summary.lowStock}</strong></div>
          <div><span>Expiring soon</span><strong>{data.summary.expiringSoon}</strong></div>
        </div>
      </section>
    </div>
  )
}
function EmptyPage({ title, text }) {
  return (
    <div className="content">
      <section className="panel empty-panel">
        <div className="empty-icon">+</div><h2>{title}</h2><p>{text}</p>
        <button className="primary-button">Create New Record</button>
      </section>
    </div>
  )
}

export default App
