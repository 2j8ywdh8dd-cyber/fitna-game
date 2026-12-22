const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const PASS = process.env.ADMIN_PASSWORD || '';
const DB = process.env.DATA_FILE || path.join(__dirname, 'data.json');

const MIN = 1, MAX = 6, ROUNDS = 10, MAX_BUNDLES = 7, MAX_USED = 2000;
const INFINITE_ROUNDS = false;
const T = { pick: 30, write: 60, vote: 30, reveal: 0 };
const CHARACTERS = ['🦅','🐺','🦁','🐎','🦊','🐼','🐯','🐸','🐉','🦉','🐻','🐬'];

const rooms = new Map();
const uid = () => crypto.randomUUID();
const clean = (s, n) => String(s ?? '').trim().slice(0, n);
const fail = (m, s = 400) => { throw Object.assign(new Error(m), { s }); };

const norm = s => String(s ?? '')
  .replace(/[\u064B-\u065F\u0640]/g, '')
  .replace(/[أإآ]/g, 'ا')
  .replace(/ة/g, 'ه')
  .replace(/ى/g, 'ي')
  .replace(/\s+/g, ' ')
  .trim()
  .toLowerCase();

const PRESETS = [
  ['إسلاميات', ['القرآن الكريم','السيرة النبوية','الأنبياء والرسل','الصحابة','العبادات','الفقه','الأحاديث','التاريخ الإسلامي','شخصيات إسلامية','معلومات دينية']],
  ['ألغاز ومضحكات', ['ألغاز سهلة','ألغاز صعبة','ذكاء وتركيز','خمن الشيء','أمثال شعبية','مواقف مضحكة','أسئلة خداعية','كلمات ومعاني','من أنا؟','تحديات سريعة']],
  ['رياضة', ['كرة القدم','كأس العالم','الدوريات','المنتخبات','لاعبون مشهورون','رياضات متنوعة','أولمبياد','قوانين الرياضة','أندية عربية','معلومات رياضية']],
  ['تاريخ', ['تاريخ الأردن','التاريخ العربي','الحضارات القديمة','التاريخ الإسلامي','الحروب والمعارك','شخصيات تاريخية','الدولة العثمانية','التاريخ الأوروبي','تاريخ العالم','اختراعات واكتشافات']],
  ['عربي', ['النحو','الصرف','البلاغة','الشعر','الأدب العربي','معاني الكلمات','الإملاء','الشعراء','الأمثال','اللغة العربية']],
  ['جغرافيا', ['دول وعواصم','أنهار وبحار','جبال وبراكين','قارات ومحيطات','أعلام الدول','مدن عربية','مناخ وطقس','حدود ومساحات','معالم عالمية','خرائط ومواقع']],
  ['علوم', ['جسم الإنسان','الفضاء والكواكب','الفيزياء','الكيمياء','الأحياء','الحيوانات','النباتات','الاختراعات','الطاقة','علوم عامة']]
];

const STARTER_BANK = {
  'القرآن الكريم': [
    { q: 'ما أطول سورة في القرآن الكريم؟', a: 'البقرة' },
    { q: 'ما السورة التي تُعرف بقلب القرآن؟', a: 'يس' },
    { q: 'كم عدد سور القرآن الكريم؟', a: '114' },
    { q: 'ما أقصر سورة في القرآن الكريم؟', a: 'الكوثر' }
  ],
  'السيرة النبوية': [
    { q: 'ما اسم ناقة النبي ﷺ يوم الهجرة؟', a: 'القصواء' },
    { q: 'في أي عام هجري وقعت غزوة بدر؟', a: '2' },
    { q: 'ما اسم غار ثور الذي اختبأ فيه النبي ﷺ؟', a: 'ثور' }
  ],
  'تاريخ الأردن': [
    { q: 'ما المدينة الأردنية الملقبة بالمدينة الوردية؟', a: 'البتراء' },
    { q: 'ما اسم قلعة عجلون التاريخية الأخرى؟', a: 'قلعة الربض' },
    { q: 'ما أقدم مدينة مأهولة في الأردن؟', a: 'عمان' }
  ],
  'دول وعواصم': [
    { q: 'ما عاصمة الأردن؟', a: 'عمان' },
    { q: 'ما عاصمة اليابان؟', a: 'طوكيو' },
    { q: 'ما عاصمة مصر؟', a: 'القاهرة' }
  ],
  'كرة القدم': [
    { q: 'كم عدد لاعبي فريق كرة القدم داخل الملعب؟', a: '11' },
    { q: 'أي منتخب فاز بكأس العالم 2022؟', a: 'الأرجنتين' },
    { q: 'كم مدة شوط المباراة الأصلي بالدقائق؟', a: '45' }
  ],
  'الفضاء والكواكب': [
    { q: 'ما أكبر كوكب في المجموعة الشمسية؟', a: 'المشتري' },
    { q: 'ما الكوكب المعروف بالكوكب الأحمر؟', a: 'المريخ' }
  ],
  'جسم الإنسان': [
    { q: 'ما أكبر عضو في جسم الإنسان؟', a: 'الجلد' },
    { q: 'كم عدد العظام التقريبي في جسم الإنسان البالغ؟', a: '206' }
  ]
};

