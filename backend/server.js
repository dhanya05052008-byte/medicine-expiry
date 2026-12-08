require('dotenv').config();

const path = require('path');
const crypto = require('crypto');
const express = require('express');
const cors = require('cors');
const session = require('express-session');
const db = require('./db');

if (!process.env.SESSION_SECRET) {
  throw new Error('Set SESSION_SECRET in backend/.env before starting the server.');
}

const app = express();
const port = Number(process.env.PORT) || 3000;

app.use(cors({
  origin: process.env.FRONTEND_URL || `http://localhost:${port}`,
  credentials: true,
}));
app.use(express.json());
app.use(session({
  name: 'medicine.sid',
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 8 * 60 * 60 * 1000,
  },
}));
app.use(express.static(path.join(__dirname, '..', 'frontend')));

function requireRole(role) {
  return (req, res, next) => {
    if (!req.session.user) {
      return res.status(401).json({ error: 'Please log in to continue.' });
    }
    if (role && req.session.user.role !== role) {
      return res.status(403).json({ error: 'You do not have permission to do that.' });
    }
    next();
  };
}

function isValidDate(value) {
  return typeof value === 'string'
    && /^\d{4}-\d{2}-\d{2}$/.test(value)
    && !Number.isNaN(Date.parse(`${value}T00:00:00Z`))
    && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
}

function verifyPassword(password, storedHash) {
  const [algorithm, saltText, hashText] = String(storedHash).split('$');
  if (algorithm !== 'scrypt' || !saltText || !/^[a-f0-9]{128}$/i.test(hashText || '')) {
    return false;
  }

  const salt = Buffer.from(saltText, 'base64');
  const expected = Buffer.from(hashText, 'hex');
  const actual = crypto.scryptSync(password, salt, expected.length);
  return crypto.timingSafeEqual(actual, expected);
}

app.post('/login', async (req, res, next) => {
  try {
    const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
    const { email, password } = body;
    if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const [users] = await db.execute(
      'SELECT id, name, email, password, role FROM users WHERE email = ? LIMIT 1',
      [email.trim().toLowerCase()],
    );
    const user = users[0];
    if (!user || !verifyPassword(password, user.password)) {
      return res.status(401).json({ error: 'Email or password is incorrect.' });
    }

    req.session.regenerate((error) => {
      if (error) return next(error);
      req.session.user = { id: user.id, name: user.name, email: user.email, role: user.role };
      return res.json({ user: req.session.user });
    });
  } catch (error) {
    next(error);
  }
});

app.post('/logout', requireRole(), (req, res, next) => {
  req.session.destroy((error) => {
    if (error) return next(error);
    res.clearCookie('medicine.sid');
    res.json({ message: 'Logged out.' });
  });
});

