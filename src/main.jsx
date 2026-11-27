import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  Alert, Button, Checkbox, Chip, Dialog, DialogActions, DialogContent,
  DialogTitle, FormControl, IconButton, InputLabel, LinearProgress, MenuItem,
  Select, TextField, ThemeProvider, Tooltip, createTheme,
} from '@mui/material';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded';
import BackpackRoundedIcon from '@mui/icons-material/BackpackRounded';
import CalendarTodayRoundedIcon from '@mui/icons-material/CalendarTodayRounded';
import CheckRoundedIcon from '@mui/icons-material/CheckRounded';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import HikingRoundedIcon from '@mui/icons-material/HikingRounded';
import Inventory2OutlinedIcon from '@mui/icons-material/Inventory2Outlined';
import LoginRoundedIcon from '@mui/icons-material/LoginRounded';
import LocalFloristRoundedIcon from '@mui/icons-material/LocalFloristRounded';
import LogoutRoundedIcon from '@mui/icons-material/LogoutRounded';
import NightsStayRoundedIcon from '@mui/icons-material/NightsStayRounded';
import RestartAltRoundedIcon from '@mui/icons-material/RestartAltRounded';
import ShieldOutlinedIcon from '@mui/icons-material/ShieldOutlined';
import WaterDropOutlinedIcon from '@mui/icons-material/WaterDropOutlined';
import './styles.css';

const LEGACY_TRIPS_KEY = 'tropa-trips-v1';
const LEGACY_ACTIVE_KEY = 'tropa-active-trip-v1';
const LEGACY_OWNER_KEY = 'tropa-legacy-owner-v1';
const SESSION_KEY = 'tropa-session-v1';
const tripsKey = (userId) => `tropa-trips-v2:${encodeURIComponent(userId)}`;
const activeKey = (userId) => `tropa-active-trip-v2:${encodeURIComponent(userId)}`;
const normalizeUserId = (name) => name.trim().toLocaleLowerCase('ru-RU');

const categories = [
  { name: 'Одежда', icon: <HikingRoundedIcon fontSize="small" /> },
  { name: 'Снаряжение', icon: <BackpackRoundedIcon fontSize="small" /> },
  { name: 'Еда и вода', icon: <WaterDropOutlinedIcon fontSize="small" /> },
  { name: 'Безопасность', icon: <ShieldOutlinedIcon fontSize="small" /> },
  { name: 'Свои вещи', icon: <AddRoundedIcon fontSize="small" /> },
];

const dayTemplate = [
  ['Удобная обувь', 'Одежда'], ['Дождевик', 'Одежда'], ['Тёплый слой', 'Одежда'],
  ['Рюкзак', 'Снаряжение'], ['Телефон и зарядка', 'Снаряжение'], ['Фонарик', 'Снаряжение'],
  ['Вода', 'Еда и вода'], ['Перекус', 'Еда и вода'],
  ['Аптечка', 'Безопасность'], ['Навигация / карта', 'Безопасность'],
];
function dayWord(days) {
  if (days % 100 >= 11 && days % 100 <= 14) return 'дней';
  if (days % 10 === 1) return 'день';
  return days % 10 >= 2 && days % 10 <= 4 ? 'дня' : 'дней';
}

function multiDayExtras(days) {
  return [
    ['Сменные носки', 'Одежда'], ['Палатка', 'Снаряжение'], ['Спальник', 'Снаряжение'],
    ['Коврик', 'Снаряжение'], [`Еда на ${days} ${dayWord(days)}`, 'Еда и вода'],
    ['Горелка и топливо', 'Еда и вода'],
  ];
}

