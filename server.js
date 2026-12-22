const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const PASS = process.env.ADMIN_PASSWORD || '';
const DB = process.env.DATA_FILE || path.join(__dirname, 'data.json');

const MIN = 1, MAX = 6, ROUNDS = 10, MAX_BUNDLES = 7;
const INFINITE_ROUNDS = false; // اجعلها true إذا أردت استمرار الجولات بلا نهاية
const T = { pick: 30, write: 60, vote: 30, reveal: 0 };
const CHARACTERS = ['🦅','🐺','🦁','🐎','🦊','🐼','🐯','🐸','🐉','🦉','🐻','🐬'];

const rooms = new Map();
const uid = () => crypto.randomUUID();
const clean = (s,n) => String(s ?? '').trim().slice(0,n);
const norm = s => String(s)
  .replace(/[\u064B-\u065F\u0640]/g,'')
  .replace(/[أإآ]/g,'ا')
  .replace(/ة/g,'ه')
  .replace(/ى/g,'ي')
  .replace(/\s+/g,' ')
  .trim()
  .toLowerCase();

const fail = (m,s=400) => {
  throw Object.assign(new Error(m),{s});
};

const presets = [
  ['إسلاميات',['القرآن الكريم','السيرة النبوية','الأنبياء والرسل','الصحابة','العبادات','الفقه','الأحاديث','التاريخ الإسلامي','شخصيات إسلامية','معلومات دينية']],
  ['ألغاز ومضحكات',['ألغاز سهلة','ألغاز صعبة','ذكاء وتركيز','خمن الشيء','أمثال شعبية','مواقف مضحكة','أسئلة خداعية','كلمات ومعاني','من أنا؟','تحديات سريعة']],
  ['رياضة',['كرة القدم','كأس العالم','الدوريات','المنتخبات','لاعبون مشهورون','رياضات متنوعة','أولمبياد','قوانين الرياضة','أندية عربية','معلومات رياضية']],
  ['تاريخ',['تاريخ الأردن','التاريخ العربي','الحضارات القديمة','التاريخ الإسلامي','الحروب والمعارك','شخصيات تاريخية','الدولة العثمانية','التاريخ الأوروبي','تاريخ العالم','اختراعات واكتشافات']],
  ['عربي',['النحو','الصرف','البلاغة','الشعر','الأدب العربي','معاني الكلمات','الإملاء','الشعراء','الأمثال','اللغة العربية']],
  ['جغرافيا',['دول وعواصم','أنهار وبحار','جبال وبراكين','قارات ومحيطات','أعلام الدول','مدن عربية','مناخ وطقس','حدود ومساحات','معالم عالمية','خرائط ومواقع']],
  ['علوم',['جسم الإنسان','الفضاء والكواكب','الفيزياء','الكيمياء','الأحياء','الحيوانات','النباتات','الاختراعات','الطاقة','علوم عامة']]
];

const STARTER_BANK = {
  'القرآن الكريم': [
    { q: 'ما أطول سورة في القرآن الكريم؟', a: 'البقرة' },
    { q: 'ما السورة التي تُعرف بقلب القرآن؟', a: 'يس' },
    { q: 'كم عدد سور القرآن الكريم؟', a: '114' }
  ],
  'السيرة النبوية': [
    { q: 'ما اسم ناقة النبي ﷺ يوم الهجرة؟', a: 'القصواء' },
    { q: 'في أي عام وقعت غزوة بدر؟', a: '2 هـ' }
  ],
  'تاريخ الأردن': [
    { q: 'ما المدينة الأردنية الملقبة بالمدينة الوردية؟', a: 'البتراء' },
    { q: 'ما اسم قلعة عجلون التاريخية الأخرى؟', a: 'قلعة الربض' }
  ],
  'دول وعواصم': [
    { q: 'ما عاصمة الأردن؟', a: 'عمان' },
    { q: 'ما عاصمة اليابان؟', a: 'طوكيو' }
  ],
  'كرة القدم': [
    { q: 'كم عدد لاعبي فريق كرة القدم داخل الملعب؟', a: '11' },
    { q: 'أي منتخب فاز بكأس العالم 2022؟', a: 'الأرجنتين' }
  ]
};

