import { PartyScene } from './scene.js';

const socket = io();
const scene = new PartyScene(document.getElementById('scene'));

const panel = document.getElementById('panel');
const badge = document.getElementById('stage-badge');
const playersChip = document.getElementById('players-chip');
const finaleOverlay = document.getElementById('finale-overlay');
const finaleList = document.getElementById('finale-list');
const stageSteps = [...document.querySelectorAll('.stage-step')];

const FINALE_TITLES = {
  tree: 'Ёлка',
  table: 'Стол',
  guests: 'Гости',
  fun: 'Развлечения',
  fireworks: 'Салют',
};

const appliedChoices = {};
let voteDomKey = null;

panel.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const action = btn.dataset.action;
  if (action === 'force') {
    socket.emit('host:action', { action: 'force', optionId: btn.dataset.option });
    return;
  }
  if (action === 'restart') restart();
  else socket.emit('host:action', { action });
});

finaleOverlay.addEventListener('click', (e) => {
  if (e.target.closest('[data-action="restart"]')) restart();
});

function restart() {
  socket.emit('host:action', { action: 'restart' });
  finaleOverlay.classList.add('hidden');
  Object.keys(appliedChoices).forEach((key) => delete appliedChoices[key]);
  scene.reset();
}

function applySceneChoice(key, choice) {
  if (appliedChoices[key] === choice) return;
  appliedChoices[key] = choice;
  scene.applyChoice(key, choice);
}

socket.on('state', (st) => {
  Object.entries(st.choices || {}).forEach(([key, choice]) => applySceneChoice(key, choice));
  scene.setStage(st.stageIndex, st.phase);
  render(st);
});

socket.on('scene:choice', ({ key, choice }) => applySceneChoice(key, choice));

socket.on('finale', ({ labels, choices }) => showFinale(labels, choices));

function showFinale(labels, choices) {
  finaleList.innerHTML = Object.entries(labels)
    .map(([key, name]) => `<li><b>${FINALE_TITLES[key] || key}</b><span>${escapeHtml(name)}</span></li>`)
    .join('');
  finaleOverlay.classList.remove('hidden');
  scene.startFinale(choices && choices.fireworks);
}

socket.on('charge:done', () => {
  const btn = document.querySelector('[data-action="finale"]');
  if (btn) btn.disabled = false;
});

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

function render(st) {
  panel.dataset.phase = st.phase;
  panel.classList.toggle('hidden', st.phase === 'finale');
  badge.textContent = st.stageIndex >= 0
    ? `ЭТАП ${String(st.stageIndex + 1).padStart(2, '0')} / ${String(st.total).padStart(2, '0')}`
    : 'ЛОББИ';
  playersChip.innerHTML = `<span class="live-dot"></span>В ЗАЛЕ · ${st.players}`;
  stageSteps.forEach((step, i) => {
    step.classList.toggle('done', st.stageIndex > i || st.phase === 'charge' || st.phase === 'finale');
    step.classList.toggle('active', st.stageIndex === i && st.phase !== 'finale');
  });

  switch (st.phase) {
    case 'lobby': renderLobby(); break;
    case 'intro': renderIntro(st); break;
    case 'minigame': renderMinigame(st); break;
    case 'voting': renderVoting(st); break;
    case 'reveal': renderReveal(st); break;
    case 'charge': renderCharge(st); break;
    case 'finale':
      if (finaleOverlay.classList.contains('hidden')) showFinale(st.finaleLabels || {}, st.choices);
      break;
  }
}

function renderLobby() {
  const url = `${location.origin}/`;
  panel.innerHTML = `
    <div class="lobby-grid">
      <div>
        <div class="qr-frame"><img src="/qr.png?url=${encodeURIComponent(url)}" alt="QR-код для подключения" /></div>
        <div class="qr-caption">СКАНИРУЙ И ИГРАЙ</div>
      </div>
      <div class="lobby-copy">
        <div class="panel-kicker">Цифровой архив праздника · подключение открыто</div>
        <h1>Соберём Новый год вместе</h1>
        <p>Пять коротких испытаний превратят пустую комнату в уникальную воксельную открытку.</p>
        <p class="hint">Подключитесь по QR-коду или откройте <span class="lobby-url">${escapeHtml(url)}</span> в браузере смартфона.</p>
        <div class="btn-row"><button class="btn" data-action="start">Начать восстановление</button></div>
      </div>
    </div>`;
}

