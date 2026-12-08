# Medicine Expiry and Reminder System

A responsive medicine inventory and reminder app using HTML, Bootstrap 5, browser Fetch, Express, and MySQL.

## Requirements

- Node.js 18 or newer
- MySQL 8 or newer

## Setup

1. Create the tables and demo data:

   ```sh
   mysql -u root -p < database.sql
   ```

2. Copy `backend/.env.example` to `backend/.env` and set your MySQL credentials and a long, random `SESSION_SECRET`.

3. Install dependencies and start the app:

   ```sh
   cd backend
   npm install
   npm start
   ```

4. Open [http://localhost:3000](http://localhost:3000).

The included demo accounts are `shopkeeper@example.com` / `Shop123!` and `customer@example.com` / `Customer123!`. Change these credentials before using the app outside a local demo.

The Express server serves the frontend and API on the same origin. The session cookie is HTTP-only; for production, configure HTTPS and use a persistent session store instead of Express's default in-memory store.
