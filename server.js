const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const PASS = process.env.ADMIN_PASSWORD || '';
const DB = process.env.DATA_FILE || path.join(__dirname, 'data.json');

const MIN = 1, MAX = 6, ROUNDS = 10, MAX_BUNDLES = 7;
const IMG_MAX = 5000;
const T = { pick: 30, write: 60, vote: 30, reveal: 20 };

const rooms = new Map();
const uid = () => crypto.randomUUID();
const clean = (s, n) => String(s ?? '').trim().slice(0, n);

const norm = s => String(s)
  .replace(/[\u064B-\u065F\u0640]/g, '')
  .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
  .replace(/[أإآ]/g, 'ا')
  .replace(/ة/g, 'ه')
  .replace(/ى/g, 'ي')
  .replace(/\s+/g, ' ')
  .trim()
  .toLowerCase();

const fail = (m, s = 400) => {
  throw Object.assign(new Error(m), { s });
};

const presets = [
  ['إسلاميات', ['القرآن الكريم','الأنبياء والرسل','السيرة النبوية','الصحابة','الفقه الإسلامي','الحديث الشريف','الغزوات','التاريخ الإسلامي','العبادات','معلومات إسلامية']],
  ['ألغاز ومضحكات', ['ألغاز منطقية','ألغاز رياضية','ألغاز كلمات','ألغاز ذكاء','ألغاز صعبة','خمن الشيء','من أنا؟','ألغاز شعبية','ألغاز خداع','أسئلة مضحكة']],
  ['رياضة', ['كرة القدم','كأس العالم','الدوري الأوروبي','الدوري الإنجليزي','الدوري الإسباني','المنتخبات','الأولمبياد','كرة السلة','رياضات قتالية','أرقام قياسية']],
  ['تاريخ', ['الحضارات القديمة','التاريخ الإسلامي','تاريخ الأردن','التاريخ العربي','الحروب والمعارك','الإمبراطوريات','تاريخ أوروبا','تاريخ آسيا','شخصيات تاريخية','أحداث غيرت العالم']],
  ['عربي', ['النحو','الصرف','البلاغة','الشعر الجاهلي','الشعر العباسي','الأدب العربي','معاني المفردات','الإملاء','العروض','الأمثال العربية']],
  ['جغرافيا', ['عواصم العالم','أنهار العالم','جبال وقمم','بحار ومضائق','دول وحدود','جزر وأرخبيلات','جغرافيا عربية','المناخ','الخرائط','مدن ومعالم']],
  ['علوم', ['الفيزياء','الكيمياء','الأحياء','الفضاء والفلك','جسم الإنسان','الأرض والجيولوجيا','الاختراعات','التكنولوجيا','علم الحيوان','العلوم العامة']]
];

function makeDefaults() {
  return presets.map(([name, names]) => ({
    id: uid(),
    name,
    bundles: names.map(n => ({ id: uid(), name: n, image: '', questions: [] }))
  }));
}

let cats = [];

try {
  const data = JSON.parse(fs.readFileSync(DB, 'utf8'));

  cats = data.map(c => ({
    id: c.id || uid(),
    name: c.name,
    bundles: (c.bundles || [{ id: uid(), name: 'الباقة القديمة', questions: c.questions || [] }]).map(b => ({
      id: b.id || uid(),
      name: b.name || 'باقة جديدة',
      image: clean(b.image, IMG_MAX),
      questions: (b.questions || []).map(q => ({ q: clean(q.q, 200), a: clean(q.a, 60) }))
    }))
  }));
} catch (e) {
  if (e.code !== 'ENOENT') throw e;
  cats = makeDefaults();
}

