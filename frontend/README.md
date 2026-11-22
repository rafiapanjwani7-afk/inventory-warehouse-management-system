# StockFlow Inventory & Warehouse Management System

StockFlow is a MERN inventory application for warehouse operations, suppliers, and sales teams. It includes role-scoped inventory, user and product management, ImageKit media uploads, stock alerts, transfers, audit history, notifications, reporting, QR/SKU lookup, and optional batch-expiry tracking.

## Requirements

- Node.js 18 or newer
- MongoDB Atlas, or a MongoDB replica set (transactions are required for stock-changing workflows)
- ImageKit account for product and profile image uploads

## Run locally

Configure the environment files described below, then:

```powershell
cd backend
npm install
npm run seed
npm run dev
```

In another terminal:

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. Run `npm run build` in `frontend` to create the production bundle. The seed script creates or updates demo accounts:

| Role | Email | Password |
|---|---|---|
| Admin | `admin@stockflow.com` | `Admin@123` |
| Warehouse Manager | `manager@stockflow.com` | `Manager@123` |
| Supplier | `supplier@stockflow.com` | `Supplier@123` |
| Sales Representative | `sales@stockflow.com` | `Sales@123` |

Change demo credentials before using a non-development environment. The seeded Warehouse Manager account has no automatic warehouse assignment and cannot access manager APIs until a Super Admin creates/selects a warehouse and assigns it.

## Environment

Copy `backend/.env.example` to `backend/.env` and `frontend/.env.example` to `frontend/.env`.

Backend:

| Variable | Required | Purpose |
|---|---|---|
| `MONGO_URI` | Yes | MongoDB connection string; use Atlas or a replica-set deployment |
| `JWT_SECRET` | Yes | Private signing secret for authentication tokens |
| `JWT_EXPIRES_IN` | No | Token lifetime (defaults to `7d`) |
| `PORT` | No | API port (defaults to `5000`) |
| `CLIENT_URL` | No | Allowed frontend origin (defaults to `http://localhost:5173`) |
| `IMAGEKIT_PUBLIC_KEY` | For uploads | ImageKit public key |
| `IMAGEKIT_PRIVATE_KEY` | For uploads | ImageKit private key; backend only |
| `IMAGEKIT_URL_ENDPOINT` | For uploads | ImageKit URL endpoint |
| `EXPIRY_WARNING_DAYS` | No | Expiry warning window (defaults to `30`) |
| `LIMITED_STOCK_THRESHOLD` | No | Upper quantity boundary for Limited Stock (defaults to `20`; minimum stock is configured per product) |

Frontend:

| Variable | Required | Purpose |
|---|---|---|
| `VITE_API_URL` | No | API base URL (defaults to `http://localhost:5000/api`) |
| `VITE_IMAGEKIT_PUBLIC_KEY` | For uploads | ImageKit public key |
| `VITE_IMAGEKIT_URL_ENDPOINT` | For uploads | ImageKit URL endpoint |

Never put database credentials, JWT signing secrets, or the ImageKit private key in frontend variables.

## Roles and feature APIs

- **Admin:** user, product, warehouse, stock, supply-request, activity, report, and system-wide management.
- **Warehouse manager:** inventory and transfers limited to assigned warehouses; stock and expiry workflows.
- **Supplier:** associated products, supply requests, and own profile.
- **Sales representative:** catalog, own sales orders, and own sales reports.

Advanced endpoints are under `/api/stock-alerts`, `/api/transfers`, `/api/expiry`, `/api/notifications`, `/api/activity`, and `/api/reports`. Stock movements, transfer steps, and supplier approvals are transaction-backed. Expiry tracking is opt-in per product; tracked receipts require a batch number and an expiry date of today or later, and stock-out consumes eligible batches FEFO (first-expiring, first-out).

Inventory status is calculated from live quantities and each product's minimum stock: zero is Out of Stock, positive quantities up to the minimum are Low Stock, quantities above the minimum through `LIMITED_STOCK_THRESHOLD` are Limited Stock, and higher quantities are In Stock. The threshold is never stored on a stock record.

Authenticated users can view and update their own account through `GET` and `PUT /api/users/me`, and change their password through `PUT /api/users/me/password`. These endpoints do not allow self-service role changes. Profile image uploads use the signed `/api/upload/auth` flow and store ImageKit URLs on the user profile.

## Warehouse Manager applications

Public registration accepts Supplier, Sales Representative, and Warehouse Manager roles only. A Warehouse Manager application requires full name, email, password confirmation, phone, city, and complete address; experience is optional. Applications are created inactive with `applicationStatus: pending`, have no warehouse assignment, and receive no authentication token. Pending or rejected applicants cannot log in or access protected APIs. Existing warehouse managers without an assigned warehouse are also denied access until an administrator assigns one.

Super Admins review applications in **Warehouse Manager Requests**. Approval requires selecting an existing, unassigned warehouse; the account is activated only after the assignment succeeds. Warehouse city and address are free-text fields, so assignment is not restricted to a fixed city list. The **Warehouse Managers** page supports details, reassignment, and immediate activation/deactivation. Warehouse assignments are stored on the manager record and synchronized with the warehouse’s manager reference.

All manager administration routes require a Super Admin token:

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/users/warehouse-manager-requests` | List pending applications |
| `GET` | `/api/users/warehouse-managers` | List all managers with assigned warehouses |
| `POST` | `/api/users/:id/approve` | Approve with `{ "warehouseId": "..." }` |
| `POST` | `/api/users/:id/reject` | Reject a pending application |
| `PUT` | `/api/users/:id/warehouse-assignment` | Change assignment with `{ "warehouseId": "..." }` |
| `PATCH` | `/api/users/:id/active` | Activate/deactivate with `{ "isActive": true }` |

Approval and reassignment use MongoDB transactions. The new user and warehouse fields are optional at the schema level for backward compatibility; no data migration is required.

## Notes

- If ImageKit credentials are not configured, ordinary inventory features remain usable, but image uploads return an explicit configuration error. Existing product image URLs continue to display; missing or failed images use a local icon fallback.
- Local MongoDB must run as a replica set for transaction-backed stock operations. A standalone local `mongod` is insufficient.
- Camera scanning requires a supported browser and a secure context (HTTPS, or localhost) with camera permission.