const RIDDLES = [
  ['شيء يكتب ولا يقرأ، ما هو؟', 'القلم'],
  ['ما الشيء الذي كلما زاد نقص؟', 'العمر'],
  ['ما الشيء الذي له أسنان ولا يعض؟', 'المشط'],
  ['ما الشيء الذي يمشي بلا رجلين ويدخل الأذنين؟', 'الصوت'],
  ['ما الشيء الذي له أوراق وليس بنبات؟', 'الكتاب']
];

const randInt = (min, max) => crypto.randomInt(min, max + 1);
const pickRand = arr => arr[crypto.randomInt(arr.length)];

const normalizeCats = list => list.map(c => ({
  id: clean(c.id, 40) || uid(),
  name: clean(c.name, 30) || fail('اسم القائمة مطلوب'),
  bundles: (c.bundles || []).map(b => {
    const name = clean(b.name, 50) || fail('اسم الباقة مطلوب');
    const qs = (b.questions || [])
      .map(q => ({ q: clean(q.q, 200), a: clean(q.a, 60) }))
      .filter(q => q.q && q.a);
    return {
      id: clean(b.id, 40) || uid(),
      name,
      image: clean(b.image, 500),
      questions: qs.length ? qs : [...(STARTER_BANK[name] || [])]
    };
  })
}));

function loadCats() {
  try {
    const data = JSON.parse(fs.readFileSync(DB, 'utf8'));
    if (!Array.isArray(data)) throw new Error('ملف البيانات غير صالح');
    return normalizeCats(data.map(c => ({
      ...c,
      bundles: c.bundles || [{ id: uid(), name: 'الباقة القديمة', questions: c.questions || [] }]
    })));
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
    return PRESETS.map(([name, names]) => ({
      id: uid(),
      name,
      bundles: names.map(bundleName => ({
        id: uid(),
        name: bundleName,
        image: '',
        questions: [...(STARTER_BANK[bundleName] || [])]
      }))
    }));
  }
}

let cats = loadCats();

const allBundles = () => cats.flatMap(c => c.bundles.map(b => ({ ...b, catName: c.name })));

function generateInfiniteQuestion(bundle, used) {
  const gens = [
    () => {
      const start = randInt(2, 25), step = randInt(2, 9);
      const seq = [start, start + step, start + step * 2, start + step * 3];
      return { q: `أكمل المتتابعة العددية: ${seq.join('، ')}، ؟`, a: String(start + step * 4) };
    },
    () => {
      const a = randInt(12, 90), b = randInt(5, 40), mul = randInt(2, 9);
      return { q: `ما ناتج (${a} + ${b}) × ${mul} - ${b}؟`, a: String((a + b) * mul - b) };
    },
    () => {
      const hours = randInt(2, 12);
      return { q: `كم دقيقة في ${hours} ساعات؟`, a: String(hours * 60) };
    },
    () => {
      const [q, a] = pickRand(RIDDLES);
      return { q, a };
    },
    () => {
      const n = randInt(10, 200);
      return { q: `ما ضعف العدد ${n}؟`, a: String(n * 2) };
    }
  ];

  for (let i = 0; i < 30; i++) {
    const item = pickRand(gens)();
    const key = `g|${bundle.id}|${norm(item.q)}|${norm(item.a)}`;
    if (!used.has(key)) {
      used.add(key);
      return { q: clean(item.q, 200), a: clean(item.a, 60) };
    }
  }
  const n = randInt(100, 9999);
  return { q: `تحدي (${bundle.name}): ما ناتج ${n} + ${n}؟`, a: String(n * 2) };
}

function phase(r, p) {
  r.phase = p;
  r.end = T[p] ? Date.now() + T[p] * 1000 : 0;
}