const seedQuestions = {
  'إسلاميات': {
    'القرآن الكريم': [['ما السورة التي وردت فيها البسملة مرتين؟','النمل'],['ما أطول آية في القرآن الكريم؟','آية الدين']],
    'الأنبياء والرسل': [['من النبي الذي أُرسل إلى أهل مدين؟','شعيب'],['من النبي الذي لبث في قومه ألف سنة إلا خمسين عامًا؟','نوح']],
    'السيرة النبوية': [['في أي عام كان صلح الحديبية؟','السنة السادسة للهجرة'],['ما اسم الغار الذي اختبأ فيه النبي أثناء الهجرة؟','غار ثور']],
    'الصحابة': [['من الصحابي الملقب بذي النورين؟','عثمان بن عفان'],['من أول مؤذن في الإسلام؟','بلال بن رباح']],
    'الفقه الإسلامي': [['كم عدد مصارف الزكاة المذكورة في القرآن؟','ثمانية'],['ما حكم صيام رمضان؟','فرض']],
    'الحديث الشريف': [['من راوي حديث إنما الأعمال بالنيات؟','عمر بن الخطاب'],['ما اسم الكتاب الذي جمعه الإمام مسلم؟','صحيح مسلم']],
    'الغزوات': [['في أي سنة وقعت غزوة بدر؟','السنة الثانية للهجرة'],['ما الغزوة التي حُفر فيها خندق حول المدينة المنورة؟','الأحزاب (الخندق)']],
    'التاريخ الإسلامي': [['من الخليفة الذي جمع الناس على مصحف واحد؟','عثمان بن عفان']],
    'العبادات': [['كم عدد أشواط الطواف حول الكعبة؟','سبعة']],
    'معلومات إسلامية': [['ما الشهر الذي نزل فيه القرآن؟','رمضان']]
  },

  'ألغاز ومضحكات': {
    'ألغاز منطقية': [['شيء كلما أخذت منه كبر، فما هو؟','الحفرة'],['ما الشيء الذي له مدن بلا بيوت وأنهار بلا ماء؟','الخريطة']],
    'ألغاز رياضية': [['عدد إذا ضربته بنفسه ثم أضفت إليه نفسه كان الناتج 12؟','ثلاثة'],['كم مرة يظهر الرقم 9 من 1 إلى 100؟','عشرون']],
    'ألغاز كلمات': [['ما الكلمة التي تُقرأ من اليمين واليسار بنفس الشكل: ليل أم نهار؟','ليل'],['ما جمع كلمة قاضٍ؟','قضاة']],
    'ألغاز ذكاء': [['لديك ثلاثة مفاتيح ومصباح في غرفة مغلقة، كيف تعرف مفتاحه بزيارة واحدة؟','باستخدام الحرارة والضوء'],['ما الشيء الذي يسمع بلا أذن ويتكلم بلا لسان؟','الصدى']],
    'ألغاز صعبة': [['ما العدد الذي إذا أضفت إليه نصفه أصبح 15؟','10'],['ما الشيء الذي يمشي بلا قدمين ويبكي بلا عينين؟','السحاب']],
    'خمن الشيء': [['له أسنان ولا يعض، فما هو؟','المشط']],
    'من أنا؟': [['أنا ابن الماء، وإذا وضعت في الماء مت، فمن أنا؟','الثلج']],
    'ألغاز شعبية': [['أخت خالك وليست خالتك، من تكون؟','أمك']],
    'ألغاز خداع': [['كم شهرًا في السنة يحتوي على 28 يومًا؟','كل الشهور']],
    'أسئلة مضحكة': [['ما الشيء الذي تقطعه وتبكي عليه؟','البصل']]
  },

  'رياضة': {
    'كرة القدم': [['من أول لاعب فاز بالكرة الذهبية خمس مرات؟','ليونيل ميسي']],
    'كأس العالم': [['ما أول دولة استضافت كأس العالم؟','الأوروغواي'],['من فاز بكأس العالم 2010؟','إسبانيا']],
    'الدوري الأوروبي': [['ما الاسم السابق للدوري الأوروبي؟','كأس الاتحاد الأوروبي'],['أي دولة ينتمي إليها نادي إشبيلية؟','إسبانيا']],
    'الدوري الإنجليزي': [['من أول بطل للدوري الإنجليزي الممتاز؟','مانشستر يونايتد'],['ما النادي الملقب بالمدفعجية؟','أرسنال']],
    'الدوري الإسباني': [['ما النادي الذي يلعب مبارياته في ملعب سانتياغو برنابيو؟','ريال مدريد'],['ما لقب نادي أتلتيكو مدريد؟','الروخي بلانكوس']],
    'المنتخبات': [['ما المنتخب الملقب بالسامبا؟','البرازيل']],
    'الأولمبياد': [['في أي مدينة أقيمت أول دورة أولمبية حديثة؟','أثينا'],['كل كم سنة تقام الألعاب الأولمبية الصيفية عادة؟','أربع سنوات']],
    'كرة السلة': [['كم لاعبًا من الفريق الواحد يكون داخل الملعب؟','خمسة']],
    'رياضات قتالية': [['من أي بلد نشأت رياضة التايكوندو؟','كوريا']],
    'أرقام قياسية': [['من الهداف التاريخي لكأس العالم للرجال حتى نهاية نسخة 2026؟','كيليان مبابي']]
  },

  'تاريخ': {
    'الحضارات القديمة': [['ما الحضارة التي اشتهرت بالكتابة المسمارية؟','السومرية'],['ما النهر الذي قامت عليه الحضارة المصرية القديمة؟','النيل']],
    'التاريخ الإسلامي': [['من مؤسس الدولة الأموية؟','معاوية بن أبي سفيان'],['ما عاصمة الدولة العباسية؟','بغداد']],
    'تاريخ الأردن': [['ما اسم المدينة الأثرية المنحوتة في الصخر بالأردن؟','البتراء'],['في أي عام استقل الأردن؟','1946']],
    'التاريخ العربي': [['من القائد الذي حرر القدس عام 1187؟','صلاح الدين الأيوبي'],['ما عاصمة الدولة الفاطمية؟','القاهرة']],
    'الحروب والمعارك': [['في أي عام انتهت الحرب العالمية الثانية؟','1945'],['ما المعركة التي أنهت حكم نابليون نهائيًا؟','واترلو']],
    'الإمبراطوريات': [['ما المدينة التي كانت عاصمة الإمبراطورية البيزنطية؟','القسطنطينية']],
    'تاريخ أوروبا': [['في أي عام بدأت الثورة الفرنسية؟','1789']],
    'تاريخ آسيا': [['ما السلالة التي بنت معظم أجزاء سور الصين الحالي؟','سلالة مينغ']],
    'شخصيات تاريخية': [['من القائد المقدوني الذي أسس إمبراطورية واسعة؟','الإسكندر الأكبر']],
    'أحداث غيرت العالم': [['في أي عام سقط جدار برلين؟','1989']]
  },

  'عربي': {
    'النحو': [['ما إعراب كلمة المؤمنون في جملة جاء المؤمنون؟','فاعل مرفوع بالواو'],['ما علامة نصب المثنى؟','الياء']],
    'الصرف': [['ما مصدر الفعل استخرج؟','استخراج'],['ما وزن كلمة مكتوب؟','مفعول']],
    'البلاغة': [['ما نوع التشبيه في قولنا العلم نور؟','تشبيه بليغ'],['ما المحسن البديعي في الجمع بين الليل والنهار؟','طباق']],
    'الشعر الجاهلي': [['من صاحب معلقة قفا نبك؟','امرؤ القيس'],['من الشاعر الملقب بالأعشى؟','ميمون بن قيس']],
    'الشعر العباسي': [['من الشاعر المعروف بشاعر الفلاسفة؟','أبو العلاء المعري'],['من صاحب ديوان الحماسة؟','أبو تمام']],
    'الأدب العربي': [['من مؤلف كتاب البيان والتبيين؟','الجاحظ']],
    'معاني المفردات': [['ما معنى كلمة الوغى؟','الحرب']],
    'الإملاء': [['ما نوع الهمزة في كلمة استغفار؟','همزة وصل']],
    'العروض': [['من واضع علم العروض؟','الخليل بن أحمد الفراهيدي']],
    'الأمثال العربية': [['ما تكملة المثل: رجع بخفي...؟','حنين']]
  },

  'جغرافيا': {
    'عواصم العالم': [['ما عاصمة كازاخستان؟','أستانا'],['ما عاصمة أستراليا؟','كانبرا']],
    'أنهار العالم': [['ما النهر الذي يمر بمدينة بغداد؟','دجلة'],['ما أطول نهر في أوروبا؟','الفولغا']],
    'جبال وقمم': [['ما أعلى قمة في قارة أفريقيا؟','كليمنجارو'],['في أي سلسلة جبلية تقع قمة إيفرست؟','الهيمالايا']],
    'بحار ومضائق': [['ما المضيق الذي يصل البحر الأحمر بخليج عدن؟','باب المندب'],['ما المضيق الذي يفصل آسيا عن أمريكا الشمالية؟','بيرينغ']],
    'دول وحدود': [['ما الدولة التي يحدها أكبر عدد من الدول؟','الصين وروسيا بالتساوي']],
    'جزر وأرخبيلات': [['ما أكبر جزيرة في العالم؟','غرينلاند']],
    'جغرافيا عربية': [['ما أكبر دولة عربية مساحة؟','الجزائر']],
    'المناخ': [['ما اسم الرياح الموسمية التي تؤثر في جنوب آسيا؟','المونسون']],
    'الخرائط': [['ما الخط الوهمي الذي يقسم الأرض إلى نصفين شمالي وجنوبي؟','خط الاستواء']],
    'مدن ومعالم': [['في أي دولة يقع برج بيزا المائل؟','إيطاليا']]
  },

  'علوم': {
    'الفيزياء': [['ما وحدة قياس المقاومة الكهربائية؟','الأوم'],['ما اسم القانون الذي يربط الجهد والتيار والمقاومة؟','قانون أوم']],
    'الكيمياء': [['ما العدد الذري للكربون؟','6'],['ما الرمز الكيميائي للصوديوم؟','Na']],
    'الأحياء': [['ما العضية المسؤولة عن إنتاج معظم طاقة الخلية؟','الميتوكوندريا'],['ما المادة الوراثية الأساسية في الكائنات الحية؟','DNA']],
    'الفضاء والفلك': [['ما أقرب نجم إلى الأرض بعد الشمس؟','بروكسيما قنطورس'],['ما اسم المجرة التي تقع فيها المجموعة الشمسية؟','درب التبانة']],
    'جسم الإنسان': [['ما أكبر عضو داخلي في جسم الإنسان؟','الكبد'],['ما الجزء المسؤول عن تنظيم التوازن؟','المخيخ']],
    'الأرض والجيولوجيا': [['ما الطبقة الخارجية الصلبة للأرض؟','القشرة الأرضية']],
    'الاختراعات': [['من يُنسب إليه اختراع الهاتف؟','ألكسندر غراهام بيل']],
    'التكنولوجيا': [['ماذا تعني CPU؟','وحدة المعالجة المركزية']],
    'علم الحيوان': [['ما الثديي الوحيد القادر على الطيران الحقيقي؟','الخفاش']],
    'العلوم العامة': [['ما الغاز الأكثر وفرة في الغلاف الجوي للأرض؟','النيتروجين'],['ما سرعة الضوء التقريبية في الفراغ بالكيلومتر في الثانية؟','300 ألف']]
  }
};

