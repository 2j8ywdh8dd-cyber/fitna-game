const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = Number(process.env.PORT) || 3000;
const PASS = process.env.ADMIN_PASSWORD || '';
const DB = process.env.DATA_FILE || path.join(__dirname, 'data.json');

const MIN_PLAYERS = 1;
const MAX_PLAYERS = 6;
const ROUNDS = 10;
const MAX_BUNDLES = 7;
const MAX_USED_KEYS = 3000;
const INFINITE_ROUNDS = false; // اجعلها true لاستمرار الجولات بلا نهاية

const TIMERS = { pick: 30, write: 60, vote: 30, reveal: 0 };
const CHARACTERS = ['🦅','🐺','🦁','🐎','🦊','🐼','🐯','🐸','🐉','🦉','🐻','🐬'];

const PRESETS = [
  ['إسلاميات', ['القرآن الكريم','السيرة النبوية','الأنبياء والرسل','الصحابة','العبادات','الفقه','الأحاديث','التاريخ الإسلامي','شخصيات إسلامية','معلومات دينية']],
  ['ألغاز ومضحكات', ['ألغاز سهلة','ألغاز صعبة','ذكاء وتركيز','خمن الشيء','أمثال شعبية','مواقف مضحكة','أسئلة خداعية','كلمات ومعاني','من أنا؟','تحديات سريعة']],
  ['رياضة', ['كرة القدم','كأس العالم','الدوريات','المنتخبات','لاعبون مشهورون','رياضات متنوعة','أولمبياد','قوانين الرياضة','أندية عربية','معلومات رياضية']],
  ['تاريخ', ['تاريخ الأردن','التاريخ العربي','الحضارات القديمة','التاريخ الإسلامي','الحروب والمعارك','شخصيات تاريخية','الدولة العثمانية','التاريخ الأوروبي','تاريخ العالم','اختراعات واكتشافات']],
  ['عربي', ['النحو','الصرف','البلاغة','الشعر','الأدب العربي','معاني الكلمات','الإملاء','الشعراء','الأمثال','اللغة العربية']],
  ['جغرافيا', ['دول وعواصم','أنهار وبحار','جبال وبراكين','قارات ومحيطات','أعلام الدول','مدن عربية','مناخ وطقس','حدود ومساحات','معالم عالمية','خرائط ومواقع']],
  ['علوم', ['جسم الإنسان','الفضاء والكواكب','الفيزياء','الكيمياء','الأحياء','الحيوانات','النباتات','الاختراعات','الطاقة','علوم عامة']]
];

const STARTER_QUESTIONS = {
  'القرآن الكريم': [
    { q: 'ما أطول سورة في القرآن الكريم؟', a: 'البقرة' },
    { q: 'ما السورة التي تُعرف بقلب القرآن؟', a: 'يس' },
    { q: 'كم عدد سور القرآن الكريم؟', a: '114' },
    { q: 'ما أقصر سورة في القرآن الكريم؟', a: 'الكوثر' }
  ],
  'السيرة النبوية': [
    { q: 'ما اسم ناقة النبي ﷺ يوم الهجرة؟', a: 'القصواء' },
    { q: 'في أي عام هجري وقعت غزوة بدر؟', a: '2' },
    { q: 'ما اسم الغار الذي اختبأ فيه النبي ﷺ وصاحبه؟', a: 'ثور' }
  ],
  'تاريخ الأردن': [
    { q: 'ما المدينة الأردنية الملقبة بالمدينة الوردية؟', a: 'البتراء' },
    { q: 'ما الاسم التاريخي الآخر لقلعة عجلون؟', a: 'قلعة الربض' },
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
    { q: 'كم دقيقة مدة شوط المباراة الأصلي؟', a: '45' }
  ],
  'الفضاء والكواكب': [
    { q: 'ما أكبر كوكب في المجموعة الشمسية؟', a: 'المشتري' },
    { q: 'ما الكوكب المعروف بالكوكب الأحمر؟', a: 'المريخ' }
  ],
  'جسم الإنسان': [
    { q: 'ما أكبر عضو في جسم الإنسان؟', a: 'الجلد' },
    { q: 'كم عدد العظام في جسم الإنسان البالغ تقريباً؟', a: '206' }
  ]
};

