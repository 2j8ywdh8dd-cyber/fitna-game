const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const PASS = process.env.ADMIN_PASSWORD || '';
const DB = process.env.DATA_FILE || path.join(__dirname, 'data.json');

const MIN = 1, MAX = 6, ROUNDS = 10, MAX_BUNDLES = 3;
const T = { pick: 30, write: 60, vote: 30, reveal: 0 };
const CHARACTERS = ['🦅','🐺','🦁','🐎','🦊','🐼','🐯','🐸','🐉','🦉','🐻','🐬'];

const rooms = new Map();
const uid = () => crypto.randomUUID();
const clean = (s,n) => String(s ?? '').trim().slice(0,n);
const norm = s => String(s ?? '')
  .replace(/[\u064B-\u065F\u0640]/g,'')
  .replace(/[أإآ]/g,'ا')
  .replace(/ة/g,'ه')
  .replace(/ى/g,'ي')
  .replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d))
  .replace(/\s+/g,' ')
  .trim()
  .toLowerCase();
const fail = (m,s=400) => { throw Object.assign(new Error(m),{s}); };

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
    id:uid(), name,
    bundles:names.map(n=>({id:uid(),name:n,image:'',questions:[]}))
  }));
}

let cats=[];
try{
  const data=JSON.parse(fs.readFileSync(DB,'utf8'));
  cats=data.map(c=>({
    id:c.id||uid(),
    name:c.name,
    bundles:(c.bundles||[{id:uid(),name:'الباقة القديمة',questions:c.questions||[]}]).map(b=>({
      id:b.id||uid(),
      name:b.name||'باقة جديدة',
      image:clean(b.image,500),
      questions:(b.questions||[]).map(q=>({q:clean(q.q,200),a:clean(q.a,60)}))
    }))
  }));
}catch(e){
  if(e.code!=='ENOENT')throw e;
  cats=makeDefaults();
}