const categoryIcons = {
  'إسلاميات': '☪️', 'ألغاز ومضحكات': '🧩', 'رياضة': '⚽', 'تاريخ': '🏛️',
  'عربي': '📜', 'جغرافيا': '🌍', 'علوم': '🔬'
};

// تصحيح الأسئلة المحفوظة مسبقاً: [السؤال القديم]: [القسم، الحزمة، رقم السؤال]
const oldQuestions = {
  'من صاحب الرقم القياسي العالمي في عدد أهداف كأس العالم؟': ['رياضة','أرقام قياسية',0],
  'في أي مدينة يقع برج بيزا المائل؟': ['جغرافيا','مدن ومعالم',0],
  'من أول لاعب فاز بالكرة الذهبية خمس مرات؟': ['رياضة','كرة القدم',0],
  'ما العدد الذي إذا قسمته على نصفه كان الناتج 2؟': ['ألغاز ومضحكات','ألغاز صعبة',0],
  'ما الغزوة التي وقعت في السنة الخامسة للهجرة؟': ['إسلاميات','الغزوات',1],
  'لماذا لا يستطيع الإنسان أن يعطس وعيناه مفتوحتان بسهولة؟': ['ألغاز ومضحكات','أسئلة مضحكة',0],
  'ما الدولة التي تحدها أكبر عدد من الدول؟': ['جغرافيا','دول وحدود',0]
};

