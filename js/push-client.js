// UON Hub push switch. No inline code (script-src 'self'). Talks to the uon-web-push-v1 edge function.
// Markup it expects on the page:
//   <section data-push data-vapid="BASE64URL_PUBLIC_KEY"> … [data-say] [data-on] [data-test] [data-off] … </section>
// Identity reuses the site's anonymous session id (localStorage 'uon_anon_session'), same as public submissions.
const FN = 'https://irkhvydgxpseflggbeqq.supabase.co/functions/v1/uon-web-push-v1';
const APIKEY = 'sb_publishable_gZ9tyM1udrkuQIXHqDtToQ_FyFmePgH';

function sessionId() {
  const key = 'uon_anon_session';
  let v = '';
  try { v = localStorage.getItem(key) || ''; } catch {}
  if (!/^[0-9a-f-]{36}$/i.test(v)) {
    try { v = crypto.randomUUID(); } catch { v = 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0, n = c === 'x' ? r : (r & 3 | 8); return n.toString(16); }); }
    try { localStorage.setItem(key, v); } catch {}
  }
  return v;
}
function currentTopics() {
  const picked = [...document.querySelectorAll('.notifyTopic:checked')].map(x => x.value);
  const server = picked.filter(t => ['summaries', 'groups', 'calendar', 'announcements'].includes(t));
  // Default to every server topic if the student opted into none explicitly.
  return server.length ? server : ['summaries', 'groups', 'calendar', 'announcements'];
}
function currentCollege() {
  const el = document.querySelector('#notifyCollege');
  return el && el.value ? el.value : null;
}
const post = (payload) => fetch(FN, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', apikey: APIKEY },
  body: JSON.stringify({ ...payload, session_id: sessionId() }),
}).then(r => r.ok ? r.json().catch(() => ({ ok: true })) : r.json().then(j => Promise.reject(j)).catch(() => Promise.reject({})));

const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

(() => {
  const box = document.querySelector('[data-push]');
  if (!box) return;
  const line = box.querySelector('[data-say]');
  const on = box.querySelector('[data-on]'), test = box.querySelector('[data-test]'), off = box.querySelector('[data-off]');
  const say = (t) => { if (line) line.textContent = t; };
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const HOME = 'على الآيفون، الإشعارات تعمل فقط من تطبيق الشاشة الرئيسية. اضغط مشاركة ثم «إضافة إلى الشاشة الرئيسية»، وافتح UON Hub من أيقونته، وفعّلها من هناك.';
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    say(ios && !standalone ? HOME : 'هذا المتصفح لا يدعم إشعارات الجهاز.');
    return;
  }
  if (!box.dataset.vapid) { say('إشعارات الجهاز غير مهيأة بعد.'); return; }

  let reg;
  const show = (sub) => {
    const blocked = Notification.permission === 'denied';
    if (on) on.hidden = !!sub || blocked;
    if (test) test.hidden = !sub;
    if (off) off.hidden = !sub;
    say(sub ? 'إشعارات هذا الجهاز مفعّلة ✅' : blocked ? 'الإشعارات محظورة لهذا الموقع. فعّلها من إعدادات المتصفح أو الجوال ثم أعد التحميل.' : 'فعّل إشعارات هذا الجهاز لتصلك الجديدات.');
  };
  const subscribe = () => reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(box.dataset.vapid) });
  const saveSub = (sub) => post({ action: 'subscribe', subscription: sub.toJSON(), topics: currentTopics(), college: currentCollege() });

  navigator.serviceWorker.register('/sw.js').then(() => navigator.serviceWorker.ready).then(async (r) => {
    reg = r;
    const sub = await reg.pushManager.getSubscription();
    if (sub) saveSub(sub).catch(() => {}); // re-send every visit: server prunes dead ones, browsers rotate
    show(sub);
    // Keep topics/college on the server in sync when the student saves preferences.
    const saveBtn = document.querySelector('#saveNotifications');
    if (saveBtn) saveBtn.addEventListener('click', async () => {
      const current = await reg.pushManager.getSubscription();
      if (current) saveSub(current).catch(() => {});
    });
  }).catch(() => say('تعذّر تشغيل الإشعارات على هذا الجهاز.'));

  if (on) on.addEventListener('click', async () => {
    try {
      if ((await Notification.requestPermission()) !== 'granted') return show(null);
      let sub;
      try { sub = await subscribe(); } catch {
        const old = await reg.pushManager.getSubscription();
        if (old) await old.unsubscribe();
        sub = await subscribe();
      }
      await saveSub(sub);
      show(sub);
    } catch { say('ما نجح التفعيل. أعد التحميل وحاول مرة ثانية.'); }
  });
  if (test) test.addEventListener('click', async () => {
    const sub = await reg.pushManager.getSubscription();
    try { const res = sub && await post({ action: 'test', endpoint: sub.endpoint }); say(res && res.ok ? 'أرسلنا إشعاراً تجريبياً، يوصلك خلال ثوانٍ.' : 'تعذّر إرسال التجربة.'); }
    catch { say('تعذّر إرسال التجربة.'); }
  });
  if (off) off.addEventListener('click', async () => {
    const sub = await reg.pushManager.getSubscription();
    if (sub) { await post({ action: 'unsubscribe', endpoint: sub.endpoint }).catch(() => {}); await sub.unsubscribe(); }
    show(null);
  });
})();
