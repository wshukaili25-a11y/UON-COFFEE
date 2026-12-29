import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.110.8';
import { gapKnowledge, officialUrl } from './gaps.mjs';

const TOKEN=Deno.env.get('TELEGRAM_BOT_TOKEN')!;
const SUPABASE_URL=Deno.env.get('SUPABASE_URL')!;
const SERVICE_ROLE_KEY=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const SECRET=Deno.env.get('TELEGRAM_WEBHOOK_SECRET')!;
const SITE=(Deno.env.get('SITE_URL')||'https://uonhub.space').replace(/\/$/,'');
const db=createClient(SUPABASE_URL,SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});

const allowedOrigins=new Set(['https://uonhub.space','https://www.uonhub.space']);
function cors(req:Request){const value=req.headers.get('origin')||'';try{const host=new URL(value).hostname;if(allowedOrigins.has(value)||(host.endsWith('.vercel.app')&&(host.startsWith('uon-')||host.startsWith('uon-hub-'))))return value}catch{}return'https://uonhub.space'}
function headers(req:Request){return{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','Access-Control-Allow-Origin':cors(req),'Access-Control-Allow-Headers':'content-type,x-admin-password,authorization,apikey,x-telegram-bot-api-secret-token','Access-Control-Allow-Methods':'POST,OPTIONS',Vary:'Origin'}}
const out=(req:Request,body:any,status=200)=>new Response(JSON.stringify(body),{status,headers:headers(req)});
async function tg(method:string,body:any){const r=await fetch(`https://api.telegram.org/bot${TOKEN}/${method}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(7000)});const text=await r.text();let data:any={};try{data=text?JSON.parse(text):{}}catch{data={description:text}}if(!r.ok||data?.ok===false){const message=String(data?.description||text||`Telegram ${r.status}`);if(method==='editMessageText'&&message.toLowerCase().includes('message is not modified'))return{ok:true,unchanged:true};throw new Error(message)}return data}
async function getAdmin(sender:string){if(!sender)return null;const{data}=await db.from('telegram_admins').select('chat_id,name,role,permissions,active').eq('chat_id',sender).eq('active',true).maybeSingle();return data}
async function authorizedPassword(req:Request){const password=req.headers.get('x-admin-password')||'';if(!password)return false;const{data,error}=await db.rpc('uon_admin_authorized',{p_password:password});return !error&&data===true}

function homeKeyboard(){return[
 [{text:'📊 لوحة المالك',callback_data:'v42:dashboard'}],
 [{text:'🕓 المراجعة',callback_data:'v42:pending'},{text:'🗂 المحتوى',callback_data:'manage:menu'}],
 [{text:'🛠 الأدوات والخدمات',callback_data:'services'},{text:'🔧 صيانة الموقع',callback_data:'maintenance:menu'}],
 [{text:'📘 المقررات',callback_data:'v42:courses'},{text:'🤖 UON AI',callback_data:'v42:aihandoffs'}],
 [{text:'🧠 أسئلة بدون جواب',callback_data:'v42:gaps'}],
 [{text:'📤 الرفع والاستيراد',callback_data:'v42:uploads'},{text:'☎️ أرقام التواصل',callback_data:'contacts'}],
 [{text:'⚙️ الإعدادات',callback_data:'settings:menu'},{text:'💾 النسخ والصلاحيات',callback_data:'backup:menu'}],
 [{text:'🌐 لوحة الإدارة',url:`${SITE}/admin.html`},{text:'📈 Dashboard',url:`${SITE}/owner-dashboard.html`}]
]}
async function home(chatId:string,messageId=0,name=''){const text=`لوحة إدارة UON Hub${name?`\nمرحبًا ${name} 👋`:''}\n\nاختر القسم المطلوب. الإدارة مرتبة الآن بمسار واحد لكل وظيفة.`;const body:any={chat_id:chatId,text,disable_web_page_preview:true,reply_markup:{inline_keyboard:homeKeyboard()}};if(messageId){body.message_id=messageId;return tg('editMessageText',body)}return tg('sendMessage',body)}
async function help(chatId:string){return tg('sendMessage',{chat_id:chatId,text:'أوامر الإدارة السريعة:\n/menu — القائمة الرئيسية\n/ping — فحص البوت\n/diagnostics — تشخيص الطلبات\n/contacts — إدارة أرقام التواصل\n/groupsreview — مراجعة مجموعات واتساب\n/cancel — إلغاء أي خطوة قائمة\n/stats — ملخص سريع\n\nباقي الإدارة من الأزرار المرتبة في /menu.',reply_markup:{inline_keyboard:[[{text:'🏠 القائمة الرئيسية',callback_data:'v42:home'}]]}})}

// Knowledge gaps: questions students asked that UON AI could not answer from an
// approved official source. Answering one here inserts it straight into the
// knowledge base the assistant reads, same as the answer-gap action in
// admin-ai-sources.html.
async function clearConvo(chatId:string){await db.from('telegram_conversations').delete().eq('chat_id',chatId)}
async function getConvo(chatId:string){const{data}=await db.from('telegram_conversations').select('state,data').eq('chat_id',chatId).maybeSingle();return data as{state:string,data:any}|null}
async function setConvo(chatId:string,state:string,convoData:any){await db.from('telegram_conversations').upsert({chat_id:chatId,state,data:convoData||{},updated_at:new Date().toISOString()})}
async function openGaps(){const{data}=await db.from('uon_ai_knowledge_gaps').select('normalized_topic,sample_question,times_seen,negative_feedback_count,last_seen_at').eq('status','open').order('priority_score',{ascending:false}).limit(8);return data||[]}
function shorten(value:string,n:number){const v=String(value||'').trim();return v.length>n?`${v.slice(0,n-1)}…`:v}
function gapsHome(){return{inline_keyboard:[[{text:'⬅️ القائمة الرئيسية',callback_data:'v42:home'}]]}}

async function gapsList(chatId:string,messageId:number){
 const gaps=await openGaps();
 const text=gaps.length?`أسئلة الطلبة اللي ما حصلت جواب رسمي معتمد (${gaps.length}):`:'ما فيه أسئلة بدون جواب حاليًا ✅';
 const rows=gaps.map((g:any,i:number)=>[{text:`❓ ${shorten(g.sample_question,46)} · ×${g.times_seen}`,callback_data:`v42:gap:${i}`}]);
 rows.push([{text:'⬅️ القائمة الرئيسية',callback_data:'v42:home'}]);
 return tg('editMessageText',{chat_id:chatId,message_id:messageId,text,reply_markup:{inline_keyboard:rows}});
}
async function gapDetail(chatId:string,messageId:number,index:number){
 const gap=(await openGaps())[index];
 if(!gap)return tg('editMessageText',{chat_id:chatId,message_id:messageId,text:'السؤال هذا ما عاد موجود بالقائمة.',reply_markup:gapsHome()});
 const seen=gap.last_seen_at?new Date(gap.last_seen_at).toLocaleDateString('ar-OM',{timeZone:'Asia/Muscat'}):'';
 const text=`❓ ${gap.sample_question}\n\nسُئل ${gap.times_seen} مرة${gap.negative_feedback_count?` · تقييم سلبي ${gap.negative_feedback_count} مرة`:''}${seen?`\nآخر مرة: ${seen}`:''}\n\nتبي تجاوب عليه أو تتجاهله؟`;
 return tg('editMessageText',{chat_id:chatId,message_id:messageId,text,reply_markup:{inline_keyboard:[[{text:'✍️ أجب',callback_data:`v42:gapans:${index}`},{text:'🚫 تجاهل',callback_data:`v42:gapign:${index}`}],[{text:'⬅️ رجوع',callback_data:'v42:gaps'}]]}});
}
async function startGapAnswer(chatId:string,messageId:number,index:number){
 const gap=(await openGaps())[index];
 if(!gap)return gapDetail(chatId,messageId,index);
 await setConvo(chatId,'gap_answer',{step:'answer',topic:gap.normalized_topic,question:gap.sample_question});
 return tg('editMessageText',{chat_id:chatId,message_id:messageId,text:`❓ ${gap.sample_question}\n\nابعت الجواب الصحيح (20 حرف فأكثر). أرسل /cancel للإلغاء.`});
}
async function ignoreGap(chatId:string,messageId:number,index:number){
 const gap=(await openGaps())[index];
 if(!gap)return gapDetail(chatId,messageId,index);
 const now=new Date().toISOString();
 await db.from('uon_ai_knowledge_gaps').update({status:'ignored',updated_at:now}).eq('normalized_topic',gap.normalized_topic).eq('status','open');
 return tg('editMessageText',{chat_id:chatId,message_id:messageId,text:`تم تجاهل: ${shorten(gap.sample_question,120)}`,reply_markup:gapsHome()});
}
async function gapAnswerStep(chatId:string,convoData:any,text:string){
 if(convoData?.step==='answer'){
  const answer=text.trim();
  if(answer.length<20)return tg('sendMessage',{chat_id:chatId,text:'الجواب قصير. اكتب جواب واضح 20 حرف فأكثر، أو /cancel.'});
  await setConvo(chatId,'gap_answer',{...convoData,step:'source',answer});
  return tg('sendMessage',{chat_id:chatId,text:'تمام ✅ الحين ابعت رابط الصفحة الرسمية (يبدأ https:// من unizwa.edu.om). أو /cancel.'});
 }
 if(convoData?.step==='source'){
  const url=officialUrl(text.trim());
  if(!url)return tg('sendMessage',{chat_id:chatId,text:'الرابط لازم رابط رسمي من unizwa.edu.om ويبدأ https://. أعد إرساله، أو /cancel.'});
  const{data:gap}=await db.from('uon_ai_knowledge_gaps').select('normalized_topic,sample_question').eq('normalized_topic',convoData.topic).eq('status','open').maybeSingle();
  if(!gap){await clearConvo(chatId);return tg('sendMessage',{chat_id:chatId,text:'هذا السؤال انحل أو انتجاهل من عضو ثاني قبل ما تخلّص.',reply_markup:gapsHome()})}
  const k=gapKnowledge(gap.sample_question,convoData.answer,url,new Date().toISOString());
  if(k.error){await clearConvo(chatId);return tg('sendMessage',{chat_id:chatId,text:'تعذر حفظ الجواب. ابدأ من جديد من /menu.',reply_markup:gapsHome()})}
  const{error:insertError}=await db.from('uon_ai_knowledge').insert(k.row);
  if(insertError){return tg('sendMessage',{chat_id:chatId,text:'صار خطأ وقت الحفظ. حاول إرسال الرابط مرة ثانية.'})}
  const now=new Date().toISOString();
  await db.from('uon_ai_knowledge_gaps').update({status:'resolved',resolved_at:now,updated_at:now,resolution_reason:'answered via telegram'}).eq('normalized_topic',gap.normalized_topic);
  await clearConvo(chatId);
  return tg('sendMessage',{chat_id:chatId,text:`تمت الإضافة ✅ وصار الجواب معتمد ومتاح للمساعد فورًا.\n\n❓ ${gap.sample_question}`,reply_markup:gapsHome()});
 }
 await clearConvo(chatId);
 return tg('sendMessage',{chat_id:chatId,text:'صار خطأ بالخطوات. ابدأ من جديد من /menu.',reply_markup:gapsHome()});
}

// null means the count could not be read, so it is shown as unknown rather than zero.
async function countRows(table:string,column:string,value:string){const{count,error}=await db.from(table).select('*',{count:'exact',head:true}).eq(column,value);return error?null:count??0}
async function statsText(){
 const[gaps,pending,human]=await Promise.all([countRows('uon_ai_knowledge_gaps','status','open'),countRows('uon_ai_knowledge','verification_status','pending'),countRows('uon_ai_conversations','status','human')]);
 const show=(n:number|null)=>n===null?'غير متاح':String(n);
 return`📈 ملخص سريع\n\n🧠 أسئلة بدون جواب: ${show(gaps)}\n🕓 معلومات تنتظر الاعتماد: ${show(pending)}\n🙋 طلاب ينتظرون رد بشري: ${show(human)}`;
}

async function forward(req:Request,slug:string,body:any){const h:any={'content-type':'application/json','x-telegram-bot-api-secret-token':SECRET,Authorization:`Bearer ${SERVICE_ROLE_KEY}`};for(const key of ['origin','apikey','x-admin-password']){const value=req.headers.get(key);if(value)h[key]=value}const r=await fetch(`${SUPABASE_URL}/functions/v1/${slug}`,{method:'POST',headers:h,body:JSON.stringify(body),signal:AbortSignal.timeout(12000)});return new Response(await r.text(),{status:r.status,headers:headers(req)})}

async function conversationTarget(chatId:string){if(!chatId)return'';const{data}=await db.from('telegram_conversations').select('state').eq('chat_id',chatId).maybeSingle();const state=String(data?.state||'');if(state.startsWith('t44_'))return'telegram-admin-full';if(state.startsWith('cn_'))return'telegram-admin';return''}

Deno.serve(async(req:Request)=>{
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:headers(req)});
 if(req.method!=='POST')return out(req,{ok:false,error:'method_not_allowed'},405);
 const contentLength=Number(req.headers.get('content-length')||0);if(contentLength>256000)return out(req,{ok:false,error:'payload_too_large'},413);
 const body=await req.json().catch(()=>null);if(!body)return out(req,{ok:false,error:'invalid_json'},400);

 if(body.action==='activate'||body.action==='rollback'){
  if(!(await authorizedPassword(req)))return out(req,{ok:false,error:'unauthorized'},401);
  const url=body.action==='activate'?`${SUPABASE_URL}/functions/v1/telegram-admin-v42`:`${SUPABASE_URL}/functions/v1/telegram-admin`;
  try{const result=await tg('setWebhook',{url,secret_token:SECRET,drop_pending_updates:false,allowed_updates:['message','callback_query']});return out(req,{ok:true,action:body.action,url,result})}catch(error){return out(req,{ok:false,error:String((error as Error)?.message||error)},500)}
 }

 if(req.headers.get('x-telegram-bot-api-secret-token')!==SECRET)return out(req,{ok:false,error:'forbidden'},403);
 const callback=body.callback_query;
 const message=body.message;
 const data=String(callback?.data||'');
 const text=String(message?.text||'').trim();
 const sender=String(callback?.from?.id||message?.from?.id||'');
 const chatId=String(callback?.message?.chat?.id||message?.chat?.id||'');
 const messageId=Number(callback?.message?.message_id||0);
 if(!chatId||!sender)return out(req,{ok:true,ignored:true});

 // A pending gap answer/source reply takes any plain text message first, before
 // it could be mistaken for a command meant for another part of the bot.
 if(message?.text&&!text.startsWith('/')){
  const convo=await getConvo(chatId);
  if(convo?.state==='gap_answer'){
   const admin=await getAdmin(sender);if(!admin)return out(req,{ok:true,ignored:true});
   try{await gapAnswerStep(chatId,convo.data||{},text);return out(req,{ok:true,handled:'gapanswerstep'})}catch(error){return out(req,{ok:false,error:String((error as Error)?.message||error)},500)}
  }
 }
 if(text==='/cancel'){
  const admin=await getAdmin(sender);if(!admin)return out(req,{ok:true,ignored:true});
  await clearConvo(chatId);
  try{await tg('sendMessage',{chat_id:chatId,text:'تم الإلغاء.',reply_markup:gapsHome()});return out(req,{ok:true,handled:'cancel'})}catch(error){return out(req,{ok:false,error:String((error as Error)?.message||error)},500)}
 }

 if(text==='/start'||text==='/menu'||data==='v42:home'||data==='home'){
  const admin=await getAdmin(sender);if(!admin)return out(req,{ok:true,ignored:true});
  await clearConvo(chatId).catch(()=>{});
  if(callback)await tg('answerCallbackQuery',{callback_query_id:callback.id}).catch(()=>{});
  try{await home(chatId,messageId,admin.name||'');return out(req,{ok:true,handled:'home'})}catch(error){return out(req,{ok:false,error:String((error as Error)?.message||error)},500)}
 }
 if(text==='/help'){
  const admin=await getAdmin(sender);if(!admin)return out(req,{ok:true,ignored:true});
  try{await help(chatId);return out(req,{ok:true,handled:'help'})}catch(error){return out(req,{ok:false,error:String((error as Error)?.message||error)},500)}
 }

 if(text==='/stats'){
  const admin=await getAdmin(sender);if(!admin)return out(req,{ok:true,ignored:true});
  try{await tg('sendMessage',{chat_id:chatId,text:await statsText(),reply_markup:{inline_keyboard:[[{text:'🧠 راجع الأسئلة',callback_data:'v42:gaps'}],[{text:'🏠 القائمة الرئيسية',callback_data:'v42:home'}]]}});return out(req,{ok:true,handled:'stats'})}catch(error){return out(req,{ok:false,error:String((error as Error)?.message||error)},500)}
 }

 if(data==='v42:gaps'||data.startsWith('v42:gap:')||data.startsWith('v42:gapans:')||data.startsWith('v42:gapign:')){
  const admin=await getAdmin(sender);if(!admin)return out(req,{ok:true,ignored:true});
  if(callback)await tg('answerCallbackQuery',{callback_query_id:callback.id}).catch(()=>{});
  try{
   if(data==='v42:gaps'){await gapsList(chatId,messageId);return out(req,{ok:true,handled:'gaps'})}
   const index=Number(data.split(':')[2]);
   if(data.startsWith('v42:gap:')){await gapDetail(chatId,messageId,index);return out(req,{ok:true,handled:'gapdetail'})}
   if(data.startsWith('v42:gapans:')){await startGapAnswer(chatId,messageId,index);return out(req,{ok:true,handled:'gapanswer'})}
   await ignoreGap(chatId,messageId,index);return out(req,{ok:true,handled:'gapignore'});
  }catch(error){return out(req,{ok:false,error:String((error as Error)?.message||error)},500)}
 }

 if(data.startsWith('v42:')||/^\/(?:aireply|contactadd|contactedit|contactdelete)\b/i.test(text))return forward(req,'telegram-admin-modern',body);

 const contactOrGroup=text==='/contacts'||text==='/groupsreview'||text==='📞 أرقام التواصل'||text==='💬 مراجعة المجموعات'||data==='contacts'||data==='groupsreview'||data.startsWith('cn:')||data.startsWith('gr:');
 if(contactOrGroup)return forward(req,'telegram-admin',body);

 if(data.startsWith('maintenance:'))return forward(req,'telegram-admin-core',body);
 if(data==='services'||data.startsWith('t44:')||data==='course:sync:official')return forward(req,'telegram-admin-full',body);

 if(message?.text){const target=await conversationTarget(chatId);if(target)return forward(req,target,body)}

 return forward(req,'telegram-admin-core',body);
});