const TOPIC_TEMPLATES = {
  'إسلاميات': [
    { q: 'كم عدد أركان الإسلام؟', a: '5' },
    { q: 'كم عدد أركان الإيمان؟', a: '6' },
    { q: 'ما الشهر الهجري الذي يُفرض فيه الصيام؟', a: 'رمضان' },
    { q: 'ما أول مسجد بُني في الإسلام؟', a: 'قباء' }
  ],
  'ألغاز ومضحكات': [
    { q: 'شيء يكتب ولا يقرأ، ما هو؟', a: 'القلم' },
    { q: 'ما الشيء الذي كلما زاد نقص؟', a: 'العمر' },
    { q: 'ما الشيء الذي له أسنان ولا يعض؟', a: 'المشط' },
    { q: 'ما الشيء الذي يمشي بلا رجلين ويدخل الأذنين؟', a: 'الصوت' }
  ],
  'رياضة': [
    { q: 'كم عدد أشواط مباراة كرة السلة الأساسية؟', a: '4' },
    { q: 'في أي رياضة يُستخدم المضرب والريشة؟', a: 'الريشة الطائرة' },
    { q: 'كم عدد لاعبي فريق كرة الطائرة داخل الملعب؟', a: '6' }
  ],
  'تاريخ': [
    { q: 'ما الحضارة التي بنت الأهرامات الكبرى؟', a: 'المصرية' },
    { q: 'من اخترع المطبعة الحديثة بالحروف المتحركة؟', a: 'غوتنبرغ' },
    { q: 'في أي قارة نشأت الحضارة البابلية؟', a: 'آسيا' }
  ],
  'عربي': [
    { q: 'ما جمع كلمة "كتاب"؟', a: 'كتب' },
    { q: 'ما ضد كلمة "الوفاء"؟', a: 'الغدر' },
    { q: 'ما إعراب الفاعل في الأصل؟', a: 'مرفوع' }
  ],
  'جغرافيا': [
    { q: 'ما أكبر قارة في العالم من حيث المساحة؟', a: 'آسيا' },
    { q: 'ما أطول نهر في العالم؟', a: 'النيل' },
    { q: 'ما أصغر قارة في العالم؟', a: 'أستراليا' }
  ],
  'علوم': [
    { q: 'ما الرمز الكيميائي للماء؟', a: 'H2O' },
    { q: 'ما الغاز الأكثر وفرة في الغلاف الجوي للأرض؟', a: 'النيتروجين' },
    { q: 'ما وحدة قياس القوة؟', a: 'نيوتن' }
  ]
};

const rooms = new Map();
const uid = () => crypto.randomUUID();
const clean = (v, max) => String(v ?? '').trim().slice(0, max);
const fail = (message, status = 400) => Object.assign(new Error(message), { status });

const norm = (s) => String(s ?? '')
  .replace(/[\u064B-\u065F\u0640]/g, '')
  .replace(/[أإآ]/g, 'ا')
  .replace(/ة/g, 'ه')
  .replace(/ى/g, 'ي')
  .replace(/\s+/g, ' ')
  .trim()
  .toLowerCase();

const randInt = (min, max) => crypto.randomInt(min, max + 1);
const pickOne = (arr) => arr[crypto.randomInt(arr.length)];

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function normalizeCategories(rawList) {
  if (!Array.isArray(rawList)) throw fail('بيانات غير صالحة');
  return rawList.map((c) => {
    const name = clean(c.name, 30) || fail('اسم القائمة مطلوب');
    const rawBundles = Array.isArray(c.bundles) && c.bundles.length
      ? c.bundles
      : [{ id: uid(), name: 'الباقة القديمة', questions: c.questions || [] }];

    const bundles = rawBundles.map((b) => {
      const bName = clean(b.name, 50) || fail('اسم الباقة مطلوب');
      const questions = (Array.isArray(b.questions) ? b.questions : [])
        .map((q) => ({ q: clean(q?.q, 200), a: clean(q?.a, 60) }))
        .filter((q) => q.q && q.a);

      return {
        id: clean(b.id, 40) || uid(),
        name: bName,
        image: clean(b.image, 500),
        questions: questions.length ? questions : [...(STARTER_QUESTIONS[bName] || [])]
      };
    });

    return { id: clean(c.id, 40) || uid(), name, bundles };
  });
}

