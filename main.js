import './style.css';

// Utilidades de armazenamento
const storage = {
  get(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
  },
  set(key, value) { localStorage.setItem(key, JSON.stringify(value)); }
};

// Chaves
const KEY_HABITS = 'habits';
const KEY_COMPLETIONS = 'completions'; // { 'YYYY-MM-DD': [habitId, ...] }
const KEY_USERS = 'users'; // [{id,email,name,passHash}]
const KEY_SESSION = 'current_user'; // userId

// Helpers de data
const today = new Date();
const toDateStr = (d) => d.toISOString().slice(0, 10);
const todayStr = toDateStr(today);

// Estado
let habits = storage.get(KEY_HABITS, []);
let completions = storage.get(KEY_COMPLETIONS, {});
let users = storage.get(KEY_USERS, []);
let sessionUserId = storage.get(KEY_SESSION, null);

// Elementos
const tabHoje = document.getElementById('tab-hoje');
const tabFloresta = document.getElementById('tab-floresta');
const viewHoje = document.getElementById('view-hoje');
const viewFloresta = document.getElementById('view-floresta');
const habitForm = document.getElementById('habit-form');
const habitNameInput = document.getElementById('habit-name');
const habitDescInput = document.getElementById('habit-desc');
const habitIconInput = document.getElementById('habit-icon');
const icons = [...document.querySelectorAll('.icon-option')];
const listEl = document.getElementById('habit-list');
const plantEmojiEl = document.getElementById('plant-emoji');
const progressTextEl = document.getElementById('progress-text');
const progressBarEl = document.getElementById('progress-bar');
const monthTitleEl = document.getElementById('month-title');
const forestGridEl = document.getElementById('forest-grid');
const toastEl = document.getElementById('toast');
const confettiEl = document.getElementById('confetti');

// Auth elements
const authView = document.getElementById('auth-view');
const loginForm = document.getElementById('login-form');
const loginEmail = document.getElementById('login-email');
const loginPass = document.getElementById('login-pass');
const loginError = document.getElementById('login-error');
const regForm = document.getElementById('register-form');
const regName = document.getElementById('reg-name');
const regEmail = document.getElementById('reg-email');
const regPass = document.getElementById('reg-pass');
const regPass2 = document.getElementById('reg-pass2');
const regError = document.getElementById('reg-error');
const authTabLogin = document.getElementById('auth-tab-login');
const authTabRegister = document.getElementById('auth-tab-register');
const logoutBtn = document.getElementById('logout-btn');

// Navegação por abas
tabHoje.addEventListener('click', (e) => { ripple(e); setTab('hoje'); });
tabFloresta.addEventListener('click', (e) => { ripple(e); setTab('floresta'); });
authTabLogin.addEventListener('click', (e) => { ripple(e); showAuthTab('login'); });
authTabRegister.addEventListener('click', (e) => { ripple(e); showAuthTab('register'); });
logoutBtn.addEventListener('click', () => { logout(); });
function setTab(tab) {
  tabHoje.classList.toggle('active', tab === 'hoje');
  tabFloresta.classList.toggle('active', tab === 'floresta');
  viewHoje.classList.toggle('active', tab === 'hoje');
  viewFloresta.classList.toggle('active', tab === 'floresta');
}

function showAuthTab(which) {
  const isLogin = which === 'login';
  authTabLogin.classList.toggle('active', isLogin);
  authTabRegister.classList.toggle('active', !isLogin);
  loginForm.style.display = isLogin ? 'block' : 'none';
  regForm.style.display = isLogin ? 'none' : 'block';
}

// Picker de ícones
icons.forEach((el) => {
  el.addEventListener('click', () => {
    icons.forEach(i => i.classList.remove('selected'));
    el.classList.add('selected');
    habitIconInput.value = el.dataset.icon;
  });
});

// Submeter novo hábito
habitForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const name = habitNameInput.value.trim();
  const description = habitDescInput.value.trim();
  const icon = (habitIconInput.value || '🌱').trim();
  if (!name) return;
  const habit = { id: crypto.randomUUID(), name, icon, description };
  habits.push(habit);
  storage.set(KEY_HABITS, habits);
  habitNameInput.value = '';
  habitDescInput.value = '';
  // Mantém ícone selecionado
  render();
  showToast('Hábito adicionado');
});

