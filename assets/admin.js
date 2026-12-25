import { supabase } from './supabase-client.js';

const $ = (selector, root = document) => root.querySelector(selector);
const authView = $('#auth-view');
const adminView = $('#admin-view');
const authNotice = $('#auth-notice');
const SUPER_EMAIL = 'xtatura@gmail.com';
const BUCKET = 'site-media';
const slugOptions = [
  ['home', 'Homepage Xtatura'],
  ['associados', 'Associados'],
  ['projectos', 'Projectos'],
  ['solexpress', 'Funil Sol Express'],
  ['global', 'Definições públicas gerais'],
];
const mediaSlots = [
  { id:'home-top', label:'Homepage — fotografia principal, antes do título', slug:'home', key:'home.top', kind:'image', fallback:'/assets/xtatura-top-reference.jpg' },
  { id:'home-portrait', label:'Homepage — retrato, depois do título', slug:'home', key:'home.portrait', kind:'image', fallback:'/assets/xtatura-portrait-paulo.jpg' },
  { id:'site-logo', label:'Logótipo Xtatura — cabeçalho', settingsKey:'logo_url', kind:'image', fallback:'/assets/xtatura-logo-transparent.png', superAdminOnly:true },
  { id:'se-flyer', label:'Sol Express — flyer', slug:'solexpress', key:'se.flyer', kind:'image' },
  { id:'se-video', label:'Sol Express — vídeo principal', slug:'solexpress', key:'se.video', kind:'video' },
  { id:'se-screen-1', label:'Sol Express — captura de ecrã 1', slug:'solexpress', key:'se.screenshot.1', kind:'image' },
  { id:'se-screen-2', label:'Sol Express — captura de ecrã 2', slug:'solexpress', key:'se.screenshot.2', kind:'image' },
  { id:'se-screen-3', label:'Sol Express — captura de ecrã 3', slug:'solexpress', key:'se.screenshot.3', kind:'image' },
  { id:'se-proof-1', label:'Sol Express — prova real 1', slug:'solexpress', key:'se.proof.1', kind:'image' },
  { id:'se-proof-2', label:'Sol Express — prova real 2', slug:'solexpress', key:'se.proof.2', kind:'image' },
];
let currentUser = null;
let currentRole = null;
let currentSection = 'content';
let enteringUserId = null;

function notify(message, state = '') {
  authNotice.textContent = message;
  authNotice.dataset.state = state;
}
function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, ch => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[ch]));
}
function explainError(error) {
  const message = error?.message || 'Ocorreu um erro inesperado.';
  if (/invalid login credentials/i.test(message)) return 'Email ou palavra-passe incorrectos.';
  if (/already registered|user already exists|email.*already.*registered/i.test(message)) return 'Esta conta já foi criada. Usa “Recuperar palavra-passe” para escolher uma nova.';
  if (/email not confirmed/i.test(message)) return 'Confirma primeiro o email através da mensagem enviada pela base de dados.';
  if (/rate limit/i.test(message)) return 'Foram feitas demasiadas tentativas. Aguarda alguns minutos e tenta novamente.';
  return message;
}

async function showLogin() {
  adminView.classList.add('hidden');
  authView.classList.remove('hidden');
  $('#login-form').classList.remove('hidden');
  $('#reset-form').classList.add('hidden');
  $('#new-password-form').classList.add('hidden');
  $('#forgot-password').classList.remove('hidden');
  const { data } = await supabase.auth.getSession();
  const recovery = data.session && (location.hash.includes('type=recovery') || sessionStorage.getItem('xtatura_pw_recovery') === 'true');
  if (recovery) {
    sessionStorage.setItem('xtatura_pw_recovery', 'true');
    $('#login-form').classList.add('hidden');
    $('#forgot-password').classList.add('hidden');
    $('#new-password-form').classList.remove('hidden');
    notify('Define uma nova palavra-passe para concluir a recuperação.');
  }
}

async function hasAdminAccess(user) {
  let { data, error } = await supabase.from('admin_users').select('role,email').eq('user_id', user.id).maybeSingle();
  if (!error && data) return data.role;
  const { data: boot, error: bootError } = await supabase.rpc('bootstrap_xtatura_super_admin');
  if (!bootError && boot?.role === 'super_admin') return 'super_admin';
  return null;
}

