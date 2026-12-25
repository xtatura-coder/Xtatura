import { supabase } from './supabase-client.js';

const safeHttps = value => {
  try { const url = new URL(value); return url.protocol === 'https:' ? url.href : null; }
  catch { return null; }
};
const [pageResult, globalResult, settingsResult] = await Promise.all([
  supabase.from('site_content').select('content').eq('slug','solexpress').maybeSingle(),
  supabase.from('site_content').select('content').eq('slug','global').maybeSingle(),
  supabase.from('site_settings').select('settings').eq('id',1).maybeSingle(),
]);
const pageContent = pageResult.data?.content || {};
const globalContent = globalResult.data?.content || {};
const content = {
  ...globalContent,
  ...pageContent,
  texts: { ...(globalContent.texts || {}), ...(pageContent.texts || {}) },
  media: { ...(globalContent.media || {}), ...(pageContent.media || {}) },
};
for (const element of document.querySelectorAll('[data-content-key]')) {
  const value = content.texts?.[element.dataset.contentKey];
  if (typeof value === 'string') element.textContent = value;
}
for (const element of document.querySelectorAll('[data-media-key]')) {
  const url = safeHttps(content.media?.[element.dataset.mediaKey]);
  if (!url) continue;
  element.src = url;
  element.classList.remove('slot-hidden');
  const slot = element.closest('[data-media-slot]');
  slot?.querySelector('.slot-label')?.classList.add('slot-hidden');
  if (element instanceof HTMLVideoElement) element.load();
}
const checkout = safeHttps(pageContent.checkout_url || globalContent.checkout_url);
if (checkout) {
  for (const button of document.querySelectorAll('.checkout-cta')) {
    const link = document.createElement('a');
    link.className = button.className;
    link.href = checkout;
    link.textContent = button.textContent;
    link.setAttribute('rel','noopener noreferrer');
    button.replaceWith(link);
  }
  for (const note of document.querySelectorAll('[data-checkout-note]')) note.classList.add('slot-hidden');
}
const settings = settingsResult.data?.settings || {};
if (typeof settings.name === 'string' && settings.name.trim()) {
  document.querySelectorAll('[data-store-name]').forEach(element => element.textContent = settings.name);
}