function loadCategories() {
  try {
    const raw = fs.readFileSync(DB, 'utf8');
    return normalizeCategories(JSON.parse(raw));
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
    return PRESETS.map(([name, bundleNames]) => ({
      id: uid(),
      name,
      bundles: bundleNames.map((bName) => ({
        id: uid(),
        name: bName,
        image: '',
        questions: [...(STARTER_QUESTIONS[bName] || [])]
      }))
    }));
  }
}

let categories = loadCategories();

function flattenBundles() {
  return categories.flatMap((c) => c.bundles.map((b) => ({ ...b, catName: c.name })));
}

function generateInfiniteQuestion(bundle, usedSet) {
  const pool = [
    ...(TOPIC_TEMPLATES[bundle.catName] || []),
    () => {
      const start = randInt(2, 20);
      const step = randInt(2, 8);
      const seq = [start, start + step, start + step * 2, start + step * 3];
      return { q: `أكمل المتتابعة: ${seq.join('، ')}، ؟`, a: String(start + step * 4) };
    },
    () => {
      const hours = randInt(2, 10);
      return { q: `كم دقيقة في ${hours} ساعات؟`, a: String(hours * 60) };
    },
    () => {
      const a = randInt(10, 60);
      const b = randInt(5, 30);
      return { q: `ما ناتج (${a} + ${b}) × 2؟`, a: String((a + b) * 2) };
    }
  ];

  for (let i = 0; i < 40; i++) {
    const entry = pickOne(pool);
    const item = typeof entry === 'function' ? entry() : entry;
    const key = `inf|${bundle.id}|${norm(item.q)}`;
    if (!usedSet.has(key)) {
      usedSet.add(key);
      return { q: clean(item.q, 200), a: clean(item.a, 60) };
    }
  }

  const salt = randInt(100, 9999);
  return {
    q: `سؤال (${bundle.name}) #${salt}: ما ضعف ${salt}؟`,
    a: String(salt * 2)
  };
}

function setPhase(room, nextPhase) {
  room.phase = nextPhase;
  room.end = TIMERS[nextPhase] ? Date.now() + TIMERS[nextPhase] * 1000 : 0;
}

function resetRoundState(room) {
  room.q = null;
  room.cat = '';
  room.bundleName = '';
  room.lies = {};
  room.votes = {};
  room.gain = {};
  room.opts = [];
}

function nextRound(room) {
  if (!INFINITE_ROUNDS && room.round >= ROUNDS) {
    setPhase(room, 'over');
    return;
  }
  room.round += 1;
  room.chooser = (room.round - 1) % room.players.length;
  resetRoundState(room);
  setPhase(room, 'pick');
}

function pickQuestion(room) {
  const player = room.players[room.chooser];
  if (!player) throw fail('لا يوجد لاعب مختار');

  const selectedIds = new Set(player.bundleIds || []);
  const pool = flattenBundles().filter((b) => selectedIds.has(b.id));
  if (!pool.length) throw fail('اختر باقة واحدة على الأقل');

  room.used = room.used || new Set();
  if (room.used.size > MAX_USED_KEYS) room.used.clear();

  const unusedStored = pool
    .filter((b) => b.questions.length)
    .flatMap((b) => b.questions
      .filter((q) => !room.used.has(`db|${b.id}|${norm(q.q)}`))
      .map((q) => ({ q, b }))
    );

  if (unusedStored.length) {
    const chosen = pickOne(unusedStored);
    room.q = chosen.q;
    room.cat = chosen.b.catName;
    room.bundleName = chosen.b.name;
    room.used.add(`db|${chosen.b.id}|${norm(chosen.q.q)}`);
  } else {
    const chosenBundle = pickOne(pool);
    room.q = generateInfiniteQuestion(chosenBundle, room.used);
    room.cat = chosenBundle.catName;
    room.bundleName = chosenBundle.name;
  }

  setPhase(room, 'write');
}

function buildVoteOptions(room) {
  if (!room.q?.a) throw fail('لا يوجد سؤال نشط');

  const map = new Map([
    [norm(room.q.a), { text: room.q.a, by: [], truth: true }]
  ]);

  for (const [playerIdx, text] of Object.entries(room.lies)) {
    const key = norm(text);
    if (!key) continue;
    if (!map.has(key)) map.set(key, { text, by: [] });
    map.get(key).by.push(Number(playerIdx));
  }

  room.opts = shuffle([...map.values()]);
  setPhase(room, 'vote');
}