function nextRound(r) {
  if (!INFINITE_ROUNDS && r.round >= ROUNDS) return phase(r, 'over');
  r.round++;
  r.chooser = (r.round - 1) % r.players.length;
  r.q = null;
  r.lies = {};
  r.votes = {};
  r.gain = {};
  r.opts = [];
  phase(r, 'pick');
}

function pick(r) {
  const p = r.players[r.chooser];
  const ids = new Set(p.bundleIds || []);
  const pool = allBundles().filter(b => ids.has(b.id));
  if (!pool.length) fail('اختر باقة واحدة على الأقل');

  r.used = r.used || new Set();
  if (r.used.size > MAX_USED) r.used.clear();

  const candidates = pool
    .filter(b => b.questions.length)
    .flatMap(b => b.questions.filter(q => !r.used.has(`${b.id}|${norm(q.q)}`)).map(q => ({ q, b })));

  if (!candidates.length) {
    const b = pickRand(pool);
    r.q = generateInfiniteQuestion(b, r.used);
    r.cat = b.catName;
    r.bundleName = b.name;
  } else {
    const chosen = pickRand(candidates);
    r.q = chosen.q;
    r.cat = chosen.b.catName;
    r.bundleName = chosen.b.name;
    r.used.add(`${chosen.b.id}|${norm(chosen.q.q)}`);
  }
  phase(r, 'write');
}

function toVote(r) {
  if (!r.q?.a) fail('لا يوجد سؤال نشط');
  const m = new Map([[norm(r.q.a), { text: r.q.a, by: [], truth: true }]]);
  for (const [p, t] of Object.entries(r.lies)) {
    const k = norm(t);
    if (!k) continue;
    if (!m.has(k)) m.set(k, { text: t, by: [] });
    m.get(k).by.push(+p);
  }
  r.opts = [...m.values()].sort(() => Math.random() - 0.5);
  phase(r, 'vote');
}

function reveal(r) {
  const add = (p, n) => {
    if (!r.players[p]) return;
    r.players[p].score += n;
    r.gain[p] = (r.gain[p] || 0) + n;
  };
  for (const [p, k] of Object.entries(r.votes)) {
    const o = r.opts[k];
    if (o?.truth) add(+p, 4);
    else if (o) o.by.forEach(a => add(a, 1));
  }
  phase(r, 'reveal');
}

function tick(r) {
  const n = r.players.length;
  if (!n) return;
  const late = r.end && Date.now() > r.end;
  if (r.phase === 'pick' && late) pick(r);
  else if (r.phase === 'write' && (late || Object.keys(r.lies).length === n)) toVote(r);
  else if (r.phase === 'vote' && (late || Object.keys(r.votes).length === n)) reveal(r);
}

function view(r, i) {
  const v = {
    code: r.code, phase: r.phase, me: i, round: r.round, rounds: ROUNDS,
    infiniteRounds: INFINITE_ROUNDS, chooser: r.chooser,
    players: r.players.map(p => ({
      name: p.name, score: p.score, selected: (p.bundleIds || []).length,
      confirmed: !!p.confirmed, ready: !!p.ready, character: p.character || '🙂'
    })),
    isHost: i === 0, allReady: r.players.every(p => p.ready), characters: CHARACTERS,
    time: r.end ? Math.max(0, Math.ceil((r.end - Date.now()) / 1000)) : 0
  };
  if (r.phase === 'setup') {
    v.cats = cats.map(c => ({
      id: c.id, name: c.name,
      bundles: c.bundles.map(b => ({ id: b.id, name: b.name, image: b.image || '', questions: b.questions.length }))
    }));
    v.selectedBundles = r.players[i].bundleIds || [];
    v.confirmed = !!r.players[i].confirmed;
    v.maxBundles = MAX_BUNDLES;
  }
  if (r.q) { v.question = r.q.q; v.cat = r.cat; v.bundleName = r.bundleName; }
  if (r.phase === 'write') { v.mine = r.lies[i] ?? null; v.done = Object.keys(r.lies).length; }
  if (r.phase === 'vote') {
    v.options = r.opts.map((o, k) => ({ k, text: o.text, own: o.by.includes(i) }));
    v.mine = r.votes[i] ?? null;
    v.done = Object.keys(r.votes).length;
  }
  if (r.phase === 'reveal') {
    v.options = r.opts.map((o, k) => ({
      text: o.text, truth: !!o.truth, by: o.by,
      voters: Object.keys(r.votes).filter(p => r.votes[p] === k).map(Number)
    }));
    v.gain = r.gain;
  }
  return v;
}

