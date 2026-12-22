
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const PASS = process.env.ADMIN_PASSWORD || '';
const DB = process.env.DATA_FILE || path.join(__dirname, 'data.json');

const MIN = 1, MAX = 6, ROUNDS = 10, MAX_BUNDLES = 7;
const T = { pick: 30, write: 60, vote: 30, reveal: 20 };

const CHARACTERS = [
  '🦅','🐺','🦁','🐎','🦊','🐼',
  '🐯','🐸','🐉','🦉','🐻','🐬'
];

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

function makeDefaults(){
  return presets.map(([name,names])=>({
    id:uid(),
    name,
    bundles:names.map(bundleName=>({
      id:uid(),
      name:bundleName,
      image:'',
      questions:[]
    }))
  }));
}

let cats=[];

try{
  const data=JSON.parse(fs.readFileSync(DB,'utf8'));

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

}catch(e){
  if(e.code!=='ENOENT')throw e;
  cats=makeDefaults();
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
  if(r.round>=ROUNDS){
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

  const pool=selectedBundles(p)
    .filter(b=>b.questions.length);

  if(!pool.length){
    fail('لا توجد أسئلة في الباقات التي اختارها اللاعب');
  }

  let candidates=pool.flatMap(b=>
    b.questions
      .filter(q=>!r.used.has(b.id+'|'+q.q))
      .map(q=>({q,b}))
  );

  if(!candidates.length){
    r.used.clear();

    candidates=pool.flatMap(b=>
      b.questions.map(q=>({q,b}))
    );
  }

  const chosen=candidates[crypto.randomInt(candidates.length)];

  r.q=chosen.q;
  r.cat=chosen.b.catName;
  r.bundleName=chosen.b.name;

  r.used.add(chosen.b.id+'|'+chosen.q.q);

  phase(r,'write');
}

function toVote(r){
  const m=new Map([
    [norm(r.q.a),{
      text:r.q.a,
      by:[],
      truth:true
    }]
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

    if(o?.truth){
      add(+p,4);
    }else{
      o?.by.forEach(a=>add(a,1));
    }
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
  }else if(r.phase==='reveal'&&late){
    nextRound(r);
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

    time:r.end
      ?Math.max(0,Math.ceil((r.end-Date.now())/1000))
      :0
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
    v.options=r.opts.map(o=>({
      text:o.text,
      truth:!!o.truth,
      by:o.by,
      voters:Object.keys(r.votes)
        .filter(p=>r.votes[p]===r.opts.indexOf(o))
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

      if(rooms.size>=200){
        fail('الخادم ممتلئ',503);
      }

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
    if(i!==0){
      fail('المضيف فقط يستطيع طرد اللاعبين',403);
    }

    const target=Number(b.target);

    if(!Number.isInteger(target)||
      target<1||
      target>=r.players.length){
      fail('لا يمكن طرد هذا اللاعب');
    }

    r.players.splice(target,1);

    const remapIndex=n=>
      n===target?-1:(n>target?n-1:n);

    const remapMap=obj=>
      Object.fromEntries(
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
      by:(o.by||[])
        .map(remapIndex)
        .filter(n=>n>=0)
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
        Object.entries(r.votes)
          .flatMap(([pl,k])=>
            keyMap.has(k)
              ?[[pl,keyMap.get(k)]]
              :[]
          )
      );
    }

    if(r.phase==='setup'&&r.players.every(p=>p.confirmed)){
      r.players.forEach(p=>p.confirmed=false);
    }

    if(r.phase==='lobby'){
      r.players.forEach(p=>p.ready=false);
    }

  }else if(url==='/api/skip'){
    if(i!==0){
      fail('المضيف فقط يستطيع تخطي المرحلة',403);
    }

    if(r.phase==='pick'){
      pick(r);
    }else if(r.phase==='write'){
      toVote(r);
    }else if(r.phase==='vote'){
      reveal(r);
    }else if(r.phase==='reveal'){
      nextRound(r);
    }else{
      fail('لا يمكن تخطي هذه المرحلة');
    }

  }else if(url==='/api/ready'){
    need('lobby');
    r.players[i].ready=!r.players[i].ready;

  }else if(url==='/api/character'){
    need('lobby');

    const ch=String(b.character||'');

    if(!CHARACTERS.includes(ch)){
      fail('الشخصية غير متاحة');
    }

    if(r.players.some((p,j)=>
      j!==i&&p.character===ch
    )){
      fail('هذه الشخصية اختارها لاعب آخر');
    }

    r.players[i].character=ch;

  }else if(url==='/api/start'){
    if(i!==0)fail('المضيف فقط يبدأ',403);
    if(r.phase!=='lobby')fail('اللعبة جارية');
    if(r.players.length<MIN)fail('لا يوجد لاعبون');

    if(!r.players.every(p=>p.ready)){
      fail('لازم كل اللاعبين يعلنوا استعدادهم أولاً');
    }

    phase(r,'setup');

  }else if(url==='/api/selectPackage'){
    need('setup');

    const p=r.players[i];

    if(p.confirmed){
      fail('ألغِ التأكيد أولاً لتعديل اختياراتك');
    }

    const id=String(b.bundleId||'');

    const bundle=cats
      .flatMap(c=>c.bundles)
      .find(x=>x.id===id);

    if(!bundle)fail('الباقة غير موجودة');
    if(!bundle.questions.length){
      fail('هذه الباقة لا تحتوي على أسئلة بعد');
    }

    p.bundleIds=p.bundleIds||[];

    if(p.bundleIds.includes(id)){
      p.bundleIds=p.bundleIds.filter(x=>x!==id);
    }else{
      if(p.bundleIds.length>=MAX_BUNDLES){
        fail('تقدر تختار 7 باقات فقط');
      }

      p.bundleIds.push(id);
    }

  }else if(url==='/api/confirmPackages'){
    need('setup');

    const p=r.players[i];

    if((p.bundleIds||[]).length!==MAX_BUNDLES){
      fail('اختَر 7 باقات بالضبط');
    }

    p.confirmed=!p.confirmed;

    if(r.players.every(x=>x.confirmed)){
      r.players.forEach(x=>x.score=0);
      r.used.clear();
      r.round=0;
      nextRound(r);
    }

  }else if(url==='/api/pick'){
    need('pick');

    if(i!==r.chooser){
      fail('ليس دورك',403);
    }

    pick(r);

  }else if(url==='/api/lie'){
    need('write');

    const t=clean(b.text,60);

    if(!t)fail('اكتب إجابة');

    if(norm(t)===norm(r.q.a)){
      fail('هذه هي الإجابة الصحيحة! اكتب إجابة مضللة');
    }

    r.lies[i]=t;

  }else if(url==='/api/vote'){
    need('vote');

    const o=r.opts[b.k];

    if(!o||o.by.includes(i)){
      fail('لا يمكنك اختيار هذا');
    }

    if(r.votes[i]!==undefined){
      fail('صوّت بالفعل');
    }

    r.votes[i]=b.k;

  }else if(url!=='/api/state'){
    fail('غير موجود',404);
  }

  tick(r);

  return view(r,i);
}

function admin(b,key){
  if(!PASS){
    fail('لم تُضبط ADMIN_PASSWORD على الخادم',503);
  }

  const h=s=>crypto.createHash('sha256')
    .update(String(s))
    .digest();

  if(!crypto.timingSafeEqual(h(key),h(PASS))){
    fail('كلمة المرور خاطئة',401);
  }

  if(b.cats){
    if(!Array.isArray(b.cats)){
      fail('بيانات غير صالحة');
    }

    const next=b.cats.map(c=>({
      id:clean(c.id,40)||uid(),
      name:clean(c.name,30)||fail('اسم القائمة مطلوب'),

      bundles:(c.bundles||[]).map(x=>({
        id:clean(x.id,40)||uid(),
        name:clean(x.name,50)||fail('اسم الباقة مطلوب'),
        image:clean(x.image,500),

        questions:(x.questions||[]).map(q=>({
          q:clean(q.q,200)||fail('السؤال فارغ'),
          a:clean(q.a,60)||fail('الإجابة فارغة')
        }))
      }))
    }));

    fs.writeFileSync(
      DB+'.tmp',
      JSON.stringify(next,null,1)
    );

    fs.renameSync(DB+'.tmp',DB);

    cats=next;
  }

  return {cats};
}

http.createServer((req,res)=>{
  const url=req.url.split('?')[0];

  const send=(s,d,t='application/json')=>{
    res.writeHead(s,{
      'Content-Type':t+'; charset=utf-8',
      'Cache-Control':'no-store',
      'X-Content-Type-Options':'nosniff'
    });

    res.end(d);
  };

  if(req.method==='GET'){
    const f={
      '/':'index.html',
      '/admin':'admin.html'
    }[url];

    try{
      return f
        ?send(200,fs.readFileSync(path.join(__dirname,f)),'text/html')
        :send(404,'404','text/plain');
    }catch(e){
      return send(500,'تعذر تحميل الصفحة','text/plain');
    }
  }

  const chunks=[];
  let size=0;

  req.on('data',c=>{
    size+=c.length;

    if(size>2e6){
      req.destroy();
    }else{
      chunks.push(c);
    }
  });

  req.on('end',()=>{
    try{
      const b=JSON.parse(
        Buffer.concat(chunks).toString()||'{}'
      );

      const out=url==='/api/admin'
        ?admin(b,decodeURIComponent(req.headers['x-key']||''))
        :api(url,b);

      send(200,JSON.stringify(out));

    }catch(e){
      send(
        e.s||400,
        JSON.stringify({
          error:e.s?e.message:'طلب غير صالح: '+e.message
        })
      );
    }
  });

}).listen(PORT,()=>{
  console.log('فِطنة تعمل على المنفذ '+PORT);
});
