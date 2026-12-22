const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const PORT=process.env.PORT||3000, PASS=process.env.ADMIN_PASSWORD||'';
const DB=process.env.DATA_FILE||path.join(__dirname,'data.json');
const MIN=4,MAX=6,ROUNDS=8,T={pick:30,write:60,vote:30,reveal:20};
const rooms=new Map();
let cats=[];
try{cats=JSON.parse(fs.readFileSync(DB,'utf8'))}catch(e){
 if(e.code!=='ENOENT')throw e;
 const c=(name,l)=>({id:crypto.randomUUID(),name,questions:l.map(([q,a])=>({q,a}))});
 cats=[c('جغرافيا',[['ما عاصمة أستراليا؟','كانبرا'],['ما أطول نهر في آسيا؟','يانغتسي'],['ما أصغر دولة في العالم مساحةً؟','الفاتيكان']]),
  c('علوم',[['ما الرمز الكيميائي للذهب؟','Au'],['ما أقرب كوكب إلى الشمس؟','عطارد'],['كم عدد عظام الإنسان البالغ؟','206']]),
  c('منوعات',[['كم عدد لاعبي فريق كرة السلة داخل الملعب؟','5'],['ما الحيوان الملقب بسفينة الصحراء؟','الجمل'],['كم عدد حروف اللغة العربية؟','28']])];
}
const norm=s=>String(s).replace(/[\u064B-\u065F\u0640]/g,'').replace(/[أإآ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي').replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/\s+/g,' ').trim().toLowerCase();
const clean=(s,n)=>String(s??'').trim().slice(0,n);
const fail=(m,s=400)=>{throw Object.assign(new Error(m),{s})};
const left=r=>cats.map(c=>({id:c.id,name:c.name,left:c.questions.filter(q=>!r.used.has(q.q)).length})).filter(c=>c.left);
function phase(r,p){r.phase=p;r.end=T[p]?Date.now()+T[p]*1000:0}
function nextRound(r){
 if(r.round>=ROUNDS||!left(r).length)return phase(r,'over');
 r.round++;r.chooser=(r.round-1)%r.players.length;r.q=null;r.lies={};r.votes={};r.gain={};phase(r,'pick');
}
function pick(r,id){
 const c=cats.find(c=>c.id===id),l=c?c.questions.filter(q=>!r.used.has(q.q)):[];
 if(!l.length)fail('هذه الفئة غير متاحة');
 r.q=l[crypto.randomInt(l.length)];r.cat=c.name;r.used.add(r.q.q);phase(r,'write');
}
function toVote(r){
 const m=new Map([[norm(r.q.a),{text:r.q.a,by:[],truth:true}]]);
 for(const [p,t] of Object.entries(r.lies)){const k=norm(t);if(!m.has(k))m.set(k,{text:t,by:[]});m.get(k).by.push(+p)}
 r.opts=[...m.values()].map(o=>[Math.random(),o]).sort((a,b)=>a[0]-b[0]).map(x=>x[1]);phase(r,'vote');
}
function reveal(r){
 const add=(p,n)=>{r.players[p].score+=n;r.gain[p]=(r.gain[p]||0)+n};
 for(const [p,i] of Object.entries(r.votes)){const o=r.opts[i];if(o.truth)add(+p,1000);else o.by.forEach(a=>add(a,500))}
 phase(r,'reveal');
}
function tick(r){
 const n=r.players.length,late=r.end&&Date.now()>r.end;
 if(r.phase==='pick'&&late){const l=left(r);l.length?pick(r,l[crypto.randomInt(l.length)].id):phase(r,'over')}
 else if(r.phase==='write'&&(late||Object.keys(r.lies).length===n))toVote(r);
 else if(r.phase==='vote'&&(late||Object.keys(r.votes).length===n))reveal(r);
 else if(r.phase==='reveal'&&late)nextRound(r);
}
function view(r,i){
 const v={code:r.code,phase:r.phase,me:i,round:r.round,rounds:ROUNDS,chooser:r.chooser,
  players:r.players.map(p=>({name:p.name,score:p.score})),time:r.end?Math.max(0,Math.ceil((r.end-Date.now())/1000)):0};
 if(r.phase==='pick')v.cats=left(r);
 if(r.q){v.question=r.q.q;v.cat=r.cat}
 if(r.phase==='write'){v.mine=r.lies[i]??null;v.done=Object.keys(r.lies).length}
 if(r.phase==='vote'){v.options=r.opts.map((o,k)=>({k,text:o.text,own:o.by.includes(i)}));v.mine=r.votes[i]??null;v.done=Object.keys(r.votes).length}
 if(r.phase==='reveal'){v.options=r.opts.map((o,k)=>({text:o.text,truth:!!o.truth,by:o.by,voters:Object.keys(r.votes).filter(p=>r.votes[p]===k).map(Number)}));v.gain=r.gain}
 return v;
}
function api(url,b){
 if(url==='/api/create'||url==='/api/join'){
  const name=clean(b.name,16);if(!name)fail('اكتب اسمك');
  let r;
  if(url==='/api/create'){
   for(const [k,x] of rooms)if(Date.now()-x.seen>6*36e5)rooms.delete(k);
   if(rooms.size>=200)fail('الخادم ممتلئ',503);
   let code;do code=String(crypto.randomInt(10000,100000));while(rooms.has(code));
   r={code,players:[],phase:'lobby',round:0,end:0,used:new Set(),seen:Date.now()};rooms.set(code,r);
  }else{
   r=rooms.get(norm(b.code));if(!r)fail('الغرفة غير موجودة',404);
   if(r.phase!=='lobby')fail('بدأت اللعبة بالفعل');
   if(r.players.length>=MAX)fail('الغرفة ممتلئة');
   if(r.players.some(p=>norm(p.name)===norm(name)))fail('الاسم مستخدم');
  }
  const token=crypto.randomUUID();r.players.push({name,token,score:0});return{code:r.code,token};
 }
 const r=rooms.get(String(b.code));if(!r)fail('الغرفة غير موجودة',404);
 const i=r.players.findIndex(p=>p.token===b.token);if(i<0)fail('غير مصرح',403);
 r.seen=Date.now();tick(r);
 const need=p=>{if(r.phase!==p)fail('انتهت هذه المرحلة')};
 if(url==='/api/start'){
  if(i!==0)fail('المضيف فقط يبدأ',403);
  if(!['lobby','over'].includes(r.phase))fail('اللعبة جارية');
  if(r.players.length<MIN)fail('تحتاجون 4 لاعبين على الأقل');
  if(!cats.some(c=>c.questions.length))fail('لا توجد أسئلة');
  r.players.forEach(p=>p.score=0);r.used.clear();r.round=0;nextRound(r);
 }else if(url==='/api/pick'){need('pick');if(i!==r.chooser)fail('ليس دورك',403);pick(r,b.id)}
 else if(url==='/api/lie'){need('write');const t=clean(b.text,60);if(!t)fail('اكتب إجابة');
  if(norm(t)===norm(r.q.a))fail('هذه هي الإجابة الصحيحة! اكتب إجابة مضللة');r.lies[i]=t}
 else if(url==='/api/vote'){need('vote');const o=r.opts[b.k];if(!o||o.by.includes(i))fail('لا يمكنك اختيار هذا');if(r.votes[i]!==undefined)fail('صوّتَّ بالفعل');r.votes[i]=b.k}
 else if(url!=='/api/state')fail('غير موجود',404);
 tick(r);return view(r,i);
}
function admin(b,key){
 if(!PASS)fail('لم تُضبط ADMIN_PASSWORD على الخادم',503);
 const h=s=>crypto.createHash('sha256').update(String(s)).digest();
 if(!crypto.timingSafeEqual(h(key),h(PASS)))fail('كلمة المرور خاطئة',401);
 if(b.cats){
  if(!Array.isArray(b.cats))fail('بيانات غير صالحة');
  const next=b.cats.map(c=>({id:clean(c.id,40)||crypto.randomUUID(),name:clean(c.name,30)||fail('اسم الفئة مطلوب'),
   questions:(c.questions||[]).map(q=>({q:clean(q.q,200)||fail('السؤال فارغ'),a:clean(q.a,60)||fail('الإجابة فارغة')}))}));
  fs.writeFileSync(DB+'.tmp',JSON.stringify(next,null,1));fs.renameSync(DB+'.tmp',DB);cats=next;
 }
 return{cats};
}
http.createServer((req,res)=>{
 const url=req.url.split('?')[0];
 const send=(s,d,t='application/json')=>{res.writeHead(s,{'Content-Type':t+'; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(d)};
 if(req.method==='GET'){
  const f={'/':'index.html','/admin':'admin.html'}[url];
  return f?send(200,fs.readFileSync(path.join(__dirname,'public',f)),'text/html'):send(404,'404','text/plain');
 }
 const chunks=[];let size=0;
 req.on('data',c=>{size+=c.length;if(size>1e6)req.destroy();else chunks.push(c)});
 req.on('end',()=>{try{
  const b=JSON.parse(Buffer.concat(chunks)||'{}');
  const out=url==='/api/admin'?admin(b,decodeURIComponent(req.headers['x-key']||'')):api(url,b);
  send(200,JSON.stringify(out));
 }catch(e){send(e.s||400,JSON.stringify({error:e.s||/[\u0600-\u06FF]/.test(e.message)?e.message:'طلب غير صالح'}))}});
}).listen(PORT,()=>console.log('http://localhost:'+PORT));
