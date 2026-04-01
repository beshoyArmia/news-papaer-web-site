const express = require('express');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const bcrypt = require('bcrypt');
const cors = require('cors');
const { v4: uuidv4 } = require('uuid');

const DATA_DIR = path.join(__dirname, 'data');
if(!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR);
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const POSTS_FILE = path.join(DATA_DIR, 'posts.json');

function readJson(file, def){ try{ return JSON.parse(fs.readFileSync(file,'utf8')||''); }catch(e){ return def; } }
function writeJson(file, data){ fs.writeFileSync(file, JSON.stringify(data, null, 2)); }

if(!fs.existsSync(USERS_FILE)) writeJson(USERS_FILE, []);
if(!fs.existsSync(POSTS_FILE)) writeJson(POSTS_FILE, []);

// Ensure a default admin account exists: username "admin", email "admin@example.com", password "1"
// Admin is the only account allowed to create posts.
function ensureAdminUser(){
  const users = readJson(USERS_FILE, []);
  const existing = users.find(u => u.username === 'admin');
  if(existing){
    // Always enforce admin flag, password "1" and an email
    existing.isAdmin = true;
    existing.password = bcrypt.hashSync('1', 10);
    if(!existing.email) existing.email = 'admin@example.com';
    writeJson(USERS_FILE, users);
    return;
  }
  const hash = bcrypt.hashSync('1', 10);
  const adminUser = {
    id: uuidv4(),
    username: 'admin',
    email: 'admin@example.com',
    password: hash,
    isAdmin: true,
    token: ''
  };
  users.push(adminUser);
  writeJson(USERS_FILE, users);
}

ensureAdminUser();

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '..'))); // serve frontend root

// uploads
const UPLOADS = path.join(__dirname, 'uploads');
if(!fs.existsSync(UPLOADS)) fs.mkdirSync(UPLOADS);
app.use('/uploads', express.static(UPLOADS));

const storage = multer.diskStorage({
  destination: (req,file,cb)=> cb(null, UPLOADS),
  filename: (req,file,cb)=> cb(null, Date.now() + '-' + file.originalname.replace(/\s+/g,'_'))
});
const upload = multer({ storage });

// Utility
function findUserByToken(token){
  const users = readJson(USERS_FILE, []);
  return users.find(u => u.token === token);
}

// Signup: username + email + password
app.post('/api/signup', async (req, res) => {
  const { username, email, password } = req.body || {};
  if(!username || !email || !password) return res.status(400).json({ error: 'username, email and password required' });
  if(username === 'admin') return res.status(400).json({ error: 'admin username is reserved' });
  const users = readJson(USERS_FILE, []);
  if(users.find(u=>u.username === username)) return res.status(400).json({ error: 'username exists' });
  if(users.find(u=>u.email === email)) return res.status(400).json({ error: 'email already in use' });
  const hash = await bcrypt.hash(password, 10);
  const token = uuidv4();
  const user = { id: uuidv4(), username, email, password: hash, token, isAdmin: false };
  users.push(user);
  writeJson(USERS_FILE, users);
  res.json({ token, username, email });
});

// Login: email + password
app.post('/api/login', async (req,res)=>{
  const { email, password } = req.body || {};
  if(!email || !password) return res.status(400).json({ error: 'email and password required' });
  const users = readJson(USERS_FILE, []);
  // support both email and legacy username-based login where email field may be empty
  const user = users.find(u => u.email === email || u.username === email);
  if(!user) return res.status(400).json({ error: 'invalid credentials' });
  const ok = await bcrypt.compare(password, user.password);
  if(!ok) return res.status(400).json({ error: 'invalid credentials' });
  // refresh token
  user.token = uuidv4(); writeJson(USERS_FILE, users);
  res.json({ token: user.token, username: user.username, email: user.email });
});

// whoami
app.get('/api/me', (req,res)=>{
  const auth = req.headers.authorization || '';
  const token = auth.replace(/^Bearer\s+/i,'');
  const user = findUserByToken(token);
  if(!user) return res.status(401).json({ error: 'unauthorized' });
  res.json({ username: user.username, email: user.email, isAdmin: !!user.isAdmin });
});