function makeDefaults(){
  return presets.map(([name,names])=>({
    id:uid(),
    name,
    bundles:names.map(bundleName=>({
      id:uid(),
      name:bundleName,
      image:'',
      questions:[...(STARTER_BANK[bundleName]||[])]
    }))
  }));
}

function seedEmptyBundles(list){
  for(const c of list){
    for(const b of (c.bundles||[])){
      if(!b.questions || !b.questions.length){
        b.questions = [...(STARTER_BANK[b.name]||[])];
      }
    }
  }
}

let cats=[];

try{
  const data=JSON.parse(fs.readFileSync(DB,'utf8'));

  if(!Array.isArray(data))throw new Error('ملف البيانات غير صالح');

  cats=data.map(c=>({
    id:c.id||uid(),
    name:c.name,
    bundles:(c.bundles||[
      {id:uid(),name:'الباقة القديمة',questions:c.questions||[]}
    ]).map(b=>({
      id:b.id||uid(),
      name:b.name||'باقة جديدة',
      image:clean(b.image,500),
      questions:(b.questions||[]).map(q=>({
        q:clean(q.q,200),
        a:clean(q.a,60)
      }))
    }))
  }));
  seedEmptyBundles(cats);

}catch(e){
  if(e.code!=='ENOENT')throw e;
  cats=makeDefaults();
}

function generateInfiniteQuestion(bundle, used){
  const pickRand = arr => arr[crypto.randomInt(arr.length)];

  const generators = [
    () => {
      const start = crypto.randomInt(2, 25);
      const step = crypto.randomInt(2, 9);
      const seq = [start, start+step, start+step*2, start+step*3];
      return {
        q: `أكمل المتتابعة العددية: ${seq.join('، ')}، ؟`,
        a: String(start+step*4)
      };
    },
    () => {
      const a = crypto.randomInt(12, 90);
      const b = crypto.randomInt(5, 40);
      const mul = crypto.randomInt(2, 12);
      return {
        q: `ما ناتج (${a} + ${b}) × ${mul} - ${b}؟`,
        a: String((a+b)*mul - b)
      };
    },
    () => {
      const hours = crypto.randomInt(2, 12);
      return {
        q: `كم دقيقة في ${hours} ساعات؟`,
        a: String(hours * 60)
      };
    },
    () => {
      const pairs = [
        ['شيء يكتب ولا يقرأ، ما هو؟', 'القلم'],
        ['ما الشيء الذي كلما زاد نقص؟', 'العمر'],
        ['ما الشيء الذي له أسنان ولا يعض؟', 'المشط'],
        ['ما الشيء الذي يمشي بلا رجلين ويدخل الأذنين؟', 'الصوت']
      ];
      const [q, a] = pickRand(pairs);
      return { q, a };
    }
  ];

  for(let attempt=0; attempt<25; attempt++){
    const item = pickRand(generators)();
    const key = `gen|${bundle.id}|${norm(item.q)}`;
    if(!used.has(key)){
      used.add(key);
      return { q: clean(item.q,200), a: clean(item.a,60), generated: true };
    }
  }

  const half = crypto.randomInt(500, 500000);
  return {
    q: `تحدي سريع (${bundle.name}): ما ضعف العدد ${half}؟`,
    a: String(half * 2),
    generated: true
  };
}

function phase(r,p){
  r.phase=p;
  r.end=T[p]?Date.now()+T[p]*1000:0;
}

function selectedBundles(player){
  const ids=new Set(player.bundleIds||[]);

  return cats.flatMap(c=>
    c.bundles.map(b=>({...b,catName:c.name}))
  ).filter(b=>ids.has(b.id));
}

