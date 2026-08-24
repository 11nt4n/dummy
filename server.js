const express = require('express');
const jwt = require('jsonwebtoken');
const cookieParser = require('cookie-parser');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = 8080;
const JWT_SECRET = 'leave_portal_secret_2024'; // Weak secret (intentional vuln)
const DB_FILE = path.join(__dirname, 'db.json');

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));

// ─── SIMPLE JSON DATABASE ─────────────────────────────────────────────────────
function readDB() {
  if (!fs.existsSync(DB_FILE)) return { users: [], leaves: [], balances: [], nextUserId: 1, nextLeaveId: 1 };
  return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
}
function writeDB(data) { fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2)); }

// ─── SEED DATA ─────────────────────────────────────────────────────────────────
function seedData() {
  const db = readDB();
  if (db.users.length > 0) return;

  db.users = [
    { id:1, username:'admin',       email:'admin@elp.corp',        password:'Admin@2024!',  full_name:'System Administrator', department:'IT',          role:'admin',    phone:'021-1234567',     join_date:'2020-01-15', created_at:'2020-01-15T08:00:00Z' },
    { id:2, username:'john.doe',    email:'john.doe@elp.corp',     password:'JohnD@123',    full_name:'John Doe',             department:'Engineering', role:'employee', phone:'0812-3456-7890',  join_date:'2021-03-10', created_at:'2021-03-10T08:00:00Z' },
    { id:3, username:'jane.smith',  email:'jane.smith@elp.corp',   password:'JaneS@456',    full_name:'Jane Smith',           department:'Marketing',   role:'employee', phone:'0856-7890-1234',  join_date:'2021-06-15', created_at:'2021-06-15T08:00:00Z' },
    { id:4, username:'bob.wilson',  email:'bob.wilson@elp.corp',   password:'BobW@789',     full_name:'Bob Wilson',           department:'Finance',     role:'employee', phone:'0878-2345-6789',  join_date:'2022-01-20', created_at:'2022-01-20T08:00:00Z' },
    { id:5, username:'sarah.jones', email:'sarah.jones@elp.corp',  password:'SarahJ@321',   full_name:'Sarah Jones',          department:'HR',          role:'employee', phone:'0821-9876-5432',  join_date:'2020-08-05', created_at:'2020-08-05T08:00:00Z' },
    { id:6, username:'david.lee',   email:'david.lee@elp.corp',    password:'DavidL@654',   full_name:'David Lee',            department:'Operations',  role:'employee', phone:'0895-1234-5678',  join_date:'2023-02-14', created_at:'2023-02-14T08:00:00Z' },
  ];

  db.balances = [
    { id:1, user_id:1, annual_total:12, annual_used:2,  sick_total:14, sick_used:1  },
    { id:2, user_id:2, annual_total:12, annual_used:5,  sick_total:14, sick_used:2  },
    { id:3, user_id:3, annual_total:12, annual_used:3,  sick_total:14, sick_used:0  },
    { id:4, user_id:4, annual_total:12, annual_used:7,  sick_total:14, sick_used:3  },
    { id:5, user_id:5, annual_total:12, annual_used:1,  sick_total:14, sick_used:0  },
    { id:6, user_id:6, annual_total:12, annual_used:4,  sick_total:14, sick_used:2  },
  ];

  db.leaves = [
    { id:1, user_id:2, leave_type:'Annual Leave',    start_date:'2024-09-02', end_date:'2024-09-06', reason:'Family vacation to Bali',                     status:'pending',  created_at:'2024-08-20T09:00:00Z' },
    { id:2, user_id:3, leave_type:'Sick Leave',      start_date:'2024-08-15', end_date:'2024-08-16', reason:'Fever and headache, need rest',                status:'approved', created_at:'2024-08-14T18:30:00Z' },
    { id:3, user_id:4, leave_type:'Annual Leave',    start_date:'2024-10-07', end_date:'2024-10-11', reason:'Wedding anniversary trip',                     status:'pending',  created_at:'2024-08-21T10:15:00Z' },
    { id:4, user_id:5, leave_type:'Emergency Leave', start_date:'2024-07-22', end_date:'2024-07-23', reason:'Family emergency - hospitalization',           status:'approved', created_at:'2024-07-22T07:45:00Z' },
    { id:5, user_id:2, leave_type:'Annual Leave',    start_date:'2024-12-23', end_date:'2024-12-27', reason:'Christmas holiday with family',                status:'pending',  created_at:'2024-08-22T11:00:00Z' },
    { id:6, user_id:6, leave_type:'Sick Leave',      start_date:'2024-08-05', end_date:'2024-08-07', reason:'Dengue fever - doctor confirmed',              status:'approved', created_at:'2024-08-05T08:20:00Z' },
    { id:7, user_id:3, leave_type:'Annual Leave',    start_date:'2024-11-11', end_date:'2024-11-15', reason:'Visiting parents in Surabaya',                 status:'rejected', created_at:'2024-08-19T14:00:00Z' },
    { id:8, user_id:4, leave_type:'Annual Leave',    start_date:'2024-09-15', end_date:'2024-09-20', reason:'Personal matter - confidential',               status:'approved', created_at:'2024-08-10T09:30:00Z' },
  ];

  db.nextUserId  = 7;
  db.nextLeaveId = 9;
  writeDB(db);
  console.log('[DB] Seed data inserted');
}
seedData();

