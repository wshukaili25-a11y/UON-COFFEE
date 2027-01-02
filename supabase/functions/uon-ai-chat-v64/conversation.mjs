// Pure helpers shared by the live gateway and regression tests.
export function normalize(value) {
  return String(value ?? '').normalize('NFKD').toLowerCase().replace(/[\u064b-\u065f\u0670\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
}
export function conversationHistory(input, question) {
  const rows = (Array.isArray(input) ? input : []).slice(-12).filter(x => x && ['user', 'assistant'].includes(x.role) && typeof x.content === 'string').map(x => ({role: x.role, content: x.content.slice(0, 1800), ...(x.role==='assistant'&&Array.isArray(x.staff_ids)?{staff_ids:x.staff_ids.filter(id=>Number.isSafeInteger(Number(id))&&Number(id)>0).slice(0,6).map(String)}:{})}));
  if (rows.at(-1)?.role === 'user' && rows.at(-1).content.trim() === question.trim()) rows.pop();
  return rows;
}
// Exact short forms inherit a topic; a question naming another programme does not.
function programmeFollowup(question) {
  const q = normalize(question).trim().replace(/[؟?!.،,]+$/g, '').trim();
  return /^(?:و?\s*(?:(?:كم|و?كم) (?:عدد )?(?:الساعات|ساعاته|ساعه|الرسوم|رسومه|مده الدراسه|مدته)|(?:وش|ويش|ما) (?:هي )?شروط (?:القبول|قبوله)|شروط القبول|مده الدراسه)|(?:and )?(?:how many credits|how long does it take|what are the admission requirements|how much does it cost))$/.test(q);
}
// Keep the original topic across chains of short follow-ups.
function isFollowup(question) {
  const q = normalize(question).replace(/[؟?!.،,]+$/g, '').trim();
  return programmeFollowup(question) || /^(?:و?الرابط|عطني الرابط|عطيني الرابط|اريد الرابط|الرابط الرسمي|وين احصله|كيف احجز|و?ايميله|و?بريده|و?رقمه|و?تخصصه|و?مكتبه|وين مكتبه|وين مكانه|وش اسمه|ما اسمه|ومتي|متي يبدا|وضح اكثر|اشرح اكثر|كم مدته|وش شروطه|ويش شروطه|و?ايميلها|و?رقمها|وين مكتبها|عطني رقمه|عطني ايميله|عطيني رقمه|عطيني ايميله|the link|booking link|send (?:me )?the link|his email|her email|his phone|her phone|his office|her office|where is his office|tell me more)$/.test(q);
}
export function retrievalQuestion(question, history) {
  if (!isFollowup(question)) return question;
  const previous = [...history].reverse().find(x => x.role === 'user' && !isFollowup(x.content) && !greetingReply(x.content) && selectionIndex(x.content) < 0);
  if (!previous) return question;
  // Old tuition wording must not exclude sources that answer the new facet.
  let topic = previous.content.slice(0, 500);
  if (programmeFollowup(question)) topic = topic.replace(/رسوم|تكلفة|تكلفه|سعر|\b(?:tuition|fees|cost)\b/gi, ' ');
  return `${topic.trim()} — ${question}`;
}

const stop = new Set(normalize('دكتور الدكتور دكتوره الدكتوره دكاتره استاذ الاستاذ استاذه الاستاذه بروفيسور dr doctor professor prof mr mrs ms اسم اسمه من هو هي عن معلومات عطني اعطني عطيني اريد ابي ابغي لو سمحت ممكن تعرف تعرفني عندك هل في جامعه الجامعه نزوي ايميل ايميله ايميلها بريده بريده الالكتروني بريد البريد الالكتروني رقم رقمه رقمها هاتف الهاتف تواصل التواصل كيف اتواصل مع وين اين مكتب مكتبه مكتبها مكانه مكانها موقع موقعه موقعها تفاصيل تخصصه تخصصها و ايميله بريده رقمه تخصصه مكتبه وش ويش ما يقول تعرفه please give me the of a an what is who tell about email phone contact office number university nizwa his her').split(/\s+/));
export function nameTokens(value) {
  return normalize(value).replace(/عبد\s+الله/g, 'عبدالله').replace(/\bal[\s-]+/g, 'al').replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(x => x.length > 1 && !stop.has(x));
}
function phonetic(value) {
  let s = normalize(value).replace(/^ال/, '').replace(/^al(?=[a-z])/, '');
  const arabic = {ا:'a',ب:'b',ت:'t',ث:'t',ج:'j',ح:'h',خ:'h',د:'d',ذ:'d',ر:'r',ز:'z',س:'s',ش:'s',ص:'s',ض:'d',ط:'t',ظ:'z',ع:'',غ:'g',ف:'f',ق:'k',ك:'k',ل:'l',م:'m',ن:'n',ه:'h',و:'w',ي:'y',ء:'',ؤ:'w',ئ:'y'};
  s = [...s].map(c => arabic[c] ?? c).join('').replace(/kh/g,'h').replace(/gh/g,'g').replace(/sh/g,'s').replace(/th/g,'t').replace(/dh/g,'d').replace(/q/g,'k');
  return s.replace(/[aeiouwy]/g, '').replace(/(.)\1+/g, '$1');
}
export function rankStaff(question, rows, fuzzy = true) {
  const tokens = nameTokens(question);
  if (!tokens.length || tokens.length > 6) return [];
  const unique = [...new Map(rows.map(row => [nameTokens(row.full_name).join(' '), row])).values()];
  const ranked = unique.map(row => {
    const names = nameTokens(row.full_name);
    let exact = 0, matched = 0;
    for (const token of tokens) {
      if (names.includes(token)) { exact++; matched++; }
      else if (fuzzy && phonetic(token).length >= 2 && names.some(n => phonetic(n) === phonetic(token))) matched++;
    }
    return {...row, name_score: exact * 3 + (matched - exact) * 2, exact_name: exact === tokens.length, query_tokens: tokens.length, matched};
  }).filter(row => row.matched === tokens.length).sort((a,b) => b.name_score-a.name_score || a.full_name.localeCompare(b.full_name));
  const doctors = ranked.filter(x => /(?:\bdr[.\s]|professor|lecturer|دكتور|استاذ)/i.test(normalize(x.full_name+' '+(x.job_title||''))));
  return /دكتور|دكتوره|\bdr\b|doctor|professor/.test(normalize(question)) && doctors.length ? doctors : ranked;
}

export function greetingReply(question, lang = 'ar') {
  const q = normalize(question).replace(/[\p{Extended_Pictographic}\p{Emoji_Modifier}\uFE0F\u200D]/gu, '').replace(/[!؟?.,،\s]+$/g,'').trim();
  const groups = [
    [/^(?:حياك|حيك|حياك الله|الله يحييك|حيالله|حي الله|يا هلا|يا مرحبا|هلا|هلا والله|هلا بك|هلو|مرحبا|مرحب|مرحبتين|مرحبا الساع|اهلا|اهلين|اهلا وسهلا|اهلا بك|hi|hello|hey)$/, 'الله يحييك! كيف أقدر أساعدك؟', 'Hello! How can I help?'],
    [/^(?:السلام عليكم|وعليكم السلام)$/, 'وعليكم السلام ورحمة الله! كيف أقدر أساعدك؟', 'Peace be upon you! How can I help?'],
    [/^(?:صباح الخير|صباح النور)$/, 'صباح النور! كيف أقدر أساعدك؟', 'Good morning! How can I help?'],
    [/^(?:مساء الخير|مساء النور)$/, 'مساء النور! كيف أقدر أساعدك؟', 'Good evening! How can I help?'],
    [/^(?:هلا كيفك|كيفك|كيف حالك|شخبارك|وش اخبارك|كيف امورك|شلونك|علومك|how are you)$/, 'هلا فيك! جاهز أساعدك، شخبارك أنت؟', 'Hello! Ready to help. How are you?'],
    [/^(?:شكرا|شكرا لك|مشكور|تسلم|يعطيك العافيه|thanks|thank you)$/, 'العفو، حاضرين!', 'You’re welcome!'],
    [/^(?:تمام|زين|اوكي|ok|okay)$/, 'تمام، كمل أنا معك.', 'Okay, I’m with you.'],
    [/^(?:من انت|منو انت|وش اسمك|ويش اسمك|ايش اسمك|who are you)$/, 'أنا UON AI، مساعد UON Hub الطلابي المستقل. أساعدك في معلومات الجامعة والخدمات والدراسة.', 'I’m UON AI, the independent UON Hub student assistant. I can help with university information, services and studying.'],
    [/^(?:مع السلامه|باي|bye)$/, 'في أمان الله!', 'Goodbye!']
  ];
  const match = groups.find(([pattern]) => pattern.test(q));
  return match ? match[lang === 'en' ? 2 : 1] : null;
}
// Feelings or a request for advice stay ordinary chat only when no university thing is asked about.
const asksAboutUniversity = q => /مركز|عماده|مكتبه|كليه|تخصص|برنامج|تسجيل|قبول|لائحه|رسوم|سكن|منحه|cent(?:er|re)|library|college|registration|housing/.test(q);

export function isCasual(question) {
  const q = normalize(question).trim();
  if (greetingReply(question)) return true;
  return /^(?:حياك|حيك|حياك الله|الله يحييك|حيالله|حي الله|يا هلا|يا مرحبا|هلا|هلا والله|هلا بك|هلو|هلا كيفك|مرحبا|مرحبتين|مرحبا الساع|صباح الخير|صباح النور|مساء الخير|مساء النور|شخبارك|وش اخبارك|كيف امورك|شلونك|علومك|تمام|زين|اوكي|مع السلامه|باي|العفو|يعطيك العافيه|الله يعافيك|السلام عليكم|وعليكم السلام|كيفك|كيف حالك|شكرا|شكرا لك|مشكور|تسلم|من انت|منو انت|وش اسمك|ايش اسمك|وش تقدر تسوي|ايش تقدر تسوي|كيف تساعدني|hi|hello|hey|thanks|thank you|how are you)[!؟?.\s]*$/.test(q) || !asksAboutUniversity(q) && /(?:متوتر|متوتره|قلقان|قلقانه|مضغوط|مضغوطه|طفشان|تعبان|نصيحه|تنصحني|نظم وقتي|انظم وقتي|نكتة|نكته|stressed|anxious|study tips|motivat)/.test(q);
}

export function intent(question) {
  const q=normalize(question);
  if (/معدل|\bgpa\b|تراكمي|فصلي/.test(q)) return 'gpa';
  if (/خطتي|وش اسجل|ويش اسجل|رتب.*جدول|مواد.*متبقي/.test(q)) return 'plan';
  if (/دكتور|دكاتر|استاذ|موظف|ايميل|بريد|(?<![ا-ي])مكتبه|رقمه|عميد|رئيس|مدير|مديره|نائب مدير|منسق|منسقه|سكرتير|سكرتيره|\bdr\b|professor|staff|email|his office|her office|director|coordinator|head of/.test(q)) return 'people';
  if (/موعد|تقويم|متي|تاريخ|اختبار|اجازه|calendar|exam|semester/.test(q)) return 'calendar';
  if (/ماده|مساق|مقرر|متطلب|\b[a-z]{2,10}\s*\d{2,4}[a-z]?\b|course|prerequisite/.test(q)) return 'course';
  if (/لائحه|قانون|سياسه|غياب|حرمان|انسحاب|حذف|اضافه|policy|regulation/.test(q)) return 'policy';
  if(isCasual(q))return 'chat';
  return 'general';
}
export function staffFollowup(question) {
  return /^(?:و?ايميله|و?بريده|و?رقمه|و?تخصصه|و?مكتبه|وين مكتبه|وين مكانه|عطني رقمه|عطني ايميله|عطيني رقمه|عطيني ايميله|ايميلها|رقمها|وين مكتبها|his email|her email|his phone|her phone|where is his office)[؟?!.\s]*$/i.test(normalize(question).trim());
}
export function selectionIndex(question) {
  const q=normalize(question).replace(/[؟?!.،]/g,'').trim();
  const match=q.match(/^(?:(?:لا|اقصد|قصدي|ابغي|اريد|اختار|اختيار|عطني|ايميل|رقم|مكتب|the|i mean)\s+)*(الاول|الاولي|الثاني|الثانيه|الثالث|الثالثه|الرابع|الخامس|السادس|first|second|third|fourth|fifth|sixth|[1-6١-٦])(?:\s+(?:واحد|وحده|one))?$/);
  if(!match)return -1;
  const groups=[['الاول','الاولي','first','1','١'],['الثاني','الثانيه','second','2','٢'],['الثالث','الثالثه','third','3','٣'],['الرابع','fourth','4','٤'],['الخامس','fifth','5','٥'],['السادس','sixth','6','٦']];
  return groups.findIndex(g=>g.includes(match[1]));
}
export function staffLookupMode(question, history = []) {
  const route = intent(question);
  if (serviceTopic(question) && route !== 'people') return null;
  if (['chat','gpa','plan','calendar','course','policy'].includes(route)) return null;
  const last = [...history].reverse().find(x => x.role === 'assistant');
  const hasStaff = Array.isArray(last?.staff_ids) && last.staff_ids.length > 0;
  if (hasStaff && (selectionIndex(question) >= 0 || staffFollowup(question) || /^(?:لا[،,]?\s*)?(?:أقصد|اقصد|قصدي)\s/.test(question.trim()))) return 'context';
  if (route === 'people') return 'explicit';
  const tokens = nameTokens(question);
  // No phonetic search for bare ordinary text, even if it resembles a surname.
  return tokens.length >= 2 && tokens.length <= 6 ? 'exact' : null;
}
export function resolveStaff(question, history, rows) {
  const lookup = staffLookupMode(question, history);
  if (!lookup) return {rows:[],selected:false,needsSelection:false};
  const index=selectionIndex(question),follow=staffFollowup(question);
  if(index>=0||follow){
    const last=[...history].reverse().find(x=>x.role==='assistant');
    const ids=Array.isArray(last?.staff_ids)?last.staff_ids:[];
    // Client-supplied IDs select only from the current public, active directory.
    const ordered=ids.map(id=>rows.find(r=>String(r.id)===String(id)));
    if(index>=0)return {rows:ordered[index]?[ordered[index]]:[],selected:Boolean(ordered[index]),needsSelection:!ordered[index]};
    const candidates=ordered.filter(Boolean);
    if(candidates.length)return {rows:candidates,selected:candidates.length===1,needsSelection:candidates.length>1};
  }
  const q=question.replace(/^\s*(?:هلا(?: والله)?|مرحبا|حياك(?: الله)?|السلام عليكم|hi|hello)[،,!\s]+/i,'').replace(/^\s*(?:لا[،,]?\s*)?(?:أقصد|اقصد|قصدي)\s*/,'');
  return {rows:rankStaff(retrievalQuestion(q,history),rows,lookup !== 'exact'),selected:false,needsSelection:false};
}
export function publicField(value) {
  const s=String(value??'').trim().slice(0,500);
  return !s||/['�]{3,}/.test(s)||/^[.\s]+$/.test(s)?'':s;
}
export function staffCard(row) {
  return {id:row.id,name:publicField(row.full_name),title:publicField(row.job_title),department:publicField(row.department),college:publicField(row.college),email:publicField(row.email),phone:publicField(row.phone),extension:publicField(row.extension),office:publicField(row.office_location),url:publicField(row.source_url)};
}

// Words that match titles by accident ("أول فصل" is not "معلم مجال أول", and
// "الرئيسية" is not "رئيس الجامعة"). They still count inside the body.
const weakTitleTerms=new Set(normalize('اول ثاني ثالث فصل رئيسي رئيسية first second third main semester').split(/\s+/).map(word=>word.replace(/^ال(?=.{3})/,'')));
export function relevantContext(question, rows) {
  // Scores from buildings, OCR schedules and knowledge search use different
  // scales. Check relevance before applying any result limit or score cutoff.
  const verified=rows.filter(x=>!/غير معتمده|غير معتمد|unverified|not yet approved/i.test(normalize(x.description)) && !/ذاكره UON AI|ذاكره uon ai|learning.pattern|ai memory/i.test(normalize(x.type)));
  const codes=String(question).toUpperCase().match(/\b[A-Z]{2,10}[ -]*\d{2,4}[A-Z]?\b/g)||[];
  if(codes.length){
    const normalized=codes.map(x=>x.replace(/[ -]/g,''));
    return verified.filter(row=>{
      const found=String(row.title+' '+row.description).toUpperCase().match(/\b[A-Z]{2,10}[ -]*\d{2,4}[A-Z]?\b/g)||[];
      return found.some(code=>normalized.includes(code.replace(/[ -]/g,'')));
    });
  }
  const q=normalize(question),topic=serviceTopic(q);
  const tokens=searchTokens(q);
  if(!tokens.length&&!topic)return [];
  return verified.map(row=>{
    const title=normalize(row.title),body=normalize(row.description),text=`${title} ${body}`;
    if (intent(q)!=='people' && /موظف|staff directory/.test(normalize(row.type))) return null;
    if (intent(q)==='calendar' && /مبني|تقويم اكاديمي/.test(normalize(row.type))) return null;
    const calendarSource=intent(q)==='calendar' && /تقويم|calendar/.test(title);
    const datedEvent=row.type==='تقويم UON Hub';
    if (/رسوم|تكلفه|سعر|tuition|fees|cost/.test(q) && !/رسوم|تكلفه|سعر|قيمه الساعه|tuition|fees|cost/.test(text)) return null;
    if (row.expires_at && new Date(row.expires_at).getTime()<=Date.now()) return null;
    if(topic && serviceTopic(text)!==topic)return null;
    // Shared course data must never become the student's schedule or crowd out
    // a booking, placement, contact or policy answer.
    if(/eduwave|بيانات شعب/.test(normalize(row.type)) && !tokens.some(token=>title.includes(token) && token.length>=4))return null;
    const titleTerms=searchTokens(title),bodyTerms=searchTokens(body);
    const match=(term,list)=>list.some(word=>word===term || (term.length>=4 && (word.startsWith(term)||term.startsWith(word))));
    const titleHits=tokens.filter(term=>!weakTitleTerms.has(term)&&match(term,titleTerms)).length;
    const bodyHits=tokens.filter(term=>match(term,bodyTerms)).length;
    if(!topic&&!calendarSource&&!datedEvent&&!titleHits&&bodyHits<Math.min(2,tokens.length))return null;
    return {...row,titleMatch:Boolean(topic||datedEvent||calendarSource||titleHits),relevance:(topic?30:0)+(datedEvent?30:calendarSource?12:0)+titleHits*6+bodyHits+(row.official?2:0)};
  }).filter(Boolean).sort((a,b)=>b.relevance-a.relevance);
}

const searchStop=new Set(normalize('هلا مرحبا السلام عليكم كيف وين اين متى وش ويش ايش ما هو هي هل في من عن على الي الى لي لنا انا عندك عندي اريد ابغي ابي ممكن لو سمحت عطني عطيني اعطني احصل اعرف جامعه الجامعه نزوى رابط الرابط الرسمي رسمي تفاصيل معلومات موعد قاعه حجز مركز the a an to of for in at on and or please tell me my how what where when can could i you university nizwa official link details center centre').split(/\s+/));
export function searchTokens(value){
  return [...new Set(normalize(value).replace(/[^\p{L}\p{N}\s]/gu,' ').split(/\s+/).map(word=>word.replace(/^ال(?=.{3})/,'')).filter(word=>word.length>1&&!searchStop.has(word)&&!searchStop.has('ال'+word)))];
}
export function serviceTopic(value){
  const q=normalize(value);
  if(/تحديد\s*(?:ال)?مستوي|placement\s*(?:test|exam)|linguaskill/.test(q))return 'placement';
  if(/انجز|انجاز|anj[ai]z|anjaz|an\s*jiz/.test(q))return 'anjiz';
  if(/مسالك|learning pathways/.test(q))return 'masalik';
  return '';
}

// The model may read loosely related pages, but a card is a recommendation: when
// something matched by title, do not show pages that only mention the words.
export function cardSources(context, limit=4){
  const linked=context.filter(x=>x.url),named=linked.filter(x=>x.titleMatch!==false);
  return (named.length?named:linked).slice(0,limit);
}

// The database search keeps the whole Arabic block, so "المكتبة؟" would be a
// word of its own and match nothing: drop Arabic punctuation before searching.
export function searchText(value){
  return String(value||'').replace(/[\u0609-\u060D\u061B-\u061F\u066A-\u066D\u06D4]/g,' ').trim();
}

// Source cards carry verified destinations; the plain-text answer must not
// display empty Markdown links if the model omits a destination.
export function cleanAnswerLinks(value){
  return String(value||'').replace(/\[([^\]\n]+)\]\(\s*\)/g,'$1');
}

export function calendarContext(question, events, today) {
  const q=normalize(question);
  if(intent(q)!=='calendar' || serviceTopic(q))return [];
  const historical=/20[0-9]{2}|٢٠[٠-٩]{2}|الماضي|السابق|past|previous/.test(q);
  const kind=/تسجيل|registration/.test(q)?'registration':/اختبار|امتحان|exam/.test(q)?'exam':null;
  const last=e=>e.end_date||e.start_date;
  const ofKind=events.filter(e=>!kind||e.event_type===kind);
  let chosen=ofKind.filter(e=>historical || last(e)>=today), ended=false;
  // Every registration or exam period may be over before the next one is
  // published: say when the latest one was instead of saying nothing.
  if(!chosen.length&&kind){chosen=[...ofKind].sort((a,b)=>String(last(b)).localeCompare(String(last(a)))).slice(0,1);ended=true}
  return chosen.map(e=>({
    type:'تقويم UON Hub',title:e.title,description:`${ended?'انتهت هذه الفترة، وما أضيف موعد قادم لها في تقويم UON Hub. ':''}${e.description||''} — البداية: ${e.start_date} — النهاية: ${last(e)}. هذه بيانات تقويم UON Hub؛ راجع التقويم الرسمي للتأكيد.`,
    url:'https://uonhub.space/academic-calendar.html',official:false,score:0,
    ...(ended?{endedPeriod:{kind,start:e.start_date,end:last(e)}}:{})
  }));
}

export function asksForDate(question) {
  return /متي|موعد|مواعيد|تاريخ|\bwhen\b|\bdates?\b/.test(normalize(question));
}

// "When is ..." questions are answered from the calendar rows themselves, so a
// published date never depends on the model finding it. Anything that does not
// name a calendar subject, or has no upcoming row, is left to the normal route.
export function directCalendarAnswer(question, events, lang, today) {
  const q=normalize(question);
  if(!asksForDate(q) || ['people','gpa','plan'].includes(intent(q)) || serviceTopic(q))return null;
  // Past years and single courses need more than the general calendar.
  if(/الماضي|السابق|past|previous|\b[a-z]{3,10}\s*\d{3}/.test(q))return null;
  const subjects=[
    [/حذف|اضافه|add.{0,5}drop/, e=>/حذف/.test(e.name)],
    [/انسحاب|withdraw/, e=>/انسحاب/.test(e.name)],
    [/تسجيل|registration/, e=>e.event_type==='registration' && !/حذف/.test(e.name)],
    [/اختبار|امتحان|exam|midterm|finals/, e=>e.event_type==='exam' && (/نهاي|final/.test(q)?/نهاي/.test(e.name):/نصفي|midterm|اول|first|ثاني|second/.test(q)?!/نهاي/.test(e.name)&&(/اول|first/.test(q)?/الاختبار الاول/.test(e.name):/ثاني|second/.test(q)?/الاختبار الثاني/.test(e.name):true):true)],
    [/اجازه|عيد|break|holiday/, e=>/اجازه/.test(e.name)],
    [/(اخر|نهايه|last|end).{0,20}(دراسه|الدراسه|فصل|classes|semester)/, e=>/اخر يوم للدراسه/.test(e.name)],
    [/(بدايه|بدا|تبدا|يبدا|بدء|start|begin).{0,20}(دراسه|الدراسه|فصل|الترم|دوام|classes|semester|term)|(دراسه|الدراسه|الفصل|الترم|الدوام).{0,25}(تبدا|يبدا)|(classes|semester|term).{0,20}(start|begin)/, e=>/بدايه الدراسه/.test(e.name)],
  ];
  const subject=subjects.find(([asked])=>asked.test(q));
  if(!subject)return null;
  const term=/ربيع|spring/.test(q)?'ربيع':/صيف|summer/.test(q)?'صيف':/خريف|fall|autumn/.test(q)?'خريف':null;
  const last=e=>e.end_date||e.start_date;
  const rows=events.map(e=>({...e,name:normalize(e.title)}))
    .filter(e=>last(e)>=today && subject[1](e) && (!term || e.name.includes(term)))
    .sort((a,b)=>String(a.start_date).localeCompare(String(b.start_date))).slice(0,4);
  if(!rows.length)return null;
  const day=value=>new Intl.DateTimeFormat(lang==='en'?'en-GB':'ar-OM-u-nu-latn',{timeZone:'UTC',day:'numeric',month:'long',year:'numeric'}).format(new Date(`${value}T00:00:00Z`));
  const lines=rows.map(e=>`• ${e.title}: ${e.start_date===last(e)?day(e.start_date):`${day(e.start_date)} – ${day(last(e))}`}`);
  return `${lang==='en'?'From the UON Hub calendar:':'من تقويم UON Hub:'}\n${lines.join('\n')}\n\n${lang==='en'?'Check the university official calendar to confirm.':'للتأكيد راجع التقويم الرسمي للجامعة.'}`;
}

// The model tends to drop an ended period and say it could not check, so this
// answer is written here from the calendar row itself.
export function endedPeriodAnswer(context, lang){
  const row=context.find(x=>x.endedPeriod);
  if(!row)return null;
  const {kind,start,end}=row.endedPeriod;
  const day=value=>new Intl.DateTimeFormat(lang==='en'?'en-GB':'ar-OM-u-nu-latn',{timeZone:'UTC',day:'numeric',month:'long',year:'numeric'}).format(new Date(`${value}T00:00:00Z`));
  const when=start===end?day(start):`${day(start)} – ${day(end)}`;
  const answer=lang==='en'
    ?`The latest ${kind} period in the UON Hub calendar has ended: ${row.title} (${when}). No upcoming ${kind} date has been added yet. Please check the university's official calendar.`
    :`آخر فترة ${kind==='exam'?'اختبارات':'تسجيل'} في تقويم UON Hub انتهت: ${row.title} (${when}). ما أضيف موعد قادم لين الحين، فراجع التقويم الرسمي للجامعة.`;
  return {answer,source:row};
}

// The model sometimes opens with a welcome even when told not to; drop it unless the student greeted first.
export function stripOpening(answer, question) {
  if (greetingReply(question)) return answer;
  return String(answer || '').replace(/^\s*(?:(?:أهلًا|أهلاً|اهلا|أهلا|هلا|مرحبًا|مرحباً|مرحبا|حياك|يا هلا)(?:\s+(?:وسهلًا|وسهلاً|وسهلا|بك|فيك|والله|الله))*(?:\s+يا\s+(?:غالي|بطل|عزيزي|طالبي العزيز))?|(?:hi|hello|hey)(?:\s+there)?)\s*[!،,.]+\s*(?:😊\s*)?/i, '').replace(/^\s*(?:يا\s+(?:غالي|بطل))\s*[!،,.]\s*/, '');
}
