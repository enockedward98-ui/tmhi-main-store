# TMHI Main Store

Hospital pharmacy and store management system for tracking medicine inventory, batches, expiry dates, goods receipts, dispensations and stock reports.

## Local setup

```bash
npm install
npm run dev
```

The React app runs on `http://localhost:5173` and the API on `http://localhost:5000`.

## PostgreSQL

Set `DATABASE_URL` to enable database storage. Without it, the API uses an in-memory dataset for development.

```bash
DATABASE_URL=postgresql://user:password@localhost:5432/tmhi_store npm start
```

Set `ADMIN_API_KEY` to protect add/update inventory endpoints. Set `ALLOWED_ORIGINS` to a comma-separated list of approved frontend origins.

## Production

```bash
npm run build
npm start
```