const SEED={
'إسلاميات':{
'القرآن الكريم':'كم عدد سور القرآن؟|114;ما أطول سورة؟|البقرة;ما أقصر سورة؟|الكوثر;ما أول سورة في المصحف؟|الفاتحة;ما آخر سورة في المصحف؟|الناس;كم عدد أجزاء القرآن؟|30;ما السورة التي لا تبدأ بالبسملة؟|التوبة;ما السورة التي وردت فيها البسملة مرتين؟|النمل;في أي ليلة أنزل القرآن؟|ليلة القدر;ما السورة التي تعدل ثلث القرآن؟|الإخلاص',
'السيرة النبوية':'في أي مدينة ولد النبي ﷺ؟|مكة;ما اسم أم النبي ﷺ؟|آمنة بنت وهب;ما اسم مرضعته من بني سعد؟|حليمة السعدية;من أول زوجات النبي ﷺ؟|خديجة;في أي غار نزل الوحي أول مرة؟|حراء;إلى أي مدينة هاجر النبي ﷺ؟|المدينة المنورة;ما أول غزوة كبرى في الإسلام؟|بدر;من رافق النبي ﷺ في الهجرة؟|أبو بكر;ما اسم عام ولادة النبي ﷺ؟|عام الفيل;في أي سنة هجرية فتحت مكة؟|8',
'الأنبياء والرسل':'من أبو البشر؟|آدم;من النبي الذي بنى السفينة؟|نوح;من النبي الذي ابتلعه الحوت؟|يونس;من النبي الذي كلمه الله؟|موسى;من النبي الملقب بخليل الله؟|إبراهيم;من النبي الذي اشتهر بالصبر على المرض؟|أيوب;من النبي الذي ألان الله له الحديد؟|داود;من النبي الذي فهم لغة الطير والنمل؟|سليمان;من النبي الذي أرسل إلى ثمود؟|صالح;من النبي الذي تكلم في المهد؟|عيسى',
'الصحابة':'من أول الخلفاء الراشدين؟|أبو بكر;من لقب بالفاروق؟|عمر بن الخطاب;من لقب بذي النورين؟|عثمان بن عفان;من لقب بسيف الله المسلول؟|خالد بن الوليد;من أول مؤذن في الإسلام؟|بلال بن رباح;من لقب بأمين الأمة؟|أبو عبيدة;من أشار بحفر الخندق؟|سلمان الفارسي;من نام في فراش النبي ليلة الهجرة؟|علي بن أبي طالب;من لقب بترجمان القرآن؟|ابن عباس;من لقب بأسد الله؟|حمزة بن عبد المطلب',
'العبادات':'كم عدد أركان الإسلام؟|5;كم عدد الصلوات المفروضة يومياً؟|5;كم ركعة في صلاة الفجر؟|2;كم ركعة في صلاة المغرب؟|3;في أي شهر يجب الصيام؟|رمضان;في أي شهر يؤدى الحج؟|ذو الحجة;كم شوطاً في الطواف؟|7;ما الصلاة التي لا ركوع فيها؟|صلاة الجنازة;ما بديل الوضوء عند فقد الماء؟|التيمم;إلى أين يتجه المسلم في صلاته؟|الكعبة',
'الفقه':'ما نسبة زكاة المال؟|ربع العشر;ماذا تسمى الزكاة في آخر رمضان؟|زكاة الفطر;ما حكم صلاة الفجر؟|فرض;ما اسم السجود لجبر خلل الصلاة؟|سجود السهو;ماذا يسمى الحد الأدنى للزكاة؟|النصاب;ما اسم لباس المحرم؟|ملابس الإحرام;ما أعظم أركان الحج؟|الوقوف بعرفة;ماذا تسمى الذبيحة عن المولود؟|العقيقة;ما اسم الإمساك عن المفطرات؟|الصيام;كم تكبيرة في صلاة الجنازة؟|4',
'الأحاديث':'أكمل: إنما الأعمال...|بالنيات;أكمل: الدين...|النصيحة;أكمل: الكلمة الطيبة...|صدقة;أكمل: خيركم من تعلم القرآن و...|علمه;أكمل: الحياء من...|الإيمان;أكمل: الطهور شطر...|الإيمان;من أكثر الصحابة رواية للحديث؟|أبو هريرة;من صاحب أشهر كتاب صحيح في الحديث؟|البخاري;كم حديثاً اشتهرت به أربعين النووي مع زياداته؟|42;أكمل: من غشنا فليس...|منا',
'التاريخ الإسلامي':'ما أول مسجد بني في الإسلام؟|مسجد قباء;من فتح القسطنطينية؟|محمد الفاتح;من قاد المسلمين في حطين؟|صلاح الدين;من فتح الأندلس مع موسى بن نصير؟|طارق بن زياد;ما عاصمة الدولة الأموية؟|دمشق;ما عاصمة العباسيين الأشهر؟|بغداد;من أول خليفة أموي؟|معاوية;من قائد المسلمين في القادسية؟|سعد بن أبي وقاص;من بدأ التأريخ الهجري؟|عمر بن الخطاب;من فتح مصر؟|عمرو بن العاص',
'شخصيات إسلامية':'من صاحب كتاب إحياء علوم الدين؟|الغزالي;من مؤلف المقدمة الشهيرة؟|ابن خلدون;من صاحب المذهب المالكي؟|مالك بن أنس;من الإمام الملقب بالنعمان؟|أبو حنيفة;من صاحب كتاب الأم؟|الشافعي;من صاحب كتاب المسند وإمام أهل السنة؟|أحمد بن حنبل;من صاحب كتاب القانون في الطب؟|ابن سينا;من الخليفة الملقب بخامس الراشدين؟|عمر بن عبد العزيز;من صاحب رياض الصالحين؟|النووي;من القائد الذي انتصر في عين جالوت؟|قطز',
'معلومات دينية':'ما قبلة المسلمين الأولى؟|المسجد الأقصى;من الملك الموكل بالوحي؟|جبريل;ما اسم خازن النار؟|مالك;ما أول شهر هجري؟|محرم;كم عدد الأشهر الحرم؟|4;متى عيد الفطر؟|1 شوال;متى يوم عرفة؟|9 ذو الحجة;ما اسم البئر المباركة في مكة؟|زمزم;ما أفضل يوم في الأسبوع؟|الجمعة;كم عدد أركان الإيمان؟|6'
},
'جغرافيا':{
'دول وعواصم':'ما عاصمة الأردن؟|عمان;ما عاصمة اليابان؟|طوكيو;ما عاصمة كندا؟|أوتاوا;ما عاصمة أستراليا؟|كانبرا;ما عاصمة تركيا؟|أنقرة;ما عاصمة البرازيل؟|برازيليا;ما عاصمة المغرب؟|الرباط;ما عاصمة إسبانيا؟|مدريد;ما عاصمة سلطنة عمان؟|مسقط;ما عاصمة سويسرا الفعلية؟|برن',
'أنهار وبحار':'ما النهر الذي يمر بالقاهرة؟|النيل;ما النهر الذي يمر ببغداد؟|دجلة;ما النهر الذي يمر بباريس؟|السين;ما النهر الذي يمر بلندن؟|التايمز;ما أخفض بحر على الأرض؟|البحر الميت;ما البحر بين السعودية ومصر؟|البحر الأحمر;ما القناة التي تصل الأحمر بالمتوسط؟|قناة السويس;ما أغزر أنهار العالم؟|الأمازون;ما النهر الفاصل بين الأردن وفلسطين؟|نهر الأردن;ما أكبر بحيرة مغلقة في العالم؟|بحر قزوين',
'جبال وبراكين':'ما أعلى قمة في العالم؟|إيفرست;ما أعلى قمة في أفريقيا؟|كليمنجارو;ما أعلى جبل في الأردن؟|جبل أم الدامي;أين تقع جبال الأطلس؟|المغرب العربي;ما البركان المطل على نابولي؟|فيزوف;ما أشهر جبل في اليابان؟|فوجي;في أي دولة بركان إتنا؟|إيطاليا;ما أطول سلسلة جبال على اليابسة؟|الأنديز;على أي جبل رست سفينة نوح؟|الجودي;ما أعلى قمة في أوروبا الغربية؟|مون بلان',
'قارات ومحيطات':'كم عدد القارات؟|7;ما أكبر قارة؟|آسيا;ما أصغر قارة؟|أستراليا;ما أكبر محيط؟|الهادئ;ما أصغر محيط؟|المتجمد الشمالي;ما أبرد قارة؟|أنتاركتيكا;ما المحيط بين أفريقيا وأمريكا الجنوبية؟|الأطلسي;في أي قارة تقع مصر أساساً؟|أفريقيا;في أي قارة تقع البرازيل؟|أمريكا الجنوبية;ما المحيط المسمى باسم دولة؟|الهندي',
'أعلام الدول':'ما الشجرة في علم لبنان؟|الأرزة;ما الورقة في علم كندا؟|ورقة القيقب;ما لون الدائرة في علم اليابان؟|أحمر;كم رأساً لنجمة علم الأردن؟|7;ما الدولة التي علمها غير مستطيل؟|نيبال;كم نجمة في العلم الأمريكي؟|50;ما الرمز في وسط علم الهند؟|عجلة;ما الطائر في علم المكسيك؟|النسر;ما الحيوان في علم سريلانكا؟|الأسد;ما الدولة التي على علمها سيف وكتابة؟|السعودية',
'مدن عربية':'ما المدينة الملقبة بالوردية؟|البتراء;ما المدينة الملقبة بعروس البحر المتوسط؟|الإسكندرية;ما المدينة الملقبة بالشهباء؟|حلب;ما المدينة الملقبة بالفيحاء؟|دمشق;ما المدينة المغربية الملقبة بالحمراء؟|مراكش;ما المدينة الملقبة بعروس الشمال في الأردن؟|إربد;ما المدينة الأردنية المطلة على البحر الأحمر؟|العقبة;في أي مدينة برج خليفة؟|دبي;ما المدينة التي فيها المسجد الأقصى؟|القدس;ما مدينة الجسور المعلقة في الجزائر؟|قسنطينة',
'مناخ وطقس':'بماذا تقاس الحرارة؟|ميزان الحرارة;بماذا يقاس الضغط الجوي؟|البارومتر;ما الفصل الذي يلي الشتاء؟|الربيع;ما الظاهرة ذات الألوان السبعة بعد المطر؟|قوس قزح;ما الرياح الحارة المغبرة في مصر؟|الخماسين;ما مناخ الأردن الغربي؟|متوسطي;ماذا يسمى تكاثف البخار قرب الأرض؟|الضباب;ما الغاز الأكثر في الهواء؟|النيتروجين;ماذا يسبق سماع الرعد؟|البرق;بماذا تقاس سرعة الرياح؟|الأنيمومتر',
'حدود ومساحات':'ما أكبر دولة مساحة؟|روسيا;ما أصغر دولة في العالم؟|الفاتيكان;ما أكبر دولة عربية مساحة؟|الجزائر;ما أصغر دولة عربية؟|البحرين;ما أكبر دولة في أمريكا الجنوبية؟|البرازيل;ما الدولة التي تحد الأردن من الشمال؟|سوريا;ما الدولة التي تحد الأردن من الشرق؟|العراق;ما الدولة المحيطة بسان مارينو؟|إيطاليا;ما أكبر جزيرة في العالم؟|غرينلاند;ما المضيق بين المغرب وإسبانيا؟|جبل طارق',
'معالم عالمية':'في أي مدينة برج إيفل؟|باريس;في أي دولة تاج محل؟|الهند;في أي دولة الأهرامات الأشهر؟|مصر;في أي مدينة الكولوسيوم؟|روما;في أي مدينة تمثال الحرية؟|نيويورك;في أي مدينة ساعة بيغ بن؟|لندن;في أي دولة ماتشو بيتشو؟|بيرو;في أي دولة السور العظيم؟|الصين;في أي مدينة دار الأوبرا الشهيرة بشكل الأشرعة؟|سيدني;في أي دولة برج بيزا المائل؟|إيطاليا',
'خرائط ومواقع':'ما الخط الذي يقسم الأرض شمالاً وجنوباً؟|خط الاستواء;ما خط الطول صفر؟|غرينتش;من أين تشرق الشمس؟|الشرق;ما الأداة التي تحدد الاتجاهات؟|البوصلة;إلى أين تشير إبرة البوصلة؟|الشمال;ماذا يسمى كتاب الخرائط؟|الأطلس;ما الخطوط الأفقية على الخريطة؟|دوائر العرض;ما الدولة التي تشبه الحذاء؟|إيطاليا;بأي لون تظهر المياه على الخرائط؟|الأزرق;ما نظام تحديد المواقع بالأقمار؟|GPS'
}
};

