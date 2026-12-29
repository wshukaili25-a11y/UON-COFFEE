import {readGpaDraft,writeGpaDraft} from './gpa-draft.js';
import {requiredGpa} from './gpa-target.js';
import {setupNav,enforceUonMaintenance,watchUonMaintenance,$} from './core.js';setupNav();
// Do not hold the calculator back on the network: it works locally, and the check redirects by itself.
enforceUonMaintenance().then(watchUonMaintenance);
const lang=document.documentElement.lang==='en'?'en':'ar',en=lang==='en',t=(ar,enText)=>en?enText:ar;
const grades={A:4,'A-':3.7,'B+':3.3,B:3,'B-':2.7,'C+':2.3,C:2,'C-':1.7,'D+':1.3,D:1,F:0};const body=$('#courses');
const opts=(s='A')=>Object.entries(grades).map(([g])=>`<option ${g===s?'selected':''}>${g}</option>`).join('');
let restoring=true;
const draftStatus=$('#gpaDraftStatus');
function saveDraft(){
 if(restoring)return;
 const draft={version:1,currentGpa:$('#currentGpa').value,previousHours:$('#previousHours').value,courses:[...body.rows].map(row=>({code:row.querySelector('input').value,hours:row.querySelector('.hrs').value,grade:row.querySelector('.new').value,repeated:row.querySelector('.repeat').value==='yes',previousGrade:row.querySelector('.old').value||'F'}))};
 let saved=false;try{saved=writeGpaDraft(localStorage,draft)}catch{}
 if(draftStatus)draftStatus.textContent=saved?t('تم الحفظ على هذا الجهاز','Saved on this device'):t('تعذّر الحفظ على هذا الجهاز؛ احتفظ بمدخلاتك قبل إغلاق الصفحة.','Could not save on this device; keep a copy before closing the page.');
}
function add(course=null,focus=false){const tr=document.createElement('tr');tr.innerHTML=`<td><input placeholder="STAT101" aria-label="${t('رمز المادة','Course code')}"></td><td><input class="hrs" aria-label="${t('الساعات','Credits')}" type="number" min=".5" step=".5" value="3"></td><td><select class="new" aria-label="${t('التقدير الجديد','New grade')}">${opts()}</select></td><td><select class="repeat" aria-label="${t('هل المادة معادة؟','Repeated course?')}"><option value="no">${t('لا','No')}</option><option value="yes">${t('نعم','Yes')}</option></select></td><td><select class="old" aria-label="${t('التقدير السابق','Previous grade')}" disabled><option value="">—</option>${opts('F')}</select></td><td class="net">12.00</td><td><button class="gpa-remove" type="button" aria-label="${t('حذف المادة','Remove course')}">✕</button></td>`;const labels=[t('المادة','Course'),t('الساعات','Credits'),t('التقدير الجديد','New grade'),t('معادة؟','Repeated?'),t('التقدير السابق','Previous grade'),t('صافي النقاط','Net points'),t('إجراء','Action')];[...tr.cells].forEach((cell,index)=>cell.dataset.label=labels[index]);tr.querySelector('button').onclick=()=>{const next=tr.nextElementSibling||tr.previousElementSibling;tr.remove();calc();(next?.querySelector('input')||$('#addCourse')).focus()};tr.querySelector('.repeat').onchange=e=>{tr.querySelector('.old').disabled=e.target.value!=='yes';calc()};tr.querySelectorAll('input,select').forEach(x=>x.addEventListener('input',calc));if(course){tr.querySelector('input').value=course.code;tr.querySelector('.hrs').value=course.hours;tr.querySelector('.new').value=course.grade;tr.querySelector('.repeat').value=course.repeated?'yes':'no';tr.querySelector('.old').value=course.previousGrade;tr.querySelector('.old').disabled=!course.repeated}body.append(tr);if(!restoring)calc();if(focus)tr.querySelector('input').focus()}
function renderTarget(currentGpa,previousHours,tableHours){
 const out=$('#targetResult'),field=$('#nextHours'),target=$('#targetGpa').value;
 field.placeholder=String(tableHours);
 const repeated=[...body.rows].filter(r=>r.querySelector('.repeat').value==='yes').map(r=>({hours:Math.max(0,+r.querySelector('.hrs').value||0),previousPoints:grades[r.querySelector('.old').value]||0}));
 const r=target===''?null:requiredGpa({currentGpa,previousHours,target:+target,hours:field.value===''?tableHours:+field.value,repeated});
 out.textContent=!r?t('اكتب المعدل الذي تريد الوصول إليه.','Enter the GPA you want to reach.')
  :r.status==='ok'?t(`تحتاج معدلًا فصليًا ${r.needed.toFixed(2)} على الأقل.`,`You need a semester GPA of at least ${r.needed.toFixed(2)}.`)
  :r.status==='reached'?t('ستبقى فوق هدفك مهما كانت درجاتك هذا الفصل.','You stay above your target whatever you score this semester.')
  :r.status==='impossible'?t(`لا يمكن الوصول إليه في فصل واحد. أعلى تراكمي ممكن ${r.best.toFixed(2)}.`,`Not reachable in one semester. The highest possible cumulative GPA is ${r.best.toFixed(2)}.`)
  :r.status==='repeated-mismatch'?t('ساعات المواد المعادة أكبر من ساعات الفصل أو من ساعاتك السابقة.','Repeated-course hours exceed the semester hours or your previous hours.')
  :t('تأكد من المعدل المستهدف (حتى 4.00) وساعات الفصل.','Check the target GPA (up to 4.00) and the semester hours.');
}
function calc(){let currentPoints=0,currentHours=0,previousRemoved=0,net=0;[...body.rows].forEach(r=>{const h=Math.max(0,+r.querySelector('.hrs').value||0),n=grades[r.querySelector('.new').value]||0,rep=r.querySelector('.repeat').value==='yes',old=rep?(grades[r.querySelector('.old').value]||0):0;const newP=h*n,oldP=h*old,netP=newP-oldP;r.querySelector('.net').textContent=netP.toFixed(2);currentPoints+=newP;currentHours+=rep?0:h;previousRemoved+=oldP;net+=netP});const oldG=Math.min(4,Math.max(0,+$('#currentGpa').value||0)),oldH=Math.max(0,+$('#previousHours').value||0);const semHours=[...body.rows].reduce((s,r)=>s+(+r.querySelector('.hrs').value||0),0);$('#semesterGpa').textContent=semHours?(currentPoints/semHours).toFixed(2):'0.00';renderTarget(oldG,oldH,semHours);const totalH=oldH+currentHours;$('#cumulativeGpa').textContent=totalH?(((oldG*oldH)-previousRemoved+currentPoints)/totalH).toFixed(2):'0.00';$('#netPoints').textContent=net.toFixed(2);saveDraft()}
$('#addCourse').onclick=()=>add(null,true);
$('#clear').onclick=()=>{body.replaceChildren();$('#currentGpa').value='0';$('#previousHours').value='0';$('#targetGpa').value='';$('#nextHours').value='';add(null,true)};
['currentGpa','previousHours','targetGpa','nextHours'].forEach(id=>$('#'+id).oninput=calc);
// min/max on the inputs do not stop typed values, so correct them when the field is left.
for(const [id,max] of [['currentGpa',4],['previousHours',Infinity]])$('#'+id).addEventListener('change',e=>{const v=+e.target.value;if(v<0||v>max){e.target.value=Math.min(max,Math.max(0,v));e.target.dispatchEvent(new Event('input',{bubbles:true}))}});
let draft=null;try{draft=readGpaDraft(localStorage)}catch{}
if(draft){$('#currentGpa').value=draft.currentGpa;$('#previousHours').value=draft.previousHours;draft.courses.forEach(course=>add(course))}else{add();add();add()}
calc();restoring=false;
if(draft&&draftStatus)draftStatus.textContent=t('تم استرجاع مدخلاتك المحفوظة على هذا الجهاز','Your saved inputs were restored on this device');
