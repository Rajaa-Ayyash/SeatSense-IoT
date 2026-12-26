'use strict';
const http = require('node:http');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { DatabaseSync } = require('node:sqlite');
const { createAlerts } = require('./alerts.cjs');
const { createTelemetryArchive } = require('./telemetry-archive.cjs');
const { createIncidentManager } = require('./incident-manager.cjs');
const { incidentEmail } = require('./incident-email-templates.cjs');
const {
    createDeviceAlertBatcher
} = require('./device-alert-batcher.cjs');
const {
    createStudentSnapshotProvider
} = require('./student-snapshot.cjs');
const {
    verificationEmail,
    availabilityEmail,
    deviceBatchEmail
} = require('./email-templates.cjs');
const { promisify } = require('node:util');
const scrypt = promisify(crypto.scrypt);

const DOMAIN = /^[a-z0-9][a-z0-9._+-]{0,63}@stu\.najah\.edu$/i;
const OTP_TTL = 5*60_000, SESSION_TTL = 8*60*60_000;
const rand = () => crypto.randomBytes(32).toString('hex');
const safe = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const cookies = req => Object.fromEntries((req.headers.cookie||'').split(';').map(s=>s.trim().split('=')).filter(a=>a.length===2));

const authValidationScript = "'use strict';\n(() => {\n  const form = document.querySelector('main.card form');\n  if (!form) return;\n  const notice = document.querySelector('.notice--error');\n  if (notice) notice.focus();\n\n  const fields = Array.from(form.querySelectorAll('input:not([type=\"hidden\"])'));\n  const errors = new Map();\n  const touched = new Set();\n  let submitted = false;\n  const universityEmail = /^[a-z0-9][a-z0-9._+-]{0,63}@stu\\.najah\\.edu$/i;\n\n  function messageFor(field) {\n    const value = field.value;\n    if (!value) {\n      return { email: 'Enter your university email.', password: 'Enter your password.', confirm: 'Confirm your password.', code: 'Enter the verification code.' }[field.name] || 'This field is required.';\n    }\n    if (field.name === 'email' && !universityEmail.test(value.trim())) return 'Use a valid @stu.najah.edu email address.';\n    if (field.name === 'code' && !/^[0-9]{6}$/.test(value)) return 'Enter exactly 6 digits.';\n    if (field.autocomplete === 'new-password') {\n      if (value.length < 12 || value.length > 128) return 'Use 12 to 128 characters.';\n      if (field.name === 'confirm' && value !== form.elements.password.value) return 'Passwords do not match.';\n    }\n    if (field.validity.typeMismatch || field.validity.patternMismatch || field.validity.tooLong) return 'Check this value and try again.';\n    return '';\n  }\n\n  function validate(field) {\n    const message = messageFor(field);\n    const show = Boolean(message && (submitted || touched.has(field)));\n    const error = errors.get(field);\n    error.textContent = show ? message : '';\n    error.hidden = !show;\n    if (show) field.setAttribute('aria-invalid', 'true');\n    else field.removeAttribute('aria-invalid');\n    return !message;\n  }\n\n  for (const field of fields) {\n    const row = document.createElement('div');\n    row.className = 'auth-field';\n    field.before(row);\n    row.append(field);\n    if (field.type === 'password') {\n      row.classList.add('auth-password');\n      const control = document.createElement('button');\n      control.type = 'button';\n      control.className = 'auth-reveal';\n      control.textContent = 'Show';\n      const label = field.name === 'confirm' ? 'confirmation password' : 'password';\n      control.setAttribute('aria-label', 'Show ' + label);\n      control.setAttribute('aria-controls', field.id);\n      control.addEventListener('click', () => {\n        const show = field.type === 'password';\n        field.type = show ? 'text' : 'password';\n        control.textContent = show ? 'Hide' : 'Show';\n        control.setAttribute('aria-label', (show ? 'Hide ' : 'Show ') + label);\n      });\n      row.append(control);\n    }\n    const error = document.createElement('div');\n    error.className = 'auth-field-error';\n    error.id = 'validation-' + field.id;\n    error.setAttribute('aria-live', 'polite');\n    error.hidden = true;\n    row.after(error);\n    const description = field.getAttribute('aria-describedby');\n    field.setAttribute('aria-describedby', [description, error.id].filter(Boolean).join(' '));\n    errors.set(field, error);\n    field.addEventListener('blur', () => {\n      touched.add(field);\n      validate(field);\n    });\n    field.addEventListener('input', () => {\n      if (notice) notice.hidden = true;\n      if (touched.has(field) || submitted || field.autocomplete === 'new-password') {\n        touched.add(field);\n        validate(field);\n      }\n      if (field.name === 'password' && form.elements.confirm && (form.elements.confirm.value || touched.has(form.elements.confirm))) {\n        touched.add(form.elements.confirm);\n        validate(form.elements.confirm);\n      }\n    });\n  }\n  form.addEventListener('submit', event => {\n    submitted = true;\n    const invalid = fields.filter(field => !validate(field));\n    if (invalid.length) {\n      event.preventDefault();\n      if (notice) notice.hidden = true;\n      invalid[0].focus();\n    }\n  });\n  // Only disable native popups after accessible inline validation is installed.\n  form.noValidate = true;\n})();\n";

