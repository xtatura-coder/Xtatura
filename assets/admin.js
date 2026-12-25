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
      <button class="navbtn active" data-section="content">Conteúdo do site</button><button class="navbtn" data-section="media">Multimédia</button>
      ${superAdmin ? '<button class="navbtn" data-section="admins">Administradores</button><button class="navbtn" data-section="settings">Definições da loja</button>' : ''}
      <button class="navbtn" data-section="account">A minha conta</button>
    </nav><main class="main">
      <section id="section-content" class="tab-panel active"><div class="page-head"><div><h1>Conteúdo do site</h1><p>Gere conteúdo das páginas já integradas sem alterar ficheiros do site.</p></div></div>
        <div class="card"><h2>Escolher página</h2><p>O conteúdo público é guardado por página e lido pelo próprio site. Campos ainda não integrados continuam a apresentar o conteúdo actual.</p><div class="row"><div class="field"><label for="content-page">Página / área</label><select id="content-page">${slugOptions.map(([slug,label])=>`<option value="${slug}">${label}</option>`).join('')}</select></div><button class="button secondary" id="load-content" type="button">Carregar</button></div><div class="field"><label for="content-json">Conteúdo JSON</label><textarea class="json-editor" id="content-json" spellcheck="false" aria-describedby="content-help"></textarea><span id="content-help" class="small">Modelo: { "texts": { "solexpress.title": "Novo título" }, "links": {}, "media": {} }. Os identificadores disponíveis são exibidos na página pública e podem ser acrescentados ao CMS.</span></div><div class="row"><button class="button" id="save-content" type="button">Guardar alterações</button><span id="content-status" class="status" role="status"></span></div></div>
        <div class="card"><h2>Checkout Sol Express</h2><p>O link existente será configurado aqui quando for fornecido. Não foi criado qualquer checkout novo.</p><div class="field"><label for="checkout-url">URL do checkout já existente</label><input id="checkout-url" type="url" inputmode="url" placeholder="https://…"></div><button class="button" id="save-checkout" type="button">Guardar URL</button><span id="checkout-status" class="status"></span></div>
      </section>
      <section id="section-media" class="tab-panel"><div class="page-head"><div><h1>Multimédia</h1><p>Carrega flyers, capturas de ecrã, comprovativos reais e vídeos para usar nos conteúdos.</p></div></div><div class="card"><h2>Carregar ficheiro</h2><p>Ficheiros ficam num bucket público de media do site. Limite por ficheiro: 200 MB; imagens, MP4, WebM e PDF.</p><div class="upload-box"><input id="media-file" type="file" accept="image/jpeg,image/png,image/webp,image/avif,video/mp4,video/webm,application/pdf"><button class="button" id="upload-media" type="button">Carregar</button><div id="media-status" class="status" role="status"></div></div><div id="media-list" class="media-list"></div></div></section>
      ${superAdmin ? `<section id="section-admins" class="tab-panel"><div class="page-head"><div><h1>Administradores</h1><p>Convida administradores por email. Só o Super Admin pode gerir estes acessos.</p></div></div><div class="card"><h2>Convidar administrador</h2><div class="row"><div class="field"><label for="invite-email">Email</label><input id="invite-email" type="email" placeholder="admin@exemplo.com"></div><button class="button" id="invite-admin" type="button">Enviar convite</button></div><span id="invite-status" class="status"></span></div><div class="card"><h2>Acessos actuais</h2><div class="table-wrap"><table class="data-table"><thead><tr><th>Email</th><th>Papel</th><th>Adicionado</th><th></th></tr></thead><tbody id="admin-list"></tbody></table></div></div></section>
      <section id="section-settings" class="tab-panel"><div class="page-head"><div><h1>Definições da loja</h1><p>Reservadas exclusivamente ao Super Admin.</p></div></div><div class="card"><h2>Identidade e contactos</h2><p>Altera os dados públicos da loja sem expor configurações privadas.</p><div class="field"><label for="store-name">Nome da loja</label><input id="store-name" maxlength="120"></div><div class="field"><label for="store-logo">URL do logótipo</label><input id="store-logo" type="url" placeholder="https://…"></div><div class="field"><label for="store-email">Email de contacto</label><input id="store-email" type="email"></div><div class="field"><label for="store-phone">Telefone</label><input id="store-phone" type="tel"></div><div class="field"><label for="store-whatsapp">WhatsApp (inclui indicativo)</label><input id="store-whatsapp" type="tel"></div><button class="button" id="save-settings" type="button">Guardar definições</button><span id="settings-status" class="status"></span></div></section>` : ''}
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
  $('#upload-media').addEventListener('click', uploadMedia);
  $('#save-profile').addEventListener('click', saveProfile);
  $('#change-password').addEventListener('click', changePassword);
  $('#invite-admin')?.addEventListener('click', inviteAdmin);
  $('#save-settings')?.addEventListener('click', saveSettings);
  loadContent(); loadMedia();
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
  const settings = { name: $('#store-name').value.trim(), logo_url: $('#store-logo').value.trim(), email: $('#store-email').value.trim(), phone: $('#store-phone').value.trim(), whatsapp: $('#store-whatsapp').value.trim() };
  if (settings.logo_url && !/^https:\/\//i.test(settings.logo_url)) return $('#settings-status').textContent = 'O logótipo deve usar HTTPS.';
  const { error } = await supabase.from('site_settings').upsert({ id: 1, settings, updated_by: currentUser.id, updated_at: new Date().toISOString() });
  $('#settings-status').textContent = error ? explainError(error) : 'Definições guardadas.';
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
