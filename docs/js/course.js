"use strict";
// One continuous ride. Cue boundaries only affect the environment and
// optional challenges. They never reset a body, its spin, or a grasp.
const FlightPlan=(()=>{
 const {sin,cos,PI,min,max}=Math;
 const ease=t=>(t=max(0,min(1,t)),t*t*(3-2*t));
 const ramp=(a,b,t)=>ease((t-a)/(b-a));
 const lerp=(a,b,f)=>a+(b-a)*f;
 const chapters=[
  ['Сніданок',0,'Пристебніть бутерброди.'],
  ['Відрив',66,'Сир просить місце біля вікна.'],
  ['Бічний вітер',185,'Увага, відкрився обдув!'],
  ['Турбулентність',320,'Помідори здали багаж і полетіли самі.'],
  ['Вільне падіння',458,'Злови що-небудь, поки воно поруч!'],
  ['Орбітальний вальс',590,'Тримайтеся за виделку!'],
  ['Північне сяйво',715,'В ікри є дуже давній знайомий.'],
  ['Повернення',795,'Тарілка заходить на посадку.']
 ];
 const list=[
 [0,'cheeseBread','Поклади сир на тост','cheese','toast'],
 [23,'open','Зніми кришку з банки','lid','table'],
 [44,'plateKick','Клацни по краю тарілки','plate'],
 [66,'throw','Підкинь помідор змахом миші','tomato'],
 [94,'tilt','Нахили тарілку правою кнопкою','plate'],
 [125,'saveCherry','Збери на тарілці 3 помідори','tomato','plate'],
 [156,'capTop','Поклади сир на кришку','cheese','lid'],
 [185,'spin','Розкрути кришку коліщатком','lid'],
 [218,'forkLift','Підніми виделку разом із їжею','fork'],
 [250,'spill','Нахили відкриту банку','jar'],
 [283,'twoBread','Збери 2 шматочки на тості','cheese','toast'],
 [320,'kickAir','Підкинь тарілкою 3 предмети','plate'],
 [356,'flip','Переверни скибку набік','bread'],
 [392,'saveCheese','Збери на тарілці 5 шматочків сиру','cheese','plate'],
 [427,'reunite','Поверни кришку на банку','lid','jar'],
 [458,'catch','Схопи щось у польоті','air'],
 [490,'spinFork','Розкрути виделку коліщатком','fork'],
 [526,'flight','Відпусти тост у польоті','bread'],
 [555,'airJar','Випусти ікру з відкритої банки','jar'],
 [590,'cherryHigh','Підкинь помідор під скло','tomato'],
 [620,'tornado','Злови 3 різні предмети','air'],
 [658,'heel','Прокрути тарілку коліщатком','plate'],
 [690,'flipLid','Переверни кришку','lid'],
 [715,'catch','Злови сніданок у польоті','air'],
 [745,'floatAll','Підкинь тарілку в невагомості','plate'],
 [770,'spin','Розкрути кришку коліщатком','lid'],
 [795,'rescue','Збери 7 продуктів на тарілці','cheese','plate'],
 [825,'cheeseBread','Наостанок поклади сир на тост','cheese','toast']
 ];
 const end=855;
 // Loads in units of g and tangential air speed in cm/s.
 // The cabin frame accelerates, not the individual pieces of food.
 const knots=[
  [0,1,0,0,0],[8,1,.021,0,.04],[27,.96,.042,0,.24],
  [59,1.15,.09,32,.52],[85,1.34,.13,68,.8],[115,.8,.15,85,1.02],
  [153,.72,.23,126,1.2],[186,.85,.18,229,1.52],[240,.64,.216,317,1.76],
  [300,.59,.192,444,2.04],[336,.79,.342,353,2.29],[395,.495,.3,417,2.53],
  [440,.29,.21,285,2.92],[459,.09,.086,78,3.11],
  [478,0,.003,7,3.25],[532,.016,.02,61,3.47],[580,.012,.013,88,3.68],
  [628,.037,.043,162,3.96],[689,.023,.023,239,4.29],[722,.031,.039,295,4.51],
  [760,.008,.02,274,4.68],[789,.019,.03,147,4.82],[803,.165,.086,93,4.99],
  [823,.71,.125,34,5],[841,1.18,.079,21,5],[852,1,0,0,5]
 ];
 function sample(t){
  let i=0;
  while(i<knots.length-2&&t>knots[i+1][0])i++;
  const a=knots[i],b=knots[i+1],u=ramp(a[0],b[0],t);
  const [normal,side,wind,sky]=[1,2,3,4].map(n=>lerp(a[n],b[n],u));
  const jolt=ramp(7,66,t)*ramp(849,827,t);
  const chop=ramp(138,346,t)*ramp(468,424,t);
  const tilt=side*(.78*sin(t*.743)+.49*sin(t*1.726+.4));
  const lateral=side*(.53*sin(t*.861+2)+.37*cos(t*1.49));
  const heave=jolt*(.102+chop*.61)*(.78*sin(4.68*t)+.39*sin(9.271*t)+.38*cos(16.184*t))*min(1,normal*2.6);
  const whirl=ramp(547,655,t)*ramp(806,778,t);
  const day=ramp(1.2,18,t)*ramp(854,826,t);
  return {normal,side,wind,sky,tilt,lateral,heave,whirl,day,chop,ax:tilt,ay:-normal+heave,az:lateral};
 }
 // Each pulse follows a single stroke of the sprung platform.
 const knocks=[8,18,29,41,54,69,76,85,102,117,135,142,164,183,196,212,229,246,251,267,288,297,309,321,331,344,351,362,371,379,391,397,408,413,429,443,456,466,484,512,534,558,572,596,620,661,684,707,721,747,763,785,802,809,821,832,842];
 return {list,end,chapters:chapters.map(([name,time,line])=>[time,name,line]),knocks,sample}
})();
