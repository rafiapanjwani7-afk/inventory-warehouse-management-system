# StockFlow Inventory & Warehouse Management System

A MERN inventory, warehouse, supplier, sales, and stock-management application.

## Requirements

- Node.js 18+
- MongoDB Atlas or local MongoDB
- ImageKit account

## Setup

```powershell
cd backend
npm install
copy .env.example .env
npm run seed
npm run dev
```

In another terminal:

```powershell
cd frontend
npm install
copy .env.example .env
npm run dev
```

Open `http://localhost:5173`.

## Demo accounts

| Role | Email | Password |
|---|---|---|
| Admin | `admin@stockflow.com` | `Admin@123` |
| Warehouse Manager | `manager@stockflow.com` | `Manager@123` |
| Supplier | `supplier@stockflow.com` | `Supplier@123` |
| Sales Representative | `sales@stockflow.com` | `Sales@123` |

Run `npm run seed` in `backend` to create or update these accounts.

## Environment variables

Backend:

```text
MONGO_URI=
JWT_SECRET=
JWT_EXPIRES_IN=
IMAGEKIT_PUBLIC_KEY=
IMAGEKIT_PRIVATE_KEY=
IMAGEKIT_URL_ENDPOINT=
PORT=5000
```

Frontend:

```text
VITE_API_URL=http://localhost:5000/api
VITE_IMAGEKIT_PUBLIC_KEY=
VITE_IMAGEKIT_URL_ENDPOINT=
```

Do not expose the ImageKit private key or database credentials in frontend code.
