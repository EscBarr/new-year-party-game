const express = require('express');
const http = require('http');
const path = require('path');
const os = require('os');
const { Server } = require('socket.io');
const QRCode = require('qrcode');

const PORT = process.env.PORT || 3000;

const app = express();
const srv = http.createServer(app);
const io = new Server(srv);

app.use(express.static(path.join(__dirname, 'public')));
app.use('/vendor', express.static(path.join(__dirname, 'node_modules')));
app.get('/host', (req, res) => res.sendFile(path.join(__dirname, 'public', 'host.html')));

// ---------------------------------------------------------------------------
// Конфигурация этапов
// ---------------------------------------------------------------------------

const STAGES = [
  {
    key: 'tree',
    title: 'Этап 1. Нарядить ёлку',
    intro:
      'До Нового года — считанные минуты, но цифровой архив дал сбой: праздник исчез. ' +
      'Ёлка рассыпалась на правки и согласования. Разгребаем завал — и выбираем, какой она будет!',
    minigame: {
      type: 'tap',
      title: 'Разгреби согласования',
      desc:
        'По архиву разлетелись правки, согласования и комментарии «давайте вернём как было». ' +
        'Тапайте по экрану как можно быстрее — вместе разгребём весь завал!',
      target: 120,
      duration: 75,
    },
    vote: {
      title: 'Выберите стиль ёлки',
      options: [
        { id: 'cyberpunk', name: 'Киберпанк', desc: 'Неон, голограммы и гирлянды из дата-кабелей' },
        { id: 'office', name: 'Офисный дресс-код', desc: 'Ёлка в корпоративных цветах, игрушки-стикеры и ксерокс' },
        { id: 'grandma', name: 'Бабушкин сервант', desc: 'Стеклянные шары, мишура и запах мандаринов' },
        { id: 'food', name: 'Гастрономический беспредел', desc: 'Ёлка, украшенная оливье, конфетами и колбасой' },
        { id: 'patriots', name: 'Патриоты', desc: 'Фирменные цвета РШТ, роботы, шестерёнки и символы школьного технопарка' },
      ],
    },
  },
  {
    key: 'table',
    title: 'Этап 2. Собрать праздничный стол',
    intro:
      'Ёлка сияет, но стол всё ещё пуст: архив потерял все закупки. ' +
      'Объявляется закупка строго по ТЗ — без лишних офисных мелочей!',
    minigame: {
      type: 'quiz',
      title: 'Закупка по ТЗ',
      desc:
        'Сейчас будут появляться товары. Решайте: берём на праздник или это офисная рутина, ' +
        'которую не несём на Новый год?',
      target: 40,
      duration: 75,
    },
    vote: {
      title: 'Выберите набор блюд',
      options: [
        { id: 'newyear', name: '«Не трогай, это на Новый год»', desc: 'Оливье в тазике, мандарины и то самое игристое' },
        { id: 'deadline', name: '«Дедлайн горел, а мы ели»', desc: 'Лапша быстрого приготовления, пицца и энергетики' },
        { id: 'monday', name: '«С понедельника точно начнём»', desc: 'Грустная диета, кофе и сухие бутерброды «на бегу»' },
        { id: 'catering', name: 'Кейтеринг «Всё включено»', desc: 'Многоэтажный торт, канапе и фуршет на сто человек' },
      ],
    },
  },
  {
    key: 'guests',
    title: 'Этап 3. Пригласить гостей',
    intro:
      'Стол накрыт, но гостей нет: на входе — пропускной режим, и им управляет сам архив. ' +
      'Отсеиваем рабочие проблемы и пропускаем к празднику тех, кто нужен!',
    minigame: {
      type: 'gate',
      title: 'Пропускной режим',
      desc:
        'К пропускной системе будут подходить разные посетители. Пропускайте гостей — ' +
        'и не открывайте дверь рабочим проблемам!',
      target: 40,
      duration: 75,
    },
    vote: {
      title: 'Выберите состав компании',
      options: [
        { id: 'family', name: 'Семейный портал', desc: 'Тёплая компания: домашний уют и разговоры на диване' },
        { id: 'friends', name: 'Друзья без повестки', desc: 'Шумная дружная команда, с которой всегда весело' },
        { id: 'fairy', name: 'Сказочная делегация', desc: 'Снеговик, эльф и прочие новогодние единороги' },
        { id: 'future', name: 'Гости из будущего', desc: 'Кибер-гости с голограммами и роботизированным тостом' },
      ],
    },
  },
  {
    key: 'fun',
    title: 'Этап 4. Выбрать развлечения',
    intro:
      'Комната почти восстановлена, но уровень веселья на нуле: уведомления звучат вместо музыки. ' +
      'Заряжаем вечеринку и выбираем, чем она займётся!',
    minigame: {
      type: 'rhythm',
      title: 'Уровень веселья',
      desc:
        'Круг пульсирует в такт. Тапайте точно в бит: попадание даёт двойной заряд веселья. ' +
        'Зарядите шкалу вместе!',
      target: 100,
      duration: 75,
    },
    vote: {
      title: 'Выберите формат вечера',
      options: [
        { id: 'karaoke', name: 'Караоке', desc: '«В лесу родилась ёлочка» в версии сурового айтишника' },
        { id: 'dancefloor', name: 'Танцпол в опенспейсе', desc: 'Шар для дискотеки, неоновый свет и танцы на клавиатурах' },
        { id: 'boardgames', name: 'Настолки', desc: 'Уютный стол, кубики и партия в «Уно» до полуночи' },
        { id: 'quiet', name: 'Тихий вечер без уведомлений', desc: 'Плед, книга и режим «Не беспокоить» до самого боя курантов' },
      ],
    },
  },
  {
    key: 'fireworks',
    title: 'Этап 5. Запустить салют',
    intro:
      'Комната готова, осталось только зажечь небо! Выберите стиль финального салюта, ' +
      'а затем все вместе доведите шкалу готовности до 100 %.',
    minigame: null,
    vote: {
      title: 'Выберите стиль салюта',
      options: [
        { id: 'gold', name: 'Золотая классика', desc: 'Тёплые золотые залпы — как в детстве у ёлки' },
        { id: 'neon', name: 'Неоновый шторм', desc: 'Кислотные цвета и электронные разряды над крышами' },
        { id: 'aurora', name: 'Северное сияние', desc: 'Зелёно-фиолетовые волны, замирающие в небе' },
        { id: 'hearts', name: 'Сердечки и конфетти', desc: 'Романтичный финал для всех, кто любит свою работу' },
      ],
    },
  },
];

