const VERSION = '75.8.0';
const STATIC_CACHE = `uonhub-static-${VERSION}`;
const PAGE_CACHE = `uonhub-pages-${VERSION}`;
const DATA_CACHE = `uonhub-data-${VERSION}`;
const USER_SAVED_CACHE = 'uonhub-user-saved-v1';
const OFFLINE_URL = '/offline.html';

const PRECACHE = [
  '/js/course-integrations.js','/js/summary-email.js','/js/schedule-email.js',
  '/css/hub-studio.css','/css/assistant-studio.css','/css/home-calm.css','/css/home-motion.css','/js/home-motion.js','/js/hub-studio-boot.js','/js/hub-studio.js','/js/assistant-studio.js','/js/saved-summaries.js','/js/summary-library.js','/js/gpa-draft.js','/js/gpa-target.js',
  '/js/staff-directory.js',
  '/js/course-practice.js','/js/course-practice-data.js','/css/course-practice.css',
  '/js/schedule-generator.js',
  '/course.html','/js/course.js','/js/student-workspace.js','/css/student-workspace.css',
  '/js/assistant-cards.js','/css/assistant-cards.css',
  '/index.html','/tools.html','/useful-sites.html','/schedule.html','/tasks.html','/study-focus.html','/user-dashboard.html','/assistant.html','/google-connect.html',
  '/groups.html','/summaries.html','/gpa.html','/university-guide.html','/notifications.html','/academic-calendar.html','/search.html','/go.html','/support-centers.html','/maintenance.html',
  '/questions.html','/marketplace.html','/courses.html','/status.html','/rights.html','/privacy.html',
  OFFLINE_URL,'/manifest.webmanifest','/css/app.css','/css/ui-refresh-v24.css','/css/uon-green-system-v1.css','/css/uon-green-pages-v1.css','/css/uon-identity-bridge-v1.css','/css/uon-personal-tools-v1.css','/css/home-redesign-v1.css','/css/home-contacts-v1.css',
  '/css/schedule.css','/css/schedule-extras-v44.css','/css/schedule-insights-v61.css','/css/schedule-smart-v63.css','/css/schedule-redesign-v1.css','/css/schedule-home-align-v2.css',
  '/css/assistant-smart-v63.css','/css/assistant-redesign-v1.css','/css/groups-redesign-v1.css','/css/summaries-redesign-v1.css','/css/gpa-redesign-v1.css','/css/guide-redesign-v1.css','/css/tools-redesign-v1.css','/css/calendar-redesign-v1.css','/css/support-redesign-v1.css','/css/search-redesign-v1.css',
  '/css/google-connect-v641.css','/css/student-tasks-v61.css','/css/study-focus-v62.css','/css/pwa.css','/css/tool-registry-v44.css','/css/tools-primary-v46.css','/css/useful-sites-v46.css','/css/support-centers.css','/css/user-dashboard-v61.css','/css/student-pulse.css','/css/student-tools-ui-v47.css','/css/community-v53.css','/css/course-center-v31.css',
  '/js/push-client.js',
  '/js/core.js','/js/v14-ui.js','/js/language-v41.js','/js/home-redesign-v1.js','/js/home-redesign-v2-live.js','/js/home-contacts-v1.js','/js/preview-fresh-v2.js','/js/tools.js','/js/tools-primary-v46.js',
  '/js/useful-sites.js','/js/student-tools-ui-v47.js','/js/schedule-time-fix-v44.js','/js/schedule-profile-boot-v44.js','/js/schedule.js','/js/schedule-main.js','/js/schedule-copy-polish-v2.js','/js/schedule-copy-polish-v3.js','/js/schedule-ai-import.js','/js/schedule-ai-applied-toast.js','/js/schedule-ai-sync-v54.js','/js/schedule-extras-v44.js','/js/schedule-redesign-v1.js','/js/schedule-eduwave-v1.js','/js/schedule-eduwave-v2.js','/js/schedule-eduwave-transport-v3.js',
  '/js/schedule-insights-v61.js','/js/schedule-smart-v63.js','/js/schedule-prefill-v63.js','/js/assistant-stream.js','/js/assistant-client-token.js','/js/assistant-smart-v63.js','/js/assistant-schedule-actions-v63.js','/js/assistant.js','/js/assistant-history.js','/js/assistant-redesign-v1.js','/js/assistant-places-proxy-v1.js',
  '/js/groups.js','/js/summaries.js','/js/gpa.js','/js/university-guide.js','/js/guide-redesign-v1.js','/js/contact-directory.js','/js/maintenance.js',
  '/js/google-connect-v641.js','/js/google-auth-session-v641.js','/js/google-auth-status-v641.js','/js/student-tasks-data.js','/js/tasks.js','/js/study-focus-data.js','/js/study-focus.js','/js/search.js','/js/go.js','/js/pwa-init.js','/js/tool-registry-v44.js','/js/platform-experience-v44.js',
  '/js/app-capabilities-v48.js','/js/support-centers.js','/js/academic-calendar-data.js','/js/course-deadlines.js','/js/exam-season.js','/js/academic-calendar-page.js','/js/student-pulse.js','/js/user-dashboard.js','/js/notifications.js','/js/v20-experience.js','/js/security-guard-v48.js','/js/runtime-guard.js','/js/status.js','/js/courses.js',
  '/assets/uonhub-instagram-logo.svg','/assets/uonhub-logo-header-v1.svg','/assets/uonhub-logo-original-20260904.jpeg','/assets/whatsapp-official.svg','/assets/whatsapp-outline-white.svg','/assets/icons/uonhub-192-v75.png','/assets/icons/uonhub-512-v75.png','/assets/icons/uonhub-192-maskable-v75.png','/assets/icons/uonhub-512-maskable-v75.png'
];