for(const c of cats){
  for(const b of c.bundles){
    const s=SEED[c.name]?.[b.name];
    if(s&&!b.questions.length){
      b.questions=s.split(';').map(x=>{
        const [q,a]=x.split('|');
        return {q,a};
      });
    }
  }
}

function phase(r,p){
  r.phase=p;
  r.end=T[p]?Date.now()+T[p]*1000:0;
}

const allBundles=()=>cats.flatMap(c=>c.bundles.map(b=>({...b,catName:c.name})));

function nextRound(r){
  if(r.round>=ROUNDS){ phase(r,'over'); return; }
  r.round++;
  r.chooser=(r.round-1)%r.players.length;
  r.q=null; r.lies={}; r.votes={}; r.gain={}; r.opts=[];
  phase(r,'pick');
}

function pick(r){
  const ids=new Set(r.players[r.chooser].bundleIds);
  let pool=allBundles().filter(b=>ids.has(b.id)&&b.questions.length);
  // لو انحذفت باقات اللاعب أثناء اللعب لا تعلق الغرفة
  if(!pool.length)pool=allBundles().filter(b=>b.questions.length);
  if(!pool.length)fail('لا توجد أسئلة');

  const list=()=>pool.flatMap(b=>b.questions.map(q=>({q,b,key:b.id+'|'+q.q})));
  let candidates=list().filter(x=>!r.used.has(x.key));
  if(!candidates.length){
    list().forEach(x=>r.used.delete(x.key));
    candidates=list();
  }

  const chosen=candidates[crypto.randomInt(candidates.length)];
  r.q=chosen.q;
  r.cat=chosen.b.catName;
  r.bundleName=chosen.b.name;
  r.used.add(chosen.key);
  phase(r,'write');
}