const SHOP_ITEMS = [
  { text: 'Мандарины', festive: true },
  { text: 'Принтер, который снова жужжит', festive: false },
  { text: 'Оливье в тазике', festive: true },
  { text: 'Отчёт о проделанной работе', festive: false },
  { text: 'Гирлянда', festive: true },
  { text: 'Правка №47', festive: false },
  { text: 'Игристое', festive: true },
  { text: 'Пятничный деплой', festive: false },
  { text: 'Имбирные пряники', festive: true },
  { text: 'Созвон, который мог быть письмом', festive: false },
  { text: 'Селёдка под шубой', festive: true },
  { text: 'KPI на следующий год', festive: false },
];

const GATE_ITEMS = [
  { text: 'Соседка с пирогом', isGuest: true },
  { text: 'Созвон в 15:00', isGuest: false },
  { text: 'Дед Санта', isGuest: true },
  { text: 'Задача «буквально на 5 минут»', isGuest: false },
  { text: 'Коллега из соседнего отдела', isGuest: true },
  { text: 'Правка №48', isGuest: false },
  { text: 'Лучший дизайнер компании', isGuest: true },
  { text: 'Чат «Горящее» в 23:40', isGuest: false },
  { text: 'Снегурочка', isGuest: true },
  { text: 'Ежедневный статус-отчёт', isGuest: false },
];

// ---------------------------------------------------------------------------
// Состояние игры
// ---------------------------------------------------------------------------

const state = {
  stageIndex: -1, // -1 = лобби
  phase: 'lobby', // lobby | intro | minigame | voting | reveal | charge | finale
  choices: {}, // key -> id выбранного варианта
  votes: {}, // optionId -> количество голосов
  votedPlayers: {}, // socketId -> optionId
  winner: null,
  minigame: null, // {progress, target, endsAt, origin}
  currentItem: null,
  itemIndex: 0,
  readiness: 0,
  readinessTarget: 0,
  chargeDone: false,
};

const players = new Map(); // socketId -> имя
let mgTimer = null;
let itemTimer = null;
let lastSync = 0;

function clearTimers() {
  if (mgTimer) { clearInterval(mgTimer); mgTimer = null; }
  if (itemTimer) { clearInterval(itemTimer); itemTimer = null; }
}

function stage() {
  return state.stageIndex >= 0 && state.stageIndex < STAGES.length ? STAGES[state.stageIndex] : null;
}

function lanIp() {
  const ifs = os.networkInterfaces();
  for (const name of Object.keys(ifs)) {
    for (const i of ifs[name] || []) {
      if (i.family === 'IPv4' && !i.internal) return i.address;
    }
  }
  return 'localhost';
}

