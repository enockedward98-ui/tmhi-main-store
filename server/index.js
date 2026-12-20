import express from 'express'
import cors from 'cors'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'

const app = express()
const port = process.env.PORT || 5000
const pool = process.env.DATABASE_URL ? new pg.Pool({ connectionString: process.env.DATABASE_URL }) : null

const allowedOrigins = (process.env.ALLOWED_ORIGINS || '').split(',').map(origin => origin.trim()).filter(Boolean)
app.use(cors(allowedOrigins.length ? { origin: allowedOrigins } : undefined))
app.use(express.json())

function requireAdminApiKey(req, res, next) {
  if (!process.env.ADMIN_API_KEY) return next()
  if (req.headers['x-admin-api-key'] === process.env.ADMIN_API_KEY) return next()
  return res.status(401).json({ error: 'Admin API key is required' })
}

const medicines = [
  { id: 1, name: 'Amoxicillin 500mg', category: 'Antibiotic', batch: 'AMX-2026-01', quantity: 420, reorderLevel: 100, expiryDate: '2027-03-31', unit: 'capsule', status: 'available' },
  { id: 2, name: 'Paracetamol 500mg', category: 'Analgesic', batch: 'PCM-2026-08', quantity: 860, reorderLevel: 150, expiryDate: '2027-09-30', unit: 'tablet', status: 'available' },
  { id: 3, name: 'Insulin Injection', category: 'Hormone', batch: 'INS-2026-11', quantity: 24, reorderLevel: 30, expiryDate: '2026-12-25', unit: 'vial', status: 'low' },
  { id: 4, name: 'ORS Sachets', category: 'Electrolyte', batch: 'ORS-2026-04', quantity: 220, reorderLevel: 80, expiryDate: '2027-01-15', unit: 'sachet', status: 'available' },
  { id: 5, name: 'Ceftriaxone 1g', category: 'Antibiotic', batch: 'CEF-2026-03', quantity: 18, reorderLevel: 40, expiryDate: '2026-11-30', unit: 'vial', status: 'low' },
]

const transactions = [
  { id: 1, type: 'received', medicine: 'Amoxicillin 500mg', quantity: 200, date: '2026-12-20', reference: 'GRN-2026-184' },
  { id: 2, type: 'dispensed', medicine: 'Paracetamol 500mg', quantity: 36, date: '2026-12-20', reference: 'ISS-2026-092' },
  { id: 3, type: 'dispensed', medicine: 'ORS Sachets', quantity: 12, date: '2026-12-19', reference: 'ISS-2026-091' },
]

async function initDb() {
  if (!pool) return
  await pool.query(`
    CREATE TABLE IF NOT EXISTS medicines (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      batch TEXT NOT NULL,
      quantity INTEGER NOT NULL DEFAULT 0,
      reorder_level INTEGER NOT NULL DEFAULT 0,
      expiry_date DATE NOT NULL,
      unit TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'available'
    );
  `)
  await pool.query(`
    CREATE TABLE IF NOT EXISTS transactions (
      id SERIAL PRIMARY KEY,
      type TEXT NOT NULL,
      medicine TEXT NOT NULL,
      quantity INTEGER NOT NULL,
      reference TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `)
}

app.get('/api/health', (_req, res) => res.json({ status: 'ok', database: pool ? 'postgresql' : 'memory' }))

app.get('/api/dashboard', async (_req, res) => {
  if (pool) {
    const [inventory, recent] = await Promise.all([
      pool.query('SELECT * FROM medicines ORDER BY name'),
      pool.query(`SELECT id, medicine, quantity, type, reference, created_at AS date
                  FROM transactions ORDER BY created_at DESC LIMIT 5`),
    ])
    const rows = inventory.rows.map(item => ({
      ...item,
      reorderLevel: item.reorder_level,
      expiryDate: item.expiry_date,
    }))
    const now = new Date()
    const in60Days = new Date(now)
    in60Days.setDate(in60Days.getDate() + 60)
    res.json({
      medicines: rows,
      transactions: recent.rows,
      summary: {
        totalItems: rows.length,
        units: rows.reduce((sum, item) => sum + Number(item.quantity), 0),
        lowStock: rows.filter(item => Number(item.quantity) <= Number(item.reorder_level)).length,
        expiringSoon: rows.filter(item => {
          const expiry = new Date(item.expiry_date)
          return expiry >= now && expiry <= in60Days
        }).length,
      },
    })
    return
  }
  const now = new Date()
  const in60Days = new Date(now)
  in60Days.setDate(in60Days.getDate() + 60)
  res.json({
    medicines,
    transactions,
    summary: {
      totalItems: medicines.length,
      units: medicines.reduce((sum, item) => sum + item.quantity, 0),
      lowStock: medicines.filter(item => item.quantity <= item.reorderLevel).length,
      expiringSoon: medicines.filter(item => {
        const expiry = new Date(item.expiryDate)
        return expiry >= now && expiry <= in60Days
      }).length,
    },
  })
})