function nextRound(r){
  if(!INFINITE_ROUNDS && r.round>=ROUNDS){
    phase(r,'over');
    return;
  }

  r.round++;
  r.chooser=(r.round-1)%r.players.length;
  r.q=null;
  r.lies={};
  r.votes={};
  r.gain={};
  r.opts=[];

  phase(r,'pick');
}

function pick(r){
  const p=r.players[r.chooser];
  const pool=selectedBundles(p);

  if(!pool.length)fail('اختر باقة واحدة على الأقل');

  if(!r.used)r.used=new Set();

  const withQuestions = pool.filter(b=>b.questions.length);
  let candidates = withQuestions.flatMap(b=>
    b.questions
      .filter(q=>!r.used.has(b.id+'|'+norm(q.q)))
      .map(q=>({q,b}))
  );

  if(!candidates.length){
    const chosenBundle = pool[crypto.randomInt(pool.length)];
    const genQ = generateInfiniteQuestion(chosenBundle, r.used);
    r.q = genQ;
    r.cat = chosenBundle.catName;
    r.bundleName = chosenBundle.name;
    phase(r,'write');
    return;
  }

  const chosen=candidates[crypto.randomInt(candidates.length)];

  r.q=chosen.q;
  r.cat=chosen.b.catName;
  r.bundleName=chosen.b.name;

  r.used.add(chosen.b.id+'|'+norm(chosen.q.q));

  phase(r,'write');
}

function toVote(r){
  const m=new Map([
    [norm(r.q.a),{text:r.q.a,by:[],truth:true}]
  ]);

  for(const [p,t] of Object.entries(r.lies)){
    const k=norm(t);

    if(!m.has(k)){
      m.set(k,{text:t,by:[]});
    }

    m.get(k).by.push(+p);
  }

  r.opts=[...m.values()]
    .map(o=>[Math.random(),o])
    .sort((a,b)=>a[0]-b[0])
    .map(x=>x[1]);

  phase(r,'vote');
}

function reveal(r){
  const add=(p,n)=>{
    r.players[p].score+=n;
    r.gain[p]=(r.gain[p]||0)+n;
  };

  for(const [p,k] of Object.entries(r.votes)){
    const o=r.opts[k];

    if(o?.truth)add(+p,4);
    else if(o)o.by.forEach(a=>add(a,1));
  }

  phase(r,'reveal');
}

function tick(r){
  const n=r.players.length;
  const late=r.end&&Date.now()>r.end;

  if(r.phase==='pick'&&late){
    pick(r);
  }else if(r.phase==='write'&&
    (late||Object.keys(r.lies).length===n)){
    toVote(r);
  }else if(r.phase==='vote'&&
    (late||Object.keys(r.votes).length===n)){
    reveal(r);
  }
}

function view(r,i){
  const v={
    code:r.code,
    phase:r.phase,
    me:i,
    round:r.round,
    rounds:ROUNDS,
    chooser:r.chooser,

    players:r.players.map(p=>({
      name:p.name,
      score:p.score,
      selected:(p.bundleIds||[]).length,
      confirmed:!!p.confirmed,
      ready:!!p.ready,
      character:p.character||'🙂'
    })),

    isHost:i===0,
    allReady:r.players.every(p=>p.ready),
    characters:CHARACTERS,
    time:r.end?Math.max(0,Math.ceil((r.end-Date.now())/1000)):0
  };

  if(r.phase==='setup'){
    v.cats=cats.map(c=>({
      id:c.id,
      name:c.name,
      bundles:c.bundles.map(b=>({
        id:b.id,
        name:b.name,
        image:b.image||'',
        questions:b.questions.length
      }))
    }));

    v.selectedBundles=r.players[i].bundleIds||[];
    v.confirmed=!!r.players[i].confirmed;
    v.maxBundles=MAX_BUNDLES;
  }

  if(r.q){
    v.question=r.q.q;
    v.cat=r.cat;
    v.bundleName=r.bundleName;
  }

  if(r.phase==='write'){
    v.mine=r.lies[i]??null;
    v.done=Object.keys(r.lies).length;
  }

  if(r.phase==='vote'){
    v.options=r.opts.map((o,k)=>({
      k,
      text:o.text,
      own:o.by.includes(i)
    }));

    v.mine=r.votes[i]??null;
    v.done=Object.keys(r.votes).length;
  }

  if(r.phase==='reveal'){
    v.options=r.opts.map((o,k)=>({
      text:o.text,
      truth:!!o.truth,
      by:o.by,
      voters:Object.keys(r.votes)
        .filter(p=>r.votes[p]===k)
        .map(Number)
    }));

    v.gain=r.gain;
  }

  return v;
}

