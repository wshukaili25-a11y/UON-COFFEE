/* Home page motion banner: short looping scenes that link to the main tools. */
import{currentAcademicPulse}from'./student-pulse.js?v=61.2.0';

const en=localStorage.getItem('uon_language')==='en';
const t=(ar,enText)=>en?enText:ar;

const bars=n=>'<i></i>'.repeat(n);
function scenes(){
 const academic=currentAcademicPulse(new Date());
 const days=academic&&academic.state!=='active'?Math.max(0,Math.trunc(academic.daysUntilStart)):0;
 const list=[];
 if(academic)list.push({feature:'calendar',url:'academic-calendar.html',tone:'dark',
  title:days?t('الموعد القادم','Next date'):t('يحصل الآن','Happening now'),
  text:'',art:days?`<b class="hm-days">${days}</b>`:'<span class="hm-live"><i></i></span>'});
 list.push(
  {feature:'summaries',url:'summaries.html',tone:'green',title:t('ملخصات موادك','Course summaries'),text:t('واختبارات سابقة','And past exams'),art:`<span class="hm-files">${bars(3)}</span>`},
  {feature:'gpa',url:'gpa.html',tone:'teal',title:t('احسب معدلك','Your GPA'),text:t('الحالي والمستهدف','Current and target'),art:`<span class="hm-chart">${bars(4)}</span>`},
  {feature:'schedule',url:'schedule.html',tone:'dark',title:t('رتّب جدولك','Plan your week'),text:t('محاضراتك في مكان واحد','All your lectures in one place'),art:`<span class="hm-grid">${bars(12)}</span>`},
  {feature:'assistant',url:'assistant.html',tone:'green',title:t('اسأل المساعد','Ask the assistant'),text:t('متى يبدأ الفصل؟','When does the term start?'),art:`<span class="hm-chat"><i></i><i>${bars(3)}</i></span>`});
 return list;
}

function mount(){
 const intro=document.querySelector('.calm-intro');
 if(!intro||document.querySelector('.hm'))return;
 const items=scenes();
 const box=document.createElement('section');
 box.className='hm calm-block';
 box.setAttribute('aria-label',t('أهم الأدوات','Highlights'));
 box.innerHTML=items.map(s=>`<a class="hm-scene hm-${s.tone}" href="${s.url}" data-feature="${s.feature}"><span class="hm-copy"><strong>${s.title}</strong><small>${s.text}</small></span><span class="hm-art" aria-hidden="true">${s.art}</span></a>`).join('')+`<div class="hm-bar">${items.map((s,i)=>`<button type="button" class="hm-dot" aria-label="${s.title}" data-i="${i}"><span><i></i></span></button>`).join('')}<button type="button" class="hm-toggle"></button></div>`;
 // The calendar title comes from the pill under it, which is already translated.
 const calendarText=box.querySelector('[data-feature="calendar"] small');
 const pill=document.querySelector('.uon-rd-academic strong');
 const fill=()=>{if(calendarText&&pill)calendarText.textContent=pill.textContent};
 fill();
 if(pill)new MutationObserver(fill).observe(pill,{childList:true,characterData:true,subtree:true});
 intro.after(box);

 const dots=[...box.querySelectorAll('.hm-dot')];
 const slides=[...box.querySelectorAll('.hm-scene')],toggle=box.querySelector('.hm-toggle');
 const still=matchMedia('(prefers-reduced-motion: reduce)').matches||document.documentElement.dataset.hubMotion==='off';
 let current=0,paused=still;
 const hidden=slide=>document.querySelector(`.calm-tools [data-feature="${slide.dataset.feature}"]`)?.dataset.uonHidden==='true';
 const show=index=>{current=index;slides.forEach((slide,i)=>{slide.classList.toggle('on',i===index);slide.tabIndex=i===index?0:-1;slide.setAttribute('aria-hidden',String(i!==index))});dots.forEach((dot,i)=>{dot.classList.toggle('on',i===index);dot.classList.toggle('done',i<index);dot.setAttribute('aria-current',String(i===index))})};
 const advance=()=>{for(let step=1;step<=slides.length;step++){const next=(current+step)%slides.length;if(!hidden(slides[next]))return show(next)}};
 const label=()=>{toggle.innerHTML=`<svg viewBox="0 0 24 24" aria-hidden="true">${paused?'<path d="M8 5v14l11-7z"/>':'<path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.500z"/>'}</svg>`;toggle.setAttribute('aria-label',paused?t('شغّل الحركة','Play animation'):t('أوقف الحركة','Pause animation'));box.classList.toggle('hm-paused',paused)};
 toggle.addEventListener('click',()=>{paused=!paused;box.classList.remove('hm-still');label()});
 dots.forEach((dot,i)=>dot.addEventListener('click',()=>show(i)));
 // The progress bar is the clock: pausing it (button, hover, focus) pauses the scenes.
 box.addEventListener('animationend',e=>{if(e.animationName==='hm-fill')advance()});
 box.classList.toggle('hm-still',still);
 show(0);label();
}

if(document.querySelector('.calm-intro'))mount();
else window.addEventListener('uon:home-ready',mount,{once:true});

// Sections below the fold rise in once as they are reached.
function reveal(){
 if(matchMedia('(prefers-reduced-motion: reduce)').matches||document.documentElement.dataset.hubMotion==='off')return;
 const seen=new IntersectionObserver(entries=>{for(const e of entries)if(e.isIntersecting){seen.unobserve(e.target);if(e.boundingClientRect.top>innerHeight*.5)e.target.classList.add('hm-in')}},{threshold:.1});
 document.querySelectorAll('.calm-block,.calm-lecture').forEach(node=>seen.observe(node));
}
if(document.querySelector('.calm-intro'))reveal();
else window.addEventListener('uon:home-ready',reveal,{once:true});