function createPortal({sendCode, sendAlert, sendDeviceAlert, sendIncidentAlert, snapshot, vuePath, uiPath, cssPath, databasePath=':memory:', now=Date.now, port=1882}) {
  const secret = crypto.randomBytes(32);
  const db = new DatabaseSync(databasePath);
  db.exec('PRAGMA busy_timeout=3000; CREATE TABLE IF NOT EXISTS auth_users (email TEXT PRIMARY KEY, salt TEXT NOT NULL, password_hash TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)');
  const alerts=createAlerts({db,snapshot,sendAlert,now});
  const archive = createTelemetryArchive({db,now});
  const incidents = createIncidentManager({db,now,sendBatch:sendIncidentAlert});
  const studentSnapshot = createStudentSnapshotProvider({
      db,
      snapshot,
      now
  });
  const lookup = db.prepare('SELECT * FROM auth_users WHERE email=?');
  const insert = db.prepare('INSERT INTO auth_users(email,salt,password_hash,created_at,updated_at) VALUES(?,?,?,?,?)');
  const update = db.prepare('UPDATE auth_users SET salt=?,password_hash=?,updated_at=? WHERE email=?');
  const tickets = new Map();
  let activeHashes = 0;
  const dummySalt = crypto.randomBytes(16).toString('hex');
  const dummyHash = crypto.randomBytes(64);
  const hash = async(password,salt) => {
    if(activeHashes>=2) throw Error('Busy');
    activeHashes++;
    try{return await scrypt(password,Buffer.from(salt,'hex'),64,{N:131072,r:8,p:1,maxmem:192*1024*1024});}
    finally{activeHashes--;}
  };
  const validPassword = p => typeof p==='string' && p.length>=12 && p.length<=128 && Buffer.byteLength(p)<=512;
  const normEmail = value => String(value||'').trim().toLowerCase();
  const challenges = new Map(), sessions = new Map(), limits = new Map();
  const deviceAlerts = createDeviceAlertBatcher({
      windowMs: 5000,

      sendBatch: changes => sendDeviceAlert(
          changes.length === 1
              ? changes[0]
              : changes
      )
  });
  const origins = new Set(['http://localhost:'+port,'http://127.0.0.1:'+port]);
  const mac = (id,code) => crypto.createHmac('sha256',secret).update(id+':'+code).digest();
  const clean = () => {
    for(const map of [challenges,sessions,limits,tickets]) for(const [k,v] of map) if(v.expires<=now()) map.delete(k);
  };
  const rate = (key,max,ttl) => {
    let e=limits.get(key);
    if(!e || e.expires<=now()) { e={count:0,expires:now()+ttl};limits.set(key,e); }
    if(e.count>=max)return false;
    e.count++;return true;
  };
  const session = req => sessions.get(cookies(req).ss_session);
  const cookie = (name,value,seconds) => name+'='+value+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+seconds;
  const reply = (res,status,type,body,extra={}) => {
    res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin','X-Frame-Options':'DENY','Content-Security-Policy':"default-src 'self'; script-src 'self' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",...extra});
    res.end(body);
  };
  const redirect = (res,loc,c=[])=>reply(res,303,'text/plain','',{'Location':loc,'Set-Cookie':c});
  const json = (res,status,data)=>reply(res,status,'application/json; charset=utf-8',JSON.stringify(data));
  const html = (res,status,body)=>reply(res,status,'text/html; charset=utf-8',body);
  const login = (res,notice='',verify=false,code=200,extra={},mode='login') => {
    if(verify)mode='verify';
    const titles={login:'Welcome back.',register:'Create your account.',forgot:'Reset your password.',verify:'Check your inbox.',password:'Choose a password.'};
    const mailField='<label for="email">University email</label><input id="email" name="email" type="email" autocomplete="email" required placeholder="s12345678@stu.najah.edu">';
    const pwdField='<label for="password">SeatSense password</label><input id="password" name="password" type="password" autocomplete="current-password" maxlength="128" required>';
    const createField='<label for="password">New SeatSense password</label><input id="password" name="password" type="password" autocomplete="new-password" minlength="12" maxlength="128" required><label for="confirm">Confirm password</label><input id="confirm" name="confirm" type="password" autocomplete="new-password" minlength="12" maxlength="128" required>';
    let form;
    if(mode==='login')form='<form method="post" action="/login">'+mailField+pwdField+'<button>Sign in</button></form><p><a href="/forgot">Forgot password?</a></p><p>New to SeatSense? <a href="/register">Create account</a></p>';
    else if(mode==='register'||mode==='forgot')form='<form method="post" action="/request"><input type="hidden" name="purpose" value="'+(mode==='register'?'register':'reset')+'">'+mailField+'<button>Send verification code</button></form><p>Only @stu.najah.edu email addresses are accepted.</p><p><a href="/">Back to sign in</a></p>';
    else if(mode==='verify')form='<form method="post" action="/verify"><label for="code">Verification code</label><input id="code" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" required placeholder="000000"><button>Verify and continue</button></form><p><a href="/register">Create account</a> آ· <a href="/forgot">Reset password</a></p>';
    else form='<form method="post" action="/set-password">'+createField+'<p>Use at least 12 characters. Do not reuse your university password.</p><button>Save password</button></form>';
    return reply(res,code,'text/html; charset=utf-8',`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SeatSense آ· Sign in</title><style>
  *{box-sizing:border-box}body{margin:0;background:#edf4f5;font:15px/1.6 "Segoe UI",Arial,sans-serif;color:#142a39;min-height:100vh;display:grid;place-items:center;padding:20px}.card{width:min(450px,100%);background:white;border:1px solid #dce6eb;border-radius:21px;overflow:hidden;box-shadow:0 16px 55px #142f4214}.head{background:#142f42;color:white;padding:30px}.brand{font-size:20px;font-weight:750;color:#a9e9db}.head h1{font-size:29px;margin:12px 0 5px;letter-spacing:-.8px}.head p{margin:0;color:#c4d9e3}.body{padding:28px}label{font-weight:650;font-size:13px}input{width:100%;margin:7px 0 18px;border:1px solid #cadadd;border-radius:9px;padding:13px;font:inherit}button{width:100%;border:0;background:#087f79;color:white;border-radius:9px;padding:13px;font:inherit;font-weight:700;cursor:pointer}small,p{color:#5e7280}.notice{background:#edf6f4;padding:12px;border-radius:9px;color:#175e55}a{color:#087f79}
.notice--error{background:#fff1f2;color:#991b1b;border:1px solid #f4b9bf;border-left:4px solid #dc2626;font-weight:600}
.notice--success{background:#edf6f4;color:#175e55;border:1px solid #c5e6db;border-left:4px solid #087f79}
.notice:focus{outline:2px solid #b91c1c;outline-offset:3px}
.auth-field{position:relative;margin:7px 0 18px}
.auth-field input{margin:0}
.auth-password input{padding-right:76px}
.auth-reveal{width:auto;position:absolute;right:7px;top:50%;transform:translateY(-50%);background:transparent;color:#087f79;border-radius:6px;padding:7px 10px;font:700 13px/1.4 "Segoe UI",Arial,sans-serif}
.auth-reveal:hover{background:#e3f2ef}
.auth-reveal:focus-visible,input:focus-visible{outline:2px solid #087f79;outline-offset:2px}
.auth-field-error{color:#b91c1c;font-weight:600;font-size:13px;line-height:1.4;margin:-10px 0 18px}
input[aria-invalid="true"]{border-color:#dc2626;background:#fff8f8}
input[aria-invalid="true"]:focus-visible{outline-color:#dc2626}
[hidden]{display:none!important}
  </style><script src="/auth-ui.js" defer></script><main class="card"><header class="head"><div class="brand">SeatSense</div><h1>${titles[mode]}</h1><p>An-Najah National University</p></header><div class="body">${notice?'<p class="notice '+(code>=400?'notice--error" role="alert" tabindex="-1"':'notice--success" role="status"')+'>'+safe(notice)+'</p>':''}${form}</div></main></html>`,extra);
  };
  const startSession=(req,res,email)=>{
    const old=cookies(req).ss_session;if(old)sessions.delete(old);
    const sid=rand();sessions.set(sid,{email,expires:now()+SESSION_TTL});
    return redirect(res,'/student',[cookie('ss_session',sid,SESSION_TTL/1000),cookie('ss_challenge','',0),cookie('ss_ticket','',0)]);
  };
  const body = async req => {
    if(!/^application\/x-www-form-urlencoded(?:;|$)/i.test(req.headers['content-type']||''))throw Error('Invalid form');
    let text='';for await(const chunk of req){text+=chunk;if(Buffer.byteLength(text)>4096)throw Error('Body too large');}
    return new URLSearchParams(text);
  };
  const server = http.createServer(async(req,res)=>{
    clean();
    try{
      if(!origins.has('http://'+req.headers.host))return json(res,403,{error:'Invalid host'});
      const url = new URL(req.url,'http://localhost:'+port);
      const p=url.pathname, auth=session(req);
      if(req.method==='POST' && !['/internal/device-events','/internal/health-snapshot','/internal/buffered-reading'].includes(p) && !origins.has(req.headers.origin)) return json(res,403,{error:'Invalid origin'});
      if(req.method==='GET'&&p==='/auth-ui.js')return reply(res,200,'text/javascript; charset=utf-8',authValidationScript);
      if(req.method==='GET'&&p==='/')return auth?redirect(res,'/student'):login(res);
      if(req.method==='GET'&&(p==='/register'||p==='/forgot'))return auth?redirect(res,'/student'):login(res,'',false,200,{},p.slice(1));
      if(req.method==='POST'&&p==='/login'){
        if(auth)return redirect(res,'/student');
        const data=await body(req), email=normEmail(data.get('email')), password=data.get('password');
        if(!DOMAIN.test(email)||!validPassword(password))return login(res,'Email or password is incorrect.',false,401);
        const ip=req.socket.remoteAddress;
        if(!rate('login-ip:'+ip,30,15*60_000)||!rate('login-email:'+email,8,15*60_000))return login(res,'Too many attempts. Please wait 15 minutes.',false,429);
        const user=lookup.get(email);
        let digest;try{digest=await hash(password,user?.salt||dummySalt);}catch{return login(res,'Please try again shortly.',false,503);}
        const expected=user?Buffer.from(user.password_hash,'hex'):dummyHash;
        if(!crypto.timingSafeEqual(digest,expected)||!user)return login(res,'Email or password is incorrect.',false,401);
        return startSession(req,res,email);
      }
      if(req.method==='POST'&&p==='/request'){
        if(auth)return redirect(res,'/student');
        const data=await body(req),email=normEmail(data.get('email')),purpose=data.get('purpose');
        if(!['register','reset'].includes(purpose))return login(res,'Choose create account or reset password.',false,400);
        const mode=purpose==='register'?'register':'forgot';
        if(!DOMAIN.test(email))return login(res,'Use a valid @stu.najah.edu email address.',false,400,{},mode);
        const ip=req.socket.remoteAddress;
        if(!rate('ip:'+ip,8,15*60_000)||!rate('email:'+email,3,15*60_000)||!rate('global',30,60*60_000))return login(res,'Too many requests. Please wait before retrying.',false,429,{},mode);
        const old=cookies(req).ss_challenge;if(old)challenges.delete(old);
        const oldTicket=cookies(req).ss_ticket;if(oldTicket)tickets.delete(oldTicket);
        const id=rand(), code=String(crypto.randomInt(0,1_000_000)).padStart(6,'0');
        const eligible=purpose==='register'?!lookup.get(email):!!lookup.get(email);
        if(eligible){
          challenges.set(id,{email,purpose,digest:mac(id,code),attempts:0,expires:now()+OTP_TTL});
          try{await sendCode(email,code);}catch{challenges.delete(id);return login(res,'Unable to send the code. Ask the operator to check the email service.',false,503,{},mode);}
        }
        return login(res,'If this action is available for your account, a six-digit code will arrive in your university email. It expires in five minutes.',true,200,{'Set-Cookie':[cookie('ss_challenge',id,300),cookie('ss_ticket','',0)]});
      }
      if(req.method==='POST'&&p==='/verify'){
        const id=cookies(req).ss_challenge, entry=challenges.get(id);
        if(!entry)return login(res,'Code expired or unavailable. Try again.',false,400);
        const code=(await body(req)).get('code')||'';
        entry.attempts++;
        if(!/^\d{6}$/.test(code)||!crypto.timingSafeEqual(entry.digest,mac(id,code))){
          if(entry.attempts>=5){challenges.delete(id);return login(res,'Too many attempts. Request a new code.',false,429);}
          return login(res,'Incorrect code. Please try again.',true,400);
        }
        challenges.delete(id);
        const ticket=rand();tickets.set(ticket,{email:entry.email,purpose:entry.purpose,expires:now()+OTP_TTL});
        return login(res,'Email verified. Choose your SeatSense password.',false,200,{'Set-Cookie':[cookie('ss_ticket',ticket,300),cookie('ss_challenge','',0)]},'password');
      }
      if(req.method==='POST'&&p==='/set-password'){
        const id=cookies(req).ss_ticket, ticket=tickets.get(id);
        if(!ticket)return login(res,'Verification expired. Please start again.',false,400);
        const data=await body(req),password=data.get('password');
        if(!validPassword(password)||password!==data.get('confirm'))return login(res,'Passwords must match and contain 12â€“128 characters.',false,400,{},'password');
        if(!rate('ticket:'+id,5,OTP_TTL))return login(res,'Too many attempts. Request a new code.',false,429);
        const salt=crypto.randomBytes(16).toString('hex');
        let digest;try{digest=(await hash(password,salt)).toString('hex');}catch{return login(res,'Please try again shortly.',false,503,{},'password');}
        if(tickets.get(id)!==ticket || ticket.expires<=now())return login(res,'Verification expired. Please start again.',false,400);
        tickets.delete(id);
        const current=lookup.get(ticket.email);
        if(ticket.purpose==='register'){
          if(current)return login(res,'Account already exists. Sign in or reset your password.',false,409);
          insert.run(ticket.email,salt,digest,now(),now());
        }else{
          if(!current)return login(res,'Account is unavailable. Please create an account.',false,400);
          update.run(salt,digest,now(),ticket.email);
        }
        for(const [sid,s] of sessions)if(s.email===ticket.email)sessions.delete(sid);
        for(const [tid,v] of tickets)if(v.email===ticket.email)tickets.delete(tid);
        for(const [cid,v] of challenges)if(v.email===ticket.email)challenges.delete(cid);
        return startSession(req,res,ticket.email);
      }
      if(req.method==='POST'&&p==='/logout'){
        sessions.delete(cookies(req).ss_session);tickets.delete(cookies(req).ss_ticket);challenges.delete(cookies(req).ss_challenge);return redirect(res,'/',[cookie('ss_session','',0),cookie('ss_challenge','',0),cookie('ss_ticket','',0)]);
      }
      // Independent archive path: local Node-RED only, never affects live state.
      if(req.method==='POST' && p==='/internal/buffered-reading'){
        const remote=req.socket.remoteAddress||'';
        if(!['127.0.0.1','::1','::ffff:127.0.0.1'].includes(remote) ||
           req.headers.origin || req.headers['sec-fetch-site']) return json(res,403,{error:'Local service access only'});
        if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))return json(res,415,{error:'JSON required'});
        let raw='';
        for await(const chunk of req){raw+=chunk;if(Buffer.byteLength(raw)>2048)return json(res,413,{error:'Payload too large'});}
        let payload;try{payload=JSON.parse(raw);}catch{return json(res,400,{error:'Invalid JSON'});}
        try{
          const result=archive.store(payload);
          return json(res,result.accepted?200:result.reason==='CONFLICT'?409:400,result);
        }catch{return json(res,503,{error:'Archive storage unavailable'});}
      }
      // Independent health feed. Local Node-RED only; no cross-origin browser calls.
      if(req.method==='POST' && p==='/internal/health-snapshot'){
        const remote=req.socket.remoteAddress||'';
        if(!['127.0.0.1','::1','::ffff:127.0.0.1'].includes(remote) ||
           req.headers.origin || req.headers['sec-fetch-site']) return json(res,403,{error:'Local service access only'});
        if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))return json(res,415,{error:'JSON required'});
        let raw='';
        for await(const chunk of req){raw+=chunk;if(Buffer.byteLength(raw)>8192)return json(res,413,{error:'Payload too large'});}
        let payload;try{payload=JSON.parse(raw);}catch{return json(res,400,{error:'Invalid JSON'});}
        const result=incidents.ingest(payload);
        return json(res,result.reason==='INVALID'?400:200,result);
      }
      // Local Node-RED -> portal device-state bridge. This listener is bound to loopback only.
      if(req.method==='POST' && p==='/internal/device-events'){
        const remote=req.socket.remoteAddress||'';
        if(remote!=='127.0.0.1' && remote!=='::1' && remote!=='::ffff:127.0.0.1') return json(res,403,{error:'Local access only'});
        let raw='';
        for await(const chunk of req){raw+=chunk;if(Buffer.byteLength(raw)>8192)return json(res,413,{error:'Payload too large'});}
        let data;try{data=JSON.parse(raw);}catch{return json(res,400,{error:'Invalid JSON'});}
        if(!Array.isArray(data.deviceChanges) || data.deviceChanges.length>4) return json(res,400,{error:'Invalid device changes'});
        const results = await deviceAlerts.enqueue(data.deviceChanges);

        return json(res,200,{ok:true,results});
      }
      if(!auth)return p==='/student'?redirect(res,'/'):json(res,401,{error:'Sign in required'});
      if(req.method==='GET'&&p==='/student')return html(res,200,`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SeatSense آ· Student Dashboard</title><link rel="stylesheet" href="/ui.css"><style>body{margin:0;background:#edf4f5}.ss-account{max-width:1320px;margin:12px auto;padding:8px 22px;display:flex;justify-content:space-between;align-items:center;gap:12px;font:14px "Segoe UI",Arial;color:#142a39}.ss-account button{background:white;border:1px solid #cbd9de;border-radius:8px;padding:8px 14px;cursor:pointer}</style><header class="ss-account"><div>Signed in as <strong>${safe(auth.email)}</strong></div><form method="post" action="/logout"><button>Sign out</button></form></header><div id="app"></div><script src="/vue.js"></script><script src="/ui.js"></script></html>`);
      if(req.method==='GET'&&p==='/api/subscription')return json(res,200,alerts.read(auth.email));
      if(req.method==='POST'&&p==='/api/subscription'){
        try{return json(res,200,alerts.save(auth.email,await body(req)));}
        catch{return json(res,400,{error:'Could not save preferences. Check your selected seat, zone and times.'});}
      }
      if(req.method==='POST'&&p==='/api/subscription/disable')return json(res,200,alerts.disable(auth.email));
      if (req.method === 'GET' && p === '/api/seats') {

          try {

              const payload = await studentSnapshot();

              return json(res, 200, payload);

          } catch {

              return json(res, 503, {
                  error: 'Seat data unavailable'
              });

          }

      }
      const assets={'/vue.js':[vuePath,'text/javascript; charset=utf-8'],'/ui.js':[uiPath,'text/javascript; charset=utf-8'],'/ui.css':[cssPath,'text/css; charset=utf-8']};
      if(req.method==='GET'&&Object.hasOwn(assets,p)){const [file,type]=assets[p];return reply(res,200,type,fs.readFileSync(file));}
      return json(res,404,{error:'Not found'});
    }catch{if(!res.headersSent)return json(res,400,{error:'Request could not be completed'});res.end();}
  });
  server.on('listening',()=>{alerts.start();incidents.start();});
  server.on('close',()=>{incidents.stop();alerts.stop();db.close();});
  return server;
}
module.exports={createPortal};
if(require.main===module){
  const runtime=path.join(os.homedir(),'.node-red-seatsense-main');
  const {createTransport}=require(path.join(runtime,'node_modules','nodemailer'));
  const user=process.env.SEATSENSE_SMTP_USER, pass=process.env.SEATSENSE_SMTP_PASS?.replace(/\s+/g,'');
  if(!user||!pass){console.error('Set SEATSENSE_SMTP_USER and SEATSENSE_SMTP_PASS first.');process.exit(1);}
  const transport=createTransport({host:'smtp.gmail.com',port:465,secure:true,auth:{user,pass},connectionTimeout:10000,greetingTimeout:10000,socketTimeout:20000});
const sendCode = async (email, code) => {
    return transport.sendMail({
        from: {
            name: 'SeatSense',
            address: user
        },
        to: email,
        ...verificationEmail(code)
    });
};


const sendAlert = async (email, groups) => {
    const result = await transport.sendMail({
        from: {
            name: 'SeatSense',
            address: user
        },
        to: email,
        ...availabilityEmail(groups)
    });

    if (!result.accepted?.length) {
        throw Error('Recipient not accepted');
    }
};


const ADMIN_EMAIL = (
    process.env.SEATSENSE_ADMIN_ALERT_EMAIL || user
).trim().toLowerCase();


const sendDeviceAlert = async (change) => {
    const result = await transport.sendMail({
        from: {
            name: 'SeatSense',
            address: user
        },
        to: ADMIN_EMAIL,
        ...deviceBatchEmail(
            Array.isArray(change)
                ? change
                : [change]
        )
    });

    if (!result.accepted?.some(
        address => String(address).toLowerCase() === ADMIN_EMAIL
    )) {
        throw Error('Admin recipient not accepted');
    }
};

  // Same configured admin recipient and SMTP transport; existing device alerts are unchanged.
  const sendIncidentAlert=async events=>{
    const result=await transport.sendMail({
      from:{name:'SeatSense',address:user},
      to:ADMIN_EMAIL,
      ...incidentEmail(events)
    });
    if(!result.accepted?.some(address=>String(address).toLowerCase()===ADMIN_EMAIL))
      throw Error('Admin recipient not accepted');
  };
  const snapshot=async()=>{const r=await fetch('http://127.0.0.1:1881/seatsense-internal/snapshot',{signal:AbortSignal.timeout(3000)});if(!r.ok)throw Error('No data');return r.json();};
  const server=createPortal({sendCode,sendAlert,sendDeviceAlert,sendIncidentAlert,snapshot,databasePath:path.resolve(__dirname,'../../data/seatsense.db'),vuePath:path.join(runtime,'node_modules','vue','dist','vue.global.prod.js'),uiPath:path.join(__dirname,'student-ui.js'),cssPath:path.join(__dirname,'student-ui.css')});
  server.listen(1882,'127.0.0.1',()=>console.log('SeatSense student login: http://localhost:1882'));
  transport.verify().then(()=>console.log('SMTP connection verified.')).catch(()=>console.error('SMTP verification failed. Check Gmail address and App Password.'));
}