app.post('/add-medicine', requireRole('shopkeeper'), async (req, res, next) => {
  try {
    const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
    const { name, batch_no: batchNo, expiry_date: expiryDate, stock, price } = body;
    const parsedStock = Number(stock);
    const parsedPrice = Number(price);
    if (
      typeof name !== 'string' || !name.trim()
      || typeof batchNo !== 'string' || !batchNo.trim()
      || !isValidDate(expiryDate)
      || (typeof stock !== 'number' && (typeof stock !== 'string' || !stock.trim()))
      || !Number.isInteger(parsedStock) || parsedStock < 0
      || (typeof price !== 'number' && (typeof price !== 'string' || !price.trim()))
      || !Number.isFinite(parsedPrice) || parsedPrice < 0
    ) {
      return res.status(400).json({ error: 'Enter a medicine name, batch number, valid expiry date, non-negative stock, and price.' });
    }

    const [result] = await db.execute(
      `INSERT INTO medicines (name, batch_no, expiry_date, stock, price, shopkeeper_id)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [name.trim(), batchNo.trim(), expiryDate, parsedStock, parsedPrice, req.session.user.id],
    );
    res.status(201).json({ id: result.insertId, message: 'Medicine added.' });
  } catch (error) {
    next(error);
  }
});

app.get('/medicines', requireRole(), async (req, res, next) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const isShopkeeper = req.session.user.role === 'shopkeeper';
    const conditions = [];
    const values = [];

    if (isShopkeeper) {
      conditions.push('shopkeeper_id = ?');
      values.push(req.session.user.id);
    }
    if (search) {
      conditions.push('name LIKE ?');
      values.push(`%${search}%`);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const [medicines] = await db.execute(
      `SELECT id, name, batch_no, expiry_date, stock, price, shopkeeper_id
       FROM medicines ${where} ORDER BY expiry_date ASC, name ASC`,
      values,
    );
    res.json(medicines);
  } catch (error) {
    next(error);
  }
});

app.delete('/medicine/:id', requireRole('shopkeeper'), async (req, res, next) => {
  try {
    const medicineId = Number(req.params.id);
    if (!Number.isInteger(medicineId) || medicineId < 1) {
      return res.status(400).json({ error: 'Invalid medicine ID.' });
    }
    const [result] = await db.execute(
      'DELETE FROM medicines WHERE id = ? AND shopkeeper_id = ?',
      [medicineId, req.session.user.id],
    );
    if (!result.affectedRows) {
      return res.status(404).json({ error: 'Medicine not found.' });
    }
    res.json({ message: 'Medicine deleted.' });
  } catch (error) {
    next(error);
  }
});

app.get('/expiry-alert', requireRole('shopkeeper'), async (req, res, next) => {
  try {
    const [medicines] = await db.execute(
      `SELECT id, name, batch_no, expiry_date, stock, price
       FROM medicines
       WHERE shopkeeper_id = ?
         AND expiry_date >= CURDATE()
         AND expiry_date <= DATE_ADD(CURDATE(), INTERVAL 30 DAY)
       ORDER BY expiry_date ASC`,
      [req.session.user.id],
    );
    res.json(medicines);
  } catch (error) {
    next(error);
  }
});

app.post('/add-reminder', requireRole('customer'), async (req, res, next) => {
  try {
    const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
    const { medicine_name: medicineName, remind_date: remindDate, message } = body;
    if (
      typeof medicineName !== 'string' || !medicineName.trim()
      || !isValidDate(remindDate)
      || (message !== undefined && typeof message !== 'string')
    ) {
      return res.status(400).json({ error: 'Choose a medicine and a valid reminder date.' });
    }

    const [medicines] = await db.execute(
      'SELECT id FROM medicines WHERE name = ? LIMIT 1',
      [medicineName.trim()],
    );
    if (!medicines.length) {
      return res.status(404).json({ error: 'That medicine is no longer available.' });
    }

    const reminderMessage = message && message.trim()
      ? message.trim()
      : `Reminder to check ${medicineName.trim()}.`;
    const [result] = await db.execute(
      `INSERT INTO reminders (customer_id, medicine_name, remind_date, message)
       VALUES (?, ?, ?, ?)`,
      [req.session.user.id, medicineName.trim(), remindDate, reminderMessage],
    );
    res.status(201).json({ id: result.insertId, message: 'Reminder saved.' });
  } catch (error) {
    next(error);
  }
});

app.get('/reminders/:customer_id', requireRole('customer'), async (req, res, next) => {
  try {
    if (Number(req.params.customer_id) !== req.session.user.id) {
      return res.status(403).json({ error: 'You can only view your own reminders.' });
    }
    const [reminders] = await db.execute(
      `SELECT id, customer_id, medicine_name, remind_date, message,
              (remind_date = CURDATE()) AS is_due_today
       FROM reminders WHERE customer_id = ? ORDER BY remind_date ASC, id DESC`,
      [req.session.user.id],
    );
    res.json(reminders);
  } catch (error) {
    next(error);
  }
});

app.get('/session', (req, res) => {
  res.json({ user: req.session.user || null });
});

app.use((error, req, res, next) => {
  console.error(error);
  if (res.headersSent) return next(error);
  res.status(500).json({ error: 'An unexpected server error occurred.' });
});

app.listen(port, () => {
  console.log(`Medicine Expiry and Reminder System listening at http://localhost:${port}`);
});