function computeReveal(room) {
  const addScore = (idx, points) => {
    if (!room.players[idx]) return;
    room.players[idx].score += points;
    room.gain[idx] = (room.gain[idx] || 0) + points;
  };

  for (const [voterIdx, optIdx] of Object.entries(room.votes)) {
    const option = room.opts[optIdx];
    if (!option) continue;
    if (option.truth) addScore(Number(voterIdx), 4);
    else option.by.forEach((liarIdx) => addScore(liarIdx, 1));
  }

  setPhase(room, 'reveal');
}

function tickRoom(room) {
  const count = room.players.length;
  if (!count) return;
  const expired = room.end && Date.now() > room.end;

  if (room.phase === 'pick' && expired) {
    pickQuestion(room);
  } else if (room.phase === 'write' && (expired || Object.keys(room.lies).length === count)) {
    buildVoteOptions(room);
  } else if (room.phase === 'vote' && (expired || Object.keys(room.votes).length === count)) {
    computeReveal(room);
  }
}

function buildView(room, playerIdx) {
  const view = {
    code: room.code,
    phase: room.phase,
    me: playerIdx,
    round: room.round,
    rounds: ROUNDS,
    infiniteRounds: INFINITE_ROUNDS,
    chooser: room.chooser,
    players: room.players.map((p) => ({
      name: p.name,
      score: p.score,
      selected: (p.bundleIds || []).length,
      confirmed: Boolean(p.confirmed),
      ready: Boolean(p.ready),
      character: p.character || '🙂'
    })),
    isHost: playerIdx === 0,
    allReady: room.players.every((p) => p.ready),
    characters: CHARACTERS,
    time: room.end ? Math.max(0, Math.ceil((room.end - Date.now()) / 1000)) : 0
  };

  if (room.phase === 'setup') {
    view.cats = categories.map((c) => ({
      id: c.id,
      name: c.name,
      bundles: c.bundles.map((b) => ({
        id: b.id,
        name: b.name,
        image: b.image || '',
        questions: b.questions.length
      }))
    }));
    view.selectedBundles = room.players[playerIdx].bundleIds || [];
    view.confirmed = Boolean(room.players[playerIdx].confirmed);
    view.maxBundles = MAX_BUNDLES;
  }

  if (room.q) {
    view.question = room.q.q;
    view.cat = room.cat;
    view.bundleName = room.bundleName;
  }

  if (room.phase === 'write') {
    view.mine = room.lies[playerIdx] ?? null;
    view.done = Object.keys(room.lies).length;
  }

  if (room.phase === 'vote') {
    view.options = room.opts.map((o, k) => ({ k, text: o.text, own: o.by.includes(playerIdx) }));
    view.mine = room.votes[playerIdx] ?? null;
    view.done = Object.keys(room.votes).length;
  }

  if (room.phase === 'reveal') {
    view.options = room.opts.map((o, k) => ({
      text: o.text,
      truth: Boolean(o.truth),
      by: o.by,
      voters: Object.keys(room.votes).filter((p) => room.votes[p] === k).map(Number)
    }));
    view.gain = room.gain;
  }

  return view;
}

function handleKick(room, target) {
  if (!Number.isInteger(target) || target < 1 || target >= room.players.length) {
    throw fail('لا يمكن طرد هذا اللاعب');
  }
  room.players.splice(target, 1);

  const remap = (n) => (n === target ? -1 : n > target ? n - 1 : n);
  const remapDict = (dict) => Object.fromEntries(
    Object.entries(dict || {}).flatMap(([k, v]) => {
      const nextIdx = remap(Number(k));
      return nextIdx < 0 ? [] : [[nextIdx, v]];
    })
  );

  room.lies = remapDict(room.lies);
  room.votes = remapDict(room.votes);
  room.gain = remapDict(room.gain);
  room.opts = (room.opts || []).map((o) => ({
    ...o,
    by: (o.by || []).map(remap).filter((n) => n >= 0)
  }));

  if (typeof room.chooser === 'number') {
    room.chooser = remap(room.chooser);
    if (room.chooser < 0) room.chooser = 0;
  }

  if (room.phase === 'vote') {
    const kept = room.opts
      .map((o, oldIdx) => ({ o, oldIdx }))
      .filter((x) => x.o.truth || x.o.by.length);
    const idxMap = new Map(kept.map((x, newIdx) => [x.oldIdx, newIdx]));
    room.opts = kept.map((x) => x.o);
    room.votes = Object.fromEntries(
      Object.entries(room.votes).flatMap(([pIdx, oldIdx]) =>
        idxMap.has(oldIdx) ? [[pIdx, idxMap.get(oldIdx)]] : []
      )
    );
  }
}

