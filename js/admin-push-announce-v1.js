// Admin panel: send an instant push announcement to all subscribed students.
// Uses the admin password already in the session (x-admin-password convention) via the announce route.
import {toast} from './core.js';

const FN = 'https://irkhvydgxpseflggbeqq.supabase.co/functions/v1/uon-web-push-v1';
const KEY = 'sb_publishable_gZ9tyM1udrkuQIXHqDtToQ_FyFmePgH';

const btn = document.querySelector('#pushAnnounceSend');
if (btn) {
  btn.addEventListener('click', async () => {
    const password = sessionStorage.getItem('uon_admin_password') || '';
    const result = document.querySelector('#pushAnnounceResult');
    const title = (document.querySelector('#pushAnnounceTitle')?.value || '').trim();
    const body = (document.querySelector('#pushAnnounceBody')?.value || '').trim();
    const url = (document.querySelector('#pushAnnounceUrl')?.value || '').trim() || 'https://www.uonhub.space/';
    if (!password) { toast('انتهت جلسة الإدارة، سجّل الدخول مرة ثانية', true); return; }
    if (!title) { toast('اكتب عنوان الإعلان', true); return; }
    if (!/^https:\/\/(?:www\.)?uonhub\.space\//i.test(url)) { toast('الرابط لازم يكون داخل uonhub.space', true); return; }
    btn.disabled = true;
    if (result) result.textContent = 'جاري الإرسال…';
    try {
      const res = await fetch(FN, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: KEY },
        body: JSON.stringify({ action: 'announce', password, title, body, url }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok || !j.ok) throw new Error(j.error || `HTTP ${res.status}`);
      if (result) result.textContent = `تم الإرسال ✅ — وصل: ${j.sent}، أُزيل غير الصالح: ${j.removed}، فشل: ${j.failed}`;
      toast('أُرسل الإعلان لكل الطلاب المشتركين ✅');
      const t = document.querySelector('#pushAnnounceTitle'), b = document.querySelector('#pushAnnounceBody');
      if (t) t.value = ''; if (b) b.value = '';
    } catch (e) {
      if (result) result.textContent = 'تعذّر الإرسال: ' + (e.message || e);
      toast('تعذّر إرسال الإعلان', true);
    } finally {
      btn.disabled = false;
    }
  });
}
