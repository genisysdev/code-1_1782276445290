const express = require('express');
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const cookieParser = require('cookie-parser');
const { v4: uuidv4 } = require('uuid');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'calm-journal-secret-2026';
const dataDir = path.join(__dirname, 'data');
const usersPath = path.join(dataDir, 'users.json');
const journalsPath = path.join(dataDir, 'journals.json');

function ensureDataFiles() {
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  if (!fs.existsSync(usersPath)) {
    fs.writeFileSync(usersPath, JSON.stringify([], null, 2));
  }
  if (!fs.existsSync(journalsPath)) {
    fs.writeFileSync(journalsPath, JSON.stringify([], null, 2));
  }
}

function readData(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (error) {
    return [];
  }
}

function writeData(filePath, data) {
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
}

function findUser(username) {
  const users = readData(usersPath);
  return users.find((user) => user.username.toLowerCase() === username.toLowerCase());
}

const prompts = [
  'What small kindness can you offer yourself today?',
  'Describe a moment this week when you felt peaceful.',
  'List three things you are grateful for right now.',
  'What helped you feel calm today?',
  'Write a gentle note to your future self.'
];

const affirmations = [
  'I am safe, calm, and grounded.',
  'Each breath helps me slow down.',
  'I allow myself space to rest and reflect.',
  'My words can be kind and healing.',
  'I am doing my best, and that is enough.'
];

function createToken(user) {
  return jwt.sign({ id: user.id, username: user.username }, JWT_SECRET, {
    expiresIn: '8h',
  });
}

function authenticate(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.split(' ')[1] : req.cookies.journal_token;
  if (!token) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.user = payload;
    next();
  } catch (error) {
    return res.status(401).json({ error: 'Invalid or expired token.' });
  }
}

ensureDataFiles();

app.use(express.json());
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));

app.post('/api/register', async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password || password.length < 6) {
    return res.status(400).json({ error: 'Username and password are required. Password must be at least 6 characters.' });
  }

  if (findUser(username)) {
    return res.status(400).json({ error: 'Username already exists. Choose another calm name.' });
  }

  const users = readData(usersPath);
  const hashedPassword = await bcrypt.hash(password, 10);
  const newUser = {
    id: uuidv4(),
    username,
    password: hashedPassword,
    createdAt: new Date().toISOString(),
  };

  users.push(newUser);
  writeData(usersPath, users);

  const token = createToken(newUser);
  res.cookie('journal_token', token, { httpOnly: true, sameSite: 'lax' });
  res.json({ message: 'Welcome to your calm journal.', token });
});

app.post('/api/login', async (req, res) => {
  const { username, password } = req.body;
  const user = findUser(username);
  if (!user) {
    return res.status(401).json({ error: 'Unable to find this user. Please register first.' });
  }
  const valid = await bcrypt.compare(password, user.password);
  if (!valid) {
    return res.status(401).json({ error: 'Password not recognized. Take a breath and try again.' });
  }
  const token = createToken(user);
  res.cookie('journal_token', token, { httpOnly: true, sameSite: 'lax' });
  res.json({ message: 'Logged in successfully.', token });
});

app.post('/api/logout', (req, res) => {
  res.clearCookie('journal_token');
  res.json({ message: 'You have been signed out gently.' });
});

app.get('/api/profile', authenticate, (req, res) => {
  res.json({ username: req.user.username });
});

app.get('/api/prompts', (req, res) => {
  const randomAffirmation = affirmations[Math.floor(Math.random() * affirmations.length)];
  res.json({ prompts, affirmation: randomAffirmation, breathGuide: 'Inhale for 4, hold for 4, exhale for 6, repeat three times.' });
});

app.get('/api/entries', authenticate, (req, res) => {
  const journals = readData(journalsPath);
  const userEntries = journals.filter((entry) => entry.userId === req.user.id);
  res.json({ entries: userEntries.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)) });
});

app.post('/api/entries', authenticate, (req, res) => {
  const { title, body, mood, gratitude } = req.body;
  if (!body || body.trim().length < 10) {
    return res.status(400).json({ error: 'Write at least a short thought before saving.' });
  }
  const journals = readData(journalsPath);
  const newEntry = {
    id: uuidv4(),
    userId: req.user.id,
    title: title || 'Quiet reflection',
    body: body.trim(),
    mood: mood || 'peaceful',
    gratitude: gratitude || '',
    createdAt: new Date().toISOString(),
  };
  journals.push(newEntry);
  writeData(journalsPath, journals);
  res.json({ message: 'Entry saved with calm energy.', entry: newEntry });
});

app.put('/api/entries/:id', authenticate, (req, res) => {
  const { id } = req.params;
  const journals = readData(journalsPath);
  const index = journals.findIndex((entry) => entry.id === id && entry.userId === req.user.id);
  if (index === -1) {
    return res.status(404).json({ error: 'Journal entry not found.' });
  }
  const updated = {
    ...journals[index],
    ...req.body,
    body: req.body.body?.trim() || journals[index].body,
    updatedAt: new Date().toISOString(),
  };
  journals[index] = updated;
  writeData(journalsPath, journals);
  res.json({ message: 'Entry updated.', entry: updated });
});

app.delete('/api/entries/:id', authenticate, (req, res) => {
  const { id } = req.params;
  const journals = readData(journalsPath);
  const filtered = journals.filter((entry) => !(entry.id === id && entry.userId === req.user.id));
  if (filtered.length === journals.length) {
    return res.status(404).json({ error: 'Entry not found or already removed.' });
  }
  writeData(journalsPath, filtered);
  res.json({ message: 'Entry removed peacefully.' });
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Calm Journal app is running at http://localhost:${PORT}`);
});
