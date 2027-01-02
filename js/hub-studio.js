/* Progressive enhancement only: the original page owns all forms and data. */
(()=>{
 const root=document.documentElement;
 const en=()=>root.lang==='en';
 const PATHS={home:'<path d="m4 11 8-7 8 7v9h-5v-6H9v6H4z"/>',cal:'<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M9 3v4M15 3v4"/>',spark:'<path d="M12 3c.8 4.5 2.5 6.5 7 7.5-4.5 1-6.2 3-7 7.5-.8-4.5-2.5-6.5-7-7.5 4.5-1 6.2-3 7-7.5z"/>',more:'<path d="M5 12h.01M12 12h.01M19 12h.01"/>'};
 const SHEET=[['courses.html','courses','المقررات','Courses'],['summaries.html','summaries','الملخصات والاختبارات','Summaries & Exams'],['groups.html','groups','المجموعات','Groups'],['gpa.html','gpa','حاسبة المعدل','GPA Calculator'],['ratings.html','ratings','التقييمات','Ratings'],['university-guide.html','university-guide','دليل الجامعة','University Guide'],['tools.html','tools','كل الأدوات','All Tools']];
 // Page headers share the home banner's look: kicker, title and intro on green with a small moving picture.
 const ART={summaries:['files',3],courses:['files',3],gpa:['chart',4],schedule:['grid',12],'academic-calendar':['grid',12],tools:['grid',12],groups:['chat',0],ratings:['stars',3],'university-guide':['files',3]};
 function banner(){
  if(document.querySelector('.hub-banner'))return;
  const page=location.pathname.split('/').pop().replace(/\.html$/,'');
  const spec=ART[page];if(!spec)return;
  const title=document.querySelector('main :is(.summaries-hero,.gpa-hero,.groups-hero,.calendar-hero,.tools-hero,.guide-hero,.course-center-hero,.page-hero,.schedule-title-block) h1, main .schedule-title-block h1');
  if(!title)return;
  const host=title.parentElement;
  const parts=[...host.children].filter(node=>node===title||node.matches('p,.badge,[class*="kicker"]'));
  const box=document.createElement('div');box.className='hub-banner';
  const copy=document.createElement('div');copy.className='hub-banner-copy';
  const art=document.createElement('span');art.className='hub-art hub-art-'+spec[0];art.setAttribute('aria-hidden','true');
  art.innerHTML=spec[0]==='chat'?'<i></i><i><i></i><i></i><i></i></i>':'<i></i>'.repeat(spec[1]);
  host.insertBefore(box,parts[0]);copy.append(...parts);box.append(copy,art);
 }
 // Phone navigation shared with the home page. Staff pages keep their own.
 function tabBar(){
  if(document.querySelector('.hub-tabs,.calm-tabs'))return;
  const page=location.pathname.split('/').pop().replace(/\.html$/,'')||'index';
  if(/^(index|admin.*|owner-dashboard|tools-control|security-test|maintenance|offline|reset|go|google-connect|tool-preview|404)$/.test(page))return;
  const t=(ar,english)=>en()?english:ar;
  const icon=name=>`<svg aria-hidden="true" viewBox="0 0 24 24">${PATHS[name]}</svg>`;
  const tab=(href,feature,name,label)=>`<a href="/${href}"${feature?` data-feature="${feature}"`:''}${href===page+'.html'?' class="active" aria-current="page"':''}>${icon(name)}<span>${label}</span></a>`;
  document.body.insertAdjacentHTML('beforeend',`<nav class="hub-sheet" id="hubSheet" aria-label="${t('المزيد','More')}">${SHEET.map(([href,feature,ar,english])=>`<a href="/${href}" data-feature="${feature}">${t(ar,english)}</a>`).join('')}</nav><nav class="hub-tabs" aria-label="${t('التنقل السريع','Quick navigation')}">${tab('index.html','','home',t('الرئيسية','Home'))}${tab('schedule.html','schedule','cal',t('جدولي','Schedule'))}${tab('assistant.html','assistant','spark',t('المساعد','Assistant'))}<button type="button" id="hubMore" aria-expanded="false" aria-controls="hubSheet">${icon('more')}<span>${t('المزيد','More')}</span></button></nav>`);
  document.body.classList.add('has-hub-tabs');
  const sheet=document.querySelector('#hubSheet'),more=document.querySelector('#hubMore');
  const set=open=>{sheet.classList.toggle('open',open);more.setAttribute('aria-expanded',String(open))};
  more.addEventListener('click',()=>set(!sheet.classList.contains('open')));
  document.addEventListener('click',event=>{if(!event.target.closest('#hubSheet,#hubMore'))set(false)});
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&sheet.classList.contains('open')){set(false);more.focus()}});
 }
 function decorate(){
  const main=document.querySelector('main');
  const isHome=['/','/index.html'].includes(location.pathname);
  if(!isHome&&!document.querySelector('.hub-home-link')){
   const back=document.createElement('a');back.className='hub-home-link';back.href='/index.html';
   back.innerHTML='<span aria-hidden="true">⌂</span><span data-ar="الرجوع للرئيسية" data-en="Back to home">'+(en()?'Back to home':'الرجوع للرئيسية')+'</span>';
   if(main)main.prepend(back);else document.body.prepend(back);
  }
  document.querySelectorAll('.uon-student-dock').forEach(node=>node.remove());
  document.body.classList.remove('has-student-dock');
  if(main&&!document.querySelector('.hub-skip')){
   if(!main.id)main.id='hubMain';
   const skip=document.createElement('a');skip.className='hub-skip';skip.href=`#${main.id}`;
   skip.dataset.ar='انتقل إلى المحتوى';skip.dataset.en='Skip to content';
   skip.textContent=en()?'Skip to content':'انتقل إلى المحتوى';
   main.tabIndex=-1;document.body.prepend(skip);
  }
  tabBar();
  banner();
  document.querySelectorAll('.uon-rd-card,.uon-rd-support-card,.gpa-panel,.guide-hero,.groups-hero,.cal-hero,.support-hero,.course-center-hero').forEach(card=>{
   if(card.dataset.hubObserved)return;card.dataset.hubObserved='1';reveal.observe(card);
  });
 }
 const reveal=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting){entry.target.classList.add('hub-arrive');reveal.unobserve(entry.target)}},{threshold:.08});
 let scheduled=false;
 new MutationObserver(records=>{
  if(scheduled||!records.some(record=>record.addedNodes.length))return;
  scheduled=true;requestAnimationFrame(()=>{scheduled=false;decorate()});
 }).observe(document.body,{childList:true,subtree:true});
 // Legacy page bootstraps append styles after load; keep the single studio layer last.
 const style=document.querySelector('#hubStudioStyle');
 // Moving the studio <link> makes the browser re-load it, so the page briefly renders
 // without studio styles and the layout jumps (CLS). Move late styles in front of it instead.
 new MutationObserver(records=>{
  if(!style||!style.isConnected)return;
  for(const record of records)for(const node of record.addedNodes){
   if(node===style||!(node instanceof Element))continue;
   const isStyle=node.matches('style')||node.matches('link[rel=stylesheet]');
   if(isStyle&&(style.compareDocumentPosition(node)&Node.DOCUMENT_POSITION_FOLLOWING))document.head.insertBefore(node,style);
  }
 }).observe(document.head,{childList:true});
 document.addEventListener('keydown',event=>{
  if(event.key==='Escape'){
   const menu=document.querySelector('#rdMobile.open');
   if(menu){menu.classList.remove('open');const trigger=document.querySelector('#rdMenu');trigger?.setAttribute('aria-expanded','false');trigger?.focus()}
  }
 });
 decorate();
})();