function optionLabel(key, id) {
  const s = STAGES.find((st) => st.key === key);
  if (!s) return id;
  const o = s.vote.options.find((o) => o.id === id);
  return o ? o.name : id;
}

function publicState() {
  const s = stage();
  const inVoting = s && state.phase === 'voting';
  const inMinigame = s && state.phase === 'minigame' && state.minigame;
  const finaleLabels = {};
  STAGES.forEach((item) => {
    const choice = state.choices[item.key];
    if (choice) finaleLabels[item.key] = optionLabel(item.key, choice);
  });
  return {
    phase: state.phase,
    stageIndex: state.stageIndex,
    total: STAGES.length,
    title: s ? s.title : '',
    intro: s ? s.intro : '',
    minigame: inMinigame
      ? {
          type: s.minigame.type,
          title: s.minigame.title,
          desc: s.minigame.desc,
          progress: state.minigame.progress,
          target: state.minigame.target,
          endsIn: Math.max(0, Math.ceil((state.minigame.endsAt - Date.now()) / 1000)),
        }
      : null,
    vote: inVoting ? { title: s.vote.title, options: s.vote.options } : null,
    counts: state.votes,
    winner: state.winner,
    winnerLabel: state.winner ? optionLabel(s.key, state.winner) : null,
    choices: state.choices,
    finaleLabels,
    readiness: { value: state.readiness, target: state.readinessTarget },
    chargeDone: state.chargeDone,
    players: players.size,
  };
}

function sync() {
  lastSync = Date.now();
  io.emit('state', publicState());
}

function syncThrottled() {
  if (Date.now() - lastSync > 200) sync();
}

function personalState(socket) {
  const st = publicState();
  st.myVote = state.votedPlayers[socket.id] || null;
  socket.emit('state', st);
}

// ---------------------------------------------------------------------------
// Ход игры
// ---------------------------------------------------------------------------

function sendItem() {
  const s = stage();
  if (!s || !s.minigame) return;
  const list = s.minigame.type === 'quiz' ? SHOP_ITEMS : GATE_ITEMS;
  const item = list[state.itemIndex % list.length];
  state.itemIndex++;
  state.currentItem = item;
  io.emit('mg:item', item);
}

function startMinigame() {
  const s = stage();
  if (!s || !s.minigame || state.phase === 'minigame') return;
  clearTimers();
  state.phase = 'minigame';
  state.minigame = {
    progress: 0,
    target: s.minigame.target,
    endsAt: Date.now() + s.minigame.duration * 1000,
    origin: Date.now(),
  };
  state.currentItem = null;
  state.itemIndex = 0;
  if (s.minigame.type === 'quiz' || s.minigame.type === 'gate') {
    sendItem();
    itemTimer = setInterval(sendItem, 4000);
  }
  mgTimer = setInterval(() => {
    if (state.minigame && Date.now() > state.minigame.endsAt) startVoting();
  }, 400);
  sync();
}

function startVoting() {
  const s = stage();
  if (!s || state.phase === 'voting') return;
  clearTimers();
  state.phase = 'voting';
  state.votes = {};
  state.votedPlayers = {};
  state.winner = null;
  s.vote.options.forEach((o) => (state.votes[o.id] = 0));
  io.emit('vote:open', { title: s.vote.title, options: s.vote.options });
  sync();
}

function recount() {
  const counts = {};
  const s = stage();
  if (s) s.vote.options.forEach((o) => (counts[o.id] = 0));
  Object.values(state.votedPlayers).forEach((id) => {
    if (counts[id] !== undefined) counts[id]++;
  });
  state.votes = counts;
  const total = Object.values(state.votedPlayers).length;
  io.emit('vote:update', { counts, total });
}

function reveal(forcedId) {
  const s = stage();
  if (!s) return;
  clearTimers();
  let winner = forcedId;
  if (!winner) {
    const opts = s.vote.options;
    const max = Math.max(0, ...opts.map((o) => state.votes[o.id] || 0));
    const top = opts.filter((o) => (state.votes[o.id] || 0) === max);
    winner = top[Math.floor(Math.random() * top.length)].id;
  }
  state.winner = winner;
  state.choices[s.key] = winner;
  state.phase = 'reveal';
  io.emit('scene:choice', { key: s.key, choice: winner });
  sync();
}

