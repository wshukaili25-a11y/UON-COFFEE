// The five-building challenge: intro and result cards, and sharing the score.
import { formatTime, parseChallenge, pickChallenge } from './campus-map-core.js';

export const PENALTY = 30;
const $ = id => document.getElementById(id);
const english = () => document.documentElement.lang === 'en';
const t = (ar, en) => (english() ? en : ar);
const newSeed = () => 1 + Math.floor(Math.random() * 999999);
const readBest = () => { try { return Number(localStorage.getItem('uon-campus-best-time')) || 0; } catch { return 0; } };
const saveBest = value => { try { localStorage.setItem('uon-campus-best-time', value); } catch { /* private mode */ } };
export const shareLink = (seed, time) => `${location.origin}${location.pathname}?c=${seed}&t=${time}`;

function scoreImage(time, hints) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1080;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#0e3b28'; ctx.fillRect(0, 0, 1080, 1080);
  ctx.fillStyle = '#f0a020'; ctx.fillRect(0, 0, 1080, 18);
  ctx.textAlign = 'center'; ctx.direction = english() ? 'ltr' : 'rtl';
  const line = (text, y, size, color = '#fff') => { ctx.font = `800 ${size}px Readex Pro, sans-serif`; ctx.fillStyle = color; ctx.fillText(text, 540, y, 980); };
  line(t('🎯 تحدي الحرم', '🎯 Campus challenge'), 210, 80);
  line(t('جامعة نزوى', 'University of Nizwa'), 310, 54, '#b9d8c8');
  line(formatTime(time), 620, 250, '#f0a020');
  line(t('لقيت 5 مباني', 'I found 5 buildings'), 750, 64);
  line(hints ? t(`بمساعدة ${hints} من التلميحات`, `with ${hints} hint(s)`) : t('بدون أي تلميح 💪', 'without a single hint 💪'), 840, 46, '#b9d8c8');
  line(t('تقدر تكسر وقتي؟', 'Can you beat my time?'), 960, 58);
  line('uonhub.space', 1035, 38, '#b9d8c8');
  return new Promise(resolve => canvas.toBlob(blob => resolve(blob && new File([blob], 'uon-campus-challenge.png', { type: 'image/png' })), 'image/png'));
}

const button = (label, primary, onClick) => {
  const element = document.createElement('button');
  element.type = 'button'; element.className = primary ? 'btn primary' : 'btn'; element.textContent = label;
  element.addEventListener('click', onClick);
  return element;
};
const paragraph = (text, className) => {
  const element = document.createElement('p');
  element.textContent = text; if (className) element.className = className;
  return element;
};
function show(title, ...children) {
  const heading = document.createElement('h2');
  heading.textContent = title;
  $('campusCard').replaceChildren(heading, ...children);
  $('campusCard').hidden = false;
}
export const hideCard = () => { $('campusCard').hidden = true; };

export function intro(begin, search = '') {
  const link = parseChallenge(search), seed = link.seed ?? newSeed();
  const best = readBest();
  show(link.rival ? t(`صاحبك خلّصها في ${formatTime(link.rival)} 👀`, `Your friend did it in ${formatTime(link.rival)} 👀`) : t('🎯 تحدي الحرم', '🎯 Campus challenge'),
    paragraph(t('لاقي 5 مباني بأسرع وقت. تبدأ من البوابة، ودوّر على اللوحات.', 'Find 5 buildings as fast as you can. You start at the gate; look for the signs.')),
    paragraph(t(`التلميح يوديك للمبنى ويزيد ${PENALTY} ثانية.`, `A hint walks you there and adds ${PENALTY} seconds.`)),
    ...(best ? [paragraph(t(`أفضل وقت لك: ${formatTime(best)}`, `Your best time: ${formatTime(best)}`))] : []),
    button(t('ابدأ التحدي', 'Start'), true, () => begin(seed, link.rival)),
    button(t('بس أتمشى', 'Just walk around'), false, hideCard));
}

export async function result({ seed, rival, time, hints }, begin) {
  const best = readBest(), record = !best || time < best;
  if (record) saveBest(time);
  const url = shareLink(seed, time);
  const text = t(`لقيت 5 مباني في جامعة نزوى في ${formatTime(time)} 🎯 تقدر تكسر وقتي؟`, `I found 5 University of Nizwa buildings in ${formatTime(time)} 🎯 Can you beat me?`);
  const whatsapp = document.createElement('a');
  whatsapp.className = 'btn'; whatsapp.target = '_blank'; whatsapp.rel = 'noopener noreferrer';
  whatsapp.href = `https://wa.me/?text=${encodeURIComponent(`${text}\n${url}`)}`;
  whatsapp.textContent = t('أرسلها واتساب', 'Send on WhatsApp');
  const share = button(t('شارك بطاقتي', 'Share my card'), true, () => {});
  share.hidden = true;
  const verdict = rival ? (time < rival ? t('كسرت وقت صاحبك! 🏆', 'You beat your friend! 🏆') : t(`وقت صاحبك ${formatTime(rival)}، جرّب مرة ثانية.`, `Your friend's time is ${formatTime(rival)}. Try again.`)) : record ? t('رقم قياسي جديد لك! 🏆', 'A new personal best! 🏆') : t(`أفضل وقت لك: ${formatTime(best)}`, `Your best: ${formatTime(best)}`);
  show(t('خلّصت التحدي ✅', 'Challenge complete ✅'),
    paragraph(formatTime(time), 'campus-time'), paragraph(verdict),
    share, whatsapp,
    button(t('أعيدها', 'Retry'), false, () => begin(seed, rival)),
    button(t('إغلاق', 'Close'), false, hideCard));
  // Build the picture ahead of the tap: sharing must start right from the click.
  const file = await scoreImage(time, hints);
  if (file && navigator.canShare?.({ files: [file] })) {
    share.hidden = false;
    share.addEventListener('click', () => navigator.share({ files: [file], text: `${text}\n${url}` }).catch(() => {}));
  }
}

export function newChallenge(list, seed, rival, start) {
  return { seed, rival, goals: pickChallenge(list, seed, start), index: 0, began: performance.now(), hints: 0, hinted: false };
}
export const elapsed = run => (performance.now() - run.began) / 1000 + run.hints * PENALTY;