function api(url,b){
  if(url==='/api/create'||url==='/api/join'){
    const name=clean(b.name,16);

    if(!name)fail('اكتب اسمك');

    let r;

    if(url==='/api/create'){
      for(const [k,x] of rooms){
        if(Date.now()-x.seen>6*36e5){
          rooms.delete(k);
        }
      }

      if(rooms.size>=200)fail('الخادم ممتلئ',503);

      let code;

      do{
        code=String(crypto.randomInt(10000,100000));
      }while(rooms.has(code));

      r={
        code,
        players:[],
        phase:'lobby',
        round:0,
        end:0,
        used:new Set(),
        seen:Date.now()
      };

      rooms.set(code,r);

    }else{
      r=rooms.get(norm(b.code));

      if(!r)fail('الغرفة غير موجودة',404);
      if(r.phase!=='lobby')fail('بدأت اللعبة بالفعل');
      if(r.players.length>=MAX)fail('الغرفة ممتلئة');

      if(r.players.some(p=>norm(p.name)===norm(name))){
        fail('الاسم مستخدم');
      }
    }

    const token=uid();

    r.players.push({
      name,
      token,
      score:0,
      bundleIds:[],
      confirmed:false,
      ready:false,
      character:CHARACTERS[r.players.length%CHARACTERS.length]
    });

    if(r.players.length>1){
      r.players.forEach(p=>p.ready=false);
    }

    return {code:r.code,token};
  }

  const r=rooms.get(String(b.code));

  if(!r)fail('الغرفة غير موجودة',404);

  const i=r.players.findIndex(p=>p.token===b.token);

  if(i<0)fail('غير مصرح',403);

  r.seen=Date.now();

  tick(r);

  const need=p=>{
    if(r.phase!==p)fail('انتهت هذه المرحلة');
  };

  if(url==='/api/kick'){
    if(i!==0)fail('المضيف فقط يستطيع طرد اللاعبين',403);

    const target=Number(b.target);

    if(!Number.isInteger(target)||target<1||target>=r.players.length){
      fail('لا يمكن طرد هذا اللاعب');
    }

    r.players.splice(target,1);

    const remapIndex=n=>
      n===target?-1:(n>target?n-1:n);

    const remapMap=obj=>Object.fromEntries(
      Object.entries(obj||{}).flatMap(([k,v])=>{
        const n=remapIndex(Number(k));
        return n<0?[]:[[n,v]];
      })
    );

    r.lies=remapMap(r.lies);
    r.votes=remapMap(r.votes);
    r.gain=remapMap(r.gain);

    r.opts=(r.opts||[]).map(o=>({
      ...o,
      by:(o.by||[]).map(remapIndex).filter(n=>n>=0)
    }));

    if(r.chooser!==undefined){
      r.chooser=remapIndex(r.chooser);
    }

    if(r.chooser<0&&r.phase==='pick'){
      r.chooser=0;
    }

    if(r.phase==='vote'){
      const keep=r.opts
        .map((o,k)=>({o,k}))
        .filter(x=>x.o.truth||x.o.by.length);

      const keyMap=new Map(
        keep.map((x,n)=>[x.k,n])
      );

      r.opts=keep.map(x=>x.o);

      r.votes=Object.fromEntries(
        Object.entries(r.votes).flatMap(([pl,k])=>
          keyMap.has(k)?[[pl,keyMap.get(k)]