function api(url, b) {
  const code = clean(b.code, 10);

  if (url === '/api/create' || url === '/api/join') {
    const name = clean(b.name, 16);
    if (!name) fail('اكتب اسمك');
    let r;

    if (url === '/api/create') {
      for (const [k, x] of rooms) if (Date.now() - x.seen > 6 * 36e5) rooms.delete(k);
      if (rooms.size >= 200) fail('الخادم ممتلئ', 503);
      let newCode;
      do { newCode = String(crypto.randomInt(10000, 100000)); } while (rooms.has(newCode));
      r = { code: newCode, players: [], phase: 'lobby', round: 0, end: 0, used: new Set(), seen: Date.now() };
      rooms.set(newCode, r);
    } else {
      r = rooms.get(code);
      if (!r) fail('الغرفة غير موجودة', 404);
      if (r.phase !== 'lobby') fail('بدأت اللعبة بالفعل');
      if (r.players.length >= MAX) fail('الغرفة ممتلئة');
      if (r.players.some(p => norm(p.name) === norm(name))) fail('الاسم مستخدم');
    }

    const token = uid();
    r.players.push({
      name, token, score: 0, bundleIds: [], confirmed: false, ready: false,
      character: CHARACTERS[r.players.length % CHARACTERS.length]
    });
    if (r.players.length > 1) r.players.forEach(p => { p.ready = false; });
    return { code: r.code, token };
  }

  const r = rooms.get(code);
  if (!r) fail('الغرفة غير موجودة', 404);
  const i = r.players.findIndex(p => p.token === b.token);
  if (i < 0) fail('غير مصرح', 403);
  r.seen = Date.now();
  tick(r);

  const need = p => { if (r.phase !== p) fail('انتهت هذه المرحلة'); };
  const hostOnly = msg => { if (i !== 0) fail(msg, 403); };

  if (url === '/api/kick') {
    hostOnly('المضيف فقط يستطيع طرد اللاعبين');
    const target = Number(b.target);
    if (!Number.isInteger(target) || target < 1 || target >= r.players.length) fail('لا يمكن طرد هذا اللاعب');
    r.players.splice(target, 1);

    const remap = n => n === target ? -1 : (n > target ? n - 1 : n);
    const remapObj = obj => Object.fromEntries(
      Object.entries(obj || {}).flatMap(([k, v]) => (remap(Number(k)) < 0 ? [] : [[remap(Number(k)), v]]))
    );
    r.lies = remapObj(r.lies);
    r.votes = remapObj(r.votes);
    r.gain = remapObj(r.gain);
    r.opts = (r.opts || []).map(o => ({ ...o, by: (o.by || []).map(remap).filter(n => n >= 0) }));
    if (r.chooser !== undefined) r.chooser = remap(r.chooser);
    if (r.chooser < 0 && r.phase === 'pick') r.chooser = 0;

    if (r.phase === 'vote') {
      const keep = r.opts.map((o, k) => ({ o, k })).filter(x => x.o.truth || x.o.by.length);
      const keyMap = new Map(keep.map((x, n) => [x.k, n]));
      r.opts = keep.map(x => x.o);
      r.votes = Object.fromEntries(Object.entries(r.votes).flatMap(([pl, k]) => keyMap.has(k) ? [[pl, keyMap.get(k)]] : []));
    }
  } else if (url === '/api/skip') {
    hostOnly('المضيف فقط يستطيع تخطي الجولة');
    need('reveal');
    nextRound(r);
  } else if (url === '/api/begin') {
    hostOnly('المضيف فقط يبدأ اللعبة');
    need('begin');
    nextRound(r);
  } else if (url === '/api/ready') {
    need('lobby');
    r.players[i].ready = !r.players[i].ready;
  } else if (url === '/api/character') {
    const ch = String(b.character || '');
    if (!CHARACTERS.includes(ch)) fail('الشخصية غير متاحة');
    if (r.players.some((p, j) => j !== i && p.character === ch)) fail('هذه الشخصية اختارها لاعب آخر');
    r.players[i].character = ch;
  } else if (url === '/api/start') {
    hostOnly('المضيف فقط يبدأ');
    if (r.phase !== 'lobby') fail('اللعبة جارية');
    if (r.players.length < MIN) fail('لا يوجد لاعبون');
    if (!r.players.every(p => p.ready)) fail('لازم كل اللاعبين يعلنوا استعدادهم أولاً');
    phase(r, 'setup');
  } else if (url === '/api/selectPackage') {
    need('setup');
    const p = r.players[i];
    if (p.confirmed) fail('ألغِ التأكيد أولاً لتعديل اختياراتك');
    const id = String(b.bundleId || '');
    if (!allBundles().some(x => x.id === id)) fail('الباقة غير موجودة');
    p.bundleIds = p.bundleIds || [];
    if (p.bundleIds.includes(id)) p.bundleIds = p.bundleIds.filter(x => x !== id);
    else {
      if (p.bundleIds.length >= MAX_BUNDLES) fail('تقدر تختار 7 باقات فقط');
      p.bundleIds.push(id);
    }
  } else if (url === '/api/confirmPackages') {
    need('setup');
    const p = r.players[i];
    if ((p.bundleIds || []).length !== MAX_BUNDLES) fail('اختَر 7 باقات بالضبط');
    p.confirmed = !p.confirmed;
    if (r.players.every(x => x.confirmed)) {
      r.players.forEach(x => { x.score = 0; });
      r.used?.clear();
      r.round = 0; r.q = null; r.lies = {}; r.votes = {}; r.gain = {}; r.opts = [];
      phase(r, 'begin');
    }
  } else if (url === '/api/pick') {
    need('pick');
    if (i !== r.chooser) fail('ليس دورك', 403);
    pick(r);
  } else if (url === '/api/lie') {
    need('write');
    const t = clean(b.text, 60);
    if (!t) fail('اكتب إجابة');
    if (norm(t) === norm(r.q.a)) fail('هذه هي الإجابة الصحيحة! اكتب إجابة مضللة');
    r.lies[i] = t;
  } else if (url === '/api/vote') {
    need('vote');
    const k = Number(b.k);
    if (!Number.isInteger(k) || k < 0 || k >= r.opts.length) fail('خيار غير صالح');
    const o = r.opts[k];
    if (!o || o.by.includes(i)) fail('لا يمكنك اختيار هذا');
    if (r.votes[i] !== undefined) fail('صوّت بالفعل');
    r.votes[i] = k;
  } else if (url !== '/api/state') {
    fail('غير موجود', 404);
  }

  tick(r);
  return view(r, i);
}