const theme = createTheme({
  palette: {
    primary: { main: '#173B32' },
    secondary: { main: '#ED7A4B', contrastText: '#fff' },
    background: { default: '#F5F3EC' },
    text: { primary: '#20362F', secondary: '#6E7972' },
  },
  shape: { borderRadius: 14 },
  typography: { fontFamily: 'Inter, Arial, sans-serif', button: { textTransform: 'none', fontWeight: 700 } },
  components: {
    MuiButton: { styleOverrides: { root: { borderRadius: 12, padding: '10px 18px', boxShadow: 'none' } } },
    MuiTextField: { defaultProps: { size: 'small' } },
    MuiSelect: { defaultProps: { size: 'small' } },
    MuiCheckbox: { styleOverrides: { root: { color: '#A7B5AA', padding: 7 } } },
  },
});

function readTrips(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(value) ? value.filter((trip) => trip && Array.isArray(trip.items)).map((trip) => {
      // Походы старой версии «С ночёвкой» становятся двухдневными без потери отметок.
      const kind = trip.kind === 'overnight' ? 'multi' : trip.kind;
      const days = kind === 'multi' ? Math.max(2, Math.min(30, Math.floor(Number(trip.days) || 2))) : 1;
      return { ...trip, kind, days };
    }) : [];
  } catch {
    return [];
  }
}

function readSession() {
  try {
    const session = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
    return session && typeof session.id === 'string' && typeof session.name === 'string' && session.id === normalizeUserId(session.name) ? session : null;
  } catch {
    return null;
  }
}

function readUserTrips(userId) {
  const key = tripsKey(userId);
  // Старые походы передаются первому вошедшему пользователю один раз.
  if (!localStorage.getItem(LEGACY_OWNER_KEY) && localStorage.getItem(LEGACY_TRIPS_KEY) !== null) {
    localStorage.setItem(LEGACY_OWNER_KEY, userId);
    if (localStorage.getItem(key) === null) {
      const legacyTrips = readTrips(LEGACY_TRIPS_KEY);
      localStorage.setItem(key, JSON.stringify(legacyTrips));
      const legacyActive = localStorage.getItem(LEGACY_ACTIVE_KEY);
      if (legacyActive) localStorage.setItem(activeKey(userId), legacyActive);
      return legacyTrips;
    }
  }
  return readTrips(key);
}

function formatDate(value) {
  if (!value) return 'Дата не указана';
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.getTime()) ? 'Дата не указана' : new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long' }).format(date);
}

function formatDuration(trip) {
  return trip.kind === 'multi' ? `На ${trip.days} ${dayWord(trip.days)}` : 'На один день';
}