function renderIntro(st) {
  const hasMinigame = st.stageIndex < 4;
  panel.innerHTML = `
    <div class="panel-kicker">Этап ${String(st.stageIndex + 1).padStart(2, '0')} · фрагмент архива</div>
    <h2>${escapeHtml(st.title.replace(/^Этап \d+\.\s*/, ''))}</h2>
    <p>${escapeHtml(st.intro)}</p>
    <div class="btn-row">
      ${hasMinigame ? '<button class="btn" data-action="minigame">Запустить мини-игру</button>' : ''}
      <button class="btn btn-ghost" data-action="voting">Перейти к голосованию</button>
    </div>`;
}

function renderMinigame(st) {
  const mg = st.minigame;
  if (!mg) { renderIntro(st); return; }
  const pct = Math.min(100, Math.round((mg.progress / mg.target) * 100));
  panel.innerHTML = `
    <div class="panel-kicker">Общий вклад зала · мини-игра</div>
    <h2>${escapeHtml(mg.title)}</h2>
    <p>${escapeHtml(mg.desc)}</p>
    <div class="progress"><div style="width:${pct}%"></div></div>
    <div class="progress-label"><span>${mg.progress} / ${mg.target}</span><span>ОСТАЛОСЬ ${mg.endsIn} С</span></div>
    <div class="btn-row"><button class="btn btn-ghost" data-action="voting">Завершить и голосовать</button></div>`;
}

function renderVoting(st) {
  const vote = st.vote;
  if (!vote) return;
  const total = Object.values(st.counts || {}).reduce((a, b) => a + b, 0);
  const box = document.getElementById('vote-list');
  const domKey = vote.options.map((o) => o.id).join(',');
  if (!box || voteDomKey !== domKey) {
    voteDomKey = domKey;
    const options = vote.options.map((o, i) => `
      <div class="vote-option" data-action="force" data-option="${o.id}" title="Ручной выбор ведущего">
        <div class="vote-index">ВАРИАНТ ${String(i + 1).padStart(2, '0')}</div>
        <div class="name">${escapeHtml(o.name)}</div>
        <div class="count" data-count="${o.id}">0 голосов · 0%</div>
        <div class="bar"><div data-bar="${o.id}" style="width:0%"></div></div>
      </div>`).join('');
    panel.innerHTML = `
      <div class="panel-kicker">Голосование открыто · решение принимает зал</div>
      <h2>${escapeHtml(vote.title)}</h2>
      <p class="hint">Голоса обновляются в реальном времени. Нажатие на вариант позволяет ведущему выбрать его вручную.</p>
      <div class="vote-list" id="vote-list">${options}</div>
      <div class="btn-row"><button class="btn" data-action="reveal">Восстановить выбранный фрагмент</button></div>`;
  }

  vote.options.forEach((o) => {
    const count = (st.counts && st.counts[o.id]) || 0;
    const pct = total ? Math.round((count / total) * 100) : 0;
    const countEl = panel.querySelector(`[data-count="${o.id}"]`);
    const barEl = panel.querySelector(`[data-bar="${o.id}"]`);
    if (countEl) countEl.textContent = `${count} голосов · ${pct}%`;
    if (barEl) barEl.style.width = pct + '%';
  });
}

function renderReveal(st) {
  const isLast = st.stageIndex === st.total - 1;
  panel.innerHTML = `
    <div class="panel-kicker">Фрагмент архива успешно восстановлен</div>
    <div class="winner-banner">Выбор зала: <b>${escapeHtml(st.winnerLabel || '')}</b></div>
    <div class="btn-row">
      <button class="btn" data-action="next">${isLast ? 'Зарядить финальный салют' : 'Следующий фрагмент'}</button>
    </div>`;
}

function renderCharge(st) {
  const r = st.readiness;
  const pct = r.target ? Math.min(100, Math.round((r.value / r.target) * 100)) : 0;
  panel.innerHTML = `
    <div class="panel-kicker">Финальный протокол · общая зарядка</div>
    <h2>Готовность праздника — ${pct}%</h2>
    <p>Тапайте на смартфонах всем залом, чтобы заполнить шкалу и зажечь небо.</p>
    <div class="progress gold"><div style="width:${pct}%"></div></div>
    <div class="progress-label"><span>${r.value} / ${r.target} ЗАРЯДОВ</span><span>${pct}%</span></div>
    <div class="btn-row"><button class="btn" data-action="finale" ${st.chargeDone ? '' : 'disabled'}>Запустить Новый год</button></div>`;
}
