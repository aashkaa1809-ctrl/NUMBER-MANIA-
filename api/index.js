const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const DB_REDIS_KEY = 'numbermania:db';
const LOCAL_DB_PATH = path.join(process.cwd(), 'data', 'db.json');
const TMP_DB_PATH = '/tmp/numbermania-db.json';

function extractDigits(input) {
  return String(input || '').replace(/\D+/g, '');
}

function formatVipNumber(rawDigits) {
  const digits = extractDigits(rawDigits);
  if (!digits) return '';
  if (digits.length <= 2) return digits;
  const parts = [];
  let i = 0;
  while (i < digits.length) {
    const rem = digits.length - i;
    if (rem === 3 && digits.length % 2 === 1) {
      parts.push(digits.slice(i, i + 3));
      break;
    }
    const take = Math.min(2, rem);
    parts.push(digits.slice(i, i + take));
    i += take;
  }
  return parts.join('-');
}

function slugify(text) {
  const s = String(text || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return s || 'series';
}

function generateSalt() {
  return crypto.randomBytes(16).toString('base64');
}

function generateToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('hex');
}

function hashPassword(password, saltBase64) {
  const salt = Buffer.from(saltBase64, 'base64');
  return crypto.pbkdf2Sync(String(password || ''), salt, 100000, 32, 'sha256').toString('base64');
}

function verifyPassword(password, saltBase64, expectedHashBase64) {
  if (!saltBase64 || !expectedHashBase64) return false;
  const actual = Buffer.from(hashPassword(password, saltBase64));
  const expected = Buffer.from(expectedHashBase64);
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

function defaultSettings() {
  return {
    businessName: 'NUMBER MANIA',
    tagline: 'Curated VIP & Signature Mobile Numbers',
    whatsappNumber: '919820000000',
    phoneNumber: '+91 98200 00000',
    email: 'concierge@numbermania.in',
    address: 'Suite 402, Prestige Crown Tower, Mumbai, India',
    currencySymbol: '₹',
    supportHours: 'Mon – Sat, 10:00 AM – 8:00 PM IST'
  };
}

function createSeedState() {
  const now = new Date().toISOString();
  const salt = generateSalt();
  const hash = hashPassword('NumberMania@2026', salt);

  return {
    nextNumberSeq: 1001,
    nextCategorySeq: 8,
    nextEnquirySeq: 101,
    nextOrderSeq: 5001,
    nextCustomerSeq: 201,
    totalVisitors: 0,
    visitorSessions: [],
    sessionSecret: generateToken(32),
    settings: defaultSettings(),
    admins: [
      {
        id: 'ADM-1',
        username: 'admin',
        displayName: 'Owner & Vault Administrator',
        passwordSalt: salt,
        passwordHash: hash,
        role: 'Owner'
      }
    ],
    categories: [
      { id: 'CAT-001', name: '0000 Series', slug: '0000-series', description: 'Prestigious quadruple-zero endings and commanding 0000 sequences.', sortOrder: 1, isActive: true, isSystemAll: false, createdAt: now },
      { id: 'CAT-002', name: '55 Series', slug: '55-series', description: 'Balanced double-55 signatures prized for business recall and symmetry.', sortOrder: 2, isActive: true, isSystemAll: false, createdAt: now },
      { id: 'CAT-003', name: 'Penta Numbers', slug: 'penta-numbers', description: 'Rare five-identical-digit sequences for unmistakable distinction.', sortOrder: 3, isActive: true, isSystemAll: false, createdAt: now },
      { id: 'CAT-004', name: 'Repeating Numbers', slug: 'repeating-numbers', description: 'Rhythmic repeating pairs and twin-pattern numbers built for instant memory.', sortOrder: 4, isActive: true, isSystemAll: false, createdAt: now },
      { id: 'CAT-005', name: 'VIP Numbers', slug: 'vip-numbers', description: 'Executive flagship mobile numbers reserved for leaders and collectors.', sortOrder: 5, isActive: true, isSystemAll: false, createdAt: now },
      { id: 'CAT-006', name: 'Fancy Numbers', slug: 'fancy-numbers', description: 'Mirror patterns, ascending runs, and distinctive boutique combinations.', sortOrder: 6, isActive: true, isSystemAll: false, createdAt: now },
      { id: 'CAT-007', name: 'All Numbers', slug: 'all-numbers', description: 'Complete live vault across every Number Mania series.', sortOrder: 7, isActive: true, isSystemAll: true, createdAt: now }
    ],
    numbers: [],
    enquiries: [],
    orders: [],
    customers: [],
    activities: [
      {
        id: 'ACT-' + generateToken(4).toUpperCase(),
        type: 'system',
        title: 'Vault Initialized',
        detail: 'NUMBER MANIA initialized with 7 series and empty inventory ready for owner listings.',
        actor: 'System',
        timestamp: now
      }
    ]
  };
}

function getRedisConfig() {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  return url && token ? { url: url.replace(/\/+$/, ''), token } : null;
}

async function loadState() {
  const redis = getRedisConfig();
  if (redis) {
    const res = await fetch(`${redis.url}/get/${encodeURIComponent(DB_REDIS_KEY)}`, {
      headers: { Authorization: `Bearer ${redis.token}` }
    });
    if (res.ok) {
      const json = await res.json();
      if (json && json.result) {
        const parsed = typeof json.result === 'string' ? JSON.parse(json.result) : json.result;
        return ensureStateShape(parsed);
      }
    }
    const seed = fs.existsSync(LOCAL_DB_PATH)
      ? ensureStateShape(JSON.parse(fs.readFileSync(LOCAL_DB_PATH, 'utf8')))
      : createSeedState();
    await saveState(seed);
    return seed;
  }

  // Local / tmp fallback
  for (const p of [LOCAL_DB_PATH, TMP_DB_PATH]) {
    if (fs.existsSync(p)) {
      try {
        return ensureStateShape(JSON.parse(fs.readFileSync(p, 'utf8')));
      } catch (_) {}
    }
  }
  const seed = createSeedState();
  await saveState(seed);
  return seed;
}

function ensureStateShape(state) {
  if (!state || typeof state !== 'object') return createSeedState();
  state.visitorSessions = state.visitorSessions || [];
  state.admins = state.admins || [];
  state.categories = state.categories || [];
  state.numbers = state.numbers || [];
  state.enquiries = state.enquiries || [];
  state.orders = state.orders || [];
  state.customers = state.customers || [];
  state.activities = state.activities || [];
  state.settings = state.settings || defaultSettings();
  if (!state.sessionSecret) state.sessionSecret = generateToken(32);
  return state;
}

async function saveState(state) {
  const raw = JSON.stringify(state);
  const redis = getRedisConfig();
  if (redis) {
    await fetch(`${redis.url}/set/${encodeURIComponent(DB_REDIS_KEY)}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${redis.token}`,
        'Content-Type': 'text/plain'
      },
      body: raw
    });
    return;
  }
  try {
    fs.mkdirSync(path.dirname(LOCAL_DB_PATH), { recursive: true });
    fs.writeFileSync(LOCAL_DB_PATH, raw, 'utf8');
  } catch (_) {
    fs.writeFileSync(TMP_DB_PATH, raw, 'utf8');
  }
}

