import { supabase } from './supabase-client.js';

const routes = new Map([
  ['/', 'home'],
  ['/associados', 'associados'],
  ['/projectos', 'projectos'],
  ['/associados/solexpress', 'solexpress'],
]);
const key = routes.get(location.pathname.replace(/\/$/, '') || '/') || 'global';
const safeUrl = (raw, { image = false } = {}) => {
  try {
    const url = new URL(raw, location.origin);
    if (url.protocol === 'https:' || url.origin === location.origin || (!image && ['mailto:', 'tel:'].includes(url.protocol))) return url.href;
  } catch {}
  return null;
};

try {
  const [pageResult, globalResult, settingsResult] = await Promise.all([
    supabase.from('site_content').select('content').eq('slug', key).maybeSingle(),
    supabase.from('site_content').select('content').eq('slug', 'global').maybeSingle(),
    supabase.from('site_settings').select('settings').eq('id', 1).maybeSingle(),
  ]);
  const global = globalResult.data?.content || {};
  const local = pageResult.data?.content || {};
  const content = {
    texts: { ...(global.texts || {}), ...(local.texts || {}) },
    links: { ...(global.links || {}), ...(local.links || {}) },
    media: { ...(global.media || {}), ...(local.media || {}) },
  };
  for (const element of document.querySelectorAll('[data-content-key]')) {
    const value = content.texts[element.dataset.contentKey];
    if (typeof value === 'string') element.textContent = value;
  }
  for (const element of document.querySelectorAll('[data-link-key]')) {
    if (!(element instanceof HTMLAnchorElement)) continue;
    const href = content.links[element.dataset.linkKey];
    const accepted = typeof href === 'string' ? safeUrl(href) : null;
    if (accepted) element.href = accepted;
  }
  for (const element of document.querySelectorAll('[data-media-key]')) {
    const value = content.media[element.dataset.mediaKey];
    const accepted = typeof value === 'string' ? safeUrl(value, { image: true }) : null;
    if (!accepted) continue;
    if (element instanceof HTMLImageElement) { element.src = accepted; element.hidden = false; }
    else if (element instanceof HTMLVideoElement) { element.src = accepted; element.hidden = false; element.load(); }
  }
  const prefs = settingsResult.data?.settings || {};
  if (typeof prefs.name === 'string' && prefs.name.trim()) {
    document.querySelectorAll('[data-store-name]').forEach(element => element.textContent = prefs.name);
  }
  const logo = typeof prefs.logo_url === 'string' ? safeUrl(prefs.logo_url, { image: true }) : null;
  if (logo) document.querySelectorAll('[data-store-logo]').forEach(image => image.src = logo);
  if (typeof prefs.email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(prefs.email)) {
    document.querySelectorAll('[data-store-email]').forEach(link => { link.href = `mailto:${prefs.email}`; link.textContent = prefs.email; });
  }
  const phone = typeof prefs.phone === 'string' ? prefs.phone.trim() : '';
  const phoneHref = phone.replace(/[^+\d]/g, '');
  if (/^\+?\d{6,16}$/.test(phoneHref)) document.querySelectorAll('[data-store-phone]').forEach(link => { link.href = `tel:${phoneHref}`; link.textContent = phone; link.hidden = false; });
  const whatsappDigits = typeof prefs.whatsapp === 'string' ? prefs.whatsapp.replace(/\D/g, '') : '';
  if (/^\d{6,16}$/.test(whatsappDigits)) document.querySelectorAll('[data-store-whatsapp]').forEach(link => { link.href = `https://wa.me/${whatsappDigits}`; link.textContent = prefs.whatsapp.trim(); link.target = '_blank'; link.rel = 'noopener noreferrer'; link.hidden = false; });
} catch (error) {
  // O conteúdo estático existente permanece como fallback se o CMS estiver indisponível.
  console.info('Conteúdo CMS indisponível; a página mantém o conteúdo local.', error?.message || '');
}