app.post('/api/medicines', requireAdminApiKey, async (req, res) => {
  const { name, category, batch, quantity, reorderLevel, expiryDate, unit } = req.body
  if (!name || !batch || !expiryDate || !quantity) {
    return res.status(400).json({ error: 'Name, batch, quantity and expiry date are required' })
  }
  const parsedQuantity = Number(quantity)
  const parsedReorderLevel = Number(reorderLevel || 0)
  if (!Number.isInteger(parsedQuantity) || parsedQuantity < 0) {
    return res.status(400).json({ error: 'Quantity must be a non-negative integer' })
  }
  if (!Number.isInteger(parsedReorderLevel) || parsedReorderLevel < 0) {
    return res.status(400).json({ error: 'Reorder level must be a non-negative integer' })
  }
  if (pool) {
    const result = await pool.query(
      `INSERT INTO medicines (name, category, batch, quantity, reorder_level, expiry_date, unit, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [name, category || 'Other', batch, parsedQuantity, parsedReorderLevel, expiryDate, unit || 'unit', parsedQuantity <= parsedReorderLevel ? 'low' : 'available'],
    )
    await pool.query(
      'INSERT INTO transactions (type, medicine, quantity, reference) VALUES ($1,$2,$3,$4)',
      ['received', name, parsedQuantity, 'Opening stock'],
    )
    return res.status(201).json(result.rows[0])
  }
  const item = {
    id: Math.max(0, ...medicines.map(medicine => medicine.id)) + 1,
    name,
    category: category || 'Other',
    batch,
    quantity: parsedQuantity,
    reorderLevel: parsedReorderLevel,
    expiryDate,
    unit: unit || 'unit',
    status: parsedQuantity <= parsedReorderLevel ? 'low' : 'available',
  }
  medicines.unshift(item)
  transactions.unshift({ id: Math.max(0, ...transactions.map(transaction => transaction.id)) + 1, type: 'received', medicine: name, quantity: parsedQuantity, date: new Date().toISOString().slice(0, 10), reference: 'Opening stock' })
  res.status(201).json(item)
})

app.patch('/api/medicines/:id/quantity', requireAdminApiKey, async (req, res) => {
  const id = Number(req.params.id)
  const { quantity } = req.body
  const parsedQuantity = Number(quantity)
  if (!Number.isInteger(parsedQuantity) || parsedQuantity < 0) {
    return res.status(400).json({ error: 'Quantity must be a non-negative integer' })
  }
  if (pool) {
    const result = await pool.query(
      `UPDATE medicines
       SET quantity=$1,
           status=CASE WHEN $1 <= reorder_level THEN 'low' ELSE 'available' END
       WHERE id=$2 RETURNING *`,
      [parsedQuantity, id],
    )
    return result.rows[0] ? res.json(result.rows[0]) : res.status(404).json({ error: 'Medicine not found' })
  }
  const item = medicines.find(medicine => medicine.id === id)
  if (!item) return res.status(404).json({ error: 'Medicine not found' })
  item.quantity = Number(quantity)
  item.status = item.quantity <= item.reorderLevel ? 'low' : 'available'
  res.json(item)
})

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const distDir = path.resolve(currentDir, '../dist')
app.use(express.static(distDir))
app.use((_req, res) => res.sendFile(path.join(distDir, 'index.html')))

initDb().catch(error => console.error('Database initialization failed:', error.message))

app.listen(port, () => console.log(`TMHI Main Store API listening on port ${port}`))