function logActivity(state, type, title, detail, actor) {
  state.activities.unshift({
    id: 'ACT-' + generateToken(4).toUpperCase(),
    type,
    title,
    detail,
    actor: actor || 'Admin',
    timestamp: new Date().toISOString()
  });
  if (state.activities.length > 100) state.activities.length = 100;
}

function signSessionToken(payloadObj, secret) {
  const payload = Buffer.from(JSON.stringify(payloadObj)).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifySessionToken(token, state) {
  if (!token || !token.includes('.')) return null;
  const secret = process.env.SESSION_SECRET || state.sessionSecret;
  const [payload, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!data || data.exp < Date.now()) return null;
    return data;
  } catch (_) {
    return null;
  }
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const out = {};
  header.split(';').forEach(part => {
    const idx = part.indexOf('=');
    if (idx > 0) {
      out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
    }
  });
  return out;
}

function projectNumber(n, catById) {
  const cat = catById.get(n.categoryId || '');
  return {
    id: n.id,
    rawNumber: n.rawNumber,
    formattedNumber: n.formattedNumber,
    categoryId: n.categoryId,
    categoryName: cat ? cat.name : 'Uncategorized',
    categorySlug: cat ? cat.slug : 'all-numbers',
    price: n.price,
    description: n.description,
    status: n.status,
    operatorName: n.operatorName,
    dateAdded: n.dateAdded,
    isFeatured: !!n.isFeatured,
    collectionTag: n.collectionTag || '',
    isDeleted: !!n.isDeleted,
    soldAt: n.soldAt || null,
    updatedAt: n.updatedAt || n.dateAdded
  };
}

function getPublicCategories(state) {
  const activeCats = state.categories.filter(c => c.isActive).sort((a, b) => a.sortOrder - b.sortOrder);
  const publicNums = state.numbers.filter(n => !n.isDeleted);
  return activeCats.map(c => {
    const scoped = c.isSystemAll ? publicNums : publicNums.filter(n => n.categoryId === c.id);
    return {
      ...c,
      availableCount: scoped.filter(n => n.status === 'Available').length,
      totalCount: scoped.length
    };
  });
}

function getSpecialCollections(state) {
  const catById = new Map(state.categories.map(c => [c.id, c]));
  const available = state.numbers.filter(n => !n.isDeleted && n.status === 'Available' && n.collectionTag && n.collectionTag.trim());
  const groups = new Map();
  for (const n of available) {
    if (!groups.has(n.collectionTag)) groups.set(n.collectionTag, []);
    groups.get(n.collectionTag).push(n);
  }
  return Array.from(groups.entries())
    .map(([name, list]) => ({
      name,
      slug: slugify(name),
      count: list.length,
      minPrice: Math.min(...list.map(x => Number(x.price || 0))),
      previewNumbers: list
        .slice()
        .sort((a, b) => (b.isFeatured ? 1 : 0) - (a.isFeatured ? 1 : 0))
        .slice(0, 3)
        .map(x => projectNumber(x, catById))
    }))
    .sort((a, b) => b.count - a.count);
}

function normalizeStatus(status) {
  switch (String(status || '').trim().toLowerCase()) {
    case 'available': return 'Available';
    case 'reserved': return 'Reserved';
    case 'sold': return 'Sold';
    case 'unavailable': return 'Unavailable';
    default: return null;
  }
}

function upsertCustomer(state, { name, phone, email, city, isOrder, isEnquiry, orderAmount, now }) {
  const cleanPhone = extractDigits(phone);
  let existing = state.customers.find(c =>
    (cleanPhone && extractDigits(c.phone) === cleanPhone) ||
    (email && c.email && c.email.toLowerCase() === email.toLowerCase())
  );
  if (!existing) {
    existing = {
      id: 'CUST-' + (state.nextCustomerSeq++),
      name,
      phone,
      email,
      city,
      notes: '',
      enquiryCount: isEnquiry ? 1 : 0,
      orderCount: isOrder ? 1 : 0,
      totalSpend: isOrder ? orderAmount : 0,
      createdAt: now,
      lastActivityAt: now
    };
    state.customers.unshift(existing);
  } else {
    if (name) existing.name = name;
    if (email) existing.email = email;
    if (city) existing.city = city;
    if (isEnquiry) existing.enquiryCount++;
    if (isOrder) {
      existing.orderCount++;
      existing.totalSpend += orderAmount;
    }
    existing.lastActivityAt = now;
  }
  return existing;
}

