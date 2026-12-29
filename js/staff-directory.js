import {$,rpc,esc,openModal,debounce} from './core.js';

const t=(ar,en)=>document.documentElement.lang==='en'?en:ar;
const input=$('#staffSearch'),list=$('#staffResults'),status=$('#staffStatus');
let latest=0;

function card(person){
  const email=String(person.email||'').trim();
  const rows=[
    [t('القسم','Department'),person.department],
    [t('المكتب','Office'),person.office_location],
    [t('التحويلة','Extension'),person.extension],
  ].filter(([,value])=>String(value||'').trim());
  return `<article class="r38-stat"><strong dir="auto">${esc(person.full_name)}</strong><span dir="auto">${esc(person.job_title||'')}</span>`
    +rows.map(([label,value])=>`<span>${esc(label)}: <bdi>${esc(value)}</bdi></span>`).join('')
    +(email?`<a href="mailto:${esc(email)}" dir="ltr">${esc(email)}</a>`:'')
    +`<button type="button" class="btn" data-rate="${esc(person.full_name)}">${t('أضف تقييمًا','Add a rating')}</button></article>`;
}

async function search(){
  const query=input.value.trim(),request=++latest;
  list.innerHTML='';
  if(query.length<2){status.textContent=t('اكتب حرفين على الأقل من الاسم بالإنجليزية أو اسم القسم.','Type at least two letters of a name or department.');return}
  status.textContent=t('جارٍ البحث…','Searching…');
  try{
    const people=await rpc('uon_staff_lookup',{p_query:query});
    if(request!==latest)return;
    list.innerHTML=people.map(card).join('');
    status.textContent=people.length
      ?(people.length===20?t('تظهر أول 20 نتيجة، اكتب اسمًا أدق.','Showing the first 20 results. Type a fuller name.'):'')
      :t('ما حصلنا أحدًا بهذا الاسم. الأسماء في الدليل بالإنجليزية.','No one matches. Names in the directory are in English.');
  }catch(error){
    console.warn('[staff] lookup failed',error);
    if(request===latest)status.textContent=t('تعذر البحث في الدليل الآن. حاول لاحقًا.','The directory is unavailable right now. Try again later.');
  }
}

input?.addEventListener('input',debounce(search,300));
list?.addEventListener('click',event=>{
  const name=event.target.closest('[data-rate]')?.dataset.rate;
  if(!name)return;
  const form=$('#ratingForm');
  if(form.elements.target_type)form.elements.target_type.value='instructor';
  form.elements.target_name.value=name;
  openModal('ratingModal');
});