// Registro
regForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  regError.textContent = '';
  const email = regEmail.value.trim().toLowerCase();
  const name = regName.value.trim();
  const pass = regPass.value;
  const pass2 = regPass2.value;
  if (!email || !pass) { regError.textContent = 'Preencha e-mail e senha.'; return; }
  if (pass.length < 6) { regError.textContent = 'Senha deve ter ao menos 6 caracteres.'; return; }
  if (pass !== pass2) { regError.textContent = 'As senhas não coincidem.'; return; }
  if (users.find(u => u.email === email)) { regError.textContent = 'Este e-mail já está cadastrado.'; return; }
  const passHash = await hash(pass);
  const user = { id: crypto.randomUUID(), email, name, passHash };
  users.push(user);
  storage.set(KEY_USERS, users);
  showToast('Conta criada. Você já pode entrar.');
  showAuthTab('login');
});

// Login
loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  loginError.textContent = '';
  const email = loginEmail.value.trim().toLowerCase();
  const pass = loginPass.value;
  const user = users.find(u => u.email === email);
  if (!user) { loginError.textContent = 'Usuário não encontrado.'; return; }
  const passHash = await hash(pass);
  if (user.passHash !== passHash) { loginError.textContent = 'Senha incorreta.'; return; }
  sessionUserId = user.id;
  storage.set(KEY_SESSION, sessionUserId);
  enterApp();
});

// Renderização principal
function render() {
  renderHabits();
  renderPlant();
  renderForest();
}

function getTodayCompletionIds() {
  return new Set(completions[todayStr] ?? []);
}

function toggleCompletion(habitId, done) {
  const set = getTodayCompletionIds();
  if (done) set.add(habitId); else set.delete(habitId);
  completions[todayStr] = [...set];
  storage.set(KEY_COMPLETIONS, completions);
  const beforePct = currentPct();
  renderPlant();
  renderForest();
  const afterPct = currentPct();
  if (beforePct < 100 && afterPct === 100) {
    showToast('Parabéns! Você concluiu todos os hábitos de hoje.');
    confettiBurst();
  }
}

function renderHabits() {
  listEl.innerHTML = '';
  const todayDone = getTodayCompletionIds();
  if (habits.length === 0) {
    const empty = document.createElement('div');
    empty.style.color = 'var(--muted)';
    empty.textContent = 'Nenhum hábito ainda. Adicione acima para plantar!';
    listEl.appendChild(empty);
    return;
  }
  habits.forEach((h) => {
    const li = document.createElement('li');
    li.className = 'habit-item';
    const descHtml = h.description ? `<div class="habit-desc">${escapeHtml(h.description)}</div>` : '';
    li.innerHTML = `
      <div class="habit-left">
        <span class="habit-icon">${h.icon}</span>
        <div>
          <div class="habit-name">${h.name}</div>
          ${descHtml}
        </div>
      </div>
      <div class="habit-right">
        <input type="checkbox" class="habit-check" ${todayDone.has(h.id) ? 'checked' : ''} />
        <button class="icon-btn danger" title="Deletar hábito">🗑️</button>
      </div>
    `;
    const checkbox = li.querySelector('.habit-check');
    checkbox.addEventListener('change', (ev) => toggleCompletion(h.id, ev.target.checked));
    li.classList.toggle('done', todayDone.has(h.id));
    checkbox.addEventListener('change', (ev) => {
      li.classList.toggle('done', ev.target.checked);
    });
    const delBtn = li.querySelector('.icon-btn');
    delBtn.addEventListener('click', () => deleteHabit(h.id));
    listEl.appendChild(li);
  });
}

// Plantinha cresce conforme porcentagem de conclusão do dia
function currentPct() {
  const total = habits.length;
  const done = getTodayCompletionIds().size;
  return total === 0 ? 0 : Math.round((done / total) * 100);
}

function renderPlant() {
  const total = habits.length;
  const done = getTodayCompletionIds().size;
  const pct = total === 0 ? 0 : Math.round((done / total) * 100);
  progressTextEl.textContent = `Progresso: ${pct}%`;
  progressBarEl.style.width = pct + '%';
  let emoji = '🔘'; // nenhum
  if (pct === 0 && total > 0) emoji = '🌱';
  else if (pct > 0 && pct < 100) emoji = pct < 50 ? '🌱' : '🌿';
  else if (pct === 100 && total > 0) emoji = '🌳';
  if (plantEmojiEl.textContent !== emoji) {
    plantEmojiEl.textContent = emoji;
    plantEmojiEl.style.transform = 'scale(1.1)';
    setTimeout(() => { plantEmojiEl.style.transform = 'scale(1)'; }, 200);
  }
}