// ─── HELPERS ──────────────────────────────────────────────────────────────────
const authMiddleware = (req, res, next) => {
  const token = req.cookies.token || (req.headers.authorization || '').replace('Bearer ', '');
  if (!token) return res.status(401).json({ error: 'Unauthorized. Please login.' });
  try { req.user = jwt.verify(token, JWT_SECRET); next(); }
  catch { res.status(401).json({ error: 'Session expired. Please login again.' }); }
};

// ─── AUTH ROUTES ───────────────────────────────────────────────────────────────

// [VULN-1] SQL INJECTION SIMULATION: vulnerable string-building login
app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body;
  const db = readDB();

  // VULNERABILITY: Simulated SQL Injection - tautology bypass
  // Equivalent of: SELECT * FROM users WHERE username='...' AND password='...'
  let user = null;

  // Check for SQL injection tautology patterns (simulating SQLi bypass)
  const sqliPatterns = ["' OR '1'='1", "' OR 1=1", "' OR 'a'='a", "1'='1", "OR 1=1", "' --", "'--", "admin'--", "' OR '"];
  const isSqli = sqliPatterns.some(p =>
    username.toLowerCase().includes(p.toLowerCase()) ||
    password.toLowerCase().includes(p.toLowerCase())
  );

  if (isSqli) {
    // Simulate SQLi success - return first/admin user
    user = db.users[0]; // Returns admin (first user)
  } else {
    user = db.users.find(u => u.username === username && u.password === password);
  }

  if (!user) return res.status(401).json({ error: 'Invalid username or password' });

  const token = jwt.sign(
    { id: user.id, username: user.username, role: user.role, full_name: user.full_name, email: user.email, department: user.department },
    JWT_SECRET,
    { expiresIn: '8h' }
  );

  res.cookie('token', token, { httpOnly: false, maxAge: 8*3600*1000 }); // httpOnly:false = JS can read!
  res.json({ success: true, token, user: { id: user.id, username: user.username, role: user.role, full_name: user.full_name } });
});

// [VULN-2] PRIVILEGE ESCALATION: role parameter accepted from user!
app.post('/api/auth/register', (req, res) => {
  const { username, email, password, full_name, department, phone } = req.body;
  const role = req.body.role || 'employee'; // VULNERABILITY: attacker can set role=admin!

  const db = readDB();
  if (db.users.find(u => u.username === username || u.email === email))
    return res.status(400).json({ error: 'Username or email already exists.' });

  const newUser = {
    id: db.nextUserId++, username, email, password,
    full_name: full_name || username,
    department: department || 'General', role, phone: phone || '-',
    join_date: new Date().toISOString().split('T')[0],
    created_at: new Date().toISOString()
  };
  db.users.push(newUser);
  db.balances.push({ id: db.nextUserId, user_id: newUser.id, annual_total:12, annual_used:0, sick_total:14, sick_used:0 });
  writeDB(db);
  res.json({ success: true, message: 'Registration successful. Please login.', user_id: newUser.id });
});

app.post('/api/auth/logout', (req, res) => {
  res.clearCookie('token');
  res.json({ success: true });
});

// ─── LEAVE ROUTES ──────────────────────────────────────────────────────────────

app.get('/api/leave', authMiddleware, (req, res) => {
  const db = readDB();
  const leaves = db.leaves
    .filter(l => l.user_id === req.user.id)
    .map(l => {
      const u = db.users.find(u => u.id === l.user_id) || {};
      return { ...l, full_name: u.full_name, department: u.department };
    })
    .sort((a,b) => new Date(b.created_at) - new Date(a.created_at));
  res.json(leaves);
});

// [VULN-3] IDOR: No ownership check! Any user can view any leave by ID
app.get('/api/leave/:id', authMiddleware, (req, res) => {
  const db = readDB();
  const leave = db.leaves.find(l => l.id === parseInt(req.params.id));
  if (!leave) return res.status(404).json({ error: 'Leave request not found' });

  // VULNERABILITY: No check if leave.user_id === req.user.id !!
  const u = db.users.find(u => u.id === leave.user_id) || {};
  res.json({ ...leave, full_name: u.full_name, email: u.email, department: u.department, username: u.username, phone: u.phone });
});