async function enterAdmin(user) {
  if (currentRole && currentUser?.id === user.id) return;
  if (enteringUserId === user.id) return;
  enteringUserId = user.id;
  try {
    currentUser = user;
    const role = await hasAdminAccess(user);
    if (!role) {
      await supabase.auth.signOut();
      currentUser = null;
      await showLogin();
      notify('Esta conta não tem autorização para o painel. Contacta o Super Admin.','error');
      return;
    }
    currentRole = role;
    sessionStorage.removeItem('xtatura_pw_recovery');
    history.replaceState(null, '', '/admin');
    renderAdmin();
  } finally {
    if (enteringUserId === user.id) enteringUserId = null;
  }
}

$('#login-form').addEventListener('submit', async event => {
  event.preventDefault();
  const email = $('#email').value.trim().toLowerCase();
  const password = $('#password').value;
  if (!email || !password) return notify('Preenche o email e a palavra-passe.','error');
  $('#login-submit').disabled = true;
  notify('A validar o acesso…');
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  $('#login-submit').disabled = false;
  if (error) return notify(explainError(error),'error');
  await enterAdmin(data.user);
});

$('#forgot-password').addEventListener('click', () => {
  $('#login-form').classList.add('hidden');
  $('#reset-form').classList.remove('hidden');
  $('#forgot-password').classList.add('hidden');
  $('#auth-intro').textContent = 'Enviaremos uma ligação de recuperação para o email associado à conta.';
  $('#reset-email').value = $('#email').value.trim();
  notify('');
});
$('#reset-form').addEventListener('submit', async event => {
  event.preventDefault();
  const email = $('#reset-email').value.trim().toLowerCase();
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/admin` });
  if (error) return notify(explainError(error),'error');
  notify('Se o email estiver registado, receberás uma mensagem com os passos seguintes.','success');
});
$('#new-password-form').addEventListener('submit', async event => {
  event.preventDefault();
  const password = $('#new-password').value;
  if (password.length < 8) return notify('A palavra-passe deve ter pelo menos 8 caracteres.','error');
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return notify(explainError(error),'error');
  sessionStorage.removeItem('xtatura_pw_recovery');
  notify('Palavra-passe actualizada. A validar o acesso…','success');
  const { data } = await supabase.auth.getUser();
  if (data.user) await enterAdmin(data.user);
});

// Bootstrap is intentionally restricted to the one confirmed, verified email and can run only once in SQL.
$('#first-access').addEventListener('click', async () => {
  const emailField = $('#email');
  const email = emailField.value.trim().toLowerCase();
  if (email !== SUPER_EMAIL) return notify(`O primeiro acesso está reservado a ${SUPER_EMAIL}.`,'error');
  const password = $('#password').value;
  if (password.length < 8) return notify('Cria uma palavra-passe com pelo menos 8 caracteres no campo acima.','error');
  $('#first-access').disabled = true;
  const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: `${location.origin}/admin` } });
  $('#first-access').disabled = false;
  if (error) return notify(explainError(error),'error');
  if (data.session && data.user) await enterAdmin(data.user);
  else notify('Foi enviada uma mensagem de confirmação para o email. Confirma-a e regressa a esta página para iniciar sessão.','success');
});

supabase.auth.onAuthStateChange((event, session) => {
  if (event === 'PASSWORD_RECOVERY') {
    sessionStorage.setItem('xtatura_pw_recovery','true');
    showLogin();
  } else if (event === 'SIGNED_IN' && session?.user && !currentRole) {
    queueMicrotask(() => enterAdmin(session.user));
  } else if (event === 'SIGNED_OUT') {
    currentUser = null; currentRole = null; showLogin();
  }
});

function renderAdmin() {
  const superAdmin = currentRole === 'super_admin';
  const metadataName = currentUser?.user_metadata?.full_name || currentUser?.user_metadata?.name || '';
  const rawAvatar = currentUser?.user_metadata?.avatar_url || '';
  const metadataAvatar = /^https:\/\//i.test(rawAvatar) ? rawAvatar : '';
  adminView.innerHTML = `
    <header class="topbar"><div class="topbrand"><img src="/assets/xtatura-logo-transparent.png" alt=""><span>Xtatura · Admin</span></div><div class="userbox"><span>${escapeHtml(currentUser?.email || '')} · <strong>${superAdmin ? 'Super Admin' : 'Admin'}</strong></span><button class="button secondary" id="logout" type="button">Terminar sessão</button></div></header>
    <div class="layout"><nav class="sidebar" aria-label="Navegação de administração">
      <button class="navbtn active" data-section="content">Conteúdo do site</button><button class="navbtn" data-section="media">Fotografias e vídeos</button>
      ${superAdmin ? '<button class="navbtn" data-section="admins">Administradores</button><button class="navbtn" data-section="settings">Definições do site</button>' : ''}
      <button class="navbtn" data-section="account">A minha conta</button>
    </nav><main class="main">
      <section id="section-content" class="tab-panel active"><div class="page-head"><div><h1>Conteúdo do site</h1><p>Gere conteúdo das páginas já integradas sem alterar ficheiros do site.</p></div></div>
        <div class="card"><h2>Escolher página</h2><p>O conteúdo público é guardado por página e lido pelo próprio site. Campos ainda não integrados continuam a apresentar o conteúdo actual.</p><div class="row"><div class="field"><label for="content-page">Página / área</label><select id="content-page">${slugOptions.map(([slug,label])=>`<option value="${slug}">${label}</option>`).join('')}</select></div><button class="button secondary" id="load-content" type="button">Carregar</button></div><div class="field"><label for="content-json">Conteúdo JSON</label><textarea class="json-editor" id="content-json" spellcheck="false" aria-describedby="content-help"></textarea><span id="content-help" class="small">Modelo: { "texts": { "solexpress.title": "Novo título" }, "links": {}, "media": {} }. Os identificadores disponíveis são exibidos na página pública e podem ser acrescentados ao CMS.</span></div><div class="row"><button class="button" id="save-content" type="button">Guardar alterações</button><span id="content-status" class="status" role="status"></span></div></div>
        <div class="card"><h2>Checkout Sol Express</h2><p>O link existente será configurado aqui quando for fornecido. Não foi criado qualquer checkout novo.</p><div class="field"><label for="checkout-url">URL do checkout já existente</label><input id="checkout-url" type="url" inputmode="url" placeholder="https://…"></div><button class="button" id="save-checkout" type="button">Guardar URL</button><span id="checkout-status" class="status"></span></div>
      </section>
      <section id="section-media" class="tab-panel"><div class="page-head"><div><h1>Fotografias e vídeos</h1><p>Escolhe onde queres usar o ficheiro, selecciona-o no telemóvel e toca em “Carregar e aplicar”. Não precisas de editar código nem JSON.</p></div></div><div class="card"><h2>Adicionar ou trocar uma imagem</h2><p>1. Escolhe uma localização. A pré-visualização mostra a imagem actual (ou a imagem original do site). 2. Escolhe o novo ficheiro e carrega em aplicar.</p><div class="field"><label for="media-slot">Localização no site</label><select id="media-slot">${mediaSlots.filter(slot=>!slot.superAdminOnly||superAdmin).map(slot=>`<option value="${escapeHtml(slot.id)}">${escapeHtml(slot.label)}</option>`).join('')}</select></div><div class="media-preview" aria-live="polite"><img id="media-preview-image" alt="Pré-visualização da imagem actual" hidden><video id="media-preview-video" controls playsinline preload="metadata" aria-label="Pré-visualização do vídeo actual" hidden></video><p id="media-preview-empty">A carregar pré-visualização…</p><p class="media-preview-label" id="media-preview-label"></p></div><div class="field"><label for="media-slot-file">Novo ficheiro</label><input id="media-slot-file" type="file" accept="image/jpeg,image/png,image/webp,image/avif"></div><div class="row"><button class="button" id="apply-media" type="button">Carregar e aplicar</button><button class="button secondary hidden" id="remove-media" type="button">Repor original do site</button></div><p class="status" id="media-slot-status" role="status" aria-live="polite"></p><p class="small">O ficheiro que substituir não é apagado; podes voltar a aplicá-lo mais tarde. Usa apenas imagens e provas reais com autorização. Limite por ficheiro: 200 MB.</p></div><div class="card"><h2>Ficheiros já carregados</h2><p>Biblioteca dos ficheiros guardados nesta conta.</p><div id="media-list" class="media-list"></div></div></section>
      ${superAdmin ? `<section id="section-admins" class="tab-panel"><div class="page-head"><div><h1>Administradores</h1><p>Convida administradores por email. Só o Super Admin pode gerir estes acessos.</p></div></div><div class="card"><h2>Convidar administrador</h2><div class="row"><div class="field"><label for="invite-email">Email</label><input id="invite-email" type="email" placeholder="admin@exemplo.com"></div><button class="button" id="invite-admin" type="button">Enviar convite</button></div><span id="invite-status" class="status"></span></div><div class="card"><h2>Acessos actuais</h2><div class="table-wrap"><table class="data-table"><thead><tr><th>Email</th><th>Papel</th><th>Adicionado</th><th></th></tr></thead><tbody id="admin-list"></tbody></table></div></div></section>
      <section id="section-settings" class="tab-panel"><div class="page-head"><div><h1>Definições do site Xtatura</h1><p>Reservadas exclusivamente ao Super Admin.</p></div></div><div class="card"><h2>Identidade e contactos</h2><p>Altera os dados públicos do site Xtatura. Telefone e WhatsApp só aparecem no site se os preencheres abaixo. Não introduzas informação privada.</p><div class="field"><label for="store-name">Nome apresentado no site</label><input id="store-name" maxlength="120"></div><div class="field"><label for="store-logo">URL do logótipo</label><input id="store-logo" type="url" placeholder="https://…"><span class="small">Também podes escolher o logótipo em “Fotografias e vídeos”.</span></div><div class="field"><label for="store-email">Email público de contacto</label><input id="store-email" type="email"></div><div class="field"><label for="store-phone">Telefone público (com indicativo)</label><input id="store-phone" type="tel"></div><div class="field"><label for="store-whatsapp">WhatsApp público (inclui indicativo)</label><input id="store-whatsapp" type="tel"></div><button class="button" id="save-settings" type="button">Guardar definições</button><span id="settings-status" class="status"></span></div></section>` : ''}
      <section id="section-account" class="tab-panel"><div class="page-head"><div><h1>A minha conta</h1><p>Dados do utilizador autenticado e alteração da palavra-passe.</p></div></div><div class="card"><h2>Perfil</h2><img class="profile-avatar" id="profile-avatar" src="${escapeHtml(metadataAvatar)}" alt="Fotografia de perfil"${metadataAvatar ? '' : ' hidden'}><div class="field"><label for="profile-name">Nome</label><input id="profile-name" maxlength="120" value="${escapeHtml(metadataName)}"></div><div class="field"><label for="profile-photo">URL HTTPS da fotografia</label><input id="profile-photo" type="url" inputmode="url" placeholder="https://…" value="${escapeHtml(metadataAvatar)}"></div><div class="field"><label>Email autenticado</label><input value="${escapeHtml(currentUser?.email || '')}" disabled></div><button class="button" id="save-profile" type="button">Guardar perfil</button><span id="profile-status" class="status"></span></div><div class="card"><h2>Alterar palavra-passe</h2><div class="field"><label for="account-password">Nova palavra-passe</label><input id="account-password" type="password" minlength="8" autocomplete="new-password"></div><button class="button secondary" id="change-password" type="button">Actualizar palavra-passe</button><span id="password-status" class="status"></span></div></section>
    </main></div>`;
  authView.classList.add('hidden');
  adminView.classList.remove('hidden');
  $('#logout').addEventListener('click', () => supabase.auth.signOut());
  adminView.querySelectorAll('[data-section]').forEach(button => button.addEventListener('click', () => switchSection(button.dataset.section)));
  $('#content-page').addEventListener('change', loadContent);
  $('#load-content').addEventListener('click', loadContent);
  $('#save-content').addEventListener('click', saveContent);
  $('#save-checkout').addEventListener('click', saveCheckout);
  $('#media-slot').addEventListener('change', syncMediaSlot);
  $('#apply-media').addEventListener('click', applyMediaSlot);
  $('#remove-media').addEventListener('click', removeMediaSlot);
  $('#save-profile').addEventListener('click', saveProfile);
  $('#change-password').addEventListener('click', changePassword);
  $('#invite-admin')?.addEventListener('click', inviteAdmin);
  $('#save-settings')?.addEventListener('click', saveSettings);
  loadContent(); loadMedia(); syncMediaSlot();
  if (superAdmin) { loadAdminUsers(); loadSettings(); }
}
function switchSection(section) {
  currentSection = section;
  adminView.querySelectorAll('.navbtn').forEach(btn => btn.classList.toggle('active', btn.dataset.section === section));
  adminView.querySelectorAll('.tab-panel').forEach(panel => panel.classList.toggle('active', panel.id === `section-${section}`));
}

async function loadContent() {
  if (!$('#content-page')) return;
  const slug = $('#content-page').value;
  const { data, error } = await supabase.from('site_content').select('content').eq('slug', slug).maybeSingle();
  $('#content-json').value = JSON.stringify(data?.content || {}, null, 2);
  $('#content-status').textContent = error ? explainError(error) : data ? 'Conteúdo carregado.' : 'Ainda não há conteúdo personalizado para esta área.';
  if (slug === 'solexpress') {
    const funnel = data?.content || {};
    $('#checkout-url').value = funnel.checkout_url || '';
  }
}
async function saveContent() {
  const slug = $('#content-page').value;
  let content;
  try { content = JSON.parse($('#content-json').value || '{}'); }
  catch { return $('#content-status').textContent = 'JSON inválido. Corrige a sintaxe antes de guardar.'; }
  if (!content || typeof content !== 'object' || Array.isArray(content)) return $('#content-status').textContent = 'O conteúdo tem de ser um objecto JSON.';
  const { error } = await supabase.from('site_content').upsert({ slug, content, updated_by: currentUser.id, updated_at: new Date().toISOString() });
  $('#content-status').textContent = error ? explainError(error) : 'Alterações guardadas. Actualiza a página pública para as ver.';
}
async function saveCheckout() {
  const url = $('#checkout-url').value.trim();
  if (url && !/^https:\/\//i.test(url)) return $('#checkout-status').textContent = 'Por segurança, o checkout deve usar um URL HTTPS.';
  const slug = 'solexpress';
  const { data } = await supabase.from('site_content').select('content').eq('slug', slug).maybeSingle();
  const content = data?.content || {};
  if (url) content.checkout_url = url; else delete content.checkout_url;
  const { error } = await supabase.from('site_content').upsert({ slug, content, updated_by: currentUser.id, updated_at: new Date().toISOString() });
  $('#checkout-status').textContent = error ? explainError(error) : 'URL do checkout guardado. Os botões públicos serão activados.';
  if ($('#content-page').value === slug) $('#content-json').value = JSON.stringify(content, null, 2);
}
async function uploadMedia() {
  const file = $('#media-file').files?.[0];
  if (!file) return $('#media-status').textContent = 'Escolhe um ficheiro primeiro.';
  if (file.size > 200 * 1024 * 1024) return $('#media-status').textContent = 'O ficheiro ultrapassa o limite de 200 MB.';
  const allowed = ['image/jpeg','image/png','image/webp','image/avif','video/mp4','video/webm','application/pdf'];
  if (!allowed.includes(file.type)) return $('#media-status').textContent = 'Formato não permitido.';
  $('#media-status').textContent = 'A carregar…';
  const safeName = file.name.normalize('NFKD').replace(/[^a-zA-Z0-9._-]+/g,'-').replace(/^-+|-+$/g,'').slice(-100) || 'ficheiro';
  const path = `${currentUser.id}/${Date.now()}-${safeName}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false });
  if (error) return $('#media-status').textContent = explainError(error);
  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
  $('#media-status').textContent = 'Ficheiro carregado. Copia o URL para o conteúdo JSON da página.';
  $('#media-file').value = '';
  await loadMedia(data.publicUrl);
}
async function loadMedia(newUrl = '') {
  const { data, error } = await supabase.storage.from(BUCKET).list(currentUser.id, { limit: 100, sortBy: { column: 'created_at', order: 'desc' } });
  const node = $('#media-list'); if (!node) return;
  if (error) { node.innerHTML = `<span class="small">${escapeHtml(explainError(error))}</span>`; return; }
  const rows = (data || []).filter(file => file.name && file.id).map(file => {
    const path = `${currentUser.id}/${file.name}`;
    const url = supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
    return `<div class="media-item"><span>${escapeHtml(file.name)}</span><button class="text-button" type="button" data-copy-url="${escapeHtml(url)}">Copiar URL</button></div>`;
  });
  if (newUrl) rows.unshift(`<div class="media-item"><span>URL acabado de carregar</span><button class="text-button" type="button" data-copy-url="${escapeHtml(newUrl)}">Copiar URL</button></div>`);
  node.innerHTML = rows.length ? rows.join('') : '<span class="small">Ainda não há ficheiros carregados.</span>';
  node.querySelectorAll('[data-copy-url]').forEach(button => button.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(button.dataset.copyUrl); button.textContent = 'Copiado'; }
    catch { window.prompt('Copia este URL:', button.dataset.copyUrl); }
  }));
}