cats.forEach((cat, ci) => {
  const bundles = seedQuestions[cat.name] || {};
  cat.bundles.forEach((bundle, bi) => {
    const questions = bundles[bundle.name] || [];

    if (!bundle.questions.length && questions.length) {
      bundle.questions = questions.map(([q, a]) => ({ q, a }));
    }

    bundle.questions.forEach(question => {
      const place = oldQuestions[question.q];
      if (place) {
        const [c, b, i] = place;
        [question.q, question.a] = seedQuestions[c][b][i];
      }
    });

    if (!bundle.image || (bundle.image.startsWith('data:image/svg') && !bundle.image.endsWith('svg%3E'))) {
      const hue = (ci * 47 + bi * 19) % 360;
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="hsl(${hue},65%,25%)"/><stop offset="1" stop-color="hsl(${(hue+45)%360},70%,12%)"/></linearGradient></defs><rect width="600" height="400" rx="28" fill="url(#g)"/><circle cx="300" cy="200" r="115" fill="white" opacity=".10"/><text x="300" y="245" font-size="125" text-anchor="middle">${categoryIcons[cat.name] || '⭐'}</text></svg>`;
      bundle.image = 'data:image/svg+xml,' + encodeURIComponent(svg);
    }
  });
});

function phase(r, p) {
  r.phase = p;
  r.end = T[p] ? Date.now() + T[p] * 1000 : 0;
}

function selectedBundles(player) {
  const ids = new Set(player.bundleIds || []);
  return cats
    .flatMap(c => c.bundles.map(b => ({ ...b, catName: c.name })))
    .filter(b => ids.has(b.id));
}

function nextRound(r) {
  if (r.round >= ROUNDS) return phase(r, 'over');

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
  let pool = selectedBundles(r.players[r.chooser]).filter(b => b.questions.length);

  // إذا حُذفت باقات اللاعب أثناء اللعب، نختار من كل الباقات حتى لا تتعلق اللعبة
  if (!pool.length) {
    pool = cats
      .flatMap(c => c.bundles.map(b => ({ ...b, catName: c.name })))
      .filter(b => b.questions.length);
  }

  if (!pool.length) fail('لا توجد أسئلة');

  const all = pool.flatMap(b => b.questions.map(q => ({ q, b })));
  let candidates = all.filter(({ q, b }) => !r.used.has(b.id + '|' + q.q));

  if (!candidates.length) {
    r.used.clear();
    candidates = all;
  }

  const chosen = candidates[crypto.randomInt(candidates.length)];

  r.q = chosen.q;
  r.cat = chosen.b.catName;
  r.bundleName = chosen.b.name;
  r.used.add(chosen.b.id + '|' + chosen.q.q);

  phase(r, 'write');
}

function toVote(r) {
  const m = new Map([[norm(r.q.a), { text: r.q.a, by: [], truth: true }]]);

  for (const [p, t] of Object.entries(r.lies)) {
    const k = norm(t);
    if (!m.has(k)) m.set(k, { text: t, by: [] });
    m.get(k).by.push(+p);
  }

  r.opts = [...m.values()]
    .map(o => [Math.random(), o])
    .sort((a, b) => a[0] - b[0])
    .map(x => x[1]);

  phase(r, 'vote');
}

function reveal(r) {
  const add = (p, n) => {
    r.players[p].score += n;
    r.gain[p] = (r.gain[p] || 0) + n;
  };

  for (const [p, k] of Object.entries(r.votes)) {
    const o = r.opts[k];
    if (o?.truth) add(+p, 4);
    else o?.by.forEach(a => add(a, 1));
  }

  phase(r, 'reveal');
}

function tick(r) {
  const n = r.players.length;
  const late = r.end && Date.now() > r.end;

  if (r.phase === 'pick' && late) pick(r);
  else if (r.phase === 'write' && (late || Object.keys(r.lies).length === n)) toVote(r);
  else if (r.phase === 'vote' && (late || Object.keys(r.votes).length === n)) reveal(r);
  else if (r.phase === 'reveal' && late) nextRound(r);
}

function view(r, i) {
  const v = {
    code: r.code,
    phase: r.phase,
    me: i,
    round: r.round,
    rounds: ROUNDS,
    chooser: r.chooser,
    players: r.players.map(p => ({
      name: p.name,
      score: p.score,
      selected: (p.bundleIds || []).length,
      confirmed: !!p.confirmed
    })),
    time: r.end ? Math.max(0, Math.ceil((r.end - Date.now()) / 1000)) : 0
  };

  if (r.phase === 'setup') {
    v.cats = cats.map(c => ({
      id: c.id,
      name: c.name,
      bundles: c.bundles.map(b => ({
        id: b.id,
        name: b.name,
        image: b.image || '',
        questions: b.questions.length
      }))
    }));
    v.selectedBundles = r.players[i].bundleIds || [];
    v.confirmed = !!r.players[i].confirmed;
    v.maxBundles = MAX_BUNDLES;
  }

  if (r.q) {
    v.question = r.q.q;
    v.cat = r.cat;
    v.bundleName = r.bundleName;
  }

  if (r.phase === 'write') {
    v.mine = r.lies[i] ?? null;
    v.done = Object.keys(r.lies).length;
  }

  if (r.phase === 'vote') {
    v.options = r.opts.map((o, k) => ({ k, text: o.text, own: o.by.includes(i) }));
    v.mine = r.votes[i] ?? null;
    v.done = Object.keys(r.votes).length;
  }

  if (r.phase === 'reveal') {
    v.options = r.opts.map((o, k) => ({
      text: o.text,
      truth: !!o.truth,
      by: o.by,
      voters: Object.keys(r.votes).filter(p => r.votes[p] === k).map(Number)
    }));
    v.gain = r.gain;
  }

  return v;
}

function api(url, b) {
  if (url === '/api/create' || url === '/api/join') {
    const name = clean(b.name, 16);
    if (!name) fail('اكتب اسمك');

    let r;

    if (url === '/api/create') {
      for (const [k, x] of rooms) {
        if (Date.now() - x.seen > 6 * 36e5) rooms.delete(k);
      }
      if (rooms.size >= 200) fail('الخادم ممتلئ', 503);

      let code;
      do {
        code = String(crypto.randomInt(10000, 100000));
      } while (rooms.has(code));

      r = { code, players: [], phase: 'lobby', round: 0, end: 0, used: new Set(), seen: Date.now() };
      rooms.set(code, r);
    } else {
      r = rooms.get(norm(b.code));

      if (!r) fail('الغرفة غير موجودة', 404);
      if (r.phase !== 'lobby') fail('بدأت اللعبة بالفعل');
      if (r.players.length >= MAX) fail('الغرفة ممتلئة');
      if (r.players.some(p => norm(p.name) === norm(name))) fail('الاسم مستخدم');
    }

    const token = uid();
    r.players.push({ name, token, score: 0, bundleIds: [], confirmed: false });

    return { code: r.code, token };
  }

  const r = rooms.get(String(b.code));
  if (!r) fail('الغرفة غير موجودة', 404);

  const i = r.players.findIndex(p => p.token === b.token);
  if (i < 0) fail('غير مصرح', 403);

  r.seen = Date.now();
  tick(r);

  const need = p => {
    if (r.phase !== p) fail('انتهت هذه المرحلة');
  };

  if (url === '/api/start') {
    if (i !== 0) fail('المضيف فقط يبدأ', 403);
    if (r.phase !== 'lobby') fail('اللعبة جارية');
    if (r.players.length < MIN) fail('لا يوجد لاعبون');
    phase(r, 'setup');

  } else if (url === '/api/selectPackage') {
    need('setup');

    const p = r.players[i];
    if (p.confirmed) fail('ألغِ التأكيد أولاً لتعديل اختياراتك');

    const id = String(b.bundleId || '');
    const bundle = cats.flatMap(c => c.bundles).find(x => x.id === id);

    if (!bundle) fail('الباقة غير موجودة');
    if (!bundle.questions.length) fail('هذه الباقة لا تحتوي على أسئلة بعد');

    if (p.bundleIds.includes(id)) {
      p.bundleIds = p.bundleIds.filter(x => x !== id);
    } else {
      if (p.bundleIds.length >= MAX_BUNDLES) fail('تقدر تختار 7 باقات فقط');
      p.bundleIds.push(id);
    }

  } else if (url === '/api/confirmPackages') {
    need('setup');

    const p = r.players[i];
    if (p.bundleIds.length !== MAX_BUNDLES) fail('اختَر 7 باقات بالضبط');

    p.confirmed = !p.confirmed;

    if (r.players.every(x => x.confirmed)) {
      r.players.forEach(x => x.score = 0);
      r.used.clear();
      r.round = 0;
      nextRound(r);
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
    const o = Number.isInteger(k) ? r.opts[k] : undefined;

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

    const next = b.cats.map(c => ({
      id: clean(c.id, 40) || uid(),
      name: clean(c.name, 30) || fail('اسم القائمة مطلوب'),
      bundles: (c.bundles || []).map(x => ({
        id: clean(x.id, 40) || uid(),
        name: clean(x.name, 50) || fail('اسم الباقة مطلوب'),
        image: clean(x.image, IMG_MAX),
        questions: (x.questions || []).map(q => ({
          q: clean(q.q, 200) || fail('السؤال فارغ'),
          a: clean(q.a, 60) || fail('الإجابة فارغة')
        }))
      }))
    }));

    fs.writeFileSync(DB + '.tmp', JSON.stringify(next, null, 1));
    fs.renameSync(DB + '.tmp', DB);
    cats = next;
  }

  return { cats };
}

http.createServer((req, res) => {
  const url = req.url.split('?')[0];

  const send = (s, d, t = 'application/json') => {
    res.writeHead(s, {
      'Content-Type': t + '; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff'
    });
    res.end(d);
  };

  if (req.method === 'GET') {
    const f = { '/': 'index.html', '/admin': 'admin.html' }[url];

    try {
      return f
        ? send(200, fs.readFileSync(path.join(__dirname, f)), 'text/html')
        : send(404, '404', 'text/plain');
    } catch (e) {
      return send(500, 'تعذر تحميل الصفحة', 'text/plain');
    }
  }

  const chunks = [];
  let size = 0;

  req.on('data', c => {
    size += c.length;
    if (size > 2e6) req.destroy();
    else chunks.push(c);
  });

  req.on('end', () => {
    try {
      const b = JSON.parse(Buffer.concat(chunks).toString() || '{}');
      const out = url === '/api/admin'
        ? admin(b, decodeURIComponent(req.headers['x-key'] || ''))
        : api(url, b);

      send(200, JSON.stringify(out));
    } catch (e) {
      send(e.s || 400, JSON.stringify({ error: e.s ? e.message : 'طلب غير صالح: ' + e.message }));
    }
  });

}).listen(PORT, () => console.log('فِطنة تعمل على المنفذ ' + PORT));