// get posts
app.get('/api/posts', (req,res)=>{
  const posts = readJson(POSTS_FILE, []);
  res.json(posts);
});

// create post (multipart)
app.post('/api/posts', upload.single('image'), (req,res)=>{
  const auth = req.headers.authorization || '';
  const token = auth.replace(/^Bearer\s+/i,'');
  const user = findUserByToken(token);
  if(!user) return res.status(401).json({ error: 'unauthorized' });
  if(!user.isAdmin) return res.status(403).json({ error: 'only admin can create posts' });
  const body = req.body || {};
  const posts = readJson(POSTS_FILE, []);
  const id = uuidv4();
  const src = req.file ? '/uploads/' + path.basename(req.file.path) : (body.src || '');
  const post = { id, src, description: body.description || '', author: user.username, time: new Date().toISOString(), reactions: {}, userReactions: {}, comments: [] };
  posts.unshift(post);
  writeJson(POSTS_FILE, posts);
  res.json(post);
});

// reaction toggle
app.post('/api/posts/:id/reaction', (req,res)=>{
  const auth = req.headers.authorization || '';
  const token = auth.replace(/^Bearer\s+/i,'');
  const user = findUserByToken(token);
  if(!user) return res.status(401).json({ error: 'unauthorized' });
  const posts = readJson(POSTS_FILE, []);
  const p = posts.find(x=>x.id === req.params.id);
  if(!p) return res.status(404).json({ error: 'post not found' });
  const r = req.body.reaction;
  if(!r) return res.status(400).json({ error: 'reaction required' });
  const prev = p.userReactions[user.username] || null;
  if(prev === r){ // remove
    p.reactions[r] = Math.max(0,(p.reactions[r]||0)-1);
    delete p.userReactions[user.username];
  } else {
    if(prev) p.reactions[prev] = Math.max(0,(p.reactions[prev]||0)-1);
    p.reactions[r] = (p.reactions[r]||0)+1;
    p.userReactions[user.username] = r;
  }
  writeJson(POSTS_FILE, posts);
  res.json(p);
});

// comment
app.post('/api/posts/:id/comment', (req,res)=>{
  const auth = req.headers.authorization || '';
  const token = auth.replace(/^Bearer\s+/i,'');
  const user = findUserByToken(token);
  if(!user) return res.status(401).json({ error: 'unauthorized' });
  const { text } = req.body || {};
  if(!text) return res.status(400).json({ error: 'text required' });
  const posts = readJson(POSTS_FILE, []);
  const p = posts.find(x=>x.id === req.params.id);
  if(!p) return res.status(404).json({ error: 'post not found' });
  const comment = { id: uuidv4(), author: user.username, text, time: new Date().toISOString() };
  p.comments.push(comment);
  writeJson(POSTS_FILE, posts);
  res.json(comment);
});

// update post (admin only)
app.patch('/api/posts/:id', (req,res)=>{
  const auth = req.headers.authorization || '';
  const token = auth.replace(/^Bearer\s+/i,'');
  const user = findUserByToken(token);
  if(!user || !user.isAdmin) return res.status(403).json({ error: 'only admin can edit posts' });
  const { description } = req.body || {};
  const posts = readJson(POSTS_FILE, []);
  const p = posts.find(x=>x.id === req.params.id);
  if(!p) return res.status(404).json({ error: 'post not found' });
  if(typeof description === 'string') p.description = description;
  writeJson(POSTS_FILE, posts);
  res.json(p);
});

// delete post (admin only)
app.delete('/api/posts/:id', (req,res)=>{
  const auth = req.headers.authorization || '';
  const token = auth.replace(/^Bearer\s+/i,'');
  const user = findUserByToken(token);
  if(!user || !user.isAdmin) return res.status(403).json({ error: 'only admin can delete posts' });
  const posts = readJson(POSTS_FILE, []);
  const idx = posts.findIndex(x=>x.id === req.params.id);
  if(idx === -1) return res.status(404).json({ error: 'post not found' });
  posts.splice(idx, 1);
  writeJson(POSTS_FILE, posts);
  res.json({ ok: true });
});

// serve login as root entry
app.get('/', (req,res)=>{
  res.sendFile(path.join(__dirname, '..', 'login.html'));
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, ()=> console.log('Server running on port', PORT));