// --- CSV & XLSX PARSING ---
function parseCsv(content) {
  if (!content) return [];
  if (content.charCodeAt(0) === 0xfeff) content = content.slice(1);
  const rows = [];
  let currentRow = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < content.length; i++) {
    const c = content[i];
    if (inQuotes) {
      if (c === '"') {
        if (i + 1 < content.length && content[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += c;
      }
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === ',') {
      currentRow.push(field.trim());
      field = '';
    } else if (c === '\r' || c === '\n') {
      if (c === '\r' && i + 1 < content.length && content[i + 1] === '\n') i++;
      currentRow.push(field.trim());
      field = '';
      if (currentRow.some(x => x !== '')) rows.push(currentRow);
      currentRow = [];
    } else {
      field += c;
    }
  }
  if (field.length > 0 || currentRow.length > 0) {
    currentRow.push(field.trim());
    if (currentRow.some(x => x !== '')) rows.push(currentRow);
  }
  return rows;
}

function readZipEntries(buf) {
  const entries = new Map();
  let offset = 0;
  while (offset + 30 <= buf.length) {
    if (buf.readUInt32LE(offset) !== 0x04034b50) break;
    const compression = buf.readUInt16LE(offset + 8);
    const flags = buf.readUInt16LE(offset + 6);
    let compSize = buf.readUInt32LE(offset + 18);
    const nameLen = buf.readUInt16LE(offset + 26);
    const extraLen = buf.readUInt16LE(offset + 28);
    const name = buf.slice(offset + 30, offset + 30 + nameLen).toString('utf8');
    const dataStart = offset + 30 + nameLen + extraLen;
    if ((flags & 0x08) && compSize === 0) {
      // Find next local header or central directory
      let end = dataStart;
      while (end + 4 <= buf.length) {
        const sig = buf.readUInt32LE(end);
        if (sig === 0x08074b50 || sig === 0x04034b50 || sig === 0x02014b50) break;
        end++;
      }
      compSize = end - dataStart;
    }
    const rawData = buf.slice(dataStart, dataStart + compSize);
    let content = rawData;
    if (compression === 8) content = zlib.inflateRawSync(rawData);
    entries.set(name, content.toString('utf8'));
    offset = dataStart + compSize;
    if (offset + 16 <= buf.length && buf.readUInt32LE(offset) === 0x08074b50) offset += 16;
  }
  return entries;
}

function decodeXmlEntities(s) {
  return String(s || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function parseColIdx(ref) {
  const m = /^[A-Za-z]+/.exec(ref || '');
  if (!m) return -1;
  let col = 0;
  for (const ch of m[0].toUpperCase()) col = col * 26 + (ch.charCodeAt(0) - 64);
  return col - 1;
}

function parseXlsx(buf) {
  const entries = readZipEntries(buf);
  const sstXml = entries.get('xl/sharedStrings.xml') || '';
  const sharedStrings = [];
  const siMatches = sstXml.match(/<si[\s\S]*?<\/si>/g) || [];
  for (const si of siMatches) {
    const tMatches = si.match(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g) || [];
    const txt = tMatches.map(t => decodeXmlEntities(t.replace(/<\/?t(?:\s[^>]*)?>/g, ''))).join('');
    sharedStrings.push(txt);
  }
  let sheetXml = entries.get('xl/worksheets/sheet1.xml');
  if (!sheetXml) {
    for (const [k, v] of entries.entries()) {
      if (/^xl\/worksheets\/sheet.*\.xml$/i.test(k)) { sheetXml = v; break; }
    }
  }
  if (!sheetXml) throw new Error('No worksheet found inside XLSX workbook.');

  const rows = [];
  const rowMatches = sheetXml.match(/<row\b[^>]*>[\s\S]*?<\/row>/g) || [];
  for (const rXml of rowMatches) {
    const cells = {};
    let maxCol = -1;
    const cellMatches = rXml.match(/<c\b[^>]*>[\s\S]*?<\/c>/g) || [];
    for (const cXml of cellMatches) {
      const rAttr = /\br="([^"]+)"/.exec(cXml);
      const tAttr = /\bt="([^"]+)"/.exec(cXml);
      let colIdx = rAttr ? parseColIdx(rAttr[1]) : maxCol + 1;
      if (colIdx < 0) colIdx = maxCol + 1;
      if (colIdx > maxCol) maxCol = colIdx;
      const cType = tAttr ? tAttr[1] : '';
      const vMatch = /<v>([\s\S]*?)<\/v>/.exec(cXml);
      const isMatch = /<is>[\s\S]*?<t(?:\s[^>]*)?>([\s\S]*?)<\/t>[\s\S]*?<\/is>/.exec(cXml);
      let val = vMatch ? decodeXmlEntities(vMatch[1]) : (isMatch ? decodeXmlEntities(isMatch[1]) : '');
      if (cType === 's') {
        const idx = parseInt(val, 10);
        if (!isNaN(idx) && idx >= 0 && idx < sharedStrings.length) val = sharedStrings[idx];
      }
      cells[colIdx] = String(val || '').trim();
    }
    if (maxCol >= 0) {
      const row = [];
      for (let i = 0; i <= maxCol; i++) row.push(cells[i] || '');
      if (row.some(x => x !== '')) rows.push(row);
    }
  }
  return rows;
}

function csvEscape(v) {
  const s = v === null || v === undefined ? '' : String(v);
  return /[,"\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

function buildCsvExport(numbers, catById) {
  const lines = ['\uFEFFID,Mobile Number,Formatted Number,Category,Price,Status,Operator,Featured,Collection,Description,Date Added'];
  for (const n of numbers) {
    const cat = catById.get(n.categoryId || '');
    lines.push([
      csvEscape(n.id),
      csvEscape(n.rawNumber),
      csvEscape(n.formattedNumber),
      csvEscape(cat ? cat.name : 'Uncategorized'),
      n.price,
      csvEscape(n.status),
      csvEscape(n.operatorName || ''),
      n.isFeatured ? 'Yes' : 'No',
      csvEscape(n.collectionTag || ''),
      csvEscape(n.description || ''),
      csvEscape(n.dateAdded || '')
    ].join(','));
  }
  return lines.join('\r\n') + '\r\n';
}

async function readJsonBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  return await new Promise((resolve) => {
    let data = '';
    req.on('data', chunk => { data += chunk; });
    req.on('end', () => {
      try { resolve(data ? JSON.parse(data) : {}); } catch (_) { resolve({}); }
    });
  });
}

function sendJson(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(data));
}