function questionFamily(q){
  const s = norm(q);

  const patterns = [
    [/ما عاصمه/, 'capital'],
    [/من النبي/, 'prophet'],
    [/كم عدد/, 'count'],
    [/من اول/, 'first'],
    [/ما اكبر/, 'largest'],
    [/ما اصغر/, 'smallest'],
    [/في اي دوله/, 'country'],
    [/في اي مدينه/, 'city'],
    [/ما اسم/, 'name'],
    [/من لقب/, 'title'],
    [/ما النهر/, 'river'],
    [/ما اعلى/, 'highest']
  ];

  for(const [pattern,type] of patterns){
    if(pattern.test(s)) return type;
  }

  return 'general';
}

function questionWords(q){
  return norm(q)
    .split(' ')
    .filter(w=>w.length>2);
}

function questionSimilarity(a,b){
  const wa=new Set(questionWords(a));
  const wb=new Set(questionWords(b));

  if(!wa.size||!wb.size) return 0;

  let common=0;
  for(const w of wa){
    if(wb.has(w)) common++;
  }

  return common/(wa.size+wb.size-common);
}

function generateExtraAnswer(r, existing){
  const family=questionFamily(r.q.q);
  const candidates=[];

  for(const bundle of allBundles()){
    for(const item of bundle.questions){
      if(item.q===r.q.q) continue;
      if(!item.a) continue;

      const answer=clean(item.a,60);
      const key=norm(answer);

      if(!key||existing.has(key)) continue;

      const itemFamily=questionFamily(item.q);
      const similarity=questionSimilarity(r.q.q,item.q);

      let score=0;

      if(family!=='general'&&itemFamily===family){
        score=100+similarity*100;
      }else if(family==='general'&&similarity>=0.25){
        score=similarity*100;
      }

      if(score>0){
        candidates.push({answer,score,key});
      }
    }
  }

  if(!candidates.length) return null;

  candidates.sort((a,b)=>b.score-a.score);

  // نختار عشوائياً من أفضل الإجابات المتقاربة
  const best=candidates.filter(x=>x.score>=candidates[0].score-15);

  return best[crypto.randomInt(best.length)].answer;
}