function handleApi(url, body) {
  const code = clean(body.code, 10);

  if (url === '/api/create' || url === '/api/join') {
    const name = clean(body.name, 16);
    if (!name) throw fail('اكتب اسمك');

    let room;
    if (url === '/api/create') {
      for (const [k, r] of rooms) {
        if (Date.now() - r.seen > 6 * 36e5) rooms.delete(k);
      }
      if (rooms.size >= 200) throw fail('الخادم ممتلئ', 503);

      let newCode;
      do { newCode = String(crypto.randomInt(10000, 100000)); } while (rooms.has(newCode));

      room = {
        code: newCode,
        players: [],
        phase: 'lobby',
        round: 0,
        end: 0,
        used: new Set(),
        seen: Date.now()
      };
      resetRoundState(room);
      rooms.set(newCode, room);
    } else {
      room = rooms.get(code);
      if (!room) throw fail('الغرفة غير موجودة', 404);
      if (room.phase !== 'lobby') throw fail('بدأت اللعبة بالفعل');
      if (room.players.length >= MAX_PLAYERS) throw fail('الغرفة ممتلئة');
      if (room.players.some((p) => norm(p.name) === norm(name))) throw fail('الاسم مستخدم');
    }

    const token = uid();
    room.players.push({
      name,
      token,
      score: 0,
      bundleIds: [],
      confirmed: false,
      ready: false,
      character: CHARACTERS[room.players.length % CHARACTERS.length]
    });
    if (room.players.length > 1) room.players.forEach((p) => { p.ready = false; });
    return { code: room.code, token };
  }

  const room = rooms.get(code);
  if (!room) throw fail('الغرفة غير موجودة', 404);

  const me = room.players.findIndex((p) => p.token === body.token);
  if (me < 0) throw fail('غير مصرح', 403);

  room.seen = Date.now();
  tickRoom(room);

  const requirePhase = (p) => { if (room.phase !== p) throw fail('انتهت هذه المرحلة'); };
  const requireHost = (msg) => { if (me !== 0) throw fail(msg, 403); };

  switch (url) {
    case '/api/state':
      break;
    case '/api/kick':
      requireHost('المضيف فقط يستطيع طرد اللاعبين');
      handleKick(room, Number(body.target));
      break;
    case '/api/skip':
      requireHost('المضيف فقط يستطيع تخطي الجولة');
      requirePhase('reveal');
      nextRound(room);
      break;
    case '/api/begin':
      requireHost('المضيف فقط يبدأ اللعبة');
      requirePhase('begin');
      nextRound(room);
      break;
    case '/api/ready':
      requirePhase('lobby');
      room.players[me].ready = !room.players[me].ready;
      break;
    case '/api/character': {
      const ch = String(body.character || '');
      if (!CHARACTERS.includes(ch)) throw fail('الشخصية غير متاحة');
      if (room.players.some((p, j) => j !== me && p.character === ch)) throw fail('هذه الشخصية اختارها لاعب آخر');
      room.players[me].character = ch;
      break;
    }
    case '/api/start':
      requireHost('المضيف فقط يبدأ');
      if (room.phase !== 'lobby') throw fail('اللعبة جارية');
      if (room.players.length < MIN_PLAYERS) throw fail('لا يوجد لاعبون');
      if (!room.players.every((p) => p.ready)) throw fail('لازم كل اللاعبين يعلنوا استعدادهم أولاً');
      setPhase(room, 'setup');
      break;
    case '/api/selectPackage': {
      requirePhase('setup');
      const player = room.players[me];
      if (player.confirmed) throw fail('ألغِ التأكيد