function App() {
  const [user, setUser] = useState(readSession);
  const [trips, setTrips] = useState(() => {
    const session = readSession();
    return session ? readUserTrips(session.id) : [];
  });
  const [activeId, setActiveId] = useState(() => {
    const session = readSession();
    return session ? localStorage.getItem(activeKey(session.id)) : null;
  });
  const [authOpen, setAuthOpen] = useState(false);
  const [authDraft, setAuthDraft] = useState({ name: '', password: '' });
  const [pendingCreate, setPendingCreate] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [draft, setDraft] = useState({ name: '', date: '', kind: 'day', days: 2 });
  const [customItem, setCustomItem] = useState('');

  useEffect(() => {
    if (user) localStorage.setItem(tripsKey(user.id), JSON.stringify(trips));
  }, [trips, user]);
  useEffect(() => {
    if (!user) return;
    if (activeId) localStorage.setItem(activeKey(user.id), activeId);
    else localStorage.removeItem(activeKey(user.id));
  }, [activeId, user]);

  function startCreate() {
    if (user) setDialogOpen(true);
    else {
      setPendingCreate(true);
      setAuthOpen(true);
    }
  }

  function closeAuth() {
    setAuthOpen(false);
    setPendingCreate(false);
    setAuthDraft({ name: '', password: '' });
  }

  function signIn(event) {
    event.preventDefault();
    const name = authDraft.name.trim();
    if (!name || !authDraft.password) return;
    const session = { id: normalizeUserId(name), name };
    const nextTrips = readUserTrips(session.id);
    setTrips(nextTrips);
    setActiveId(localStorage.getItem(activeKey(session.id)));
    setUser(session);
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    setAuthDraft({ name: '', password: '' });
    setAuthOpen(false);
    if (pendingCreate) setDialogOpen(true);
    setPendingCreate(false);
  }

  function signOut() {
    localStorage.removeItem(SESSION_KEY);
    setUser(null);
    setTrips([]);
    setActiveId(null);
    setDialogOpen(false);
    setCustomItem('');
  }

  function importLegacyTrips() {
    if (!user || trips.length) return;
    const legacyTrips = readTrips(LEGACY_TRIPS_KEY);
    if (!legacyTrips.length) return;
    setTrips(legacyTrips);
    setActiveId(localStorage.getItem(LEGACY_ACTIVE_KEY) || legacyTrips[0].id);
  }

  const activeTrip = user ? trips.find((trip) => trip.id === activeId) || trips[0] || null : null;
  const canImportLegacy = !!user && trips.length === 0 && readTrips(LEGACY_TRIPS_KEY).length > 0;
  const packed = activeTrip?.items.filter((item) => item.packed).length || 0;
  const total = activeTrip?.items.length || 0;
  const remaining = total - packed;
  const progress = total ? Math.round((packed / total) * 100) : 0;
  const validDays = draft.kind !== 'multi' || (Number.isInteger(Number(draft.days)) && Number(draft.days) >= 2 && Number(draft.days) <= 30);

  const grouped = useMemo(() => categories.map((category) => ({
    ...category, items: activeTrip?.items.filter((item) => item.category === category.name) || [],
  })).filter((group) => group.items.length > 0), [activeTrip]);

  function updateTrip(id, fn) {
    setTrips((current) => current.map((trip) => trip.id === id ? fn(trip) : trip));
  }

  function createTrip(event) {
    event.preventDefault();
    const name = draft.name.trim();
    if (!name || !validDays) return;
    const days = draft.kind === 'multi' ? Number(draft.days) : 1;
    const base = draft.kind === 'multi' ? [...dayTemplate, ...multiDayExtras(days)] : dayTemplate;
    const trip = {
      id: crypto.randomUUID(), name, date: draft.date, kind: draft.kind, days,
      items: base.map(([label, category]) => ({ id: crypto.randomUUID(), label, category, packed: false, custom: false })),
    };
    setTrips((current) => [trip, ...current]);
    setActiveId(trip.id);
    setDraft({ name: '', date: '', kind: 'day', days: 2 });
    setDialogOpen(false);
    window.setTimeout(() => document.getElementById('workspace')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  }

  function toggleItem(itemId) {
    updateTrip(activeTrip.id, (trip) => ({ ...trip, items: trip.items.map((item) => item.id === itemId ? { ...item, packed: !item.packed } : item) }));
  }

  function addItem(event) {
    event.preventDefault();
    const label = customItem.trim();
    if (!label || !activeTrip) return;
    updateTrip(activeTrip.id, (trip) => ({ ...trip, items: [...trip.items, { id: crypto.randomUUID(), label, category: 'Свои вещи', packed: false, custom: true }] }));
    setCustomItem('');
  }

  function setAll(packedValue) {
    updateTrip(activeTrip.id, (trip) => ({ ...trip, items: trip.items.map((item) => ({ ...item, packed: packedValue })) }));
  }

  return <ThemeProvider theme={theme}>
    <div className="app-shell">
      <header className="site-header">
        <div className="container nav-inner">
          <a className="brand" href="#top" aria-label="Тропа — на главную"><span className="brand-mark"><LocalFloristRoundedIcon /></span><span>ТРОПА<span className="brand-dot">.</span></span></a>
          <nav className="top-nav" aria-label="Основная навигация"><a href="#workspace">Мои походы</a><a href="#how-it-works">Как это работает</a></nav>
          <div className="nav-account">
            {user ? <><span className="account-name" title={user.name}>{user.name}</span><Tooltip title="Выйти"><IconButton className="logout-button" aria-label="Выйти" onClick={signOut}><LogoutRoundedIcon /></IconButton></Tooltip></> : <Button variant="outlined" className="nav-create" startIcon={<LoginRoundedIcon />} onClick={() => setAuthOpen(true)}>Войти</Button>}
          </div>
        </div>
      </header>

      <main id="top">
        <section className="hero">
          <div className="hero-contours" aria-hidden="true" />
          <div className="container hero-inner">
            <div className="hero-copy">
              <div className="eyebrow"><span className="eyebrow-line" /> ПОХОД НАЧИНАЕТСЯ ЗДЕСЬ</div>
              <h1>В поход —<br /><em>без забытых вещей.</em></h1>
              <p>Соберите рюкзак по простому чеклисту и оставьте переживания дома. Всё важное — перед глазами.</p>
              <Button className="hero-button" variant="contained" color="secondary" endIcon={<ArrowForwardRoundedIcon />} onClick={startCreate}>{trips.length ? 'Создать ещё поход' : 'Собрать первый поход'}</Button>
              <div className="hero-note"><CheckRoundedIcon fontSize="small" /> Демо-вход без сервера</div>
            </div>
            <div className="hero-preview" aria-hidden="true">
              <div className="preview-top"><span className="preview-emoji">🥾</span><span className="preview-title">Всё под контролем</span><span className="preview-sparkle">✦</span></div>
              <div className="preview-heading">Готовность к маршруту</div>
              <div className="preview-meter"><span /></div>
              <div className="preview-stat"><strong>7 из 10</strong><span>вещей уже в рюкзаке</span></div>
              <div className="preview-divider" />
              <div className="preview-list"><span className="preview-check">✓</span><span>Удобная обувь</span></div>
              <div className="preview-list"><span className="preview-check">✓</span><span>Вода и перекус</span></div>
              <div className="preview-list faded"><span className="preview-check empty" /><span>Аптечка</span></div>
              <div className="preview-card-foot">Шаг за шагом — и можно идти!</div>
            </div>
          </div>
        </section>

        <section id="workspace" className="workspace container">
          <div className="section-heading"><div><div className="section-kicker">ВАШ ПЛАН</div><h2>Мои походы</h2><p>Одна вещь за другой — и вы готовы к приключению.</p></div>{user && <Button variant="contained" color="primary" startIcon={<AddRoundedIcon />} onClick={startCreate}>Новый поход</Button>}</div>

          {!activeTrip ? <div className="empty-card">
            <div className="empty-icon">{user ? <BackpackRoundedIcon /> : <LoginRoundedIcon />}</div>
            <h3>{user ? 'Первый маршрут начинается с рюкзака' : 'Войдите, чтобы собрать рюкзак'}</h3>
            <p>{user ? 'Создайте поход — мы предложим базовый список вещей. Вы сможете дополнить его и отметить уже собранное.' : 'Демонстрационный вход сохранит ваши походы в этом браузере под выбранным именем.'}</p>
            <Button variant="contained" color="secondary" endIcon={<ArrowForwardRoundedIcon />} onClick={user ? startCreate : () => setAuthOpen(true)}>{user ? 'Создать поход' : 'Войти'}</Button>
            {canImportLegacy && <div className="legacy-import"><Button onClick={importLegacyTrips}>Импортировать прежние походы</Button></div>}
          </div> : <div className="workspace-grid">
            <aside className="trip-sidebar">
              <div className="sidebar-label">ПОХОДЫ <span>{trips.length}</span></div>
              <div className="trip-list">{trips.map((trip) => {
                const done = trip.items.filter((item) => item.packed).length;
                return <button key={trip.id} type="button" className={`trip-tab ${trip.id === activeTrip.id ? 'active' : ''}`} onClick={() => setActiveId(trip.id)}>
                  <span className="trip-tab-icon">{trip.kind === 'multi' ? <NightsStayRoundedIcon fontSize="small" /> : <HikingRoundedIcon fontSize="small" />}</span>
                  <span className="trip-tab-text"><strong>{trip.name}</strong><small>{formatDate(trip.date)} · {trip.kind === 'multi' ? `${trip.days} дн. · ` : ''}{done}/{trip.items.length} собрано</small></span>
                  <ArrowForwardRoundedIcon className="trip-tab-arrow" fontSize="small" />
                </button>;
              })}</div>
              <div className="sidebar-tip"><span>✦</span><strong>Совет перед стартом</strong><p>Сверьтесь с прогнозом и маршрутом: базовый список можно дополнить под свои условия.</p></div>
            </aside>

            <div className="checklist-column">
              <div className="trip-overview">
                <div className="overview-top"><div><div className="overview-label">ЧЕКЛИСТ ПОХОДА</div><h3>{activeTrip.name}</h3><div className="trip-meta"><span><CalendarTodayRoundedIcon fontSize="inherit" /> {formatDate(activeTrip.date)}</span><span>·</span><span>{formatDuration(activeTrip)}</span></div></div><Chip className="progress-chip" icon={remaining === 0 ? <CheckRoundedIcon /> : <BackpackRoundedIcon />} label={remaining === 0 ? 'Готово' : `${remaining} осталось`} /></div>
                <div className="progress-row"><span>Собрано <strong>{packed} из {total}</strong></span><strong>{progress}%</strong></div>
                <LinearProgress variant="determinate" value={progress} className="main-progress" />
                {remaining === 0 ? <Alert severity="success" className="status-alert">Всё собрано! Проверьте маршрут и погоду перед выходом.</Alert> : <div className="overview-hint">Отмечайте вещи, когда кладёте их в рюкзак.</div>}
              </div>

              <div className="checklist-card">
                <div className="checklist-header"><div><div className="section-kicker">СОБИРАЕМ РЮКЗАК</div><h3>Список вещей</h3></div><div className="list-actions"><Button size="small" onClick={() => setAll(true)} disabled={remaining === 0}>Отметить всё</Button><Tooltip title="Сбросить отметки"><span><IconButton aria-label="Сбросить отметки" onClick={() => setAll(false)} disabled={packed === 0}><RestartAltRoundedIcon /></IconButton></span></Tooltip></div></div>
                <div className="groups">{grouped.map((group) => <section className="item-group" key={group.name}><div className="group-heading"><span className="group-icon">{group.icon}</span><h4>{group.name}</h4><span className="group-count">{group.items.filter((item) => item.packed).length}/{group.items.length}</span></div><div className="items">{group.items.map((item) => <div className={`item-row ${item.packed ? 'packed' : ''}`} key={item.id}><label><Checkbox checked={item.packed} onChange={() => toggleItem(item.id)} inputProps={{ 'aria-label': item.label }} /><span>{item.label}</span></label>{item.custom && <Tooltip title="Удалить вещь"><IconButton size="small" aria-label={`Удалить ${item.label}`} onClick={() => updateTrip(activeTrip.id, (trip) => ({ ...trip, items: trip.items.filter((entry) => entry.id !== item.id) }))}><DeleteOutlineRoundedIcon fontSize="small" /></IconButton></Tooltip>}</div>)}</div></section>)}</div>
                <form className="add-item" onSubmit={addItem}><TextField fullWidth placeholder="Добавить свою вещь" value={customItem} onChange={(event) => setCustomItem(event.target.value)} inputProps={{ 'aria-label': 'Название своей вещи' }} /><Button type="submit" variant="outlined" disabled={!customItem.trim()} startIcon={<AddRoundedIcon />}>Добавить</Button></form>
              </div>
            </div>
          </div>}
        </section>

        <section id="how-it-works" className="how-section"><div className="container"><div className="section-kicker">ПРОСТОЙ ПЛАН</div><h2>Три шага до старта</h2><div className="steps"><div><span>01</span><h3>Создайте поход</h3><p>Выберите однодневный или многодневный поход и назовите маршрут.</p></div><div><span>02</span><h3>Соберите список</h3><p>Начните с шаблона и добавьте своё.</p></div><div><span>03</span><h3>Отмечайте готовое</h3><p>Следите за прогрессом, пока не соберёте всё.</p></div></div></div></section>
      </main>
      <footer><div className="container footer-inner"><span>ТРОПА<span className="brand-dot">.</span></span><span>Собирайтесь спокойно. Идите навстречу новому.</span></div></footer>
    </div>

    <Dialog open={authOpen && !user} onClose={closeAuth} fullWidth maxWidth="xs" aria-labelledby="auth-title">
      <form onSubmit={signIn}>
        <DialogTitle id="auth-title" className="dialog-title">
          <span className="dialog-icon"><LoginRoundedIcon /></span>
          Демо-вход
          <span className="dialog-subtitle">Введите имя, чтобы открыть свои списки.</span>
        </DialogTitle>
        <DialogContent className="dialog-content">
          <TextField fullWidth autoFocus label="Имя пользователя" value={authDraft.name}
            onChange={(event) => setAuthDraft((current) => ({ ...current, name: event.target.value }))}
            inputProps={{ maxLength: 80, autoComplete: 'username' }} />
          <TextField fullWidth label="Пароль" type="password" value={authDraft.password}
            onChange={(event) => setAuthDraft((current) => ({ ...current, password: event.target.value }))}
            inputProps={{ autoComplete: 'off' }} />
          <div className="dialog-hint">Это учебный прототип: пароль может быть любым, не проверяется и не сохраняется. Человек с тем же именем на этом устройстве увидит те же походы.</div>
        </DialogContent>
        <DialogActions className="dialog-actions">
          <Button onClick={closeAuth}>Отмена</Button>
          <Button type="submit" variant="contained" color="secondary" disabled={!authDraft.name.trim() || !authDraft.password} endIcon={<ArrowForwardRoundedIcon />}>Войти</Button>
        </DialogActions>
      </form>
    </Dialog>

    <Dialog open={dialogOpen && !!user} onClose={() => setDialogOpen(false)} fullWidth maxWidth="sm" aria-labelledby="create-title">
      <form onSubmit={createTrip}>
        <DialogTitle id="create-title" className="dialog-title">
          <span className="dialog-icon"><Inventory2OutlinedIcon /></span>
          Новый поход
          <span className="dialog-subtitle">Несколько деталей — и список вещей готов.</span>
        </DialogTitle>
        <DialogContent className="dialog-content">
          <TextField fullWidth autoFocus label="Название похода" placeholder="Например, тропа к озеру"
            value={draft.name} onChange={(event) => setDraft((current) => ({ ...current, name: event.target.value }))}
            inputProps={{ maxLength: 80 }} />
          <TextField fullWidth label="Дата похода" type="date" value={draft.date}
            onChange={(event) => setDraft((current) => ({ ...current, date: event.target.value }))}
            InputLabelProps={{ shrink: true }} />
          <FormControl fullWidth size="small">
            <InputLabel id="trip-kind-label">Тип похода</InputLabel>
            <Select labelId="trip-kind-label" label="Тип похода" value={draft.kind}
              onChange={(event) => setDraft((current) => ({ ...current, kind: event.target.value }))}>
              <MenuItem value="day">На один день</MenuItem>
              <MenuItem value="multi">Многодневный</MenuItem>
            </Select>
          </FormControl>
          {draft.kind === 'multi' && <TextField fullWidth label="Количество дней" type="number"
            value={draft.days} onChange={(event) => setDraft((current) => ({ ...current, days: event.target.value }))}
            inputProps={{ min: 2, max: 30, step: 1 }} error={!validDays}
            helperText="От 2 до 30 дней" />}
          <div className="dialog-hint">Шаблон можно дополнить своими вещами после создания.</div>
        </DialogContent>
        <DialogActions className="dialog-actions">
          <Button onClick={() => setDialogOpen(false)}>Отмена</Button>
          <Button type="submit" variant="contained" color="secondary" disabled={!draft.name.trim() || !validDays}
            endIcon={<ArrowForwardRoundedIcon />}>Создать поход</Button>
        </DialogActions>
      </form>
    </Dialog>
  </ThemeProvider>;
}

createRoot(document.getElementById('root')).render(<App />);