function toVote(r){
  const m=new Map();

  // الإجابة الصحيحة
  m.set(norm(r.q.a),{
    text:r.q.a,
    by:[],
    truth:true
  });

  // تجميع إجابات اللاعبين
  for(const [p,t] of Object.entries(r.lies)){
    const k=norm(t);

    if(!m.has(k)){
      m.set(k,{
        text:t,
        by:[],
        truth:false
      });
    }

    m.get(k).by.push(+p);
  }

  // اكتشاف الإجابات المكررة
  const duplicates=[...m.values()].filter(
    o=>!o.truth&&o.by.length>=2
  );

  // إضافة إجابة جديدة لكل إجابة مكررة
  for(const duplicate of duplicates){
    const existing=new Set(m.keys());

    const extra=generateExtraAnswer(r,existing);

    if(extra){
      const key=norm(extra);

      if(!m.has(key)){
        m.set(key,{
          text:extra,
          by:[],
          truth:false,
          generated:true
        });
      }
    }
  }

  // ترتيب الإجابات عشوائياً
  r.opts=[...m.values()];

  for(let i=r.opts.length-1;i>0;i--){
    const j=crypto.randomInt(i+1);
    [r.opts[i],r.opts[j]]=[r.opts[j],r.opts[i]];
  }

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
    else if(o){ add(+p,-1); o.by.forEach(a=>add(a,1)); }
  }
  phase(r,'reveal');
}

function tick(r){
  const n=r.players.length;
  const late=r.end&&Date.now()>r.end;

  if(r.phase==='pick'&&late)pick(r);
  else if(r.phase==='write'&&(late||Object.keys(r.lies).length===n))toVote(r);
  else if(r.phase==='vote'&&(late||Object.keys(r.votes).length===n))reveal(r);
}

function beginIfConfirmed(r){
  if(!r.players.every(x=>x.confirmed))return;
  r.players.forEach(x=>x.score=0);
  r.used.clear();
  Object.assign(r,{round:0,q:null,lies:{},votes:{},gain:{},opts:[]});
  phase(r,'begin');
}

function kick(r,target){
  if(!Number.isInteger(target)||target<1||target>=r.players.length)fail('لا يمكن طرد هذا اللاعب');
  removePlayer(r,target);
}

// إذا خرج المضيف (رقم 0) يصير اللاعب التالي مضيفاً تلقائياً
function removePlayer(r,target){
  r.players.splice(target,1);

  const remap=n=>n===target?-1:(n>target?n-1:n);
  const remapKeys=obj=>Object.fromEntries(
    Object.entries(obj||{}).flatMap(([k,v])=>{
      const n=remap(Number(k));
      return n<0?[]:[[n,v]];
    })
  );
  r.lies=remapKeys(r.lies);
  r.votes=remapKeys(r.votes);
  r.gain=remapKeys(r.gain);
  r.opts=(r.opts||[]).map(o=>({...o,by:o.by.map(remap).filter(n=>n>=0)}));

  if(r.chooser!==undefined){
    r.chooser=remap(r.chooser);
    if(r.chooser<0)r.chooser=target%(r.players.length||1);
  }

  if(r.phase==='vote'){
    const keep=r.opts.map((o,k)=>({o,k})).filter(x=>x.o.truth||x.o.by.length);
    const keyMap=new Map(keep.map((x,n)=>[x.k,n]));
    r.opts=keep.map(x=>x.o);
    r.votes=Object.fromEntries(
      Object.entries(r.votes).flatMap(([pl,k])=>keyMap.has(k)?[[pl,keyMap.get(k)]]:[])
    );
  }
  if(r.phase==='setup'&&r.players.length)beginIfConfirmed(r);
}