function next() {
  clearTimers();
  if (state.stageIndex >= STAGES.length - 1) {
    // После финального голосования — общая зарядка готовности
    state.phase = 'charge';
    state.readiness = 0;
    state.readinessTarget = Math.max(80, players.size * 8);
    state.chargeDone = false;
    sync();
    return;
  }
  state.stageIndex++;
  state.phase = 'intro';
  state.votes = {};
  state.votedPlayers = {};
  state.winner = null;
  state.minigame = null;
  state.currentItem = null;
  sync();
}

function startFinale() {
  clearTimers();
  state.phase = 'finale';
  const labels = {};
  STAGES.forEach((s) => {
    const c = state.choices[s.key];
    if (c) labels[s.key] = optionLabel(s.key, c);
  });
  io.emit('finale', { choices: state.choices, labels });
  sync();
}

function restart() {
  clearTimers();
  state.stageIndex = -1;
  state.phase = 'lobby';
  state.choices = {};
  state.votes = {};
  state.votedPlayers = {};
  state.winner = null;
  state.minigame = null;
  state.currentItem = null;
  state.readiness = 0;
  state.readinessTarget = 0;
  state.chargeDone = false;
  sync();
}

function handleTap(socket, data) {
  data = data || {};
  if (state.phase === 'minigame' && state.minigame) {
    const s = stage();
    const t = s.minigame.type;
    if (t === 'tap') {
      state.minigame.progress++;
    } else if (t === 'quiz') {
      if (state.currentItem && data.answer === state.currentItem.festive) state.minigame.progress++;
    } else if (t === 'gate') {
      if (state.currentItem && data.pass === state.currentItem.isGuest) state.minigame.progress++;
    } else if (t === 'rhythm') {
      const beat = 900;
      const ph = (Date.now() - state.minigame.origin) % beat;
      const d = Math.min(ph, beat - ph);
      state.minigame.progress += d < 260 ? 2 : 1;
    }
    if (state.minigame.progress >= state.minigame.target) {
      startVoting();
      return;
    }
    syncThrottled();
  } else if (state.phase === 'charge') {
    state.readiness++;
    if (state.readiness >= state.readinessTarget && !state.chargeDone) {
      state.chargeDone = true;
      io.emit('charge:done', {});
    }
    syncThrottled();
  }
}

function handleHostAction(action) {
  switch (action.action) {
    case 'start':
      state.stageIndex = 0;
      state.phase = 'intro';
      state.votes = {};
      state.votedPlayers = {};
      state.winner = null;
      state.minigame = null;
      sync();
      break;
    case 'minigame':
      startMinigame();
      break;
    case 'voting':
      startVoting();
      break;
    case 'reveal':
      reveal(null);
      break;
    case 'force':
      reveal(action.optionId);
      break;
    case 'next':
      next();
      break;
    case 'finale':
      startFinale();
      break;
    case 'restart':
      restart();
      break;
  }
}

// ---------------------------------------------------------------------------
// Сокеты
// ---------------------------------------------------------------------------

io.on('connection', (socket) => {
  socket.emit('state', publicState());

  socket.on('join', (data) => {
    const name = (data && String(data.name || '').trim().slice(0, 24)) || 'Гость';
    players.set(socket.id, name);
    personalState(socket);
    sync();
  });

  socket.on('vote', (data) => {
    if (state.phase !== 'voting' || !data || !data.optionId) return;
    const s = stage();
    if (!s || !s.vote.options.some((o) => o.id === data.optionId)) return;
    const prev = state.votedPlayers[socket.id];
    state.votedPlayers[socket.id] = data.optionId;
    recount();
    socket.emit('vote:accepted', { optionId: data.optionId });
    sync();
  });

  socket.on('tap', (data) => handleTap(socket, data));

  socket.on('host:action', (action) => {
    if (action && typeof action === 'object') handleHostAction(action);
  });

  socket.on('disconnect', () => {
    players.delete(socket.id);
    delete state.votedPlayers[socket.id];
    if (state.phase === 'voting') recount();
    sync();
  });
});

// ---------------------------------------------------------------------------
// HTTP
// ---------------------------------------------------------------------------

app.get('/qr.png', async (req, res) => {
  try {
    const url = req.query.url || `http://${lanIp()}:${PORT}/`;
    const buf = await QRCode.toBuffer(url, { width: 600, margin: 2 });
    res.type('png').send(buf);
  } catch (e) {
    res.status(500).end();
  }
});

srv.listen(PORT, () => {
  console.log('======================================================');
  console.log('  «Новый год: восстановление праздника»');
  console.log(`  Большой экран ведущего:  http://localhost:${PORT}/host`);
  console.log(`  Зрители (QR):            http://${lanIp()}:${PORT}/`);
  console.log('======================================================');
});