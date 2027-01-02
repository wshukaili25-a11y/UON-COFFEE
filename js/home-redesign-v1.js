import{esc,enforceUonMaintenance,watchUonMaintenance,getUonState,applyFeatureStates,trackEvent,trackClicks,get,safeHref,rpc}from'./core.js';
import{currentAcademicPulse,nextClass,formatClassTime}from'./student-pulse.js?v=61.2.0';

import{recentCourses,courseHref,mountStudentDock}from'./student-workspace.js?v=68.0.0';
import{examSeasonModel,renderExamSeason}from'./exam-season.js?v=1.0.0';
import{ACADEMIC_EVENTS}from'./academic-calendar-data.js';
import{readStudentTasks}from'./student-tasks-data.js?v=63.0.0';

await enforceUonMaintenance();

const LANG_KEY='uon_language';
const THEME_KEY='uon_theme';
const lang=localStorage.getItem(LANG_KEY)==='en'?'en':'ar';
const en=lang==='en';
const t=(ar,enText)=>en?enText:ar;
const FOOTER_KEYS=['footer_top_text','footer_credit_prefix','footer_credit_label','footer_credit_url','footer_rights'];

const PATHS={search:'<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',next:'<path d="M15 6l-6 6 6 6"/>',home:'<path d="m4 11 8-7 8 7v9h-5v-6H9v6H4z"/>',cal:'<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M9 3v4M15 3v4"/>',calc:'<rect x="5" y="3" width="14" height="18" rx="3"/><path d="M8 7h8M9 12h.01M12 12h.01M15 12h.01M9 16h.01M12 16h.01M15 16h.01"/>',file:'<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/>',users:'<circle cx="9" cy="8" r="3.5"/><path d="M3 20c0-3.5 2.7-6 6-6s6 2.500 6 6M16 5a3.5 3.5 0 0 1 0 7M18 15c2 .8 3 2.6 3 5"/>',spark:'<path d="M12 3c.8 4.5 2.5 6.5 7 7.5-4.5 1-6.2 3-7 7.5-.8-4.5-2.5-6.5-7-7.5 4.5-1 6.2-3 7-7.5z"/>',book:'<path d="M5 4h10a4 4 0 0 1 4 4v12H9a4 4 0 0 1-4-4z"/><path d="M5 16a4 4 0 0 1 4-4h10"/>',star:'<path d="m12 3 2.7 5.6 6.1.8-4.5 4.2 1.1 6-5.4-3-5.4 3 1.1-6-4.5-4.2 6.1-.8z"/>',cap:'<path d="m2 9 10-5 10 5-10 5z"/><path d="M6 11.5V16c3.5 2.7 8.500 2.7 12 0v-4.5"/>',more:'<path d="M5 12h.01M12 12h.01M19 12h.01"/>',moon:'<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.500 10.500z"/>',sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.500 17.500 19 19M19 5l-1.5 1.5M6.500 17.500 5 19"/>',grid:'<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',bulb:'<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.500 10.900c.6.5 1 1.2 1 2.100h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>',link:'<path d="M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.700-5.700l-1.500 1.500M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.700 5.700l1.500-1.500"/>',chat:'<path d="M5 5h14v11H9l-4 4z"/>'};
const icon=name=>`<svg class="calm-svg" aria-hidden="true" viewBox="0 0 24 24">${PATHS[name]||''}</svg>`;
const tools=[
 {feature:'summaries',url:'summaries.html',icon:'file',title:t('الملخصات','Summaries'),desc:t('واختبارات سابقة','And past exams')},
 {feature:'gpa',url:'gpa.html',icon:'calc',title:t('المعدل','GPA'),desc:t('الحالي والمستهدف','Current and target')},
 {feature:'groups',url:'groups.html',icon:'users',title:t('المجموعات','Groups'),desc:t('قروبات موادك','Your course groups')},
 {feature:'assistant',url:'assistant.html',icon:'spark',title:t('المساعد','Assistant'),desc:t('اسأل عن الجامعة','Ask about university')}
];
const university=[
 {feature:'courses',url:'courses.html',icon:'book',title:t('المقررات','Courses'),desc:t('ابحث بالرمز أو الاسم','Search by code or name')},
 {feature:'ratings',url:'ratings.html',icon:'star',title:t('التقييمات ودليل المدرسين','Ratings & instructors'),desc:t('المكتب والبريد والتجارب','Office, email, and reviews')},
 {feature:'university-guide',url:'university-guide.html',icon:'cap',title:t('دليل الجامعة','University Guide'),desc:t('الكليات والتخصصات','Colleges and majors')},
 {feature:'calendar',url:'academic-calendar.html',icon:'cal',title:t('التقويم الأكاديمي','Academic Calendar'),desc:t('المواعيد المهمة','Important dates')}
];
const more=[
 {feature:'tools',url:'tools.html',icon:'grid',title:t('كل الأدوات','All Tools'),desc:t('كل خدمات UON Hub','Every UON Hub service')},
 {feature:'projects',url:'projects.html',icon:'bulb',title:t('مشاريع الطلاب','Student Projects'),desc:t('أعمال زملائك','Work by students')},
 {feature:'useful-sites',url:'useful-sites.html',icon:'link',title:t('روابط مهمة','Useful Links'),desc:t('مواقع تحتاجها','Sites you need')},
 {feature:'confessions',url:'confessions.html',icon:'chat',title:t('الاعترافات','Confessions'),desc:t('مساحة الطلاب','The student space')}
];
const supportFallback=[
 {name:'مركز أنجز',description:'دعم مخصص لطلاب السنة التأسيسية في الإنجليزية والرياضيات والحاسب ومهارات الدراسة.',booking_url:'https://portal.unizwa.edu.om/twc/',icon:'🚀',audience:'لطلاب السنة التأسيسية'},
 {name:'مركز تعزيز مسالك التعلم',description:'جلسات دعم أكاديمي وورش صغيرة لطلاب التخصص في المواد الأساسية.',booking_url:'https://portal.unizwa.edu.om/twc/',icon:'🎓',audience:'لطلاب التخصص'}
];
const footerFallback={
 footer_top_text:'رَبِّ زِدْنِي عِلْمًا',
 footer_credit_prefix:'صمم بحب من طلاب جامعة نزوى❤️.',
 footer_credit_label:'@uonhub',
 footer_credit_url:'https://www.instagram.com/uonhub',
 footer_rights:'جميع الحقوق محفوظة © 2026 UON Hub'
};

function applyTheme(){
 const theme=localStorage.getItem(THEME_KEY)==='dark'?'dark':'light';
 document.documentElement.dataset.theme=theme;
 document.documentElement.style.colorScheme=theme;
 const button=document.querySelector('#rdTheme');
 if(button){button.innerHTML=icon(theme==='dark'?'sun':'moon');button.setAttribute('aria-label',theme==='dark'?t('الوضع الفاتح','Light mode'):t('الوضع الداكن','Dark mode'))}
}
function toggleTheme(){const next=document.documentElement.dataset.theme==='dark'?'light':'dark';localStorage.setItem(THEME_KEY,next);localStorage.setItem('uonhub_theme',next);applyTheme()}
function dayCount(value){
 const days=Math.max(0,Math.trunc(Number(value)||0));
 if(en)return `${days} ${days===1?'day':'days'}`;
 if(days===1)return'يوم';
 if(days===2)return'يومين';
 if(days>=3&&days<=10)return`${days} أيام`;
 return`${days} يوم`;
}
function academicData(){
 const academic=currentAcademicPulse();
 if(!academic)return{icon:'📅',text:t('ما فيه موعد أكاديمي قريب حاليًا.','No upcoming academic date right now.')};
 const text=academic.state==='active'?`${academic.title} • ${t('جاري الآن','Happening now')}`:academic.daysUntilStart===0?`${academic.title} • ${t('اليوم','Today')}`:`${academic.title} • ${t('بعد','in')} ${dayCount(academic.daysUntilStart)}`;
 return{text};
}
function tile(x){return`<a class="calm-tile" href="${x.url}" data-feature="${x.feature}"><span class="calm-chip">${icon(x.icon)}</span><span><strong>${esc(x.title)}</strong><small>${esc(x.desc)}</small></span></a>`}
function row(x){return`<a class="calm-row" href="${x.url}" data-feature="${x.feature}"><span class="calm-chip">${icon(x.icon)}</span><span class="calm-row-text"><strong>${esc(x.title)}</strong><small>${esc(x.desc)}</small></span><span class="calm-next">${icon('next')}</span></a>`}
function supportCard(center){
 const booking=safeHref(center.booking_url,'support-centers.html');
 const isAnjiz=String(center.name||'').includes('أنجز');
 const isMasalik=/مسالك|learning pathways/i.test(String(center.name||''));
 const audience=en?(isAnjiz?'Foundation students':isMasalik?'Major students':center.audience||'Students'):(center.audience||(isAnjiz?'لطلاب السنة التأسيسية':'لطلاب التخصص'));
 const name=en?(isAnjiz?'Anjiz Center':isMasalik?'Learning Pathways Enhancement Center':center.name):center.name;
 const description=en?(isAnjiz?'Support for foundation-year students in English, mathematics, computing, and study skills.':isMasalik?'Academic support sessions and small workshops for major students in foundational courses.':center.description):center.description;
 return`<article class="uon-rd-support-card ${isAnjiz?'anjiz':'masalik'}"><div class="uon-rd-support-top"><span class="uon-rd-support-label">${esc(audience)}</span></div><h3>${esc(name)}</h3><p>${esc(description||t('دعم أكاديمي متاح لطلبة جامعة نزوى.','Academic support for University of Nizwa students.'))}</p><div class="uon-rd-support-actions"><a class="uon-rd-btn primary" href="${esc(booking)}" target="_blank" rel="noopener noreferrer">${t('احجز موعدك','Book a session')}</a></div></article>`;
}
function normalizeFooterValue(value,fallback=''){
 if(typeof value==='string')return value.trim()||fallback;
 if(value==null)return fallback;
 return String(value).trim()||fallback;
}
function normalizeFooterUrl(value){
 let url=normalizeFooterValue(value,footerFallback.footer_credit_url);
 if(/^www\./i.test(url))url=`https://${url}`;
 return safeHref(url,footerFallback.footer_credit_url);
}
function renderFooter(settings=footerFallback){
 const footer=document.querySelector('#rdManagedFooter');if(!footer)return;
 const top=normalizeFooterValue(settings.footer_top_text,footerFallback.footer_top_text);
 const prefix=normalizeFooterValue(settings.footer_credit_prefix,footerFallback.footer_credit_prefix);
 const label=normalizeFooterValue(settings.footer_credit_label,footerFallback.footer_credit_label);
 const url=normalizeFooterUrl(settings.footer_credit_url);
 const rights=normalizeFooterValue(settings.footer_rights,footerFallback.footer_rights);
 footer.innerHTML=`<div class="uon-rd-container uon-rd-footer-main"><p class="uon-rd-footer-prayer">${esc(top)}</p><p class="uon-rd-footer-credit">${esc(prefix)}</p><a class="uon-rd-footer-handle" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a><p class="uon-rd-footer-rights">${esc(rights)}</p><a class="uon-rd-footer-handle" href="privacy.html">${document.documentElement.lang==='en'?'Privacy':'الخصوصية'}</a></div>`;
 footer.removeAttribute('aria-busy');
}
async function loadFooterSettings(){
 renderFooter(footerFallback);
 try{
  const rows=await get('site_settings',`select=key,value&key=in.(${FOOTER_KEYS.join(',')})`);
  const settings={...footerFallback};
  for(const row of Array.isArray(rows)?rows:[])if(FOOTER_KEYS.includes(row.key))settings[row.key]=row.value;
  renderFooter(settings);
 }catch(error){console.warn('Footer settings unavailable',error)}
}
function header(){
 const node=document.querySelector('.site-header');if(!node)return;
 const link=(url,feature,label,cls='')=>`<a class="${cls}" href="${url}"${feature?` data-feature="${feature}"`:''}>${label}</a>`;
 node.className='calm-header';
 node.innerHTML=`<a class="calm-skip" href="#calmMain">${t('انتقل إلى المحتوى','Skip to content')}</a><div class="calm-header-in"><a class="calm-brand" href="index.html"><img src="/assets/uonhub-logo-original-20260904.jpeg" alt="" width="44" height="44"><strong>UON Hub</strong></a><nav class="calm-links" aria-label="${t('القائمة الرئيسية','Main navigation')}">${link('index.html','',t('الرئيسية','Home'),'active')}${link('schedule.html','schedule',t('جدولي','Schedule'))}${link('courses.html','courses',t('المقررات','Courses'))}${link('assistant.html','assistant',t('المساعد','Assistant'))}${link('tools.html','tools',t('الأدوات','Tools'))}</nav><div class="calm-actions"><button class="calm-icon" id="rdTheme" type="button"></button><button class="calm-icon" id="rdLang" type="button" aria-label="${t('English','العربية')}">${en?'ع':'EN'}</button></div></div>`;
 const sheet=[['courses.html','courses',t('المقررات','Courses')],['summaries.html','summaries',t('الملخصات والاختبارات','Summaries & Exams')],['groups.html','groups',t('المجموعات','Groups')],['gpa.html','gpa',t('حاسبة المعدل','GPA Calculator')],['ratings.html','ratings',t('التقييمات','Ratings')],['university-guide.html','university-guide',t('دليل الجامعة','University Guide')],['tools.html','tools',t('كل الأدوات','All Tools')]];
 const tab=(url,feature,name,label,cls='')=>`<a class="${cls}" href="${url}"${feature?` data-feature="${feature}"`:''}>${icon(name)}<span>${label}</span></a>`;
 document.body.insertAdjacentHTML('beforeend',`<nav class="calm-sheet" id="rdMobile" aria-label="${t('المزيد','More')}">${sheet.map(([url,feature,label])=>link(url,feature,label)).join('')}</nav><nav class="calm-tabs" aria-label="${t('التنقل السريع','Quick navigation')}">${tab('index.html','','home',t('الرئيسية','Home'),'active')}${tab('schedule.html','schedule','cal',t('جدولي','Schedule'))}${tab('assistant.html','assistant','spark',t('المساعد','Assistant'))}<button id="rdMenu" type="button" aria-expanded="false" aria-controls="rdMobile">${icon('more')}<span>${t('المزيد','More')}</span></button></nav>`);
 document.querySelector('#rdTheme')?.addEventListener('click',toggleTheme);
 document.querySelector('#rdLang')?.addEventListener('click',()=>{localStorage.setItem(LANG_KEY,en?'ar':'en');location.reload()});
 const menu=document.querySelector('#rdMobile'),trigger=document.querySelector('#rdMenu');
 const setMenu=open=>{menu?.classList.toggle('open',open);trigger?.setAttribute('aria-expanded',String(open))};
 trigger?.addEventListener('click',()=>setMenu(!menu?.classList.contains('open')));
 document.addEventListener('click',e=>{if(menu?.classList.contains('open')&&!e.target.closest('#rdMobile,#rdMenu'))setMenu(false)});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&menu?.classList.contains('open')){setMenu(false);trigger?.focus()}});
 applyTheme();
}
function renderPersonalWorkspace(){
 const node=document.querySelector('#rdNextClass');if(!node)return;
 const klass=nextClass();
 const englishDays={'الأحد':'Sunday','الاثنين':'Monday','الثلاثاء':'Tuesday','الأربعاء':'Wednesday','الخميس':'Thursday'};
 const day=klass?(en?(englishDays[klass.day]||klass.day):klass.day):'';
 node.innerHTML=klass?`<div class="calm-next-head"><span>${klass.state==='now'?t('محاضرتك الآن','In class now'):t('محاضرتك القادمة','Your next class')}</span><span>${esc(day)}</span></div><div class="calm-next-body"><span class="calm-next-time"><bdi>${esc(en?klass.start:formatClassTime(klass.start))}</bdi></span><span class="calm-next-info"><strong>${esc(klass.course||t('محاضرة','Class'))}</strong><small>${t('إلى','Until')} <bdi>${esc(en?klass.end:formatClassTime(klass.end))}</bdi>${klass.room?` · ${t('القاعة','Room')} ${esc(klass.room)}`:''}</small></span></div><a class="calm-next-action" href="schedule.html">${t('افتح جدولي','Open my schedule')}</a>`:`<div class="calm-next-head"><span>${t('جدولك','Your schedule')}</span></div><div class="calm-next-empty"><strong>${t('ابدأ بجدولك','Start with your schedule')}</strong><small>${t('أضف محاضراتك وبتظهر محاضرتك القادمة هنا.','Add your classes and your next one shows up here.')}</small></div><a class="calm-next-action" href="schedule.html">${t('أضف جدولي','Add my schedule')}</a>`;
 const recent=document.querySelector('#rdRecentCourses'),rows=recentCourses();
 try{let tasks=[];try{tasks=readStudentTasks()}catch{}const season=examSeasonModel({events:ACADEMIC_EVENTS,tasks,recent:rows,en});renderExamSeason(document.querySelector('#rdExamSeason'),season,en);
  // The exam card already says this; do not repeat it in the date strip.
  const pill=document.querySelector('.calm-pill'),academic=currentAcademicPulse();pill?.classList.toggle('calm-dup',Boolean(season?.ongoing&&academic?.state==='active'&&/اختبار/.test(academic.title)))}catch{}
 if(!recent)return;
 recent.hidden=!rows.length;
 recent.innerHTML=rows.length?`<div class="workspace-recent-heading"><h2>${t('رجوع سريع لموادك','Back to your courses')}</h2><span>${t('آخر ما تصفّحت على هذا الجهاز','Recently viewed on this device')}</span></div><div class="workspace-recent-list">${rows.map(row=>`<a href="${courseHref(row.code)}"><b dir="ltr">${esc(row.code)}</b><span>${esc(en?(row.name_en||row.name_ar):(row.name_ar||row.name_en))}</span><i aria-hidden="true">${icon('next')}</i></a>`).join('')}</div>`:'';
}
function bindHomeSearch(){
 const input=document.querySelector('#rdSearchInput'),results=document.querySelector('#rdSearchResults'),status=document.querySelector('#rdSearchStatus');
 let timer,sequence=0;
 document.querySelector('#rdSearch').addEventListener('submit',e=>{e.preventDefault();const q=input.value.trim();location.href=q?`search.html?q=${encodeURIComponent(q)}`:'search.html'});
 input.addEventListener('input',()=>{
  clearTimeout(timer);const current=++sequence,q=input.value.trim();results.hidden=true;status.textContent='';
  if(q.length<2)return;
  timer=setTimeout(async()=>{
   try{
    const rows=await rpc('uon_global_search_v44',{p_query:q,p_limit:6,p_language:lang});
    if(current!==sequence)return;
    const items=(Array.isArray(rows)?rows:[]).filter(row=>safeHref(row.url,''));
    results.innerHTML=items.map(row=>`<a href="${esc(safeHref(row.url,''))}"><strong>${esc(row.title||'')}</strong><small>${esc(row.subtitle||row.result_type||'')}</small></a>`).join('')+`<a class="workspace-search-all" href="search.html?q=${encodeURIComponent(q)}">${t('كل نتائج البحث','All search results')}</a>`;
    results.hidden=false;status.textContent=items.length?`${items.length} ${t('اقتراحات بحث','search suggestions')}`:t('اضغط بحث لعرض النتائج','Press Search to view results');
   }catch{if(current===sequence)status.textContent=t('اضغط بحث للمتابعة','Press Search to continue')}
  },260);
 });
 input.addEventListener('keydown',e=>{if(e.key==='Escape'){sequence++;clearTimeout(timer);results.hidden=true}});
 document.addEventListener('click',e=>{if(!e.target.closest('.workspace-search-wrap')){sequence++;clearTimeout(timer);results.hidden=true}});
}
function mount(){
 const main=document.querySelector('main');if(!main)return;
 const academic=academicData();
 const hour=new Date().getHours(),greeting=hour<12?t('صباح الخير','Good morning'):t('مساء الخير','Good evening');
 main.outerHTML=`<main class="calm-main" id="calmMain" tabindex="-1">
 <div class="calm-col">
  <section class="calm-intro"><h1>${greeting}</h1>
   <div class="workspace-search-wrap"><form class="calm-search" id="rdSearch" role="search">${icon('search')}<input id="rdSearchInput" type="search" enterkeyhint="search" autocomplete="off" maxlength="180" aria-label="${t('ابحث عن مادة أو خدمة','Search for a course or service')}" aria-describedby="rdSearchStatus" placeholder="${t('رمز المادة، اسمها، أو خدمة','Course code, name, or service')}"><button class="calm-sr" type="submit">${t('بحث','Search')}</button></form><div id="rdSearchResults" class="workspace-search-results" aria-label="${t('اقتراحات البحث','Search suggestions')}" hidden></div><span id="rdSearchStatus" class="calm-sr" role="status"></span></div></section>
  <section class="calm-block calm-tools"><h2>${t('أدواتك','Your tools')}</h2><div class="calm-tiles">${tools.map(tile).join('')}</div></section>
  <a class="calm-block calm-challenge" href="campus-map.html?challenge"><span aria-hidden="true"><svg viewBox="0 0 24 24" aria-hidden="true" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/></svg></span><span><strong>${t('تحدي الحرم','Campus challenge')}</strong><small>${t('لاقي 5 مباني بأسرع وقت وتحدَّ ربعك','Find 5 buildings fast and challenge your friends')}</small></span></a>
  <section class="calm-block calm-recent" id="rdRecentCourses" data-feature="courses" hidden></section>
  <section class="calm-block calm-uni"><h2>${t('الجامعة','University')}</h2><div class="calm-list">${university.map(row).join('')}</div></section>
  <section class="calm-block calm-more"><h2>${t('المزيد','More')}</h2><div class="calm-list">${more.map(row).join('')}</div></section>
 </div>
 <div class="calm-col calm-side">
  <section class="calm-lecture" id="rdNextClass" data-feature="schedule" aria-label="${t('جدولك الدراسي','Your schedule')}"></section>
  <a class="uon-rd-academic calm-pill" href="academic-calendar.html" data-feature="calendar"><span class="uon-rd-academic-icon">${icon('cal')}</span><strong>${esc(academic.text)}</strong><span class="calm-next">${icon('next')}</span></a>
  <section class="exam-season" id="rdExamSeason" hidden></section>
  <section class="calm-block calm-support" data-feature="support-centers"><h2>${t('مراكز الدعم','Support centers')}</h2><div class="calm-support-grid" id="rdSupportCenters" aria-busy="true">${supportFallback.map(supportCard).join('')}</div></section>
 </div></main>`;
 document.querySelector('.site-header')?.removeAttribute('aria-busy');
 renderPersonalWorkspace();bindHomeSearch();window.dispatchEvent(new Event('uon:home-ready'));mountStudentDock('home',en);
 window.addEventListener('focus',renderPersonalWorkspace);
 window.addEventListener('storage',renderPersonalWorkspace);
 setInterval(()=>{if(!document.hidden)renderPersonalWorkspace()},60000);
}
async function loadSupportCenters(){
 const root=document.querySelector('#rdSupportCenters');if(!root)return;
 try{
  const rows=await get('support_centers','select=name,description,booking_url,sort_order&active=eq.true&order=sort_order.asc&limit=2');
  if(Array.isArray(rows)&&rows.length)root.innerHTML=rows.map(supportCard).join('');
 }catch(error){console.warn('Support centers unavailable',error)}
 root.removeAttribute('aria-busy');
}
async function syncVisibility(){
 try{const state=await getUonState();const visibility=state?.visibility||{};document.querySelectorAll('[data-feature]').forEach(node=>{const key=node.dataset.feature;const hidden=visibility[key]===false;node.dataset.uonHidden=hidden?'true':'false';node.toggleAttribute('aria-hidden',hidden)})}catch(error){console.warn('Visibility state unavailable',error)}
}
header();mount();void loadSupportCenters();void loadFooterSettings();await syncVisibility();await applyFeatureStates(document).catch(()=>{});trackClicks();watchUonMaintenance();void trackEvent('page_view',{page:'home_student_workspace_v68',language:lang});
window.addEventListener('focus',()=>{void loadSupportCenters();void loadFooterSettings();void syncVisibility();void applyFeatureStates(document)});
