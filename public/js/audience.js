const socket = io();

const $ = (id) => document.getElementById(id);

const screens = {
  join: $('screen-join'),
  wait: $('screen-wait'),
  intro: $('screen-intro'),
  minigame: $('screen-minigame'),
  voting: $('screen-voting'),
  reveal: $('screen-reveal'),
  charge: $('screen-charge'),
  finale: $('screen-finale'),
};

let joined = false;
let joinedName = '';
let lastState = null;
let currentItem = null;
let selectedVote = null;

// ------------------------------------------------------------- подключение
$('join-btn').addEventListener('click', () => {
  joinedName = $('name-input').value.trim() || 'Гость';
  socket.emit('join', { name: joinedName });
  joined = true;
});

$('name-input').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') $('join-btn').click();
});

// ---------------------------------------------------------------- мини-игра
$('tap-btn').addEventListener('click', () => socket.emit('tap', {}));
$('rhythm-btn').addEventListener('click', () => socket.emit('tap', {}));
$('choice-yes').addEventListener('click', () => {
  if (!currentItem) return;
  if (currentItem.festive !== undefined) socket.emit('tap', { answer: true });
  else socket.emit('tap', { pass: true });
});
$('choice-no').addEventListener('click', () => {
  if (!currentItem) return;
  if (currentItem.festive !== undefined) socket.emit('tap', { answer: false });
  else socket.emit('tap', { pass: false });
});

$('charge-btn').addEventListener('click', () => socket.emit('tap', {}));

// ----------------------------------------------------------------- события
socket.on('mg:item', (item) => {
  currentItem = item;
  $('mg-item').textContent = item.text;
});

socket.on('vote:accepted', ({ optionId }) => {
  selectedVote = optionId;
  if (lastState && lastState.phase === 'voting') {
    lastState.myVote = optionId;
    renderVoting(lastState);
  }
});

socket.on('state', (st) => {
  if (st.phase === 'voting') {
    selectedVote = st.myVote || selectedVote;
    st.myVote = selectedVote;
  } else {
    selectedVote = null;
  }
  lastState = st;
  render(st);
});

// ------------------------------------------------------------------ рендер
function show(name) {
  Object.entries(screens).forEach(([key, el]) => {
    el.classList.toggle('hidden', key !== name);
  });
}

function render(st) {
  if (!joined) {
    show('join');
    return;
  }

  switch (st.phase) {
    case 'lobby':
      $('wait-title').textContent = 'Светло! Ждём ведущего…';
      $('wait-players').textContent = `В игре: ${st.players} чел.`;
      show('wait');
      break;

    case 'intro':
      $('intro-chip').textContent = `Этап ${st.stageIndex + 1} из ${st.total}`;
      $('intro-title').textContent = st.title;
      $('intro-text').textContent = st.intro;
      show('intro');
      break;

    case 'minigame':
      renderMinigame(st);
      break;

    case 'voting':
      renderVoting(st);
      break;

    case 'reveal':
      $('reveal-winner').textContent = st.winnerLabel || '';
      show('reveal');
      break;

    case 'charge':
      renderCharge(st);
      break;

    case 'finale':
      show('finale');
      break;
  }
}

function renderMinigame(st) {
  const mg = st.minigame;
  if (!mg) { render(st); return; }
  show('minigame');
  $('mg-title').textContent = mg.title;
  $('mg-desc').textContent = mg.desc;

  $('mg-tap').classList.toggle('hidden', mg.type !== 'tap');
  $('mg-choice').classList.toggle('hidden', !(mg.type === 'quiz' || mg.type === 'gate'));
  $('mg-rhythm').classList.toggle('hidden', mg.type !== 'rhythm');

  if (mg.type === 'quiz') {
    $('choice-yes').textContent = 'Берём! 🛒';
    $('choice-no').textContent = 'Не надо 🙅';
  } else if (mg.type === 'gate') {
    $('choice-yes').textContent = 'Пропустить ✅';
    $('choice-no').textContent = 'Отказ ⛔';
  }

  const pct = Math.min(100, Math.round((mg.progress / mg.target) * 100));
  $('mg-bar').style.width = pct + '%';
  $('mg-progress').textContent = `${mg.progress} / ${mg.target}`;
  $('mg-timer').textContent = `⏱ ${mg.endsIn} с`;
}

let voteDomKey = null;

function renderVoting(st) {
  const vote = st.vote;
  if (!vote) return;
  show('voting');
  $('vote-title').textContent = vote.title;

  const domKey = vote.options.map((o) => o.id).join(',') + '|' + (st.myVote || '');
  const box = $('vote-options');

  if (domKey !== voteDomKey) {
    voteDomKey = domKey;
    box.innerHTML = '';
    vote.options.forEach((o) => {
      const card = document.createElement('button');
      card.className = 'vote-card' + (st.myVote === o.id ? ' voted' : '');
      card.dataset.option = o.id;
      card.innerHTML = `
        <div class="name">${escapeHtml(o.name)} ${st.myVote === o.id ? '✓' : ''}</div>
        <div class="desc">${escapeHtml(o.desc)}</div>
        <div class="live"></div>`;
      card.addEventListener('click', () => socket.emit('vote', { optionId: o.id }));
      box.appendChild(card);
    });
  }

  const total = Object.values(st.counts || {}).reduce((a, b) => a + b, 0);
  box.querySelectorAll('.vote-card').forEach((card) => {
    const count = (st.counts && st.counts[card.dataset.option]) || 0;
    const pct = total ? Math.round((count / total) * 100) : 0;
    card.querySelector('.live').textContent = `уже выбрали: ${count} (${pct}%)`;
  });

  $('vote-status').textContent = st.myVote
    ? 'Голос учтён! Можно передумать и выбрать другое.'
    : 'Нажми на вариант — голос учтётся сразу.';
}

function renderCharge(st) {
  show('charge');
  const r = st.readiness;
  const pct = r.target ? Math.min(100, Math.round((r.value / r.target) * 100)) : 0;
  $('charge-bar').style.width = pct + '%';
  $('charge-value').textContent = pct + '%';
  $('charge-count').textContent = `${r.value} / ${r.target}`;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}