function admin(b, key) {
  if (!PASS) fail('لم تُضبط ADMIN_PASSWORD على الخادم', 503);
  const h = s => crypto.createHash('sha256').update(String(s)).digest();
  if (!crypto.timingSafeEqual(h(key), h(PASS))) fail('كلمة المرور خاطئة', 401);

  if (b.cats) {
    if (!Array.isArray(b.cats)) fail('بيانات غير صالحة');
    const next = normalizeCats(b.cats);
    fs.mkdirSync(path.dirname(DB), { recursive: true });
    fs.writeFileSync(`${DB}.tmp`, JSON.stringify(next, null, 1));
    fs.renameSync(`${DB}.tmp`, DB);
    cats = next;
  }
  return { cats };
}

http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  const send = (s, d, t = 'application/json') => {
    res.writeHead(s, {
      'Content-Type': `${t}; charset=utf-8`,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff'
    });
    res.end(d);
  };

  if (req.method === 'GET') {
    const file = { '/': 'index.html', '/admin': 'admin.html' }[url];
    if (!file) return send(404, '404', 'text/plain');
    try { return send(200, fs.readFileSync(path.join(__dirname, file)), 'text/html'); }
    catch { return send(500, 'تعذر تحميل الصفحة', 'text/plain'); }
  }

  if (req.method !== 'POST') return send(405, JSON.stringify({ error: 'طريقة الطلب غير مدعومة' }));

  const chunks = [];
  let size = 0;
  req.on('data', c => {
    size += c.length;
    if (size > 2e6) return req.destroy();
    chunks.push(c);
  });
  req.on('end', () => {
    if (req.destroyed) return;
    try {
      const b = JSON.parse(Buffer.concat(chunks).toString() || '{}');
      const out = url === '/api/admin'
        ? admin(b, decodeURIComponent(req.headers['x-key'] || ''))
        : api(url, b);
      send(200, JSON.stringify(out));
    } catch (e) {
      send(e.s || 400, JSON.stringify({ error: e.s ? e.message : `طلب غير صالح: ${e.message}` }));
    }
  });
}).listen(PORT, () => console.log(`فِطنة تعمل على المنفذ ${PORT}`));