module.exports = async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = urlObj.pathname.replace(/\/+$/, '') || '/';
  const method = (req.method || 'GET').toUpperCase();
  const q = Object.fromEntries(urlObj.searchParams.entries());

  try {
    const state = await loadState();
    const catById = new Map(state.categories.map(c => [c.id, c]));

    // --- PUBLIC ENDPOINTS ---
    if (pathname === '/api/bootstrap' && method === 'GET') {
      return sendJson(res, 200, {
        settings: state.settings,
        categories: getPublicCategories(state),
        collections: getSpecialCollections(state)
      });
    }

    if (pathname === '/api/track-visit' && method === 'POST') {
      const cookies = parseCookies(req);
      let vid = cookies.nm_vid;
      if (!vid) {
        vid = generateToken(16);
        res.setHeader('Set-Cookie', `nm_vid=${vid}; Path=/; Max-Age=2592000; SameSite=Lax`);
      }
      if (!state.visitorSessions.includes(vid)) {
        state.visitorSessions.push(vid);
        if (state.visitorSessions.length > 5000) state.visitorSessions.shift();
        state.totalVisitors = (state.totalVisitors || 0) + 1;
        await saveState(state);
      }
      return sendJson(res, 200, { tracked: true, totalVisitors: state.totalVisitors });
    }

    if (pathname === '/api/categories' && method === 'GET') {
      return sendJson(res, 200, { categories: getPublicCategories(state) });
    }

    if (pathname === '/api/collections' && method === 'GET') {
      return sendJson(res, 200, { collections: getSpecialCollections(state) });
    }

    if (pathname === '/api/numbers' && method === 'GET') {
      if (q.ids) {
        const idSet = new Set(q.ids.split(',').map(s => s.trim().toLowerCase()).filter(Boolean));
        const list = state.numbers
          .filter(n => !n.isDeleted && idSet.has(n.id.toLowerCase()))
          .map(n => projectNumber(n, catById));
        return sendJson(res, 200, { numbers: list });
      }

      let selectedCat = null;
      if (q.category) {
        selectedCat = state.categories.find(c => c.isActive && c.slug.toLowerCase() === q.category.toLowerCase());
        if (!selectedCat) return sendJson(res, 200, { numbers: [] });
      }

      let list = state.numbers.filter(n => !n.isDeleted && catById.get(n.categoryId || '')?.isActive);
      if (selectedCat && !selectedCat.isSystemAll) {
        list = list.filter(n => n.categoryId === selectedCat.id);
      }
      if (q.status) {
        list = list.filter(n => n.status.toLowerCase() === q.status.toLowerCase());
      } else if (q.includeSold !== 'true') {
        list = list.filter(n => n.status === 'Available');
      }
      if (q.featured === 'true') list = list.filter(n => n.isFeatured);
      if (q.collection) list = list.filter(n => (n.collectionTag || '').toLowerCase() === q.collection.toLowerCase());
      if (q.operator) list = list.filter(n => (n.operatorName || '').toLowerCase() === q.operator.toLowerCase());
      if (q.minPrice !== undefined && q.minPrice !== '') list = list.filter(n => Number(n.price) >= Number(q.minPrice));
      if (q.maxPrice !== undefined && q.maxPrice !== '') list = list.filter(n => Number(n.price) <= Number(q.maxPrice));

      if (q.search) {
        const term = q.search.trim().toLowerCase();
        const digitsOnly = extractDigits(term);
        list = list.filter(n => {
          const catName = catById.get(n.categoryId || '')?.name || '';
          const matchText =
            (n.formattedNumber || '').toLowerCase().includes(term) ||
            (n.rawNumber || '').toLowerCase().includes(term) ||
            (n.description || '').toLowerCase().includes(term) ||
            (n.operatorName || '').toLowerCase().includes(term) ||
            (n.collectionTag || '').toLowerCase().includes(term) ||
            catName.toLowerCase().includes(term) ||
            (n.id || '').toLowerCase().includes(term);
          const matchDigits = digitsOnly && (n.rawNumber || '').includes(digitsOnly);
          return matchText || matchDigits;
        });
      }

      const sort = (q.sort || '').toLowerCase();
      if (sort === 'price_asc') list.sort((a, b) => a.price - b.price || b.dateAdded.localeCompare(a.dateAdded));
      else if (sort === 'price_desc') list.sort((a, b) => b.price - a.price || b.dateAdded.localeCompare(a.dateAdded));
      else if (sort === 'recent') list.sort((a, b) => b.dateAdded.localeCompare(a.dateAdded));
      else if (sort === 'number_asc') list.sort((a, b) => a.rawNumber.localeCompare(b.rawNumber));
      else list.sort((a, b) => (b.isFeatured ? 1 : 0) - (a.isFeatured ? 1 : 0) || b.dateAdded.localeCompare(a.dateAdded));

      return sendJson(res, 200, { numbers: list.map(n => projectNumber(n, catById)) });
    }

    if (pathname.startsWith('/api/numbers/') && method === 'GET') {
      const id = decodeURIComponent(pathname.slice('/api/numbers/'.length));
      const num = state.numbers.find(n => !n.isDeleted && (n.id.toLowerCase() === id.toLowerCase() || n.rawNumber === id));
      if (!num) return sendJson(res, 404, { error: 'VIP number not found.' });
      return sendJson(res, 200, { number: projectNumber(num, catById) });
    }

    if (pathname === '/api/enquiries' && method === 'POST') {
      const body = await readJsonBody(req);
      const name = String(body.name || '').trim();
      const phone = String(body.phone || '').trim();
      if (!name || !phone) return sendJson(res, 400, { error: 'Please provide your name and contact phone number.' });

      let num = null;
      if (body.numberId) {
        num = state.numbers.find(n => !n.isDeleted && n.id.toLowerCase() === String(body.numberId).toLowerCase());
        if (!num) return sendJson(res, 404, { error: 'Selected VIP number was not found.' });
        if (num.status === 'Sold' || num.status === 'Unavailable') {
          return sendJson(res, 400, { error: `Purchase enquiries are disabled because this number is ${num.status.toUpperCase()}.` });
        }
      }

      const now = new Date().toISOString();
      const email = String(body.email || '').trim();
      const customer = upsertCustomer(state, { name, phone, email, city: '', isOrder: false, isEnquiry: true, orderAmount: 0, now });
      const enquiry = {
        id: 'ENQ-' + (state.nextEnquirySeq++),
        customerId: customer.id,
        customerName: name,
        phone,
        email,
        numberId: num ? num.id : null,
        rawNumber: num ? num.rawNumber : null,
        formattedNumber: num ? num.formattedNumber : null,
        source: String(body.source || 'Website').trim(),
        message: String(body.message || '').trim(),
        status: 'New',
        adminNotes: '',
        createdAt: now,
        updatedAt: now
      };
      state.enquiries.unshift(enquiry);
      logActivity(state, 'enquiry', 'New Enquiry ' + enquiry.id, (num ? num.formattedNumber + ' — ' : 'General enquiry — ') + name, name);
      await saveState(state);
      return sendJson(res, 201, { enquiry });
    }

    if (pathname === '/api/orders' && method === 'POST') {
      const body = await readJsonBody(req);
      const name = String(body.name || '').trim();
      const phone = String(body.phone || '').trim();
      const numberIds = Array.isArray(body.numberIds) ? body.numberIds : [];
      if (!name || !phone) return sendJson(res, 400, { error: 'Customer name and phone number are required to place an order.' });
      if (numberIds.length === 0) return sendJson(res, 400, { error: 'Your cart is empty.' });

      const uniqueIds = Array.from(new Set(numberIds.map(String)));
      const selected = [];
      for (const id of uniqueIds) {
        const n = state.numbers.find(x => !x.isDeleted && x.id.toLowerCase() === id.toLowerCase());
        if (!n) return sendJson(res, 400, { error: 'One or more selected numbers are no longer in the catalog.' });
        if (n.status !== 'Available') return sendJson(res, 400, { error: `Number ${n.formattedNumber} is currently ${n.status} and cannot be ordered.` });
        selected.push(n);
      }

      const now = new Date().toISOString();
      const total = selected.reduce((s, x) => s + Number(x.price || 0), 0);
      const email = String(body.email || '').trim();
      const city = String(body.city || '').trim();
      const customer = upsertCustomer(state, { name, phone, email, city, isOrder: true, isEnquiry: false, orderAmount: total, now });

      const items = selected.map(n => ({
        numberId: n.id,
        rawNumber: n.rawNumber,
        formattedNumber: n.formattedNumber,
        categoryName: catById.get(n.categoryId || '')?.name || 'VIP Numbers',
        price: n.price
      }));

      const order = {
        id: 'ORD-' + (state.nextOrderSeq++),
        customerId: customer.id,
        customerName: name,
        phone,
        email,
        city,
        notes: String(body.notes || '').trim(),
        items,
        totalAmount: total,
        status: 'Pending',
        createdAt: now,
        updatedAt: now
      };

      for (const n of selected) {
        n.status = 'Reserved';
        n.updatedAt = now;
      }
      state.orders.unshift(order);
      logActivity(state, 'order', 'New Order ' + order.id, `${items.length} number(s) reserved by ${name} (${state.settings.currencySymbol}${total.toLocaleString('en-IN')})`, name);
      await saveState(state);
      return sendJson(res, 201, { order });
    }

    // --- AUTH ---
    if (pathname === '/api/auth/login' && method === 'POST') {
      const body = await readJsonBody(req);
      const username = String(body.username || '').trim();
      const password = String(body.password || '');
      const admin = state.admins.find(a => a.username.toLowerCase() === username.toLowerCase());
      if (!admin || !verifyPassword(password, admin.passwordSalt, admin.passwordHash)) {
        return sendJson(res, 401, { error: 'Invalid username or password.' });
      }
      const secret = process.env.SESSION_SECRET || state.sessionSecret;
      const token = signSessionToken({
        username: admin.username,
        displayName: admin.displayName,
        role: admin.role,
        exp: Date.now() + 12 * 3600 * 1000
      }, secret);
      logActivity(state, 'auth', 'Admin Sign-In', 'Authenticated session started for ' + admin.username, admin.username);
      await saveState(state);
      res.setHeader('Set-Cookie', `nm_session=${encodeURIComponent(token)}; Path=/; HttpOnly; Max-Age=43200; SameSite=Lax`);
      return sendJson(res, 200, {
        authenticated: true,
        admin: { username: admin.username, displayName: admin.displayName, role: admin.role }
      });
    }

    if (pathname === '/api/auth/logout' && method === 'POST') {
      res.setHeader('Set-Cookie', 'nm_session=; Path=/; HttpOnly; Max-Age=0; SameSite=Lax');
      return sendJson(res, 200, { authenticated: false });
    }

    if (pathname === '/api/auth/me' && method === 'GET') {
      const session = verifySessionToken(parseCookies(req).nm_session, state);
      if (!session) return sendJson(res, 401, { authenticated: false, error: 'Unauthorized' });
      return sendJson(res, 200, {
        authenticated: true,
        admin: { username: session.username, displayName: session.displayName, role: session.role }
      });
    }

    // --- PROTECTED ADMIN ENDPOINTS ---
    if (pathname.startsWith('/api/admin/')) {
      const session = verifySessionToken(parseCookies(req).nm_session, state);
      if (!session) return sendJson(res, 401, { error: 'Admin authentication required.' });
      const actor = session.username;

      if (pathname === '/api/admin/overview' && method === 'GET') {
        const active = state.numbers.filter(n => !n.isDeleted);
        return sendJson(res, 200, {
          overview: {
            totalNumbers: active.length,
            availableNumbers: active.filter(n => n.status === 'Available').length,
            soldNumbers: active.filter(n => n.status === 'Sold').length,
            reservedNumbers: active.filter(n => n.status === 'Reserved').length,
            unavailableNumbers: active.filter(n => n.status === 'Unavailable').length,
            archivedNumbers: state.numbers.filter(n => n.isDeleted).length,
            totalCategories: state.categories.filter(c => !c.isSystemAll).length,
            activeCategories: state.categories.filter(c => c.isActive && !c.isSystemAll).length,
            totalEnquiries: state.enquiries.length,
            newEnquiries: state.enquiries.filter(e => e.status === 'New').length,
            totalOrders: state.orders.length,
            pendingOrders: state.orders.filter(o => o.status === 'Pending').length,
            totalCustomers: state.customers.length,
            totalVisitors: state.totalVisitors || 0,
            totalLeads: state.enquiries.length + state.orders.length,
            inventoryValue: active.filter(n => n.status === 'Available').reduce((s, n) => s + Number(n.price || 0), 0),
            soldRevenue: active.filter(n => n.status === 'Sold').reduce((s, n) => s + Number(n.price || 0), 0),
            recentActivities: state.activities.slice(0, 20)
          }
        });
      }

      if (pathname === '/api/admin/numbers' && method === 'GET') {
        const list = state.numbers
          .slice()
          .sort((a, b) => (a.isDeleted ? 1 : 0) - (b.isDeleted ? 1 : 0) || b.dateAdded.localeCompare(a.dateAdded))
          .map(n => projectNumber(n, catById));
        return sendJson(res, 200, { numbers: list });
      }

      if (pathname === '/api/admin/numbers' && method === 'POST') {
        const body = await readJsonBody(req);
        const digits = extractDigits(body.mobileNumber);
        if (digits.length < 6 || digits.length > 15) return sendJson(res, 400, { error: 'Mobile number must contain between 6 and 15 digits.' });
        const price = Number(body.price);
        if (isNaN(price) || price < 0) return sendJson(res, 400, { error: 'Price cannot be negative.' });
        const status = normalizeStatus(body.status || 'Available');
        if (!status) return sendJson(res, 400, { error: 'Invalid status. Allowed: Available, Reserved, Sold, Unavailable.' });

        const dup = state.numbers.find(n => !n.isDeleted && n.rawNumber === digits);
        if (dup) return sendJson(res, 400, { error: `Duplicate number: ${dup.formattedNumber} already exists (${dup.id}).` });

        const cat = state.categories.find(c => c.id === body.categoryId || c.slug.toLowerCase() === String(body.categoryId || '').toLowerCase());
        if (!cat) return sendJson(res, 400, { error: 'Please select a valid category.' });

        const now = new Date().toISOString();
        const num = {
          id: 'NM-' + (state.nextNumberSeq++),
          rawNumber: digits,
          formattedNumber: formatVipNumber(digits),
          categoryId: cat.id,
          price,
          description: String(body.description || '').trim(),
          status,
          operatorName: String(body.operatorName || '').trim(),
          dateAdded: now,
          isFeatured: !!body.isFeatured,
          collectionTag: String(body.collectionTag || '').trim(),
          isDeleted: false,
          soldAt: status === 'Sold' ? now : null,
          updatedAt: now
        };
        state.numbers.unshift(num);
        logActivity(state, 'number_add', 'Added ' + num.formattedNumber, `Category: ${cat.name} · Status: ${num.status}`, actor);
        await saveState(state);
        return sendJson(res, 201, { number: num });
      }

      if (pathname.startsWith('/api/admin/numbers/')) {
        const rest = pathname.slice('/api/admin/numbers/'.length);
        if (rest.endsWith('/restore') && method === 'POST') {
          const id = decodeURIComponent(rest.slice(0, -'/restore'.length));
          const num = state.numbers.find(n => n.id.toLowerCase() === id.toLowerCase());
          if (!num) return sendJson(res, 400, { error: 'Number record not found.' });
          const dup = state.numbers.find(n => !n.isDeleted && n.id !== num.id && n.rawNumber === num.rawNumber);
          if (dup) return sendJson(res, 400, { error: `Cannot restore because active record ${dup.id} already has ${dup.formattedNumber}.` });
          num.isDeleted = false;
          num.deletedAt = null;
          num.updatedAt = new Date().toISOString();
          logActivity(state, 'number_restore', 'Restored ' + num.formattedNumber, `Restored from archive (${num.id}).`, actor);
          await saveState(state);
          return sendJson(res, 200, { number: num });
        }

        const numId = decodeURIComponent(rest);
        const num = state.numbers.find(n => n.id.toLowerCase() === numId.toLowerCase());
        if (!num) return sendJson(res, 400, { error: 'Number record not found.' });

        if (method === 'PUT') {
          const body = await readJsonBody(req);
          if (body.mobileNumber !== undefined && String(body.mobileNumber).trim()) {
            const digits = extractDigits(body.mobileNumber);
            if (digits.length < 6 || digits.length > 15) return sendJson(res, 400, { error: 'Mobile number must contain between 6 and 15 digits.' });
            const dup = state.numbers.find(n => !n.isDeleted && n.id !== num.id && n.rawNumber === digits);
            if (dup) return sendJson(res, 400, { error: `Another active record already uses ${dup.formattedNumber} (${dup.id}).` });
            num.rawNumber = digits;
            num.formattedNumber = formatVipNumber(digits);
          }
          if (body.categoryId !== undefined && String(body.categoryId).trim()) {
            const cat = state.categories.find(c => c.id === body.categoryId || c.slug.toLowerCase() === String(body.categoryId).toLowerCase());
            if (!cat) return sendJson(res, 400, { error: 'Selected category does not exist.' });
            num.categoryId = cat.id;
          }
          if (body.price !== undefined) {
            const p = Number(body.price);
            if (isNaN(p) || p < 0) return sendJson(res, 400, { error: 'Price cannot be negative.' });
            num.price = p;
          }
          if (body.description !== undefined) num.description = String(body.description || '').trim();
          if (body.operatorName !== undefined) num.operatorName = String(body.operatorName || '').trim();
          if (body.collectionTag !== undefined) num.collectionTag = String(body.collectionTag || '').trim();
          if (body.isFeatured !== undefined) num.isFeatured = !!body.isFeatured;
          const oldStatus = num.status;
          if (body.status !== undefined && String(body.status).trim()) {
            const st = normalizeStatus(body.status);
            if (!st) return sendJson(res, 400, { error: 'Invalid status.' });
            num.status = st;
            if (st === 'Sold' && oldStatus !== 'Sold') num.soldAt = new Date().toISOString();
            else if (st !== 'Sold') num.soldAt = null;
          }
          num.updatedAt = new Date().toISOString();
          logActivity(state, 'number_edit',
            oldStatus !== num.status ? 'Status Changed: ' + num.formattedNumber : 'Updated ' + num.formattedNumber,
            oldStatus !== num.status ? `${oldStatus} → ${num.status}` : `Updated inventory details (${num.id})`,
            actor);
          await saveState(state);
          return sendJson(res, 200, { number: num });
        }

        if (method === 'DELETE') {
          const permanent = q.permanent === 'true';
          if (permanent) {
            state.numbers = state.numbers.filter(n => n.id !== num.id);
            logActivity(state, 'number_delete', 'Permanently Deleted ' + num.formattedNumber, `Record ${num.id} removed permanently.`, actor);
          } else {
            num.isDeleted = true;
            num.deletedAt = new Date().toISOString();
            num.updatedAt = num.deletedAt;
            logActivity(state, 'number_archive', 'Archived ' + num.formattedNumber, `Soft-deleted from public listings (${num.id}).`, actor);
          }
          await saveState(state);
          return sendJson(res, 200, { deleted: true, permanent });
        }
      }

      if (pathname === '/api/admin/categories' && method === 'GET') {
        const nums = state.numbers.filter(n => !n.isDeleted);
        const list = state.categories.slice().sort((a, b) => a.sortOrder - b.sortOrder).map(c => ({
          ...c,
          totalCount: c.isSystemAll ? nums.length : nums.filter(n => n.categoryId === c.id).length,
          availableCount: c.isSystemAll ? nums.filter(n => n.status === 'Available').length : nums.filter(n => n.categoryId === c.id && n.status === 'Available').length
        }));
        return sendJson(res, 200, { categories: list });
      }

      if (pathname === '/api/admin/categories' && method === 'POST') {
        const body = await readJsonBody(req);
        const name = String(body.name || '').trim();
        if (!name) return sendJson(res, 400, { error: 'Category name is required.' });
        if (state.categories.some(c => c.name.toLowerCase() === name.toLowerCase())) {
          return sendJson(res, 400, { error: 'A category with this name already exists.' });
        }
        const baseSlug = slugify(name);
        let slug = baseSlug;
        let suffix = 2;
        while (state.categories.some(c => c.slug.toLowerCase() === slug)) slug = `${baseSlug}-${suffix++}`;
        const maxOrder = state.categories.filter(c => !c.isSystemAll).reduce((m, c) => Math.max(m, c.sortOrder), 0);
        const cat = {
          id: 'CAT-' + String(state.nextCategorySeq++).padStart(3, '0'),
          name,
          slug,
          description: String(body.description || '').trim(),
          sortOrder: maxOrder + 1,
          isActive: true,
          isSystemAll: false,
          createdAt: new Date().toISOString()
        };
        const allCat = state.categories.find(c => c.isSystemAll);
        if (allCat && allCat.sortOrder <= cat.sortOrder) allCat.sortOrder = cat.sortOrder + 1;
        state.categories.push(cat);
        logActivity(state, 'category_add', 'Created Category: ' + cat.name, 'URL: /series/' + cat.slug, actor);
        await saveState(state);
        return sendJson(res, 201, { category: cat });
      }

      if (pathname === '/api/admin/categories/reorder' && method === 'POST') {
        const body = await readJsonBody(req);
        const orderedIds = Array.isArray(body.orderedIds) ? body.orderedIds : [];
        if (orderedIds.length === 0) return sendJson(res, 400, { error: 'Ordered category IDs are required.' });
        let order = 1;
        for (const cid of orderedIds) {
          const cat = state.categories.find(c => c.id.toLowerCase() === String(cid).toLowerCase());
          if (cat) cat.sortOrder = order++;
        }
        for (const cat of state.categories.filter(c => !orderedIds.includes(c.id)).sort((a, b) => a.sortOrder - b.sortOrder)) {
          cat.sortOrder = order++;
        }
        logActivity(state, 'category_reorder', 'Reordered Categories', `Updated storefront display order for ${state.categories.length} categories.`, actor);
        await saveState(state);
        return sendJson(res, 200, { categories: state.categories });
      }

      if (pathname.startsWith('/api/admin/categories/')) {
        const id = decodeURIComponent(pathname.slice('/api/admin/categories/'.length));
        const cat = state.categories.find(c => c.id.toLowerCase() === id.toLowerCase());
        if (!cat) return sendJson(res, 400, { error: 'Category not found.' });
        if (method === 'PUT') {
          const body = await readJsonBody(req);
          if (body.name !== undefined && String(body.name).trim()) {
            const trimmed = String(body.name).trim();
            if (state.categories.some(c => c.id !== cat.id && c.name.toLowerCase() === trimmed.toLowerCase())) {
              return sendJson(res, 400, { error: 'Another category already has this name.' });
            }
            cat.name = trimmed;
            if (!cat.isSystemAll) {
              const baseSlug = slugify(trimmed);
              let slug = baseSlug;
              let suffix = 2;
              while (state.categories.some(c => c.id !== cat.id && c.slug.toLowerCase() === slug)) slug = `${baseSlug}-${suffix++}`;
              cat.slug = slug;
            }
          }
          if (body.description !== undefined) cat.description = String(body.description || '').trim();
          if (body.isActive !== undefined && !cat.isSystemAll) cat.isActive = !!body.isActive;
          logActivity(state, 'category_edit', 'Updated Category: ' + cat.name, `${cat.isActive ? 'Active' : 'Inactive'} · /series/${cat.slug}`, actor);
          await saveState(state);
          return sendJson(res, 200, { category: cat });
        }
        if (method === 'DELETE') {
          if (cat.isSystemAll) return sendJson(res, 400, { error: "The system 'All Numbers' series cannot be deleted." });
          const count = state.numbers.filter(n => !n.isDeleted && n.categoryId === cat.id).length;
          if (count > 0) return sendJson(res, 400, { error: `Cannot delete category with ${count} active number(s). Reassign or remove those numbers first, or deactivate the category instead.` });
          state.categories = state.categories.filter(c => c.id !== cat.id);
          logActivity(state, 'category_delete', 'Removed Category: ' + cat.name, 'Deleted empty category ' + cat.id, actor);
          await saveState(state);
          return sendJson(res, 200, { deleted: true });
        }
      }

      if (pathname === '/api/admin/import' && method === 'POST') {
        const body = await readJsonBody(req);
        const fileName = String(body.fileName || 'import.csv').toLowerCase();
        let rows;
        try {
          if (body.contentBase64) {
            const buf = Buffer.from(body.contentBase64, 'base64');
            rows = fileName.endsWith('.xlsx') ? parseXlsx(buf) : parseCsv(buf.toString('utf8'));
          } else {
            rows = parseCsv(body.csvText || '');
          }
        } catch (err) {
          return sendJson(res, 400, { error: 'Failed to parse import file: ' + err.message });
        }

        const result = { totalRows: 0, importedCount: 0, skippedCount: 0, errorCount: 0, errors: [], importedIds: [] };
        if (!rows.length) {
          result.errorCount = 1;
          result.errors.push({ row: 1, number: '', message: 'The uploaded file contains no rows.' });
          return sendJson(res, 200, { result });
        }

        const header = rows[0].map(h => String(h || '').trim().toLowerCase().replace(/\s+/g, '_'));
        const hasHeader = header.some(h => h.includes('number') || h.includes('mobile') || h.includes('price') || h.includes('category'));
        const findCol = (cands, fb) => {
          const i = header.findIndex(h => cands.includes(h));
          return i >= 0 ? i : fb;
        };
        const idxNumber = findCol(['mobile_number', 'number', 'mobile', 'vip_number', 'raw_number'], 0);
        const idxCategory = findCol(['category', 'series', 'category_name', 'category_id'], 1);
        const idxPrice = findCol(['price', 'amount', 'cost'], 2);
        const idxStatus = findCol(['status', 'availability', 'availability_status'], 3);
        const idxOperator = findCol(['operator', 'carrier', 'network'], 4);
        const idxFeatured = findCol(['featured', 'is_featured'], 5);
        const idxCollection = findCol(['collection', 'collection_tag', 'tag'], 6);
        const idxDesc = findCol(['description', 'desc', 'notes'], 7);

        const startRow = hasHeader ? 1 : 0;
        result.totalRows = Math.max(0, rows.length - startRow);

        const existingDigits = new Set(state.numbers.filter(n => !n.isDeleted).map(n => n.rawNumber));
        const seenBatch = new Set();
        const now = new Date().toISOString();

        for (let r = startRow; r < rows.length; r++) {
          const displayRow = r + 1;
          const row = rows[r];
          const rawInput = (row[idxNumber] || '').trim();
          const digits = extractDigits(rawInput);

          if (!digits || digits.length < 6 || digits.length > 15) {
            result.errorCount++;
            result.errors.push({ row: displayRow, number: rawInput, message: 'Invalid mobile number (must be 6–15 digits).' });
            continue;
          }
          if (seenBatch.has(digits)) {
            result.skippedCount++;
            result.errorCount++;
            result.errors.push({ row: displayRow, number: rawInput, message: 'Duplicate number within import file.' });
            continue;
          }
          if (existingDigits.has(digits)) {
            result.skippedCount++;
            result.errorCount++;
            result.errors.push({ row: displayRow, number: rawInput, message: 'Duplicate number already exists in inventory.' });
            continue;
          }

          const catRaw = (row[idxCategory] || '').trim();
          let cat = null;
          if (catRaw) {
            cat = state.categories.find(c =>
              c.name.toLowerCase() === catRaw.toLowerCase() ||
              c.slug.toLowerCase() === catRaw.toLowerCase() ||
              c.id.toLowerCase() === catRaw.toLowerCase()
            );
            if (!cat) {
              result.errorCount++;
              result.errors.push({ row: displayRow, number: rawInput, message: `Unknown category '${catRaw}'.` });
              continue;
            }
          } else {
            cat = state.categories.find(c => c.slug === 'vip-numbers') || state.categories.find(c => !c.isSystemAll);
          }

          const priceRaw = String(row[idxPrice] || '').replace(/[,₹$]/g, '').trim();
          const price = Number(priceRaw);
          if (!priceRaw || isNaN(price) || price < 0) {
            result.errorCount++;
            result.errors.push({ row: displayRow, number: rawInput, message: `Invalid or missing price '${row[idxPrice] || ''}'.` });
            continue;
          }

          const statusRaw = (row[idxStatus] || '').trim();
          const normalizedStatus = statusRaw ? normalizeStatus(statusRaw) : 'Available';
          if (!normalizedStatus) {
            result.errorCount++;
            result.errors.push({ row: displayRow, number: rawInput, message: `Invalid status '${statusRaw}'.` });
            continue;
          }

          const featRaw = (row[idxFeatured] || '').trim().toLowerCase();
          const vip = {
            id: 'NM-' + (state.nextNumberSeq++),
            rawNumber: digits,
            formattedNumber: formatVipNumber(digits),
            categoryId: cat.id,
            price,
            description: (row[idxDesc] || '').trim(),
            status: normalizedStatus,
            operatorName: (row[idxOperator] || '').trim(),
            dateAdded: now,
            isFeatured: featRaw === 'yes' || featRaw === 'true' || featRaw === '1',
            collectionTag: (row[idxCollection] || '').trim(),
            isDeleted: false,
            soldAt: normalizedStatus === 'Sold' ? now : null,
            updatedAt: now
          };
          state.numbers.unshift(vip);
          existingDigits.add(digits);
          seenBatch.add(digits);
          result.importedCount++;
          result.importedIds.push(vip.id);
        }

        if (result.importedCount > 0) {
          logActivity(state, 'bulk_import', `Bulk Imported ${result.importedCount} Numbers`, `Imported: ${result.importedCount}, Errors/Duplicates: ${result.errorCount}`, actor);
          await saveState(state);
        }
        return sendJson(res, 200, { result });
      }

      if (pathname === '/api/admin/export' && method === 'GET') {
        const includeArchived = q.includeArchived === 'true';
        const list = (includeArchived ? state.numbers : state.numbers.filter(n => !n.isDeleted))
          .slice()
          .sort((a, b) => b.dateAdded.localeCompare(a.dateAdded));
        const csv = buildCsvExport(list, catById);
        res.statusCode = 200;
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', 'attachment; filename="number-mania-inventory.csv"');
        return res.end(csv);
      }

      if (pathname === '/api/admin/export-template' && method === 'GET') {
        const csv = '\uFEFFmobile_number,category,price,status,operator,featured,collection,description\r\n9876500001,0000 Series,45000,Available,Airtel,Yes,Royal 0000 Suite,Signature 0000 ending VIP mobile number\r\n9955551155,55 Series,28000,Available,Jio,No,,Balanced double-55 executive number\r\n';
        res.statusCode = 200;
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', 'attachment; filename="number-mania-import-template.csv"');
        return res.end(csv);
      }

      if (pathname === '/api/admin/enquiries' && method === 'GET') {
        return sendJson(res, 200, { enquiries: state.enquiries });
      }

      if (pathname.startsWith('/api/admin/enquiries/') && method === 'PUT') {
        const id = decodeURIComponent(pathname.slice('/api/admin/enquiries/'.length));
        const enq = state.enquiries.find(e => e.id.toLowerCase() === id.toLowerCase());
        if (!enq) return sendJson(res, 400, { error: 'Enquiry not found.' });
        const body = await readJsonBody(req);
        if (body.status) enq.status = String(body.status).trim();
        if (body.adminNotes !== undefined) enq.adminNotes = String(body.adminNotes || '').trim();
        enq.updatedAt = new Date().toISOString();
        logActivity(state, 'enquiry_update', 'Updated Enquiry ' + enq.id, 'Status: ' + enq.status, actor);
        await saveState(state);
        return sendJson(res, 200, { enquiry: enq });
      }

      if (pathname === '/api/admin/orders' && method === 'GET') {
        return sendJson(res, 200, { orders: state.orders });
      }

      if (pathname.startsWith('/api/admin/orders/') && method === 'PUT') {
        const id = decodeURIComponent(pathname.slice('/api/admin/orders/'.length));
        const ord = state.orders.find(o => o.id.toLowerCase() === id.toLowerCase());
        if (!ord) return sendJson(res, 400, { error: 'Order not found.' });
        const body = await readJsonBody(req);
        const prev = ord.status;
        if (body.status) {
          ord.status = String(body.status).trim();
          const now = new Date().toISOString();
          if (ord.status === 'Completed') {
            for (const item of ord.items) {
              const n = state.numbers.find(x => x.id === item.numberId);
              if (n) { n.status = 'Sold'; n.soldAt = now; n.updatedAt = now; }
            }
          } else if (ord.status === 'Cancelled' && prev !== 'Cancelled') {
            for (const item of ord.items) {
              const n = state.numbers.find(x => x.id === item.numberId);
              if (n && n.status === 'Reserved') { n.status = 'Available'; n.updatedAt = now; }
            }
          }
        }
        ord.updatedAt = new Date().toISOString();
        logActivity(state, 'order_update', `Order ${ord.id} → ${ord.status}`, 'Customer: ' + ord.customerName, actor);
        await saveState(state);
        return sendJson(res, 200, { order: ord });
      }

      if (pathname === '/api/admin/customers' && method === 'GET') {
        return sendJson(res, 200, { customers: state.customers });
      }

      if (pathname === '/api/admin/customers' && method === 'POST') {
        const body = await readJsonBody(req);
        const name = String(body.name || '').trim();
        const phone = String(body.phone || '').trim();
        if (!name || !phone) return sendJson(res, 400, { error: 'Customer name and phone are required.' });
        const now = new Date().toISOString();
        const cust = {
          id: 'CUST-' + (state.nextCustomerSeq++),
          name,
          phone,
          email: String(body.email || '').trim(),
          city: String(body.city || '').trim(),
          notes: String(body.notes || '').trim(),
          enquiryCount: 0,
          orderCount: 0,
          totalSpend: 0,
          createdAt: now,
          lastActivityAt: now
        };
        state.customers.unshift(cust);
        logActivity(state, 'customer_add', 'Added Customer ' + cust.id, cust.name, actor);
        await saveState(state);
        return sendJson(res, 201, { customer: cust });
      }

      if (pathname.startsWith('/api/admin/customers/') && method === 'PUT') {
        const id = decodeURIComponent(pathname.slice('/api/admin/customers/'.length));
        const cust = state.customers.find(c => c.id.toLowerCase() === id.toLowerCase());
        if (!cust) return sendJson(res, 400, { error: 'Customer not found.' });
        const body = await readJsonBody(req);
        const name = String(body.name || '').trim();
        const phone = String(body.phone || '').trim();
        if (!name || !phone) return sendJson(res, 400, { error: 'Customer name and phone are required.' });
        cust.name = name;
        cust.phone = phone;
        cust.email = String(body.email || '').trim();
        cust.city = String(body.city || '').trim();
        cust.notes = String(body.notes || '').trim();
        cust.lastActivityAt = new Date().toISOString();
        logActivity(state, 'customer_edit', 'Updated Customer ' + cust.id, cust.name, actor);
        await saveState(state);
        return sendJson(res, 200, { customer: cust });
      }

      if (pathname === '/api/admin/settings' && method === 'GET') {
        return sendJson(res, 200, { settings: state.settings });
      }

      if (pathname === '/api/admin/settings' && method === 'PUT') {
        const body = await readJsonBody(req);
        if (body.newPassword) {
          const admin = state.admins.find(a => a.username.toLowerCase() === actor.toLowerCase());
          if (!admin || !verifyPassword(body.currentPassword || '', admin.passwordSalt, admin.passwordHash)) {
            return sendJson(res, 400, { error: 'Current admin password is incorrect.' });
          }
          if (String(body.newPassword).length < 8) {
            return sendJson(res, 400, { error: 'New password must be at least 8 characters.' });
          }
          const newSalt = generateSalt();
          admin.passwordSalt = newSalt;
          admin.passwordHash = hashPassword(body.newPassword, newSalt);
          logActivity(state, 'security', 'Admin Password Updated', 'Password rotated for ' + admin.username, actor);
        }
        if (body.businessName) state.settings.businessName = String(body.businessName).trim();
        if (body.tagline !== undefined) state.settings.tagline = String(body.tagline).trim();
        if (body.whatsappNumber) state.settings.whatsappNumber = extractDigits(body.whatsappNumber);
        if (body.phoneNumber) state.settings.phoneNumber = String(body.phoneNumber).trim();
        if (body.email !== undefined) state.settings.email = String(body.email).trim();
        if (body.address !== undefined) state.settings.address = String(body.address).trim();
        if (body.currencySymbol) state.settings.currencySymbol = String(body.currencySymbol).trim();
        if (body.supportHours !== undefined) state.settings.supportHours = String(body.supportHours).trim();
        logActivity(state, 'settings', 'Store Settings Saved', 'Updated business contact & concierge details.', actor);
        await saveState(state);
        return sendJson(res, 200, { settings: state.settings });
      }

      return sendJson(res, 404, { error: 'Admin endpoint not found.' });
    }

    return sendJson(res, 404, { error: 'API endpoint not found.' });
  } catch (err) {
    return sendJson(res, 500, { error: 'Internal server error: ' + err.message });
  }
};