function view(r,i){
  const v={
    code:r.code, phase:r.phase, me:i, round:r.round, rounds:ROUNDS, chooser:r.chooser,
    players:r.players.map((p,j)=>({
      answered:r.phase==='write'?j in r.lies:(r.phase==='vote'||r.phase==='reveal')?j in r.votes:false,
      name:p.name,
      score:p.score,
      selected:p.bundleIds.length,
      confirmed:p.confirmed,
      ready:p.ready,
      character:p.character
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
      bundles:c.bundles.map(b=>({id:b.id,name:b.name,image:b.image||'',questions:b.questions.length}))
    }));
    v.selectedBundles=r.players[i].bundleIds;
    v.confirmed=r.players[i].confirmed;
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
    v.options=r.opts.map((o,k)=>({k,text:o.text,own:o.by.includes(i)}));
    v.mine=r.votes[i]??null;
    v.done=Object.keys(r.votes).length;
  }

  if(r.phase==='reveal'){
    v.options=r.opts.map((o,k)=>({
      text:o.text,
      truth:!!o.truth,
      by:o.by,
      voters:Object.keys(r.votes).filter(p=>r.votes[p]===k).map(Number)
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
        if(Date.now()-x.seen>6*36e5)rooms.delete(k);
      }
      if(rooms.size>=200)fail('الخادم ممتلئ',503);
      let code;
      do{ code=String(crypto.randomInt(10000,100000)); }while(rooms.has(code));
      r={code,players:[],phase:'lobby',round:0,end:0,used:new Set(),seen:Date.now()};
      rooms.set(code,r);
    }else{
      r=rooms.get(norm(b.code));
      if(!r)fail('الغرفة غير موجودة',404);
      if(r.phase!=='lobby')fail('بدأت اللعبة بالفعل');
      if(r.players.length>=MAX)fail('الغرفة ممتلئة');
      if(r.players.some(p=>norm(p.name)===norm(name)))fail('الاسم مستخدم');
    }

    const token=uid();
    const character=CHARACTERS.find(c=>!r.players.some(p=>p.character===c));
    r.players.push({seen:Date.now(),name,token,score:0,bundleIds:[],confirmed:false,ready:false,character});
    r.players.forEach(p=>p.ready=false);
    return {code:r.code,token};
  }

  const r=rooms.get(norm(b.code));
  if(!r)fail('الغرفة غير موجودة',404);
  const me=r.players.find(x=>x.token===b.token);
  if(!me)fail('لم تعد داخل الغرفة',403);
  r.seen=me.seen=Date.now();
  // إزالة من انقطع أكثر من دقيقتين
  if(r.phase!=='over'){
    for(let j=r.players.length-1;j>=0;j--){
      if(Date.now()-r.players[j].seen>120000)removePlayer(r,j);
    }
  }
  const i=r.players.indexOf(me);
  if(url==='/api/leave'){
    if(r.phase!=='over')removePlayer(r,i);
    if(!r.players.length)rooms.delete(r.code);
    else tick(r);
    return {left:true};
  }
  tick(r);

  const need=p=>{ if(r.phase!==p)fail('انتهت هذه المرحلة'); };
  const host=()=>{ if(i!==0)fail('هذا الإجراء للمضيف فقط',403); };
  const p=r.players[i];

if(url==='/api/restart'){
  host();
  need('over');

  r.round=0;
  r.q=null;
  r.cat='';
  r.bundleName='';
  r.chooser=0;

  r.lies={};
  r.votes={};
  r.gain={};
  r.opts=[];
  r.used.clear();

  r.players.forEach(p=>{
    p.score=0;
    p.ready=false;
  });

  phase(r,'begin');

}else if(url==='/api/kick'){
    host();
    kick(r,Number(b.target));

  }else if(url==='/api/skip'){
    host(); need('reveal'); nextRound(r);

  }else if(url==='/api/begin'){
    host(); need('begin'); nextRound(r);

  }else if(url==='/api/ready'){
    need('lobby');
    p.ready=!p.ready;

  }else if(url==='/api/character'){
    const ch=String(b.character||'');
    if(!CHARACTERS.includes(ch))fail('الشخصية غير متاحة');
    if(r.players.some((x,j)=>j!==i&&x.character===ch))fail('هذه الشخصية اختارها لاعب آخر');
    p.character=ch;

  }else if(url==='/api/start'){
    host();
    if(r.phase!=='lobby')fail('اللعبة جارية');
    if(r.players.length<MIN)fail('لا يوجد لاعبون');
    if(!r.players.every(x=>x.ready))fail('لازم كل اللاعبين يعلنوا استعدادهم أولاً');
    phase(r,'setup');

  }else if(url==='/api/selectPackage'){
    need('setup');
    if(p.confirmed)fail('ألغِ التأكيد أولاً لتعديل اختياراتك');
    const id=String(b.bundleId||'');
    const bundle=allBundles().find(x=>x.id===id);
    if(!bundle)fail('الباقة غير موجودة');
    if(p.bundleIds.includes(id)){
      p.bundleIds=p.bundleIds.filter(x=>x!==id);
    }else{
      if(!bundle.questions.length)fail('هذه الباقة لا تحتوي على أسئلة بعد');
      if(p.bundleIds.length>=MAX_BUNDLES)fail('تقدر تختار '+MAX_BUNDLES+' باقات فقط');
      p.bundleIds.push(id);
    }

 }else if(url==='/api/confirmPackages'){
    need('setup');
    if(p.bundleIds.length<1||p.bundleIds.length>MAX_BUNDLES)
      fail('اختَر من باقة إلى 3 باقات');
    p.confirmed=!p.confirmed;
    beginIfConfirmed(r);

  }else if(url==='/api/pick'){
    need('pick');
    if(i!==r.chooser)fail('ليس دورك',403);
    pick(r);

  }else if(url==='/api/lie'){
    need('write');
    const t=clean(b.text,60);
    if(!t)fail('اكتب إجابة');
    if(norm(t)===norm(r.q.a))fail('هذه هي الإجابة الصحيحة! اكتب إجابة مضللة');
    if(r.lies[i]!==undefined)fail('أرسلت إجابتك من قبل');
    r.lies[i]=t;

  }else if(url==='/api/vote'){
    need('vote');
    const k=Number(b.k);
    const o=Number.isInteger(k)?r.opts[k]:undefined;
    if(!o||o.by.includes(i))fail('لا يمكنك اختيار هذا');
    if(r.votes[i]!==undefined)fail('صوّت بالفعل');
    r.votes[i]=k;

  }else if(url!=='/api/state'){
    fail('غير موجود',404);
  }

  tick(r);
  // بعد الطرد قد يتغير ترتيب اللاعبين
  return view(r,r.players.indexOf(p));
}

function admin(b,key){
  if(!PASS)fail('لم تُضبط ADMIN_PASSWORD على الخادم',503);
  const h=s=>crypto.createHash('sha256').update(String(s)).digest();
  if(!crypto.timingSafeEqual(h(key),h(PASS)))fail('كلمة المرور خاطئة',401);

  if(b.cats){
    if(!Array.isArray(b.cats))fail('بيانات غير صالحة');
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
    fs.writeFileSync(DB+'.tmp',JSON.stringify(next,null,1));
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
    const f={'/':'index.html','/admin':'admin.html'}[url];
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
    if(size>2e6)req.destroy();
    else chunks.push(c);
  });

  req.on('end',()=>{
    try{
      const b=JSON.parse(Buffer.concat(chunks).toString()||'{}');
      const out=url==='/api/admin'
        ?admin(b,decodeURIComponent(req.headers['x-key']||''))
        :api(url,b);
      send(200,JSON.stringify(out));
    }catch(e){
      send(e.s||400,JSON.stringify({error:e.s?e.message:'طلب غير صالح: '+e.message}));
    }
  });

}).listen(PORT,()=>{
  console.log('فِطنة تعمل على المنفذ '+PORT);
});