self.addEventListener('install',event=>{event.waitUntil(caches.open(STATIC_CACHE).then(cache=>Promise.allSettled(PRECACHE.map(url=>cache.add(new Request(url,{cache:'reload'}))))).then(()=>self.skipWaiting()))});
self.addEventListener('activate',event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>![STATIC_CACHE,PAGE_CACHE,DATA_CACHE,USER_SAVED_CACHE].includes(key)).map(key=>caches.delete(key)))).then(()=>self.clients.claim()).then(async()=>{const clients=await self.clients.matchAll({type:'window'});clients.forEach(client=>client.postMessage({type:'UON_SW_READY',version:VERSION}))}))});
async function networkFirst(request,cacheName,fallback){const cache=await caches.open(cacheName);try{const response=await fetch(request,{cache:'no-store'});if(response.ok)await cache.put(request,response.clone());return response}catch{return await caches.match(request,{ignoreSearch:false})||await cache.match(request,{ignoreSearch:true})||await caches.match(fallback)||new Response('',{status:503,statusText:'Offline'})}}
async function cacheFirst(request){const cache=await caches.open(STATIC_CACHE);const cached=await cache.match(request,{ignoreSearch:true});if(cached)return cached;try{const response=await fetch(request);if(response.ok)await cache.put(request,response.clone());return response}catch{return new Response('',{status:504,statusText:'Offline'})}}
async function staleWhileRevalidate(request){const cache=await caches.open(STATIC_CACHE);const cached=await cache.match(request,{ignoreSearch:true});const network=fetch(request,{cache:'no-cache'}).then(async response=>{if(response.ok)await cache.put(request,response.clone());return response}).catch(()=>null);return cached||await network||new Response('',{status:504,statusText:'Offline'})}
self.addEventListener('fetch',event=>{const request=event.request;if(request.method!=='GET')return;const url=new URL(request.url);if(url.origin!==self.location.origin)return;if(request.mode==='navigate'){if(/\/admin|owner-dashboard|tools-control|reset|security-test/.test(url.pathname))return;event.respondWith(networkFirst(request,PAGE_CACHE,OFFLINE_URL));return}if(['script','style','worker'].includes(request.destination)){event.respondWith(networkFirst(request,STATIC_CACHE));return}if(['font','image'].includes(request.destination)){event.respondWith(staleWhileRevalidate(request));return}if(url.pathname.startsWith('/assets/'))event.respondWith(cacheFirst(request))});
self.addEventListener('message',event=>{if(event.data?.type==='SKIP_WAITING')self.skipWaiting();if(event.data?.type==='CLEAR_CACHES')event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key!==USER_SAVED_CACHE).map(key=>caches.delete(key)))));if(event.data?.type==='GET_VERSION')event.source?.postMessage?.({type:'UON_SW_VERSION',version:VERSION})});
/* Web Push (declarative shape: { web_push:8030, notification:{ title, body, navigate, tag } }).
   Browsers with built-in declarative push show it themselves; everywhere else these handlers do. */
const UON_PUSH_ICON = '/assets/icons/uonhub-192-v75.png';
self.addEventListener('push', event => {
  let payload = {};
  try { payload = event.data.json(); } catch {}
  const n = payload.notification || {};
  event.waitUntil(self.registration.showNotification(n.title || 'UON Hub', {
    body: n.body || '',
    tag: n.tag,
    dir: 'rtl',
    lang: 'ar',
    data: { url: n.navigate || '/' },
    icon: UON_PUSH_ICON,
  }));
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || '/', self.location.origin).href;
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) if ('focus' in c) { if (c.navigate) c.navigate(url).catch(() => {}); return c.focus(); }
    return self.clients.openWindow(url);
  }));
});
