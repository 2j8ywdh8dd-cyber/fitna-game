const {spawn}=require('child_process'),assert=require('assert'),fs=require('fs'),os=require('os'),path=require('path');
const file=path.join(os.tmpdir(),'klk-test-'+Date.now()+'.json'),PORT=3999;
const srv=spawn('node',[path.join(__dirname,'server.js')],{env:{...process.env,PORT,ADMIN_PASSWORD:'سر123',DATA_FILE:file}});
const call=async(u,b,k)=>{const r=await fetch(`http://localhost:${PORT}/api/${u}`,{method:'POST',headers:k?{'x-key':encodeURIComponent(k)}:{},body:JSON.stringify(b)});return{s:r.status,...await r.json()}};
srv.stdout.once('data',async()=>{try{
 assert.equal((await call('admin',{cats:[]},'خطأ')).s,401);
 let a=await call('admin',{cats:[{name:'اختبار',questions:[{q:'س1',a:'مكة'},{q:'س2',a:'جدة'}]}]},'سر123');assert.equal(a.cats[0].name,'اختبار');
 const P=[await call('create',{name:'ل0'})],code=P[0].code;
 for(let i=1;i<4;i++){if(i===3)assert.equal((await call('start',P[0])).s,400);P.push(await call('join',{name:'ل'+i,code}))}
 for(let i=4;i<6;i++)P.push(await call('join',{name:'ل'+i,code}));
 assert.equal((await call('join',{name:'سابع',code})).s,400);
 let v=await call('start',P[0]);assert.equal(v.phase,'pick');
 assert.equal((await call('pick',{...P[1],id:v.cats[0].id})).s,403);
 for(let round=0;round<2;round++){
  v=await call('pick',{...P[round],id:v.cats[0].id});const truth=v.question==='س1'?'مكة':'جدة';
  assert.equal((await call('lie',{...P[0],text:truth})).s,400);
  for(let i=0;i<6;i++)v=await call('lie',{...P[i],text:'كذبة'+i});
  assert.equal(v.phase,'vote');assert.equal(v.options.length,7);
  const k=t=>v.options.find(o=>o.text===t).k,fooled=k('كذبة0'),right=k(truth);
  assert.equal((await call('vote',{...P[0],k:fooled})).s,400);
  for(let i=0;i<6;i++)v=await call('vote',{...P[i],k:i===1?fooled:i===0?k('كذبة1'):right});
  assert.equal(v.phase,'reveal');
  if(round===0){assert.deepEqual(v.players.map(p=>p.score),[500,500,1000,1000,1000,1000]);
   console.log('النقاط والترتيب صحيحة. انتظار الجولة التالية (20 ثانية)');await new Promise(r=>setTimeout(r,21000));v=await call('state',P[0]);assert.equal(v.phase,'pick')}
 }
 await new Promise(r=>setTimeout(r,21000));assert.equal((await call('state',P[0])).phase,'over');
 assert.equal(JSON.parse(fs.readFileSync(file))[0].questions.length,2);
 console.log('نجحت كل الاختبارات');
}catch(e){console.error(e);process.exitCode=1}finally{srv.kill();fs.rmSync(file,{force:true})}});