// [VULN-4] STORED XSS: reason stored without sanitization
app.post('/api/leave', authMiddleware, (req, res) => {
  const { leave_type, start_date, end_date, reason } = req.body;
  const db = readDB();

  // VULNERABILITY: reason stored raw, rendered as innerHTML on frontend
  const newLeave = {
    id: db.nextLeaveId++,
    user_id: req.user.id, leave_type, start_date, end_date,
    reason, // no sanitization!
    status: 'pending',
    created_at: new Date().toISOString()
  };
  db.leaves.push(newLeave);

  // Update balance
  const days = Math.ceil((new Date(end_date)-new Date(start_date))/(1000*60*60*24))+1;
  const bal = db.balances.find(b => b.user_id === req.user.id);
  if (bal) {
    if (leave_type === 'Annual Leave') bal.annual_used += days;
    if (leave_type === 'Sick Leave')   bal.sick_used   += days;
  }
  writeDB(db);
  res.json({ success: true, message: 'Leave request submitted', id: newLeave.id });
});

// [VULN-5] IDOR on delete: no ownership check
app.delete('/api/leave/:id', authMiddleware, (req, res) => {
  const db = readDB();
  const idx = db.leaves.findIndex(l => l.id === parseInt(req.params.id));
  if (idx === -1) return res.status(404).json({ error: 'Not found' });
  // VULNERABILITY: No check if leave belongs to current user!
  db.leaves.splice(idx, 1);
  writeDB(db);
  res.json({ success: true, message: 'Leave request deleted' });
});

// [VULN-6] BROKEN ACCESS CONTROL: any user can change any leave status
app.put('/api/leave/:id/status', authMiddleware, (req, res) => {
  const { status } = req.body;
  const db = readDB();
  const leave = db.leaves.find(l => l.id === parseInt(req.params.id));
  if (!leave) return res.status(404).json({ error: 'Not found' });
  // VULNERABILITY: No role check! Employee can approve/reject!
  leave.status = status;
  leave.reviewed_by = req.user.id;
  leave.reviewed_at = new Date().toISOString();
  writeDB(db);
  res.json({ success: true, message: 'Status updated to ' + status });
});

// ─── ADMIN / PRIVILEGED ROUTES ─────────────────────────────────────────────────

// [VULN-7] BROKEN ACCESS CONTROL + SENSITIVE DATA EXPOSURE: all users with passwords!
app.get('/api/users', authMiddleware, (req, res) => {
  const db = readDB();
  // VULNERABILITY: No role check! Returns ALL users including passwords!
  res.json(db.users);
});

app.get('/api/users/:id', authMiddleware, (req, res) => {
  const db = readDB();
  // VULNERABILITY: No ownership check!
  const user = db.users.find(u => u.id === parseInt(req.params.id));
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json(user);
});

// [VULN-8] BROKEN ACCESS CONTROL: admin endpoint, no admin check
app.get('/api/admin/leaves', authMiddleware, (req, res) => {
  const db = readDB();
  // VULNERABILITY: Any logged-in user can see ALL leave requests!
  const leaves = db.leaves
    .map(l => {
      const u = db.users.find(u => u.id === l.user_id) || {};
      return { ...l, full_name: u.full_name, email: u.email, department: u.department, username: u.username };
    })
    .sort((a,b) => new Date(b.created_at) - new Date(a.created_at));
  res.json(leaves);
});

app.get('/api/admin/stats', authMiddleware, (req, res) => {
  const db = readDB();
  res.json({
    totalUsers:    db.users.length,
    totalLeaves:   db.leaves.length,
    pendingLeaves: db.leaves.filter(l => l.status==='pending').length,
    approvedLeaves:db.leaves.filter(l => l.status==='approved').length
  });
});

app.get('/api/profile', authMiddleware, (req, res) => {
  const db = readDB();
  const user    = db.users.find(u => u.id === req.user.id);
  const balance = db.balances.find(b => b.user_id === req.user.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  const { password, ...safeUser } = user;
  res.json({ ...safeUser, balance });
});

// ─── PAGE ROUTES ───────────────────────────────────────────────────────────────
app.get('/',          (req,res) => res.sendFile(path.join(__dirname,'public','login.html')));
app.get('/login',     (req,res) => res.sendFile(path.join(__dirname,'public','login.html')));
app.get('/register',  (req,res) => res.sendFile(path.join(__dirname,'public','register.html')));
app.get('/dashboard', (req,res) => res.sendFile(path.join(__dirname,'public','dashboard.html')));
app.get('/apply',     (req,res) => res.sendFile(path.join(__dirname,'public','apply.html')));
app.get('/leave/:id', (req,res) => res.sendFile(path.join(__dirname,'public','leave-detail.html')));
app.get('/admin',     (req,res) => res.sendFile(path.join(__dirname,'public','admin.html')));
app.get('/profile',   (req,res) => res.sendFile(path.join(__dirname,'public','profile.html')));

app.listen(PORT, () => {
  console.log('');
  console.log('='.repeat(53));
  console.log('  Enterprise Leave Portal is running!');
  console.log('='.repeat(53));
  console.log('  URL  : http://localhost:' + PORT);
  console.log('  ');
  console.log('  Credentials:');
  console.log('  admin      / Admin@2024!   (role: admin)');
  console.log('  john.doe   / JohnD@123     (role: employee)');
  console.log('  jane.smith / JaneS@456     (role: employee)');
  console.log('  bob.wilson / BobW@789      (role: employee)');
  console.log('='.repeat(53));
  console.log('');
});