// Floresta mensal: cada dia vira uma célula com a planta correspondente
function renderForest() {
  const year = today.getFullYear();
  const month = today.getMonth();
  const first = new Date(year, month, 1);
  const last = new Date(year, month + 1, 0);
  const days = last.getDate();
  const monthName = first.toLocaleString('pt-BR', { month: 'long' });
  monthTitleEl.textContent = `${monthName.charAt(0).toUpperCase() + monthName.slice(1)} ${year}`;

  // Cabeçalho com nomes dos dias da semana
  const headers = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
  forestGridEl.innerHTML = '';
  headers.forEach(h => {
    const cell = document.createElement('div');
    cell.className = 'cell';
    cell.style.fontWeight = '700';
    cell.textContent = h;
    forestGridEl.appendChild(cell);
  });

  // Preenche dias com offset do primeiro dia
  const startWeekday = first.getDay();
  for (let i = 0; i < startWeekday; i++) {
    const empty = document.createElement('div');
    empty.className = 'cell';
    forestGridEl.appendChild(empty);
  }

  for (let d = 1; d <= days; d++) {
    const date = new Date(year, month, d);
    const key = toDateStr(date);
    const doneIds = new Set(completions[key] ?? []);
    const total = habits.length;
    const pct = total === 0 ? 0 : Math.round((doneIds.size / total) * 100);
    let emoji = '🔘';
    if (pct === 0 && total > 0) emoji = '🌱';
    else if (pct > 0 && pct < 100) emoji = pct < 50 ? '🌱' : '🌿';
    else if (pct === 100 && total > 0) emoji = '🌳';
    const cell = document.createElement('div');
    cell.className = 'cell';
    cell.innerHTML = `<span class="emoji">${emoji}</span><span class="day">${d}</span>`;
    if (toDateStr(date) === todayStr) cell.classList.add('todays');
    forestGridEl.appendChild(cell);
  }
}

// Inicialização
bootstrap();

function bootstrap() {
  if (sessionUserId) enterApp();
  else {
    authView.style.display = 'grid';
    document.getElementById('app').style.display = 'none';
    showAuthTab('login');
  }
}

function enterApp() {
  authView.style.display = 'none';
  document.getElementById('app').style.display = 'block';
  render();
}

function logout() {
  sessionUserId = null;
  localStorage.removeItem(KEY_SESSION);
  showToast('Sessão encerrada');
  authView.style.display = 'grid';
  document.getElementById('app').style.display = 'none';
  showAuthTab('login');
}

// Microinterações
function ripple(e) {
  const target = e.currentTarget;
  if (!target || !target.classList.contains('btn') && !target.classList.contains('tab')) return;
  const rect = target.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;
  const span = document.createElement('span');
  span.className = 'ripple';
  span.style.setProperty('--x', x + 'px');
  span.style.setProperty('--y', y + 'px');
  target.appendChild(span);
  setTimeout(() => span.remove(), 500);
}

function showToast(message) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = message;
  toastEl.appendChild(t);
  setTimeout(() => t.remove(), 2200);
}

function confettiBurst() {
  const colors = ['#7aa2ff', '#9a7aff', '#58d6a7', '#ffd46b', '#ff7b7b'];
  for (let i = 0; i < 60; i++) {
    const piece = document.createElement('div');
    piece.className = 'confetti';
    const x = Math.random() * window.innerWidth;
    const delay = Math.random() * 300;
    const color = colors[Math.floor(Math.random() * colors.length)];
    piece.style.left = x + 'px';
    piece.style.background = color;
    piece.style.animationDelay = delay + 'ms';
    confettiEl.appendChild(piece);
    setTimeout(() => piece.remove(), 1500 + delay);
  }
}

// Hash de senha (SHA-256)
async function hash(text) {
  const enc = new TextEncoder();
  const buf = await crypto.subtle.digest('SHA-256', enc.encode(text));
  const bytes = Array.from(new Uint8Array(buf));
  return bytes.map(b => b.toString(16).padStart(2, '0')).join('');
}
// Util simples para evitar HTML na descrição
function escapeHtml(str) {
  return str.replace(/[&<>"]+/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
}
function deleteHabit(habitId) {
  const h = habits.find(x => x.id === habitId);
  const name = h ? h.name : 'hábito';
  const ok = confirm(`Deseja deletar "${name}"?`);
  if (!ok) return;
  habits = habits.filter(x => x.id !== habitId);
  storage.set(KEY_HABITS, habits);
  // remover das conclusões em todas as datas
  for (const key of Object.keys(completions)) {
    const set = new Set(completions[key]);
    if (set.delete(habitId)) {
      completions[key] = [...set];
    }
  }
  storage.set(KEY_COMPLETIONS, completions);
  showToast('Hábito deletado');
  render();
}