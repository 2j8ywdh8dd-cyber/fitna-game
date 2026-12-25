const {spawn}=require('child_process'),assert=require('assert'),fs=require('fs'),os=require('os'),path=require('path');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'klk-')),PORT=3999;
const start=file=>new Promise(res=>{const s=spawn('node',[path.join(__dirname,'server.js')],{env:{...process.env,PORT,ADMIN_PASSWORD:'سر123',DATA_FILE:path.join(dir,file),UPSTASH_REDIS_REST_URL:'http://localhost:3998',UPSTASH_REDIS_REST_TOKEN:'t'}});s.stdout.once('data',()=>res(s))});
const call=async(u,b,k,ip='1')=>{const r=await fetch(`http://localhost:${PORT}/api/${u}`,{method:'POST',headers:{'x-forwarded-for':ip,'cf-connecting-ip':ip,...(k?{'x-key':encodeURIComponent(k)}:{})},body:JSON.stringify(b)});return{s:r.status,...await r.json()}};
const stop=s=>new Promise(res=>{s.once('exit',res);s.kill()});

// بديل مؤقت عن Upstash للاختبار
const store=new Map();
const fake=require('http').createServer((q,r)=>{let d='';q.on('data',c=>d+=c);q.on('end',()=>{const [op,k,v]=JSON.parse(d);if(op==='SET')store.set(k,v);if(op==='DEL')store.delete(k);r.end(JSON.stringify({result:op==='GET'?store.get(k)??null:'OK'}))})}).listen(3998);

(async()=>{let srv;try{
 // أرقام الباقات ثابتة بعد إعادة التشغيل
 const ids=async()=>(await call('admin',{},'سر123')).cats.flatMap(c=>c.bundles.map(b=>b.id));
 srv=await start('data.json');const before=await ids();await stop(srv);
 srv=await start('data.json');assert.deepEqual(await ids(),before);

 // لعبة كاملة
 const bundles=[...Array(6)].map((_,n)=>({name:'ب'+n,questions:[{q:'سؤال '+n+'أ',a:'جواب'+n+'أ'},{q:'سؤال '+n+'ب',a:'جواب'+n+'ب'}]}));
 const saved=await call('admin',{cats:[{name:'اختبار',bundles}]},'سر123');
 const P=[await call('create',{name:'ل0'})],code=P[0].code;
 for(let i=1;i<6;i++)P.push(await call('join',{name:'ل'+i,code}));
 assert.equal((await call('join',{name:'سابع',code})).s,400);
 assert.equal((await call('start',P[0])).s,400);
 await call('config',{...P[0],opt:'rounds',val:5});
 for(const p of P)await call('ready',p);
 assert.equal((await call('start',P[0])).phase,'setup');
 let v;
 for(let i=0;i<6;i++){await call('selectPackage',{...P[i],bundleId:saved.cats[0].bundles[i].id});v=await call('confirmPackages',P[i])}
 assert.equal(v.phase,'begin');
 v=await call('begin',P[0]);
 for(let round=1;round<=5;round++){
  v=await call('pick',P[v.chooser]);assert.equal(v.phase,'write');
  const truth=v.question.replace('سؤال ','جواب');
  assert.equal((await call('lie',{...P[0],text:truth})).s,400);
  for(let i=0;i<6;i++)v=await call('lie',{...P[i],text:'كذبة'+i});
  const k=t=>v.options.find(o=>o.text===t).k,before=v.players.map(p=>p.score);
  for(let i=0;i<6;i++)v=await call('vote',{...P[i],k:i===1?k('كذبة0'):i===0?k('كذبة1'):k(truth)});
  assert.equal(v.phase,'reveal');
  const x=round===5?2:1;
  assert.deepEqual(v.players.map((p,i)=>p.score-before[i]),[0,0,4,4,4,4].map(n=>n*x));
  v=await call('skip',P[0]);
 }
 assert.equal(v.phase,'over');

 // غرف سطيف ومين قالها بترجع بعد إعادة التشغيل
 const made={};
 for(const g of ['s','w']){
  const h=await call(g+'/create',{name:'ا'},null,'r'),j=await call(g+'/join',{name:'ب',code:h.code});
  made[g]=[h,j,(await call(g+'/start',h)).phase];
 }
 await stop(srv);srv=await start('data.json');
 for(const g of ['s','w']){const [h,j,phase]=made[g];for(const p of [h,j]){const s=await call(g+'/state',{...p,code:h.code});assert.equal(s.s,200);assert.equal(s.phase,phase)}}

 // حد إنشاء الغرف لكل جهاز
 for(const u of ['create','s/create','w/create']){
  const ip='new-'+u;
  for(let i=0;i<20;i++)assert.equal((await call(u,{name:'ا'},null,ip)).s,200);
  assert.equal((await call(u,{name:'ا'},null,ip)).s,429);
 }
 // حد محاولات كلمة السر
 for(let i=0;i<10;i++)assert.equal((await call('admin',{},'غلط','bad')).s,401);
 assert.equal((await call('admin',{},'سر123','bad')).s,429);
 assert.equal((await call('admin',{},'سر123','good')).s,200);
 console.log('نجحت كل الاختبارات');
}catch(e){console.error(e);process.exitCode=1}finally{fake.close();fake.closeAllConnections();srv?.kill();fs.rmSync(dir,{recursive:true,force:true})}})();