function selectedMediaSlot() { return mediaSlots.find(slot => slot.id === $('#media-slot')?.value); }
async function mediaSlotUrl(slot) {
  if (slot.settingsKey) {
    const { data, error } = await supabase.from('site_settings').select('settings').eq('id', 1).maybeSingle();
    if (error) throw error;
    return data?.settings?.[slot.settingsKey] || '';
  }
  const { data, error } = await supabase.from('site_content').select('content').eq('slug', slot.slug).maybeSingle();
  if (error) throw error;
  return data?.content?.media?.[slot.key] || '';
}
async function syncMediaSlot() {
  const slot = selectedMediaSlot(); if (!slot) return;
  const image = $('#media-preview-image'), video = $('#media-preview-video'), empty = $('#media-preview-empty');
  const status = $('#media-slot-status'), fileInput = $('#media-slot-file');
  fileInput.accept = slot.kind === 'video' ? 'video/mp4,video/webm' : 'image/jpeg,image/png,image/webp,image/avif';
  $('#media-preview-label').textContent = slot.label;
  $('#remove-media').classList.add('hidden');
  status.textContent = '';
  try {
    const customUrl = await mediaSlotUrl(slot);
    const url = customUrl || slot.fallback || '';
    image.hidden = true; video.hidden = true;
    if (slot.kind === 'video' && url) { video.src = url; video.hidden = false; image.removeAttribute('src'); }
    else if (slot.kind === 'image' && url) { image.src = url; image.hidden = false; video.pause(); video.removeAttribute('src'); }
    empty.textContent = url ? (customUrl ? 'Imagem actualmente aplicada.' : 'Imagem original actual do site.') : 'Ainda não foi adicionada uma imagem a esta localização.';
    empty.hidden = false;
    if (customUrl) $('#remove-media').classList.remove('hidden');
  } catch (error) {
    image.hidden = true; video.hidden = true; empty.hidden = false;
    empty.textContent = 'Não foi possível carregar a pré-visualização. Podes tentar novamente.';
    status.textContent = explainError(error);
  }
}
async function applyMediaSlot() {
  const slot = selectedMediaSlot(), file = $('#media-slot-file').files?.[0];
  if (!slot || !file) return $('#media-slot-status').textContent = 'Escolhe uma fotografia ou vídeo primeiro.';
  if (file.size > 200 * 1024 * 1024) return $('#media-slot-status').textContent = 'O ficheiro ultrapassa o limite de 200 MB.';
  const allowed = slot.kind === 'video' ? ['video/mp4','video/webm'] : ['image/jpeg','image/png','image/webp','image/avif'];
  if (!allowed.includes(file.type)) return $('#media-slot-status').textContent = slot.kind === 'video' ? 'Escolhe um vídeo MP4 ou WebM.' : 'Escolhe uma imagem JPEG, PNG, WebP ou AVIF.';
  $('#apply-media').disabled = true;
  $('#media-slot-status').textContent = 'A carregar e a aplicar…';
  const safeName = file.name.normalize('NFKD').replace(/[^a-zA-Z0-9._-]+/g,'-').replace(/^-+|-+$/g,'').slice(-100) || 'ficheiro';
  const path = `${currentUser.id}/${Date.now()}-${safeName}`;
  const { error: uploadError } = await supabase.storage.from(BUCKET).upload(path, file, { contentType:file.type, upsert:false });
  if (uploadError) { $('#apply-media').disabled = false; return $('#media-slot-status').textContent = explainError(uploadError); }
  const url = supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  let saveError = null;
  if (slot.settingsKey) {
    const { data, error: readError } = await supabase.from('site_settings').select('settings').eq('id',1).maybeSingle();
    if (readError) { $('#apply-media').disabled = false; await loadMedia(url); return $('#media-slot-status').textContent = `Ficheiro carregado, mas não aplicado: ${explainError(readError)}`; }
    const settings = data?.settings || {}; settings[slot.settingsKey] = url;
    const result = await supabase.from('site_settings').upsert({ id:1, settings, updated_by:currentUser.id, updated_at:new Date().toISOString() });
    saveError = result.error;
  } else {
    const { data, error: readError } = await supabase.from('site_content').select('content').eq('slug',slot.slug).maybeSingle();
    if (readError) { $('#apply-media').disabled = false; await loadMedia(url); return $('#media-slot-status').textContent = `Ficheiro carregado, mas não aplicado: ${explainError(readError)}`; }
    const content = data?.content || {}; content.media = content.media && typeof content.media === 'object' && !Array.isArray(content.media) ? content.media : {};
    content.media[slot.key] = url;
    const result = await supabase.from('site_content').upsert({ slug:slot.slug, content, updated_by:currentUser.id, updated_at:new Date().toISOString() });
    saveError = result.error;
  }
  $('#apply-media').disabled = false;
  $('#media-slot-file').value = '';
  if (saveError) $('#media-slot-status').textContent = `O ficheiro foi carregado, mas não foi aplicado: ${explainError(saveError)}`;
  else { await syncMediaSlot(); $('#media-slot-status').textContent = 'Imagem aplicada. Actualiza o site público para a veres.'; }
  await loadMedia(url);
}
async function removeMediaSlot() {
  const slot = selectedMediaSlot(); if (!slot) return;
  $('#remove-media').disabled = true;
  $('#media-slot-status').textContent = 'A repor a imagem original…';
  let error = null;
  if (slot.settingsKey) {
    const { data, error: readError } = await supabase.from('site_settings').select('settings').eq('id',1).maybeSingle();
    if (readError) error = readError;
    else {
      const settings = data?.settings || {}; delete settings[slot.settingsKey];
      const result = await supabase.from('site_settings').upsert({ id:1, settings, updated_by:currentUser.id, updated_at:new Date().toISOString() }); error = result.error;
    }
  } else {
    const { data, error: readError } = await supabase.from('site_content').select('content').eq('slug',slot.slug).maybeSingle();
    if (readError) error = readError;
    else {
      const content = data?.content || {}; content.media = content.media && typeof content.media === 'object' && !Array.isArray(content.media) ? content.media : {}; delete content.media[slot.key];
      const result = await supabase.from('site_content').upsert({ slug:slot.slug, content, updated_by:currentUser.id, updated_at:new Date().toISOString() }); error = result.error;
    }
  }
  $('#remove-media').disabled = false;
  if (error) $('#media-slot-status').textContent = explainError(error);
  else { await syncMediaSlot(); $('#media-slot-status').textContent = 'Personalização removida. A imagem original do site foi reposta.'; }
}
async function loadAdminUsers() {
  const body = $('#admin-list'); if (!body) return;
  const { data, error } = await supabase.from('admin_users').select('user_id,email,role,created_at').order('created_at');
  if (error) { body.innerHTML = `<tr><td colspan="4">${escapeHtml(explainError(error))}</td></tr>`; return; }
  body.innerHTML = (data || []).map(admin => `<tr><td>${escapeHtml(admin.email)}</td><td><span class="pill">${escapeHtml(admin.role === 'super_admin' ? 'Super Admin' : 'Admin')}</span></td><td>${escapeHtml(new Date(admin.created_at).toLocaleDateString('pt-PT'))}</td><td>${admin.role === 'admin' ? `<button class="text-button" type="button" data-remove-admin="${escapeHtml(admin.user_id)}">Remover</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="4">Ainda não há administradores.</td></tr>';
  body.querySelectorAll('[data-remove-admin]').forEach(button => button.addEventListener('click', async () => {
    if (!confirm('Remover este acesso de administrador? Esta acção termina o acesso a este painel.')) return;
    const { error } = await invokeAdminAction({ action: 'remove', user_id: button.dataset.removeAdmin });
    $('#invite-status').textContent = error ? explainError(error) : 'Acesso removido.';
    loadAdminUsers();
  }));
}
async function invokeAdminAction(payload) {
  const { data: { session } } = await supabase.auth.getSession();
  const { data, error } = await supabase.functions.invoke('admin-users', { body: payload, headers: { Authorization: `Bearer ${session?.access_token || ''}` } });
  return { data, error };
}
async function inviteAdmin() {
  const email = $('#invite-email').value.trim().toLowerCase();
  if (!email || !email.includes('@')) return $('#invite-status').textContent = 'Indica um email válido.';
  $('#invite-admin').disabled = true;
  const { error } = await invokeAdminAction({ action: 'invite', email, redirect_to: `${location.origin}/admin` });
  $('#invite-admin').disabled = false;
  $('#invite-status').textContent = error ? explainError(error) : 'Convite enviado. O administrador terá de confirmar o email.';
  if (!error) { $('#invite-email').value = ''; loadAdminUsers(); }
}
async function loadSettings() {
  const { data, error } = await supabase.from('site_settings').select('settings').eq('id', 1).maybeSingle();
  if (error) return $('#settings-status').textContent = explainError(error);
  const settings = data?.settings || {};
  $('#store-name').value = settings.name || '';
  $('#store-logo').value = settings.logo_url || '';
  $('#store-email').value = settings.email || '';
  $('#store-phone').value = settings.phone || '';
  $('#store-whatsapp').value = settings.whatsapp || '';
}
async function saveSettings() {
  const { data, error: readError } = await supabase.from('site_settings').select('settings').eq('id',1).maybeSingle();
  if (readError) return $('#settings-status').textContent = explainError(readError);
  const existing = data?.settings && typeof data.settings === 'object' && !Array.isArray(data.settings) ? data.settings : {};
  const settings = { ...existing, name: $('#store-name').value.trim(), logo_url: $('#store-logo').value.trim(), email: $('#store-email').value.trim(), phone: $('#store-phone').value.trim(), whatsapp: $('#store-whatsapp').value.trim() };
  if (settings.logo_url && !/^https:\/\//i.test(settings.logo_url)) return $('#settings-status').textContent = 'O logótipo deve usar HTTPS.';
  const { error } = await supabase.from('site_settings').upsert({ id: 1, settings, updated_by: currentUser.id, updated_at: new Date().toISOString() });
  $('#settings-status').textContent = error ? explainError(error) : 'Definições do site guardadas.';
}
async function saveProfile() {
  const full_name = $('#profile-name').value.trim();
  const avatar_url = $('#profile-photo').value.trim();
  if (avatar_url && !/^https:\/\//i.test(avatar_url)) return $('#profile-status').textContent = 'A fotografia deve usar um URL HTTPS.';
  const { error } = await supabase.auth.updateUser({ data: { full_name, avatar_url } });
  $('#profile-status').textContent = error ? explainError(error) : 'Perfil guardado.';
  if (!error) {
    const { data } = await supabase.auth.getUser(); currentUser = data.user;
    const photo = $('#profile-avatar');
    if (avatar_url) { photo.src = avatar_url; photo.hidden = false; } else { photo.removeAttribute('src'); photo.hidden = true; }
  }
}
async function changePassword() {
  const password = $('#account-password').value;
  if (password.length < 8) return $('#password-status').textContent = 'Usa pelo menos 8 caracteres.';
  const { error } = await supabase.auth.updateUser({ password });
  $('#password-status').textContent = error ? explainError(error) : 'Palavra-passe actualizada.';
  if (!error) $('#account-password').value = '';
}

async function init() {
  const { data: { session } } = await supabase.auth.getSession();
  if (session?.user) {
    if (location.hash.includes('type=recovery')) {
      sessionStorage.setItem('xtatura_pw_recovery','true');
      await showLogin();
    } else await enterAdmin(session.user);
  } else await showLogin();
  // Show bootstrap only to the designated address; database enforces verified identity and one-time use.
  $('#email').addEventListener('input', () => $('#first-access').classList.toggle('hidden', $('#email').value.trim().toLowerCase() !== SUPER_EMAIL));
  if ($('#email').value.trim().toLowerCase() === SUPER_EMAIL) $('#first-access').classList.remove('hidden');
}
init();
