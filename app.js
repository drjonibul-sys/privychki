/*
  Привычки дня — веб-версия нативного приложения.
  Всё хранится на телефоне: отметки, заметки, серии и итоги.
*/

(function () {
  'use strict';

  var KEY = 'privychki.pwa.v2';
  var BACKUP_KEY = KEY + '.backup';

  var MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  var MONTHS_NOM = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
  var SHORT = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
  var FULL = ['понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота', 'воскресенье'];
  var ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];

  var PALETTE = ['#FF8A3D', '#FFC145', '#FF6B6B', '#F472B6', '#A78BFA', '#38BDF8', '#34D399', '#E9E2D6'];
  var EMOJIS = ['💧', '💪', '📚', '🧘', '😴', '🥗', '🚭', '🏃', '🎯', '🌱', '☀️', '🚶', '🦷', '💊', '🧠', '✍️', '🎸', '🧹', '🌙', '🍎'];

  var PARTS = [
    { id: 'morning', title: 'Утро', icon: '☀️' },
    { id: 'afternoon', title: 'День', icon: '🌤' },
    { id: 'evening', title: 'Вечер', icon: '🌙' },
    { id: 'anytime', title: 'В любое время', icon: '🕘' }
  ];

  var els = {
    screen: document.getElementById('screen'),
    title: document.getElementById('title'),
    eyebrow: document.getElementById('eyebrow'),
    back: document.getElementById('backBtn'),
    gear: document.getElementById('gearBtn'),
    settings: document.getElementById('settingsDialog'),
    habitDialog: document.getElementById('habitDialog'),
    habitBody: document.getElementById('habitBody'),
    habitTitle: document.getElementById('habitTitle'),
    archiveBtn: document.getElementById('archiveBtn'),
    deleteHabitBtn: document.getElementById('deleteHabitBtn'),
    confirm: document.getElementById('confirmDialog'),
    confirmTitle: document.getElementById('confirmTitle'),
    confirmText: document.getElementById('confirmText'),
    confirmOk: document.getElementById('confirmOk'),
    toast: document.getElementById('toast'),
    settingsStatus: document.getElementById('settingsStatus')
  };

  var state = load();
  var route = { name: 'today' };
  var stack = [];
  var saveTimer = 0;
  var searchQuery = '';
  var picked = [];
  var ownSetName = '';
  var confirmAction = null;
  var monthStart = startOfMonth(new Date());
  var yearValue = new Date().getFullYear();
  var cmpLeftMonth = shiftMonth(startOfMonth(new Date()), -1);
  var cmpRightMonth = startOfMonth(new Date());
  var cmpLeftWeek = addDays(startOfWeek(new Date()), -7);
  var cmpRightWeek = startOfWeek(new Date());
  var cmpLeftHabit = null;
  var cmpRightHabit = null;
  var cmpLeftDay = addDays(new Date(), -1);
  var cmpRightDay = new Date();
  var futureMode = 'day';
  var futureDate = startOfDay(new Date());
  var futureMonth = startOfMonth(new Date());
  var timerEdit = null;
  var editor = null;
  var installEvent = null;
  var installed = false;
  var notifyFired = {};
  var notifyTimer = 0;
  var appVersion = '0.7.6';
  var appUpdate = '';
  var deferredUpdate = '';
  var updateCheck = null;
  var updateInstalling = false;
  var updateFeedback = '';
  var workerRegistration = null;
  var editMode = false;
  var pressTimer = 0;
  var pressStart = null;
  var suppressClick = false;
  var backupLocked = false;

  function haptic() {
    if (navigator.vibrate) {
      try { navigator.vibrate(8); } catch (e) {}
    }
  }

  // ---- состояние и файл

  function defaults() {
    return {
      version: 2,
      habits: [],
      log: {},
      notes: {},
      habitNotes: {},
      running: {},
      ownSets: [],
      activeSetId: '',
      futurePlans: {},
      dayFilter: 'all',
      settings: { theme: 'dark', weekStart: 'monday', vacationUntil: '', seeded: false, notifyOn: false }
    };
  }

  function load() {
    var raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) { raw = null; }
    if (!raw) return defaults();

    var saved = null;
    try { saved = JSON.parse(raw); } catch (e) { saved = null; }
    return normalizeSaved(saved);
  }

  function normalizeSaved(saved) {
    var fresh = defaults();
    if (!saved || typeof saved !== 'object') return fresh;

    if (Array.isArray(saved.habits)) fresh.habits = saved.habits.map(normalizeHabit);
    if (saved.log && typeof saved.log === 'object') fresh.log = saved.log;
    if (saved.notes && typeof saved.notes === 'object') fresh.notes = saved.notes;
    if (saved.habitNotes && typeof saved.habitNotes === 'object') fresh.habitNotes = saved.habitNotes;
    if (saved.running && typeof saved.running === 'object') fresh.running = saved.running;
    if (Array.isArray(saved.ownSets)) fresh.ownSets = saved.ownSets;
    if (typeof saved.activeSetId === 'string') fresh.activeSetId = saved.activeSetId;
    if (saved.futurePlans && typeof saved.futurePlans === 'object') {
      fresh.futurePlans = normalizeFuturePlans(saved.futurePlans);
    }
    if (['all', 'remaining', 'done'].indexOf(saved.dayFilter) >= 0) fresh.dayFilter = saved.dayFilter;

    var settings = saved.settings || {};
    if (['dark', 'light', 'system'].indexOf(settings.theme) >= 0) fresh.settings.theme = settings.theme;
    if (settings.weekStart === 'sunday' || settings.weekStart === 'monday') fresh.settings.weekStart = settings.weekStart;
    if (typeof settings.vacationUntil === 'string') fresh.settings.vacationUntil = settings.vacationUntil.slice(0, 10);
    fresh.settings.seeded = !!settings.seeded;
    fresh.settings.notifyOn = !!settings.notifyOn;

    return fresh;
  }

  function normalizeHabit(raw) {
    raw = raw || {};
    var type = ['check', 'count', 'timer', 'plan'].indexOf(raw.type) >= 0 ? raw.type : 'check';
    var fallbackTarget = type === 'count' ? 8 : type === 'timer' ? 20 : type === 'plan' ? 3 : 1;
    var days = Array.isArray(raw.days) ? raw.days.filter(inRange) : [];
    var rest = Array.isArray(raw.restDays) ? raw.restDays.filter(inRange) : [];
    var custom = raw.customTargets && typeof raw.customTargets === 'object' ? raw.customTargets : null;

    if (!custom) {
      custom = {};
    } else {
      var clean = {};
      Object.keys(custom).forEach(function (key) {
        var value = Math.max(1, Math.round(Number(custom[key]) || fallbackTarget));
        clean[key] = value;
      });
      custom = clean;
    }

    var tasks = Array.isArray(raw.tasks) ? raw.tasks.map(function (task) {
      return { id: (task && task.id) || uid(), title: String((task && task.title) || '').trim() };
    }).filter(function (task) { return task.title; }) : [];

    var target = Math.max(1, Math.round(Number(raw.target) || fallbackTarget));
    if (type === 'plan') target = Math.max(1, tasks.length);

    return {
      id: raw.id || uid(),
      name: (String(raw.name || 'Привычка')).trim() || 'Привычка',
      emoji: raw.emoji || '🎯',
      type: type,
      target: target,
      unit: raw.unit || (type === 'timer' ? 'минут' : type === 'plan' ? 'дел' : 'раз'),
      colorHex: /^#[0-9a-fA-F]{6}$/.test(raw.colorHex || '') ? raw.colorHex : '#FF8A3D',
      days: days.length ? days : ALL_DAYS.slice(),
      restDays: rest,
      archived: !!raw.archived,
      createdAt: raw.createdAt || new Date().toISOString(),
      order: Number(raw.order) || 0,
      reminder: raw.reminder || '',
      reminderText: raw.reminderText || '',
      pausedUntil: raw.pausedUntil ? String(raw.pausedUntil).slice(0, 10) : '',
      usesDailyTargets: !!raw.usesDailyTargets,
      customTargets: custom,
      tasks: tasks,
      updatedAt: raw.updatedAt || new Date().toISOString()
    };
  }

  function inRange(value) {
    return typeof value === 'number' && value >= 0 && value <= 6 && value === Math.floor(value);
  }

  function normalizeFuturePlans(raw) {
    var result = {};
    if (!raw || typeof raw !== 'object') return result;
    Object.keys(raw).forEach(function (dayKey) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dayKey)) return;
      var list = Array.isArray(raw[dayKey]) ? raw[dayKey] : [];
      var items = list.map(function (item) {
        return {
          id: (item && item.id) || ('f' + uid()),
          title: String((item && item.title) || '').trim()
        };
      }).filter(function (item) { return item.title; });
      if (items.length) result[dayKey] = items;
    });
    return result;
  }

  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveNow, 160);
  }

  function saveNow() {
    clearTimeout(saveTimer);
    saveTimer = 0;
    if (!backupLocked) {
      try {
        localStorage.setItem(BACKUP_KEY, JSON.stringify({
          savedAt: new Date().toISOString(),
          state: state
        }));
      } catch (e) {}
    }
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
  }

  function canonicalJSON(value) {
    if (value === null) return 'null';
    if (Array.isArray(value)) {
      return '[' + value.map(canonicalJSON).join(',') + ']';
    }
    if (typeof value === 'object') {
      return '{' + Object.keys(value).sort().map(function (name) {
        return JSON.stringify(name) + ':' + canonicalJSON(value[name]);
      }).join(',') + '}';
    }
    var encoded = JSON.stringify(value);
    return encoded === undefined ? 'null' : encoded;
  }

  function readBackup() {
    var raw = null;
    try { raw = localStorage.getItem(BACKUP_KEY); } catch (e) { raw = null; }
    if (!raw) return null;

    var parsed = null;
    try { parsed = JSON.parse(raw); } catch (e) { parsed = null; }
    if (!parsed || typeof parsed !== 'object') return null;

    var saved = parsed.state && typeof parsed.state === 'object' ? parsed.state : parsed;
    return {
      savedAt: typeof parsed.savedAt === 'string' ? parsed.savedAt : '',
      state: saved
    };
  }

  function backupNow() {
    try {
      localStorage.setItem(BACKUP_KEY, JSON.stringify({
        savedAt: new Date().toISOString(),
        state: state
      }));
    } catch (e) {}
  }

  function backupTimeText(stamp) {
    if (!stamp) return '';
    var date = new Date(stamp);
    if (isNaN(date.getTime())) return '';
    try {
      return date.toLocaleString('ru-RU', {
        day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit'
      });
    } catch (e) {
      return date.toLocaleString();
    }
  }

  function checkBackupOnStart() {
    var backup = readBackup();
    if (!backup) {
      if (!backupLocked) backupNow();
      return;
    }

    if (canonicalJSON(backup.state) === canonicalJSON(state)) return;

    backupLocked = true;
    var dialog = document.getElementById('backupDialog');
    var text = document.getElementById('backupDialogText');
    if (!dialog || !text) return;

    var when = backupTimeText(backup.savedAt);
    text.textContent = 'Текущая версия данных отличается от последней автоматической копии' +
      (when ? ' от ' + when : '') +
      '. Что загрузить — резервную копию или оставить текущую версию?';
    if (!dialog.open) dialog.showModal();
  }

  function keepCurrentBackup() {
    var dialog = document.getElementById('backupDialog');
    if (dialog && dialog.open) dialog.close();
    backupLocked = false;
    saveNow();
    toast('Оставлена текущая версия');
  }

  function restoreBackup() {
    var backup = readBackup();
    var dialog = document.getElementById('backupDialog');
    if (!backup) {
      if (dialog && dialog.open) dialog.close();
      backupLocked = false;
      return;
    }

    state = normalizeSaved(backup.state);
    backupLocked = false;
    saveNow();
    applyTheme();
    fillSettings();
    render();
    if (dialog && dialog.open) dialog.close();
    toast('Загружена резервная копия');
  }

  function seed() {
    if (state.settings.seeded) return;
    state.habits = [
      makeHabit('Вода', '💧', 'count', 8, 'стаканов', '#38BDF8'),
      makeHabit('Зарядка', '💪', 'check', 1, 'раз', '#FF8A3D'),
      makeHabit('Чтение', '📚', 'timer', 20, 'минут', '#FFC145'),
      makeHabit('Сон 8 часов', '😴', 'check', 1, 'раз', '#A78BFA'),
      makeHabit('Медитация', '🧘', 'timer', 10, 'минут', '#34D399')
    ];
    state.habits.forEach(function (habit, index) { habit.order = index; });
    state.settings.seeded = true;
    saveNow();
  }

  function makeHabit(name, emoji, type, target, unit, colorHex) {
    return normalizeHabit({
      name: name,
      emoji: emoji,
      type: type,
      target: target,
      unit: unit,
      colorHex: colorHex,
      days: ALL_DAYS.slice(),
      createdAt: new Date().toISOString()
    });
  }

  function uid() {
    return 'h' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  }

  // ---- даты

  function pad(value) { return (value < 10 ? '0' : '') + value; }

  function startOfDay(date) {
    var copy = new Date(date.getTime());
    copy.setHours(0, 0, 0, 0);
    return copy;
  }

  function addDays(date, delta) {
    var copy = startOfDay(date);
    copy.setDate(copy.getDate() + delta);
    return copy;
  }

  function key(date) {
    var value = date instanceof Date ? date : new Date(date);
    return value.getFullYear() + '-' + pad(value.getMonth() + 1) + '-' + pad(value.getDate());
  }

  function fromKey(text) {
    if (!text) return null;
    var pieces = String(text).split('-').map(Number);
    if (pieces.length !== 3 || pieces.some(isNaN)) return null;
    return new Date(pieces[0], pieces[1] - 1, pieces[2]);
  }

  function weekdayIndex(date) {
    return (date.getDay() + 6) % 7;
  }

  function sundayFirst() {
    return state.settings.weekStart === 'sunday';
  }

  function orderedWeekdays() {
    return sundayFirst() ? [6, 0, 1, 2, 3, 4, 5] : ALL_DAYS.slice();
  }

  function orderedShort() {
    return orderedWeekdays().map(function (index) { return SHORT[index]; });
  }

  function position(date) {
    return orderedWeekdays().indexOf(weekdayIndex(date));
  }

  function startOfWeek(date) {
    return addDays(date, -position(startOfDay(date)));
  }

  function startOfMonth(date) {
    return new Date(date.getFullYear(), date.getMonth(), 1);
  }

  function daysInMonth(date) {
    return new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  }

  function shiftMonth(date, delta) {
    return new Date(date.getFullYear(), date.getMonth() + delta, 1);
  }

  function isFuture(date) {
    return startOfDay(date).getTime() > startOfDay(new Date()).getTime();
  }

  function isSameDay(a, b) {
    return key(a) === key(b);
  }

  function weekTitle(start) {
    var end = addDays(start, 6);
    var a = start.getDate() + ' ' + MONTHS[start.getMonth()];
    var b = end.getDate() + ' ' + MONTHS[end.getMonth()];
    return a + ' – ' + b;
  }

  function monthTitle(date) {
    return MONTHS_NOM[date.getMonth()] + ' ' + date.getFullYear();
  }

  function header(date) {
    return FULL[weekdayIndex(date)] + ', ' + date.getDate() + ' ' + MONTHS[date.getMonth()];
  }

  function plural(count, one, few, many) {
    var value = Math.abs(count) % 100;
    var last = value % 10;
    if (value > 10 && value < 20) return many;
    if (last > 1 && last < 5) return few;
    if (last === 1) return one;
    return many;
  }

  function daysBetween(from, to) {
    var result = [];
    var cursor = startOfDay(from);
    var last = startOfDay(to);
    for (var index = 0; index < 400 && cursor.getTime() <= last.getTime(); index += 1) {
      result.push(cursor);
      cursor = addDays(cursor, 1);
    }
    return result;
  }

  // ---- привычки и записи

  function activeHabits() {
    return state.habits
      .filter(function (habit) { return !habit.archived; })
      .sort(function (a, b) { return a.order - b.order; });
  }

  function isVacation(date) {
    var until = state.settings.vacationUntil;
    if (!until) return false;
    return key(date) <= until;
  }

  function isPaused(habit, date) {
    if (!habit.pausedUntil) return false;
    return key(date) <= habit.pausedUntil;
  }

  function runs(habit, date) {
    if (habit.archived) return false;
    if (isPaused(habit, date)) return false;
    return habit.days.indexOf(weekdayIndex(date)) >= 0;
  }

  function isResting(habit, date) {
    return habit.restDays.indexOf(weekdayIndex(date)) >= 0;
  }

  function target(habit, date) {
    if (habit.type === 'plan') {
      var planDate = date || new Date();
      if (hasDailyPlan(habit, planDate)) {
        return Math.max(1, dailyPlanEntries(habit, planDate).length);
      }
      return Math.max(1, (habit.tasks || []).length);
    }
    if (!habit.usesDailyTargets) return Math.max(1, habit.target);
    var index = String(weekdayIndex(date));
    return Math.max(1, habit.customTargets[index] || habit.target);
  }

  function habitsOn(date) {
    if (isVacation(date)) return [];
    return activeHabits().filter(function (habit) { return runs(habit, date); });
  }

  function value(habit, date) {
    var day = state.log[key(date)];
    var entry = day ? day[habit.id] : null;
    return entry ? Number(entry.value) || 0 : 0;
  }

  function entryFor(habit, date) {
    var day = state.log[key(date)];
    return day ? day[habit.id] || null : null;
  }

  function isPartiallyCompleted(habit, date) {
    if (!habit || (habit.type !== 'count' && habit.type !== 'timer')) return false;
    var entry = entryFor(habit, date);
    return !!entry && entry.completed === true;
  }

  function setValue(habit, date, next, completed) {
    var dayKey = key(date);
    var day = state.log[dayKey] || {};
    if (next <= 0) {
      delete day[habit.id];
    } else {
      var entry = day[habit.id] || {};
      entry.value = next;
      entry.updatedAt = new Date().toISOString();
      if (completed === true) entry.completed = true;
      else if (completed === false) delete entry.completed;
      day[habit.id] = entry;
    }
    if (Object.keys(day).length) {
      state.log[dayKey] = day;
    } else {
      delete state.log[dayKey];
    }
    save();
  }

  function isDone(habit, date) {
    if (isPartiallyCompleted(habit, date)) return true;
    var stored = value(habit, date);
    if (habit.type === 'check') return stored >= 1;
    if (habit.type === 'count') return stored >= target(habit, date);
    if (habit.type === 'plan') return stored >= target(habit, date);
    return stored >= target(habit, date) * 60;
  }

  // ---- планы на день: дела, каждое отмечается отдельно

  function planKey(habit, index) {
    return 'task.' + habit.id + '.' + index;
  }

  function dailyPlanMarkerKey(habit) {
    return 'plan.' + habit.id + '.daily';
  }

  function dailyPlanTaskPrefix(habit) {
    return 'task.' + habit.id + '.daily.';
  }

  function hasDailyPlan(habit, date) {
    var day = state.log[key(date || new Date())] || {};
    return !!day[dailyPlanMarkerKey(habit)];
  }

  function dailyPlanEntries(habit, date) {
    var day = state.log[key(date || new Date())] || {};
    var prefix = dailyPlanTaskPrefix(habit);
    return Object.keys(day).filter(function (stored) {
      var entry = day[stored];
      return stored.indexOf(prefix) === 0 && entry &&
        typeof entry.planTaskTitle === 'string' && entry.isDeleted !== true;
    }).map(function (stored) {
      return { id: stored.slice(prefix.length), key: stored, entry: day[stored] };
    }).sort(function (left, right) {
      var leftOrder = Number(left.entry.planTaskOrder);
      var rightOrder = Number(right.entry.planTaskOrder);
      if (!isFinite(leftOrder)) leftOrder = Number.MAX_SAFE_INTEGER;
      if (!isFinite(rightOrder)) rightOrder = Number.MAX_SAFE_INTEGER;
      return leftOrder === rightOrder ? left.id.localeCompare(right.id) : leftOrder - rightOrder;
    });
  }

  function planUUID() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return window.crypto.randomUUID().toUpperCase();
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (character) {
      var random = Math.random() * 16 | 0;
      return (character === 'x' ? random : (random & 3 | 8)).toString(16);
    }).toUpperCase();
  }

  function planChecked(habit, date) {
    var result = {};
    planItems(habit, date).forEach(function (item) {
      if (item.done) result[item.index] = true;
    });
    return result;
  }

  function planCount(habit, date) {
    return planItems(habit, date).filter(function (item) { return item.done; }).length;
  }

  function planItems(habit, date) {
    var day = state.log[key(date)] || {};
    if (day[dailyPlanMarkerKey(habit)]) {
      return dailyPlanEntries(habit, date).map(function (task, index) {
        return {
          id: task.id,
          index: index,
          title: task.entry.planTaskTitle,
          done: Number(task.entry.value) >= 1,
          storageKey: task.key,
          isDaily: true
        };
      });
    }

    return habit.tasks.map(function (task, index) {
      var stored = day[planKey(habit, index)];
      return {
        id: task.id,
        index: index,
        title: task.title,
        done: !!stored && Number(stored.value) >= 1,
        storageKey: planKey(habit, index),
        isDaily: false
      };
    });
  }

  function ensureDailyPlan(habit, date) {
    var dayKey = key(date);
    var day = state.log[dayKey] || {};
    if (day[dailyPlanMarkerKey(habit)]) return day;

    var now = new Date().toISOString();
    day[dailyPlanMarkerKey(habit)] = { value: 1, updatedAt: now };
    var uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    habit.tasks.forEach(function (task, index) {
      var taskID = uuidPattern.test(String(task.id || '')) ? task.id.toUpperCase() : planUUID();
      var legacy = day[planKey(habit, index)];
      day[dailyPlanTaskPrefix(habit) + taskID] = {
        value: legacy ? Number(legacy.value) || 0 : 0,
        updatedAt: now,
        planTaskTitle: task.title,
        planTaskOrder: index,
        isDeleted: false
      };
    });
    state.log[dayKey] = day;
    return day;
  }

  function updatePlanTask(habit, id, title, date) {
    var dayKey = key(date);
    var day = ensureDailyPlan(habit, date);
    var stored = dailyPlanTaskPrefix(habit) + id;
    var entry = day[stored] || {};
    entry.planTaskTitle = String(title || '');
    if (typeof entry.planTaskOrder !== 'number') entry.planTaskOrder = dailyPlanEntries(habit, date).length;
    entry.isDeleted = false;
    entry.updatedAt = new Date().toISOString();
    day[stored] = entry;
    state.log[dayKey] = day;
    save();
  }

  function addPlanTask(habit, date) {
    var dayKey = key(date);
    var day = ensureDailyPlan(habit, date);
    var id = planUUID();
    day[dailyPlanTaskPrefix(habit) + id] = {
      value: 0,
      updatedAt: new Date().toISOString(),
      planTaskTitle: '',
      planTaskOrder: dailyPlanEntries(habit, date).length,
      isDeleted: false
    };
    state.log[dayKey] = day;
    save();
  }

  function removePlanTask(habit, id, date) {
    var dayKey = key(date);
    var day = ensureDailyPlan(habit, date);
    var stored = dailyPlanTaskPrefix(habit) + id;
    if (!day[stored]) return;
    day[stored].value = 0;
    day[stored].isDeleted = true;
    day[stored].updatedAt = new Date().toISOString();

    dailyPlanEntries(habit, date).forEach(function (task, index) {
      if (task.entry.planTaskOrder !== index) {
        task.entry.planTaskOrder = index;
        task.entry.updatedAt = new Date().toISOString();
      }
    });
    state.log[dayKey] = day;
    autoClosePlan(habit, date);
    save();
  }

  /// Все дела отмечены — привычка закрыта; сняли одно — снова открыта.
  /// В записи дня лежит число отмеченных дел, поэтому частичный прогресс
  /// виден и в статистике.
  function autoClosePlan(habit, date) {
    var checked = planCount(habit, date);
    if (value(habit, date) !== checked) setValue(habit, date, checked);
  }

  function togglePlanTask(habit, date, index) {
    var items = planItems(habit, date);
    var item = items[index];
    if (!item) return;

    if (isSameDay(date, new Date()) && !item.isDaily) {
      ensureDailyPlan(habit, date);
      item = planItems(habit, date)[index];
    }

    var dayKey = key(date);
    var day = state.log[dayKey] || {};
    var stored = item.isDaily ? dailyPlanTaskPrefix(habit) + item.id : planKey(habit, item.index);
    var entry = day[stored] || {};

    if (item.done) {
      if (item.isDaily) {
        entry.value = 0;
        entry.updatedAt = new Date().toISOString();
        day[stored] = entry;
      } else {
        delete day[stored];
      }
    } else {
      entry.value = 1;
      entry.updatedAt = new Date().toISOString();
      day[stored] = entry;
    }

    if (Object.keys(day).length) state.log[dayKey] = day;
    else delete state.log[dayKey];

    autoClosePlan(habit, date);
    save();
  }

  // ---- план на будущее: свои дела по дням

  function futureItems(date) {
    return state.futurePlans[key(date)] || [];
  }

  function futureCount(date) {
    return futureItems(date).length;
  }

  function futureAdd(date, title) {
    var text = String(title || '').trim();
    if (!text) return false;
    if (startOfDay(date).getTime() < startOfDay(new Date()).getTime()) return false;
    var dayKey = key(date);
    var list = state.futurePlans[dayKey] || [];
    list.push({ id: 'f' + uid(), title: text });
    state.futurePlans[dayKey] = list;
    save();
    return true;
  }

  function futureRename(date, id, title) {
    var dayKey = key(date);
    var list = state.futurePlans[dayKey];
    if (!list) return;
    var item = list.filter(function (entry) { return entry.id === id; })[0];
    if (!item) return;
    item.title = String(title || '');
    save();
  }

  function futureRemove(date, id) {
    var dayKey = key(date);
    var list = state.futurePlans[dayKey];
    if (!list) return;
    var next = list.filter(function (entry) { return entry.id !== id; });
    if (next.length) {
      state.futurePlans[dayKey] = next;
    } else {
      delete state.futurePlans[dayKey];
    }
    save();
  }

  function futureRangeCount(from, to) {
    var count = 0;
    daysBetween(from, to).forEach(function (date) { count += futureCount(date); });
    return count;
  }

  function toggle(habit, date) {
    if (habit.type === 'check') {
      setValue(habit, date, value(habit, date) >= 1 ? 0 : 1);
      return;
    }
    if (habit.type === 'count') {
      if (isDone(habit, date)) {
        setValue(habit, date, 0, false);
      } else {
        completeHabit(habit, date);
      }
      return;
    }
    if (habit.type === 'plan') {
      if (isDone(habit, date)) {
        setValue(habit, date, 0, false);
      } else {
        completeHabit(habit, date);
      }
      return;
    }
    if (state.running[habit.id]) {
      stopTimer(habit, date);
    } else {
      startTimer(habit, date);
    }
  }

  function step(habit, by, date) {
    var goal = target(habit, date);
    var capped = Math.min(Math.max(0, value(habit, date) + by), goal);
    setValue(habit, date, capped, capped >= goal ? false : undefined);
  }

  function startTimer(habit, date) {
    // Продолжение таймера снова открывает привычку, закрытую не полностью.
    if (isPartiallyCompleted(habit, date || new Date())) {
      setValue(habit, date || new Date(), value(habit, date || new Date()), false);
    }
    state.running[habit.id] = new Date().toISOString();
    save();
  }

  function stopTimer(habit, date) {
    var started = state.running[habit.id];
    if (!started) return;
    delete state.running[habit.id];
    var stored = value(habit, date);
    var limit = Math.max(0, target(habit, date) * 60 - stored);
    var added = Math.min(Math.max(0, (Date.now() - new Date(started).getTime()) / 1000), limit);
    setValue(habit, date, stored + added);
  }

  function elapsed(habit) {
    var stored = value(habit, new Date());
    var started = state.running[habit.id];
    if (!started) return stored;
    var limit = Math.max(0, target(habit, new Date()) * 60 - stored);
    var passed = Math.min(Math.max(0, (Date.now() - new Date(started).getTime()) / 1000), limit);
    return stored + passed;
  }

  function clock(seconds) {
    var total = Math.max(0, Math.floor(seconds));
    return Math.floor(total / 60) + ':' + pad(total % 60);
  }

  function minutes(seconds) {
    return Math.max(0, Math.floor(seconds / 60));
  }

  function subtitle(habit, date) {
    if (isResting(habit, date)) return 'сегодня отдыхаем';
    if (habit.type === 'check') return isDone(habit, date) ? 'сделано' : 'не отмечено';
    if (habit.type === 'count') {
      var countText = Math.round(value(habit, date)) + ' из ' + target(habit, date) + ' ' + habit.unit;
      return countText + (isPartiallyCompleted(habit, date) ? ' · закрыто' : '');
    }
    if (habit.type === 'plan') {
      var checked = planCount(habit, date);
      var goal = target(habit, date);
      return isDone(habit, date) ? 'всё готово · ' + checked + ' из ' + goal : checked + ' из ' + goal + ' ' + habit.unit;
    }
    var timerText = minutes(elapsed(habit)) + ' из ' + target(habit, date) + ' ' + habit.unit;
    return timerText + (isPartiallyCompleted(habit, date) ? ' · закрыто' : '');
  }

  function dayNote(date) {
    var note = state.notes[key(date)];
    return note && typeof note.text === 'string' ? note.text : '';
  }

  function setDayNote(date, text) {
    var dayKey = key(date);
    var trimmed = text.trim();
    if (!trimmed) {
      delete state.notes[dayKey];
    } else {
      state.notes[dayKey] = { text: text, updatedAt: new Date().toISOString() };
    }
    save();
  }

  function habitNote(habit, date) {
    var day = state.habitNotes[key(date)];
    var note = day ? day[habit.id] : null;
    return note && typeof note.text === 'string' ? note.text : '';
  }

  function setHabitNote(habit, date, text) {
    var dayKey = key(date);
    var day = state.habitNotes[dayKey] || {};
    if (!text.trim()) {
      delete day[habit.id];
    } else {
      day[habit.id] = { text: text, updatedAt: new Date().toISOString() };
    }
    if (Object.keys(day).length) {
      state.habitNotes[dayKey] = day;
    } else {
      delete state.habitNotes[dayKey];
    }
    save();
  }

  // ---- прогресс и серии

  function activeOwnSet() {
    if (!state.activeSetId) return null;
    return state.ownSets.filter(function (set) { return set.id === state.activeSetId; })[0] || null;
  }

  function inActiveSet(habit) {
    var set = activeOwnSet();
    if (!set) return true;
    return set.habits.some(function (blueprint) {
      if (blueprint.habitId && blueprint.habitId === habit.id) return true;
      return String(blueprint.name || '').toLowerCase() === habit.name.toLowerCase();
    });
  }

  function todayHabitsOn(date) {
    return habitsOn(date).filter(inActiveSet);
  }

  function progressFor(list, date) {
    var active = list.filter(function (habit) { return !isResting(habit, date); });
    if (!active.length) return { done: 0, scheduled: 0, percent: 0 };
    var done = active.filter(function (habit) { return isDone(habit, date); }).length;
    return { done: done, scheduled: active.length, percent: Math.round(done / active.length * 100) };
  }

  function progress(date) {
    return progressFor(habitsOn(date), date);
  }

  function todayProgress(date) {
    return progressFor(todayHabitsOn(date), date);
  }

  function todayRangeProgress(from, to) {
    var done = 0;
    var scheduled = 0;
    daysBetween(from, to).forEach(function (date) {
      var day = todayProgress(date);
      done += day.done;
      scheduled += day.scheduled;
    });
    return { done: done, scheduled: scheduled, percent: scheduled ? Math.round(done / scheduled * 100) : 0 };
  }

  function completion(from, to) {
    var done = 0;
    var scheduled = 0;
    daysBetween(from, to).forEach(function (date) {
      var day = progress(date);
      done += day.done;
      scheduled += day.scheduled;
    });
    return { done: done, scheduled: scheduled, percent: scheduled ? Math.round(done / scheduled * 100) : 0 };
  }

  function completionOf(habit, from, to) {
    var done = 0;
    var scheduled = 0;
    daysBetween(from, to).forEach(function (date) {
      if (!runs(habit, date) || isResting(habit, date) || isVacation(date)) return;
      scheduled += 1;
      if (isDone(habit, date)) done += 1;
    });
    return { done: done, scheduled: scheduled, percent: scheduled ? Math.round(done / scheduled * 100) : 0 };
  }

  function ratio(habit, date) {
    if (!runs(habit, date) || isResting(habit, date)) return 0;
    if (isPartiallyCompleted(habit, date)) return 1;
    var stored = value(habit, date);
    if (habit.type === 'check') return stored >= 1 ? 1 : 0;
    if (habit.type === 'count') return Math.min(1, Math.max(0, stored / target(habit, date)));
    if (habit.type === 'plan') return Math.min(1, Math.max(0, stored / target(habit, date)));
    return Math.min(1, Math.max(0, stored / (target(habit, date) * 60)));
  }

  function habitStreak(habit) {
    var today = startOfDay(new Date());
    var streak = 0;
    if (runs(habit, today) && isDone(habit, today)) streak += 1;
    var cursor = addDays(today, -1);
    for (var index = 0; index < 400; index += 1) {
      if (isResting(habit, cursor) || isVacation(cursor)) {
        cursor = addDays(cursor, -1);
        continue;
      }
      if (runs(habit, cursor)) {
        if (isDone(habit, cursor)) {
          streak += 1;
        } else {
          break;
        }
      }
      cursor = addDays(cursor, -1);
    }
    return streak;
  }

  function bestHabitStreak(habit) {
    var best = 0;
    var run = 0;
    daysBetween(fromKey(habit.createdAt.slice(0, 10)) || new Date(), new Date()).forEach(function (date) {
      if (!runs(habit, date) || isResting(habit, date) || isVacation(date)) return;
      if (isDone(habit, date)) {
        run += 1;
        best = Math.max(best, run);
      } else {
        run = 0;
      }
    });
    return Math.max(best, habitStreak(habit));
  }

  function dayStreak() {
    var today = startOfDay(new Date());
    var streak = 0;
    var current = progress(today);
    if (current.scheduled && current.done === current.scheduled) streak += 1;
    var cursor = addDays(today, -1);
    for (var index = 0; index < 400; index += 1) {
      var day = progress(cursor);
      if (!day.scheduled) {
        cursor = addDays(cursor, -1);
        continue;
      }
      if (day.done !== day.scheduled) break;
      streak += 1;
      cursor = addDays(cursor, -1);
    }
    return streak;
  }

  // ---- отрисовка

  function esc(text) {
    return String(text == null ? '' : text).replace(/[&<>"']/g, function (symbol) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[symbol];
    });
  }

  function label(text) {
    return '<div class="label">' + esc(text) + '</div>';
  }

  function card(inner, cls) {
    return '<section class="card' + (cls ? ' ' + cls : '') + '">' + inner + '</section>';
  }

  function bar(percent, tone) {
    var width = Math.max(3, Math.min(100, percent));
    return '<div class="bar"><span style="width:' + width + '%;background:' + (tone || 'var(--accent)') + '"></span></div>';
  }

  function ring(percent) {
    return '<div class="ring" style="--p:' + Math.max(0, Math.min(100, percent)) + '"><span>' + percent + '%</span></div>';
  }

  function percentText(percent, better, cls) {
    return '<span class="row__value' + (better ? ' is-better' : '') + (cls ? ' ' + cls : '') + '">' + percent + '%</span>';
  }

  function differenceText(difference, than) {
    if (difference > 0) return 'на ' + difference + '% больше, чем ' + than;
    if (difference < 0) return 'на ' + (-difference) + '% меньше, чем ' + than;
    return 'столько же, сколько ' + than;
  }

  function arrowButton(action, label, disabled) {
    return '<button type="button" data-act="' + action + '"' + (disabled ? ' disabled' : '') + ' aria-label="' + esc(label) + '">‹</button>';
  }

  // ---- установка на экран Домой

  function isStandalone() {
    if (installed) return true;
    if (navigator.standalone) return true;
    return window.matchMedia && window.matchMedia('(display-mode: standalone)').matches;
  }

  function installCard() {
    if (installEvent) {
      return '<button class="quiet" type="button" data-act="install">' +
        '<span class="accent">Установить на экран Домой</span>' +
        '<span>Открывается без адресной строки и работает офлайн</span>' +
        '<span class="chev">›</span>' +
      '</button>';
    }

    return '<div class="quiet">' +
      '<span class="accent">Установить на экран Домой</span>' +
      '<span>В Safari: «Поделиться» → «На экран Домой»</span>' +
    '</div>';
  }

  // ---- проверка обновления

  function compareVersions(a, b) {
    var left = a.split('.').map(Number);
    var right = b.split('.').map(Number);
    for (var index = 0; index < 3; index += 1) {
      if (left[index] !== right[index]) return left[index] > right[index] ? 1 : -1;
    }
    return 0;
  }

  function syncUpdateUI() {
    document.getElementById('checkUpdateBtn').disabled = !!(updateCheck && updateCheck.manual) || updateInstalling;
    ['updateBanner', 'updateSettingsActions'].forEach(function (id) {
      var element = document.getElementById(id);
      if (element) element.hidden = !appUpdate;
    });
    ['settingsUpdateNow', 'bannerUpdateNow', 'settingsUpdateLater', 'bannerUpdateLater'].forEach(function (id) {
      var element = document.getElementById(id);
      if (element) element.disabled = updateInstalling || (!!updateCheck && id.endsWith('Now'));
    });
    var availability = appUpdate ? 'Доступна версия ver.' + appUpdate + '.' : '';
    updateText('updateStatus', updateFeedback || availability);
    updateText('updateBannerStatus', updateFeedback);
    updateText('updateMessage', availability);
  }

  function updateText(id, text) {
    var label = document.getElementById(id);
    if (label && label.textContent !== text) label.textContent = text;
  }

  function checkUpdate(manual) {
    if (updateInstalling) return;
    if (updateCheck) {
      // Ручная проверка может присоединиться к уже запущенной автоматической.
      if (manual) {
        updateCheck.manual = true;
        updateFeedback = 'Проверяем…';
        syncUpdateUI();
      }
      return updateCheck.result;
    }

    var check = { manual: !!manual };
    updateCheck = check;
    if (manual) updateFeedback = 'Проверяем…';
    syncUpdateUI();

    var url = new URL('./version.json', document.baseURI);
    url.searchParams.set('t', String(Date.now()));
    var abort = new AbortController();
    var deadline = setTimeout(function () { abort.abort(); }, 8000);
    check.result = fetch(url, { cache: 'no-store', signal: abort.signal }).then(function (response) {
      if (!response.ok) throw new Error('Не опубликована версия');
      return response.json();
    }).then(function (data) {
      var remote = data && data.version;
      if (typeof remote !== 'string' || !/^(0|[1-9]\d{0,8})(\.(0|[1-9]\d{0,8})){2}$/.test(remote)) {
        throw new Error('Некорректная версия');
      }
      var order = compareVersions(remote, appVersion);
      if (check.manual) {
        deferredUpdate = '';
        updateFeedback = order < 0 ? 'На сайте ver.' + remote + ', у вас более новая версия.'
          : order === 0 ? 'Установлена последняя версия ver.' + appVersion + '.' : '';
      } else if (appUpdate !== remote || order <= 0) {
        updateFeedback = '';
      }
      appUpdate = order > 0 && remote !== deferredUpdate ? remote : '';
    }).catch(function () {
      if (check.manual) updateFeedback = 'Не удалось проверить обновление. Проверьте подключение и попробуйте ещё раз.';
    }).finally(function () {
      clearTimeout(deadline);
      updateCheck = null;
      syncUpdateUI();
    });
    return check.result;
  }

  function deferUpdate() {
    if (!appUpdate || updateInstalling) return;
    deferredUpdate = appUpdate;
    appUpdate = '';
    updateFeedback = 'Напомним при следующем запуске.';
    syncUpdateUI();
  }

  function workerVersion(worker) {
    if (!worker) return Promise.resolve(null);
    return new Promise(function (resolve) {
      var channel = new MessageChannel();
      function finish(version) {
        clearTimeout(timer);
        channel.port1.close();
        resolve(version);
      }
      var timer = setTimeout(function () { finish(null); }, 1500);
      channel.port1.onmessage = function (event) { finish(event.data); };
      try { worker.postMessage({ type: 'GET_VERSION' }, [channel.port2]); }
      catch (error) { finish(null); }
    });
  }

  function waitForWorker(worker, ready, eventName) {
    return new Promise(function (resolve, reject) {
      function finish(error) {
        clearTimeout(timer);
        worker.removeEventListener(eventName, changed);
        if (error) reject(error);
        else resolve();
      }
      function changed() {
        if (ready()) finish();
      }
      var timer = setTimeout(function () { finish(new Error('Загрузка не завершилась')); }, 20000);
      worker.addEventListener(eventName, changed);
      changed();
    });
  }

  async function verifyPublishedPage(version, signal) {
    var url = new URL('./index.html', document.baseURI);
    url.searchParams.set('v', version);
    var response = await fetch(url, { cache: 'reload', signal: signal });
    if (!response.ok || !(await response.text()).includes('<meta name="app-version" content="' + version + '"')) {
      throw new Error('Сборка ещё не готова');
    }
  }

  async function applyWorkerUpdate(version, signal) {
    var current = navigator.serviceWorker;
    if (!current) return verifyPublishedPage(version, signal);
    var registration = await workerRegistration;
    if (!registration) {
      if (current.controller) throw new Error('Не удалось найти офлайн-сборку');
      return verifyPublishedPage(version, signal);
    }
    if (await workerVersion(current.controller || registration.active) === version) return;
    var waiting = registration.waiting;
    if (await workerVersion(waiting) !== version) {
      if (!registration.installing) await registration.update();
      var installing = registration.installing;
      if (installing) {
        await waitForWorker(installing, function () {
          return installing.state !== 'installing';
        }, 'statechange');
      }
      if (await workerVersion(current.controller) === version) return;
      waiting = registration.waiting;
      if (await workerVersion(waiting) !== version) throw new Error('Сборка ещё не готова');
    }
    if (signal.aborted) throw new Error('Загрузка не завершилась');
    waiting.postMessage({ type: 'APPLY_UPDATE', version: version });
    await waitForWorker(current, function () { return current.controller === waiting; }, 'controllerchange');
  }

  async function updateNow() {
    if (!appUpdate || updateInstalling || updateCheck) return;
    var version = appUpdate;
    updateInstalling = true;
    updateFeedback = 'Загружаем ver.' + version + '…';
    syncUpdateUI();
    var abort = new AbortController();
    var timeout;
    try {
      await Promise.race([applyWorkerUpdate(version, abort.signal), new Promise(function (resolve, reject) {
        timeout = setTimeout(function () {
          abort.abort();
          reject(new Error('Загрузка не завершилась'));
        }, 25000);
      })]);
      saveNow();
      var next = new URL(window.location.href);
      next.searchParams.set('v', version);
      if (next.href === window.location.href) window.location.reload();
      else window.location.replace(next.href);
    } catch (error) {
      updateInstalling = false;
      updateFeedback = 'Не удалось установить обновление. Попробуйте ещё раз.';
      syncUpdateUI();
    } finally {
      clearTimeout(timeout);
    }
  }

  // ---- экран «Сегодня»

  function todayScreen() {
    var now = new Date();
    var day = todayProgress(now);
    var allToday = habitsOn(now);
    var todayList = todayHabitsOn(now);
    var parts = [];

    parts.push(card(
      ring(day.percent) +
      '<div class="hero__text">' +
        '<div class="hero__eyebrow">СЕГОДНЯ</div>' +
        '<div class="hero__date">' + esc(header(now)) + '</div>' +
        '<div class="hero__counts' + (day.scheduled && day.done === day.scheduled ? ' is-done' : '') + '">' +
          (day.scheduled
            ? day.done + ' из ' + day.scheduled + ' ' + plural(day.scheduled, 'привычки', 'привычек', 'привычек')
            : 'На сегодня привычек нет') +
        '</div>' +
      '</div>',
      'hero'
    ));

    if (!isStandalone()) {
      parts.push(installCard());
    }

    parts.push(weekRow(now));

    var activeSet = activeOwnSet();
    if (activeSet) {
      parts.push('<button class="quiet" type="button" data-act="showAllHabits">' +
        '<span class="accent">В «Сегодня» только «' + esc(activeSet.title) + '»</span>' +
        '<span>Показать все привычки</span>' +
        '<span class="chev">›</span>' +
      '</button>');
    }

    var missed = yesterdayMissed(now);
    if (missed.length) {
      parts.push(yesterdayCard(missed));
    }

    parts.push(filterBar());

    if (editMode) {
      parts.push(editBanner());
    }

    if (!allToday.length) {
      parts.push(card('<p class="hint" style="text-align:center">На сегодня привычек нет — добавь их кнопкой снизу или сними отпуск и паузу.</p>'));
    } else if (!todayList.length) {
      parts.push(card('<p class="hint" style="text-align:center">В наборе «' + esc(activeSet ? activeSet.title : '') + '» нет привычек на сегодня — выбери «Показать все привычки» выше или поправь дни в редакторе.</p>'));
    } else {
      parts.push(groups(now));
    }

    if (visibleHabits(now).length > 1 && !editMode) {
      parts.push('<p class="hint" style="padding:0 4px">Долгое нажатие на плитку — переставить или убрать.</p>');
    }

    parts.push(dayNoteCard(now));
    parts.push('<button class="btn btn--ghost btn--wide" type="button" data-act="addHabit">＋ Добавить привычку</button>');

    return parts.join('');
  }

  function weekRow(now) {
    var start = startOfWeek(now);
    var current = todayRangeProgress(start, minDate(addDays(start, 6), startOfDay(now)));
    var previous = todayRangeProgress(addDays(start, -7), addDays(start, -1));
    var difference = current.percent - previous.percent;
    var streak = dayStreak();

    return '<button class="quiet" type="button" data-act="open" data-view="week">' +
      '<span>неделя</span>' +
      '<strong class="accent">' + current.percent + '%</strong>' +
      '<span>' + (streak ? 'серия ' + streak + ' ' + plural(streak, 'день', 'дня', 'дней') : 'серии нет') + '</span>' +
      '<span class="chev">›</span>' +
    '</button>';
  }

  function yesterdayMissed(now) {
    if (now.getHours() >= 12) return [];
    var yesterday = addDays(now, -1);
    return habitsOn(yesterday).filter(inActiveSet).filter(function (habit) {
      return !isResting(habit, yesterday) && !isDone(habit, yesterday);
    });
  }

  function yesterdayCard(missed) {
    var preview = missed.slice(0, 3).map(function (habit) {
      return esc(habit.emoji + ' ' + habit.name);
    }).join(' · ');
    if (missed.length > 3) preview += ' и ещё ' + (missed.length - 3);

    return '<button class="quiet" type="button" data-act="open" data-view="day" data-day="' + key(addDays(new Date(), -1)) + '">' +
      '<span class="warm">Вчера не всё закрыто</span>' +
      '<span>' + preview + '</span>' +
      '<span class="warm">' + missed.length + '</span>' +
      '<span class="chev">›</span>' +
    '</button>';
  }

  function filterBar() {
    var filters = [
      { id: 'all', title: 'Все' },
      { id: 'remaining', title: 'Осталось' },
      { id: 'done', title: 'Готово' }
    ];

    return '<div class="filter" role="group" aria-label="Фильтр дня">' +
      filters.map(function (filter) {
        return '<button type="button" data-act="filter" data-filter="' + filter.id + '"' +
          (state.dayFilter === filter.id ? ' class="is-active" aria-pressed="true"' : ' aria-pressed="false"') + '>' +
          filter.title + '</button>';
      }).join('') +
    '</div>';
  }

  function addFilter(habit, now) {
    if (state.dayFilter === 'remaining') return !isDone(habit, now) && !isResting(habit, now);
    if (state.dayFilter === 'done') return isDone(habit, now);
    return true;
  }

  function visibleHabits(date) {
    return todayHabitsOn(date).filter(function (habit) { return addFilter(habit, date); });
  }

  function partOf(habit) {
    if (!habit.reminder) return 'anytime';
    var hour = Number(habit.reminder.split(':')[0]);
    if (hour < 12) return 'morning';
    if (hour < 18) return 'afternoon';
    return 'evening';
  }

  function groups(now) {
    var list = visibleHabits(now);
    if (!list.length) return emptyFilterCard();

    return PARTS.map(function (part) {
      var items = list.filter(function (habit) { return partOf(habit) === part.id; });
      if (!items.length) return '';

      return '<section class="group">' +
        '<div class="group__head"><span>' + part.icon + '</span><span>' + esc(part.title.toUpperCase()) + '</span>' +
        '<span class="group__count">' + items.length + '</span></div>' +
        items.map(function (habit) { return habitCard(habit, now); }).join('') +
      '</section>';
    }).join('');
  }

  function emptyFilterCard() {
    var title = state.dayFilter === 'done' ? 'Пока ничего не отмечено' : 'На сегодня всё закрыто';
    var text = state.dayFilter === 'done'
      ? 'Отметь привычку — она появится здесь.'
      : 'Отличная работа. Загляни сюда позже или выбери другую привычку.';

    return card('<strong class="empty" style="color:var(--text)">' + title + '</strong><p class="hint" style="text-align:center">' + text + '</p>');
  }

  /* Долгое нажатие на плитку включает правку: перестановку и удаление. */

  function editBanner() {
    return '<div class="edit-banner" role="status">' +
      '<span class="edit-banner__icon">✥</span>' +
      '<span class="edit-banner__text">Тяни плитку за ручку или двигай стрелками. Минус убирает её из дня.</span>' +
      '<button class="edit-banner__done" type="button" data-act="editDone">Готово</button>' +
    '</div>';
  }

  function removeHabit(habit) {
    askConfirm('Убрать «' + habit.name + '» из списка?', 'Привычка уйдёт в архив: из дня она пропадёт, история останется, и её можно вернуть в редакторе.', function () {
      var stored = state.habits.filter(function (item) { return item.id === habit.id; })[0];
      if (!stored) return;
      stored.archived = true;
      stored.updatedAt = new Date().toISOString();
      delete state.running[habit.id];
      saveNow();
      render();
      toast('«' + habit.name + '» в архиве');
    });
  }

  function habitCard(habit, date) {
    var done = isDone(habit, date);
    var resting = isResting(habit, date);
    var tint = habit.colorHex;
    // Правка плиток включается только на сегодняшнем дне.
    var editing = editMode && isSameDay(date, new Date());
    var control = '';

    if (resting) {
      control = '<span class="chip">отдых</span>';
    } else if (habit.type === 'check') {
      control = '<button class="check' + (done ? ' is-done' : '') + '" type="button" data-act="toggle" data-id="' + habit.id + '" aria-label="' + (done ? 'Снять отметку' : 'Отметить выполненным') + '">✓</button>';
    } else if (habit.type === 'count') {
      control = '<div class="stepper">' +
        '<button type="button" data-act="step" data-id="' + habit.id + '" data-delta="-1" aria-label="Меньше">−</button>' +
        '<span>' + Math.round(value(habit, date)) + '</span>' +
        '<button type="button" data-act="step" data-id="' + habit.id + '" data-delta="1" aria-label="Больше">+</button>' +
      '</div>';
    } else if (habit.type === 'plan') {
      control = '<span class="plan-count' + (done ? ' is-done' : '') + '">' + planCount(habit, date) + '/' + target(habit, date) + '</span>';
    } else {
      var running = !!state.running[habit.id];
      control = '<div class="timer-wrap">' +
        '<button class="timer-btn' + (running ? ' is-running' : '') + '" type="button" data-act="timer" data-id="' + habit.id + '">' +
          (running ? '■' : '▶') + ' <span data-clock="' + habit.id + '">' + clock(elapsed(habit)) + '</span>' +
        '</button>' +
        '<button class="timer-edit" type="button" data-act="timerEdit" data-id="' + habit.id + '" data-date="' + key(date) + '" aria-label="Ввести время вручную">✎</button>' +
      '</div>';
    }

    if (editing) {
      control = '<button class="tile-remove" type="button" data-act="removeHabit" data-id="' + habit.id + '" aria-label="Убрать «' + esc(habit.name) + '» из списка">−</button>';
    }

    var partial = isPartiallyCompleted(habit, date);
    var entryButton = '';
    if (!resting && !editing) {
      if (partial) {
        entryButton = '<button class="entry-btn entry-btn--outline" type="button" data-act="reopen" data-id="' + habit.id + '" data-date="' + key(date) + '" aria-label="Открыть «' + esc(habit.name) + '» снова">' +
          '<span class="entry-btn__icon">↺</span> Открыть</button>';
      } else if (!done && habit.type !== 'check') {
        entryButton = '<button class="entry-btn" type="button" data-act="complete" data-id="' + habit.id + '" data-date="' + key(date) + '" aria-label="Выполнить «' + esc(habit.name) + '»">' +
          '<span class="entry-btn__icon">✓</span> Выполнить</button>';
      }
    }

    return '<article class="habit' + (done && !resting ? ' is-done' : '') + (editing ? ' is-editing' : '') +
      '" style="--tint:' + tint + '" data-tile="' + habit.id + '"' +
      (editing ? ' draggable="true" data-drag="' + habit.id + '"' : '') + '>' +
      '<div class="habit__top">' +
        '<div class="habit__main" role="button" tabindex="0" data-act="habit" data-id="' + habit.id + '">' +
          '<span class="badge">' + esc(habit.emoji) + '</span>' +
          '<span class="habit__titles"><strong>' + esc(habit.name) + '</strong>' +
          '<small class="habit__sub' + (done ? ' is-accent' : '') + '">' + esc(subtitle(habit, date)) + '</small></span>' +
        '</div>' +
        (editing ? '<span class="habit__grip">' +
          '<button type="button" data-act="move" data-id="' + habit.id + '" data-delta="-1" aria-label="Выше">▲</button>' +
          '<button type="button" data-act="move" data-id="' + habit.id + '" data-delta="1" aria-label="Ниже">▼</button>' +
        '</span>' : '') +
        control +
      '</div>' +
      entryButton +
      (!resting && !editing && habit.type === 'plan' ? planList(habit, date) : '') +
      (editing ? '' :
        '<label class="note-line"><span>заметка</span>' +
          '<textarea rows="1" data-habit-note="' + habit.id + '" placeholder="Короткая заметка">' + esc(habitNote(habit, date)) + '</textarea>' +
        '</label>') +
    '</article>';
  }

  /* Дела плана на день: сегодняшние можно менять прямо в карточке. */
  function planList(habit, date) {
    var editable = isSameDay(date, new Date());
    var items = planItems(habit, date);
    var addButton = editable
      ? '<button class="plan__add" type="button" data-act="planAdd" data-id="' + habit.id + '" data-date="' + key(date) + '">＋ Добавить дело</button>'
      : '';

    if (!items.length) {
      return '<div class="plan"><p class="plan-empty">' +
        (editable ? 'План на сегодня пока пуст' : 'На этот день список дел пуст') +
        '</p>' + addButton + '</div>';
    }

    return '<div class="plan">' + items.map(function (item) {
      var title = item.title || (editable ? '' : 'Без названия');
      return '<div class="plan__row">' +
        '<button class="plan__check' + (item.done ? ' is-done' : '') + '" type="button" data-act="planTask" data-id="' + habit.id +
          '" data-index="' + item.index + '" data-date="' + key(date) + '" aria-pressed="' + (item.done ? 'true' : 'false') +
          '" aria-label="' + esc((item.done ? 'Снять отметку: ' : 'Отметить: ') + (title || 'Новое дело')) + '">' +
          '<span class="plan__box" aria-hidden="true">' + (item.done ? '✓' : '') + '</span>' +
        '</button>' +
        (editable
          ? '<input class="plan__input" type="text" data-plan-title="' + habit.id + '" data-plan-id="' + esc(item.id) +
            '" data-date="' + key(date) + '" value="' + esc(item.title) + '" placeholder="План на сегодня" aria-label="Название дела">'
          : '<span class="plan__title' + (item.done ? ' is-done' : '') + '">' + esc(title) + '</span>') +
        (editable
          ? '<button class="plan__remove" type="button" data-act="planRemove" data-id="' + habit.id + '" data-index="' + item.index +
            '" data-date="' + key(date) + '" aria-label="Убрать дело «' + esc(title || 'Новое дело') + '">−</button>'
          : '') +
      '</div>';
    }).join('') + addButton + '</div>';
  }

  function dayNoteCard(date) {
    return '<section class="card note">' +
      '<div class="note__head"><span class="label">ЗАМЕТКА К ДНЮ</span>' +
      '<span class="note__state">' + (dayNote(date).trim() ? 'сохранено' : '') + '</span></div>' +
      '<textarea rows="3" data-day-note="' + key(date) + '" placeholder="Как прошёл день? Что помогло, что мешало?">' + esc(dayNote(date)) + '</textarea>' +
    '</section>';
  }

  // ---- страница дня

  function dayScreen() {
    var date = fromKey(route.day) || new Date();
    var day = progress(date);
    var list = habitsOn(date);
    var parts = [];

    parts.push(card(
      ring(day.percent) +
      '<div class="hero__text">' +
        '<div class="hero__eyebrow">' + (isSameDay(date, new Date()) ? 'СЕГОДНЯ' : 'ДЕНЬ') + '</div>' +
        '<div class="hero__date">' + esc(capitalized(header(date))) + '</div>' +
        '<div class="hero__counts">' + (day.scheduled ? day.done + ' из ' + day.scheduled : 'привычек не было') + '</div>' +
      '</div>',
      'hero'
    ));

    if (!list.length) {
      parts.push(card('<p class="hint" style="text-align:center">В этот день привычек нет — они отдыхают или на паузе.</p>'));
    } else {
      parts.push(list.map(function (habit) { return habitCard(habit, date); }).join(''));
    }

    parts.push(dayNoteCard(date));
    return parts.join('');
  }

  function capitalized(text) {
    return text ? text.charAt(0).toUpperCase() + text.slice(1) : text;
  }

  function minDate(a, b) {
    return a.getTime() < b.getTime() ? a : b;
  }

  // ---- экран «Статистика»

  function statsScreen() {
    return monthHeatmapCard() + streakCard() + rangeCard();
  }

  function monthHeatmapCard() {
    var start = startOfMonth(monthStart);
    var count = daysInMonth(start);
    var canForward = start < startOfMonth(new Date());
    var today = new Date();
    var cells = '';

    orderedShort().forEach(function (day) {
      cells += '<div class="heatmap__weekday">' + day + '</div>';
    });

    for (var blank = 0; blank < position(start); blank += 1) {
      cells += '<div class="heatmap__cell is-empty"></div>';
    }

    for (var number = 1; number <= count; number += 1) {
      var date = addDays(start, number - 1);
      var day = progress(date);
      var alpha = day.scheduled ? 0.14 + 0.66 * (day.done / day.scheduled) : 0;
      var style = alpha
        ? 'background:rgba(255,164,100,' + alpha.toFixed(2) + ');color:' + (alpha > 0.6 ? '#180f07' : 'var(--text)')
        : '';
      cells += '<button class="heatmap__cell' + (isSameDay(date, today) ? ' is-today' : '') + '" type="button" ' +
        'data-act="open" data-view="day" data-day="' + key(date) + '" style="' + style + '" ' +
        'aria-label="' + esc(header(date)) + '">' + number + '</button>';
    }

    return card(
      '<div class="nav-row">' +
        '<div><div class="label">КАЛЕНДАРЬ</div><div class="nav-row__title">' + esc(monthTitle(start)) + '</div></div>' +
        '<button type="button" data-act="month" data-delta="-1" aria-label="Предыдущий месяц">‹</button>' +
        '<button type="button" data-act="month" data-delta="1" aria-label="Следующий месяц"' + (canForward ? '' : ' disabled') + '>›</button>' +
      '</div>' +
      '<div class="heatmap">' + cells + '</div>' +
      '<p class="hint">Цвет клетки — сколько привычек закрыто в этот день.</p>'
    );
  }

  function streakCard() {
    var streak = dayStreak();
    return card(
      label('СЕРИЯ') +
      '<div class="hero-panel"><span class="big">' + streak + '</span>' +
      '<span class="small">' + plural(streak, 'день', 'дня', 'дней') + ' подряд</span></div>' +
      '<p class="hint">Закрытые дни считаются по записям на телефоне.</p>'
    );
  }

  function rangeCard() {
    var now = new Date();
    var week = completion(startOfWeek(now), minDate(addDays(startOfWeek(now), 6), startOfDay(now)));
    var month = completion(startOfMonth(now), startOfDay(now));
    var yearStart = new Date(now.getFullYear(), 0, 1);
    var year = completion(yearStart, startOfDay(now));

    var rows = [
      ['За неделю', week],
      ['За месяц', month],
      ['За год', year]
    ].map(function (item) {
      return '<div class="week-row"><b>' + item[0] + '</b>' + bar(item[1].percent) +
        '<span>' + item[1].percent + '%</span></div>';
    }).join('');

    return card(label('ПРОМЕЖУТКИ') + rows);
  }

  // ---- итоги недели

  function weekView() {
    var start = fromKey(route.week) || startOfWeek(new Date());
    var limit = minDate(addDays(start, 6), startOfDay(new Date()));
    var current = completion(start, limit);
    var previous = completion(addDays(start, -7), addDays(start, -1));
    var best = bestDay(start, limit);
    var canForward = start < startOfWeek(new Date());
    var streak = dayStreak();

    var parts = [];
    parts.push(card(
      '<div class="nav-row">' +
        '<button type="button" data-act="week" data-delta="-1" aria-label="Прошлая неделя">‹</button>' +
        '<div class="nav-row__title">' + esc(capitalized(weekTitle(start))) + '</div>' +
        '<button type="button" data-act="week" data-delta="1" aria-label="Следующая неделя"' + (canForward ? '' : ' disabled') + '>›</button>' +
      '</div>' +
      '<div class="hero-panel"><span class="big">' + current.percent + '%</span>' +
      '<span class="small">' + (current.scheduled ? current.done + ' из ' + current.scheduled : 'нет дней') + '</span></div>' +
      bar(current.percent) +
      '<p class="hint">' + esc(differenceText(current.percent - previous.percent, 'на прошлой неделе')) + '</p>'
    ));

    parts.push('<div class="split">' +
      '<div class="panel"><div class="label">СЕРИЯ</div><strong>' + streak + '</strong><small>' +
        plural(streak, 'день', 'дня', 'дней') + ' подряд</small></div>' +
      '<div class="panel"><div class="label">ЛУЧШИЙ ДЕНЬ</div><strong>' +
        (best ? esc(capitalized(FULL[weekdayIndex(best.date)])) : '—') + '</strong><small>' +
        (best ? best.progress.done + ' из ' + best.progress.scheduled + ' · ' + best.progress.percent + '%' : 'отметок нет') +
      '</small></div>' +
    '</div>');

    parts.push(habitPercentCard(start, limit));
    return parts.join('');
  }

  // ---- итоги месяца

  function monthView() {
    var start = startOfMonth(fromKey(route.month) || new Date());
    var limit = minDate(addDays(start, daysInMonth(start) - 1), startOfDay(new Date()));
    var current = completion(start, limit);
    var previous = completion(shiftMonth(start, -1), addDays(start, -1));
    var best = bestDay(start, limit);
    var canForward = start < startOfMonth(new Date());
    var streak = dayStreak();

    var parts = [];
    parts.push(card(
      '<div class="nav-row">' +
        '<button type="button" data-act="monthNav" data-delta="-1" aria-label="Прошлый месяц">‹</button>' +
        '<div class="nav-row__title">' + esc(monthTitle(start)) + '</div>' +
        '<button type="button" data-act="monthNav" data-delta="1" aria-label="Следующий месяц"' + (canForward ? '' : ' disabled') + '>›</button>' +
      '</div>' +
      '<div class="hero-panel"><span class="big">' + current.percent + '%</span>' +
      '<span class="small">' + (current.scheduled ? current.done + ' из ' + current.scheduled : 'нет дней') + '</span></div>' +
      bar(current.percent) +
      '<p class="hint">' + esc(differenceText(current.percent - previous.percent, 'в прошлом месяце')) + '</p>'
    ));

    parts.push('<div class="split">' +
      '<div class="panel"><div class="label">ЛУЧШИЙ ДЕНЬ</div><strong>' +
        (best ? esc(String(best.date.getDate())) : '—') + '</strong><small>' +
        (best ? capitalized(MONTHS[best.date.getMonth()]) + ' · ' + best.progress.percent + '%' : 'отметок нет') +
      '</small></div>' +
      '<div class="panel"><div class="label">СЕРИЯ</div><strong>' + streak + '</strong><small>' +
        plural(streak, 'день', 'дня', 'дней') + ' подряд</small></div>' +
    '</div>');

    parts.push(weeksCard(start, limit));
    parts.push(habitPercentCard(start, limit));
    return parts.join('');
  }

  function weeksCard(start, limit) {
    var count = daysInMonth(start);
    var rows = '';
    var offset = 0;

    while (offset < count) {
      var weekStart = addDays(start, offset);
      var weekEnd = addDays(start, Math.min(offset + 6, count - 1));
      var weekLimit = minDate(weekEnd, limit);
      var day = weekStart > limit ? { percent: 0 } : completion(weekStart, weekLimit);
      rows += '<div class="week-row"><b>' + weekStart.getDate() + '–' + weekEnd.getDate() + '</b>' +
        bar(day.percent) + '<span>' + (weekStart > limit ? '—' : day.percent + '%') + '</span></div>';
      offset += 7;
    }

    return card(label('ПО НЕДЕЛЯМ') + rows);
  }

  // ---- итоги года

  function yearView() {
    var year = Number(route.year) || new Date().getFullYear();
    var start = new Date(year, 0, 1);
    var limit = minDate(new Date(year, 11, 31), startOfDay(new Date()));
    var total = completion(start, limit);
    var previous = completion(new Date(year - 1, 0, 1), new Date(year - 1, 11, 31));
    var streak = dayStreak();
    var best = null;
    var months = [];
    var canForward = year < new Date().getFullYear();

    for (var index = 0; index < 12; index += 1) {
      var monthStart = new Date(year, index, 1);
      if (monthStart > limit) {
        months.push('<div><b>' + MONTHS_NOM[index] + '</b><small>—</small></div>');
        continue;
      }
      var monthEnd = minDate(new Date(year, index + 1, 0), limit);
      var day = completion(monthStart, monthEnd);
      if (day.scheduled && (!best || day.percent > best.percent)) {
        best = { title: MONTHS_NOM[index], percent: day.percent };
      }
      months.push('<button type="button" data-act="open" data-view="month" data-month="' + key(monthStart) + '">' +
        '<b>' + MONTHS_NOM[index] + '</b><small>' + day.percent + '%</small></button>');
    }

    var parts = [];
    parts.push(card(
      '<div class="nav-row">' +
        '<button type="button" data-act="yearNav" data-delta="-1" aria-label="Прошлый год">‹</button>' +
        '<div class="nav-row__title">' + year + '</div>' +
        '<button type="button" data-act="yearNav" data-delta="1" aria-label="Следующий год"' + (canForward ? '' : ' disabled') + '>›</button>' +
      '</div>' +
      '<div class="hero-panel"><span class="big">' + total.percent + '%</span>' +
      '<span class="small">' + (total.scheduled ? total.done + ' из ' + total.scheduled : 'нет дней') + '</span></div>' +
      bar(total.percent) +
      '<p class="hint">' + esc(differenceText(total.percent - previous.percent, 'в прошлом году')) + '</p>'
    ));

    parts.push('<div class="split">' +
      '<div class="panel"><div class="label">ЛУЧШИЙ МЕСЯЦ</div><strong>' +
        (best ? esc(best.title) : '—') + '</strong><small>' + (best ? best.percent + '%' : 'отметок нет') + '</small></div>' +
      '<div class="panel"><div class="label">СЕРИЯ</div><strong>' + streak + '</strong><small>' +
        plural(streak, 'день', 'дня', 'дней') + ' подряд</small></div>' +
    '</div>');

    parts.push(card(label('МЕСЯЦЫ') + '<div class="months-grid">' + months.join('') + '</div>'));
    parts.push(habitPercentCard(start, limit));
    return parts.join('');
  }

  // ---- общие куски

  function bestDay(from, to) {
    var best = null;
    daysBetween(from, to).forEach(function (date) {
      var day = progress(date);
      if (!day.scheduled) return;
      if (!best || day.percent > best.progress.percent ||
        (day.percent === best.progress.percent && day.done > best.progress.done)) {
        best = { date: date, progress: day };
      }
    });
    return best;
  }

  function habitPercentCard(from, to) {
    var habits = activeHabits();
    if (!habits.length) {
      return card(label('ПРИВЫЧКИ') + '<p class="hint">Привычек пока нет — добавь их на «Сегодня».</p>');
    }

    var rows = habits.map(function (habit) {
      var day = completionOf(habit, from, to);
      return '<div class="row"><span class="row__name">' + esc(habit.emoji + ' ' + habit.name) + '</span>' +
        '<span class="row__value">' + (day.scheduled ? day.percent + '%' : '—') + '</span></div>';
    }).join('');

    return card(label('ПРИВЫЧКИ') + rows);
  }

  // ---- рекорды

  function recordsView() {
    var habits = activeHabits();
    var streaks = habits.map(function (habit) {
      return { habit: habit, streak: bestHabitStreak(habit) };
    }).sort(function (a, b) { return b.streak - a.streak; }).slice(0, 5);

    var rows = streaks.map(function (item) {
      return '<div class="row"><span class="row__name">' + esc(item.habit.emoji + ' ' + item.habit.name) + '</span>' +
        '<span class="row__value is-accent">' + item.streak + ' ' + plural(item.streak, 'день', 'дня', 'дней') + '</span></div>';
    }).join('');

    var day = bestDay(new Date(new Date().getFullYear(), 0, 1), new Date());
    var weekStart = startOfWeek(new Date());
    var week = completion(weekStart, minDate(addDays(weekStart, 6), startOfDay(new Date())));

    return [
      card(label('ЛУЧШИЕ СЕРИИ') + (rows || '<p class="hint">Пока нет отметок.</p>')),
      card(label('РЕКОРДНЫЙ ДЕНЬ') + '<div class="row"><span class="row__name">' +
        (day ? esc(capitalized(header(day.date))) : '—') + '</span><span class="row__value">' +
        (day ? day.progress.percent + '%' : '—') + '</span></div>'),
      card(label('ЭТА НЕДЕЛЯ') + '<div class="hero-panel"><span class="big big--warm">' + week.percent + '%</span>' +
        '<span class="small">' + (week.scheduled ? week.done + ' из ' + week.scheduled : 'нет дней') + '</span></div>' + bar(week.percent, 'var(--accent-warm)'))
    ].join('');
  }

  // ---- сравнение месяцев

  function compareMonthView() {
    var left = startOfMonth(fromKey(route.left) || cmpLeftMonth);
    var right = startOfMonth(fromKey(route.right) || cmpRightMonth);
    var leftDay = completion(left, minDate(addDays(left, daysInMonth(left) - 1), startOfDay(new Date())));
    var rightDay = completion(right, minDate(addDays(right, daysInMonth(right) - 1), startOfDay(new Date())));
    var difference = rightDay.percent - leftDay.percent;

    var columns = '<div class="compare-columns">' +
      compareColumn(left, leftDay, 'left') +
      compareColumn(right, rightDay, 'right') +
    '</div>';

    var habits = activeHabits().map(function (habit) {
      var a = completionOf(habit, left, minDate(addDays(left, daysInMonth(left) - 1), startOfDay(new Date())));
      var b = completionOf(habit, right, minDate(addDays(right, daysInMonth(right) - 1), startOfDay(new Date())));
      return '<div class="row"><span class="row__name">' + esc(habit.emoji + ' ' + habit.name) + '</span>' +
        percentText(a.percent, a.percent > b.percent) +
        percentText(b.percent, b.percent > a.percent) + '</div>';
    }).join('');

    return columns +
      card(label('РАЗНИЦА') +
        '<div class="hero-panel"><span class="big' + (difference < 0 ? ' big--warm' : '') + '">' +
        (difference > 0 ? '+' : '') + difference + '%</span><span class="small">' + esc(monthTitle(right)) + ' против ' + esc(monthTitle(left)) + '</span></div>' +
        '<p class="hint">' + esc(differenceText(difference, 'в прошлом месяце')) + '</p>') +
      card('<div class="columns-head">' + label('ПРИВЫЧКИ') +
        '<span>' + esc(MONTHS_NOM[left.getMonth()]) + '</span><span>' + esc(MONTHS_NOM[right.getMonth()]) + '</span></div>' +
        (habits || '<p class="hint">Привычек пока нет.</p>'));
  }

  function compareColumn(start, day, side) {
    var canForward = start < startOfMonth(new Date());
    return '<div class="compare-column">' +
      '<div class="compare-column__head">' +
        '<button type="button" data-act="cmpMonth" data-side="' + side + '" data-delta="-1" aria-label="Прошлый месяц">‹</button>' +
        '<span class="compare-column__title">' + esc(monthTitle(start)) + '</span>' +
        '<button type="button" data-act="cmpMonth" data-side="' + side + '" data-delta="1" aria-label="Следующий месяц"' + (canForward ? '' : ' disabled') + '>›</button>' +
      '</div>' +
      '<div class="compare-column__percent" style="color:' + (side === 'right' ? 'var(--accent)' : 'var(--muted)') + '">' + day.percent + '%</div>' +
      bar(day.percent, side === 'right' ? 'var(--accent)' : 'var(--muted)') +
      '<small>' + (day.scheduled ? day.done + ' из ' + day.scheduled : 'нет дней') + '</small>' +
    '</div>';
  }

  // ---- сравнение недель

  function compareWeekView() {
    var left = fromKey(route.left) || startOfWeek(addDays(new Date(), -7));
    var right = fromKey(route.right) || startOfWeek(new Date());
    var leftDay = completion(left, minDate(addDays(left, 6), startOfDay(new Date())));
    var rightDay = completion(right, minDate(addDays(right, 6), startOfDay(new Date())));
    var difference = rightDay.percent - leftDay.percent;

    var columns = '<div class="compare-columns">' +
      compareWeekColumn(left, leftDay, 'left') +
      compareWeekColumn(right, rightDay, 'right') +
    '</div>';

    var habits = activeHabits().map(function (habit) {
      var a = completionOf(habit, left, minDate(addDays(left, 6), startOfDay(new Date())));
      var b = completionOf(habit, right, minDate(addDays(right, 6), startOfDay(new Date())));
      return '<div class="row"><span class="row__name">' + esc(habit.emoji + ' ' + habit.name) + '</span>' +
        percentText(a.percent, a.percent > b.percent) +
        percentText(b.percent, b.percent > a.percent) + '</div>';
    }).join('');

    return columns +
      card(label('РАЗНИЦА') +
        '<div class="hero-panel"><span class="big' + (difference < 0 ? ' big--warm' : '') + '">' +
        (difference > 0 ? '+' : '') + difference + '%</span><span class="small">' + esc(weekTitle(right)) + ' против ' + esc(weekTitle(left)) + '</span></div>' +
        '<p class="hint">' + esc(differenceText(difference, 'на прошлой неделе')) + '</p>') +
      card('<div class="columns-head">' + label('ПРИВЫЧКИ') +
        '<span>' + esc(shortWeekTitle(left)) + '</span><span>' + esc(shortWeekTitle(right)) + '</span></div>' +
        (habits || '<p class="hint">Привычек пока нет.</p>'));
  }

  function compareWeekColumn(start, day, side) {
    var canForward = start < startOfWeek(new Date());
    return '<div class="compare-column">' +
      '<div class="compare-column__head">' +
        '<button type="button" data-act="cmpWeek" data-side="' + side + '" data-delta="-1" aria-label="Прошлая неделя">‹</button>' +
        '<span class="compare-column__title">' + esc(weekTitle(start)) + '</span>' +
        '<button type="button" data-act="cmpWeek" data-side="' + side + '" data-delta="1" aria-label="Следующая неделя"' + (canForward ? '' : ' disabled') + '>›</button>' +
      '</div>' +
      '<div class="compare-column__percent" style="color:' + (side === 'right' ? 'var(--accent)' : 'var(--muted)') + '">' + day.percent + '%</div>' +
      bar(day.percent, side === 'right' ? 'var(--accent)' : 'var(--muted)') +
      '<small>' + (day.scheduled ? day.done + ' из ' + day.scheduled : 'нет дней') + '</small>' +
    '</div>';
  }

  function shortWeekTitle(start) {
    return start.getDate() + '–' + addDays(start, 6).getDate();
  }

  // ---- сравнение привычек

  function compareHabitView() {
    var habits = activeHabits();
    if (habits.length < 2) {
      return card('<p class="empty">Нужны две привычки: добавь ещё одну на «Сегодня».</p>');
    }

    var left = habits.filter(function (habit) { return habit.id === cmpLeftHabit; })[0] || habits[0];
    var right = habits.filter(function (habit) { return habit.id === cmpRightHabit && habit.id !== left.id; })[0] ||
      habits.filter(function (habit) { return habit.id !== left.id; })[0];

    var monthStartDate = startOfMonth(new Date());
    var leftMonth = completionOf(left, monthStartDate, startOfDay(new Date()));
    var rightMonth = completionOf(right, monthStartDate, startOfDay(new Date()));
    var leftAll = completionOf(left, fromKey(left.createdAt.slice(0, 10)) || new Date(), new Date());
    var rightAll = completionOf(right, fromKey(right.createdAt.slice(0, 10)) || new Date(), new Date());
    var difference = rightMonth.percent - leftMonth.percent;

    var columns = '<div class="compare-columns">' +
      compareHabitColumn(left, leftMonth, leftAll, 'left') +
      compareHabitColumn(right, rightMonth, rightAll, 'right') +
    '</div>';

    var months = '';
    for (var index = 0; index < 12; index += 1) {
      var start = new Date(new Date().getFullYear(), index, 1);
      var end = minDate(new Date(new Date().getFullYear(), index + 1, 0), startOfDay(new Date()));
      var a = start > end ? { percent: 0 } : completionOf(left, start, end);
      var b = start > end ? { percent: 0 } : completionOf(right, start, end);
      months += '<div class="row"><span class="row__name">' + MONTHS_NOM[index] + '</span>' +
        percentText(a.percent, a.percent > b.percent) +
        percentText(b.percent, b.percent > a.percent) + '</div>';
    }

    return columns +
      card(label('РАЗНИЦА ЗА МЕСЯЦ') +
        '<div class="hero-panel"><span class="big' + (difference < 0 ? ' big--warm' : '') + '">' +
        (difference > 0 ? '+' : '') + difference + '%</span><span class="small">' + esc(right.name) + ' против ' + esc(left.name) + '</span></div>' +
        '<p class="hint">Серии: ' + habitStreak(left) + ' против ' + habitStreak(right) + '. За всё время: ' +
        leftAll.percent + '% и ' + rightAll.percent + '%.</p>') +
      card(label('ПО МЕСЯЦАМ ЭТОГО ГОДА') + months);
  }

  function compareHabitColumn(habit, month, all, side) {
    return '<div class="compare-column">' +
      '<div class="compare-column__head">' +
        '<button type="button" data-act="cmpHabit" data-side="' + side + '" data-delta="-1" aria-label="Другая привычка">‹</button>' +
        '<span class="compare-column__title">' + esc(habit.emoji + ' ' + habit.name) + '</span>' +
        '<button type="button" data-act="cmpHabit" data-side="' + side + '" data-delta="1" aria-label="Другая привычка">›</button>' +
      '</div>' +
      '<div class="compare-column__percent" style="color:' + (side === 'right' ? 'var(--accent)' : 'var(--muted)') + '">' + month.percent + '%</div>' +
      bar(month.percent, side === 'right' ? 'var(--accent)' : 'var(--muted)') +
      '<small>' + (month.scheduled ? month.done + ' из ' + month.scheduled : 'нет дней') + ' · за всё время ' + all.percent + '%</small>' +
    '</div>';
  }

  // ---- сравнение дней

  function compareDayView() {
    var left = startOfDay(fromKey(route.left) || cmpLeftDay);
    var right = startOfDay(fromKey(route.right) || cmpRightDay);
    var a = progress(left);
    var b = progress(right);
    var difference = b.percent - a.percent;

    function column(date, day, side) {
      var canForward = date < startOfDay(new Date());
      return '<div class="compare-column">' +
        '<div class="compare-column__head">' +
          '<button type="button" data-act="cmpDay" data-side="' + side + '" data-delta="-1" aria-label="Прошлый день">‹</button>' +
          '<span class="compare-column__title">' + esc(capitalized(header(date))) + '</span>' +
          '<button type="button" data-act="cmpDay" data-side="' + side + '" data-delta="1" aria-label="Следующий день"' + (canForward ? '' : ' disabled') + '>›</button>' +
        '</div>' +
        '<div class="compare-column__percent" style="color:' + (side === 'right' ? 'var(--accent)' : 'var(--muted)') + '">' + day.percent + '%</div>' +
        bar(day.percent, side === 'right' ? 'var(--accent)' : 'var(--muted)') +
        '<small>' + (day.scheduled ? day.done + ' из ' + day.scheduled : 'нет дней') + '</small>' +
      '</div>';
    }

    var habits = activeHabits().map(function (habit) {
      var doneA = isDone(habit, left);
      var doneB = isDone(habit, right);
      return '<div class="row"><span class="row__name">' + esc(habit.emoji + ' ' + habit.name) + '</span>' +
        '<span class="row__value' + (doneA ? ' is-accent' : '') + '">' + (doneA ? '✓' : '—') + '</span>' +
        '<span class="row__value' + (doneB ? ' is-accent' : '') + '">' + (doneB ? '✓' : '—') + '</span></div>';
    }).join('');

    return '<div class="compare-columns">' + column(left, a, 'left') + column(right, b, 'right') + '</div>' +
      card(label('РАЗНИЦА') +
        '<div class="hero-panel"><span class="big' + (difference < 0 ? ' big--warm' : '') + '">' +
        (difference > 0 ? '+' : '') + difference + '%</span><span class="small">' +
        esc(capitalized(header(right))) + ' против ' + esc(capitalized(header(left))) + '</span></div>' +
        '<p class="hint">' + esc(differenceText(difference, 'в том дне')) + '</p>') +
      card('<div class="columns-head">' + label('ПРИВЫЧКИ') +
        '<span>' + esc(shortDate(left)) + '</span><span>' + esc(shortDate(right)) + '</span></div>' +
        (habits || '<p class="hint">Привычек пока нет.</p>'));
  }

  function shortDate(date) {
    return date.getDate() + ' ' + MONTHS[date.getMonth()];
  }

  // ---- поиск

  function searchView() {
    return '<div class="search-field">' +
      '<input id="searchInput" type="search" placeholder="Заметка или привычка" autocomplete="off" value="' + esc(searchQuery) + '" />' +
    '</div>' +
    '<div class="results" id="searchResults">' + searchResults() + '</div>';
  }

  function searchResults() {
    var query = searchQuery.trim().toLowerCase();
    if (!query) {
      return card('<p class="hint" style="text-align:center">Введи слово из заметки к дню, заметки к привычке или название привычки.</p>');
    }

    var found = [];

    activeHabits().forEach(function (habit) {
      if (habit.name.toLowerCase().indexOf(query) < 0) return;
      var month = completionOf(habit, startOfMonth(new Date()), startOfDay(new Date()));
      found.push({
        day: key(new Date()),
        title: habit.emoji + ' ' + habit.name,
        text: 'привычка · за месяц ' + month.percent + '%'
      });
    });

    Object.keys(state.notes).forEach(function (dayKey) {
      var note = state.notes[dayKey];
      if (!note || String(note.text || '').toLowerCase().indexOf(query) < 0) return;
      var date = fromKey(dayKey);
      if (!date) return;
      found.push({ day: dayKey, title: capitalized(header(date)), text: cut(note.text, query) });
    });

    Object.keys(state.habitNotes).forEach(function (dayKey) {
      var day = state.habitNotes[dayKey] || {};
      var date = fromKey(dayKey);
      if (!date) return;
      Object.keys(day).forEach(function (habitId) {
        var note = day[habitId];
        if (!note || String(note.text || '').toLowerCase().indexOf(query) < 0) return;
        var habit = state.habits.filter(function (item) { return item.id === habitId; })[0];
        found.push({
          day: dayKey,
          title: capitalized(header(date)),
          text: (habit ? habit.emoji + ' ' : '') + cut(note.text, query)
        });
      });
    });

    if (!found.length) {
      return card('<p class="hint" style="text-align:center">Ничего не найдено. Попробуй другое слово.</p>');
    }

    found.sort(function (a, b) { return a.day < b.day ? 1 : -1; });

    return found.slice(0, 20).map(function (item) {
      return '<button class="result" type="button" data-act="open" data-view="day" data-day="' + item.day + '">' +
        '<strong>' + esc(item.title) + '</strong>' +
        '<small>' + markText(item.text, query) + '</small>' +
      '</button>';
    }).join('');
  }

  function cut(text, query) {
    var value = String(text);
    var at = value.toLowerCase().indexOf(query);
    if (at < 0) return value.slice(0, 90);
    var start = Math.max(0, at - 24);
    var end = Math.min(value.length, at + query.length + 42);
    var piece = value.slice(start, end);
    return (start > 0 ? '…' : '') + piece + (end < value.length ? '…' : '');
  }

  function markText(text, query) {
    var value = String(text);
    var at = value.toLowerCase().indexOf(query);
    if (at < 0) return esc(value);
    return esc(value.slice(0, at)) + '<mark>' + esc(value.slice(at, at + query.length)) + '</mark>' +
      esc(value.slice(at + query.length));
  }

  // ---- страница привычки

  function habitPage() {
    var habit = state.habits.filter(function (item) { return item.id === route.id; })[0];
    if (!habit) {
      return card('<p class="hint">Привычка не найдена.</p>');
    }

    var now = new Date();
    var monthDate = startOfMonth(fromKey(route.month) || now);
    var canForward = monthDate < startOfMonth(now);
    var month = completionOf(habit, monthDate, minDate(addDays(monthDate, daysInMonth(monthDate) - 1), startOfDay(now)));
    var all = completionOf(habit, fromKey(habit.createdAt.slice(0, 10)) || now, now);
    var parts = [];

    parts.push(card(
      '<div class="habit__top">' +
        '<span class="badge" style="--tint:' + habit.colorHex + '">' + esc(habit.emoji) + '</span>' +
        '<span class="habit__titles"><strong style="font-size:19px">' + esc(habit.name) + '</strong>' +
        '<small class="habit__sub">' + esc(typeTitle(habit.type) + ' · цель ' + target(habit, now) + ' ' + habit.unit) + '</small></span>' +
      '</div>' +
      (isPaused(habit, now)
        ? '<button class="quiet" type="button" data-act="pauseOff" data-id="' + habit.id + '">' +
          '<span class="warm">на паузе до ' + esc(fromKey(habit.pausedUntil) ? dateTitle(fromKey(habit.pausedUntil)) : '') + '</span>' +
          '<span class="chev">Снять ›</span></button>'
        : '') +
      '<button class="btn btn--ghost btn--wide" type="button" data-act="editHabit" data-id="' + habit.id + '">Изменить привычку</button>'
    ));

    parts.push(card(
      label(canForward ? 'ЗА ЭТОТ МЕСЯЦ' : 'ЗА ' + monthTitle(monthDate).toUpperCase()) +
      '<div class="hero-panel"><span class="big">' + month.percent + '%</span>' +
      '<span class="small">' + (month.scheduled ? month.done + ' из ' + month.scheduled : 'нет дней') + '</span></div>' +
      '<div class="split">' +
        '<div class="panel"><div class="label">СЕРИЯ</div><strong>' + habitStreak(habit) + '</strong><small>дней подряд</small></div>' +
        '<div class="panel"><div class="label">ЛУЧШАЯ</div><strong>' + bestHabitStreak(habit) + '</strong><small>за всё время</small></div>' +
      '</div>' +
      '<p class="hint">За всё время — ' + all.percent + '%</p>'
    ));

    parts.push(card(
      label('ЗА ВСЁ ВРЕМЯ') +
      '<div class="hero-panel"><span class="big">' + all.percent + '%</span>' +
      '<span class="small">с первой отметки</span></div>' +
      bar(all.percent, habit.colorHex) +
      '<div class="row"><span class="row__name">Отмечено</span><span class="row__value">' +
        all.done + ' ' + plural(all.done, 'раз', 'раза', 'раз') + '</span></div>' +
      '<div class="row"><span class="row__name">Дней в расписании</span><span class="row__value">' + all.scheduled + '</span></div>'
    ));

    parts.push(card(
      '<div class="nav-row">' +
        '<button type="button" data-act="habitMonth" data-id="' + habit.id + '" data-delta="-1" aria-label="Прошлый месяц">‹</button>' +
        '<div class="nav-row__title">' + esc(monthTitle(monthDate)) + '</div>' +
        '<button type="button" data-act="habitMonth" data-id="' + habit.id + '" data-delta="1" aria-label="Следующий месяц"' + (canForward ? '' : ' disabled') + '>›</button>' +
      '</div>' + habitMonthGrid(habit, monthDate)
    ));

    parts.push(recentMarks(habit));
    return parts.join('');
  }

  function typeTitle(type) {
    if (type === 'count') return 'Счётчик';
    if (type === 'timer') return 'Таймер';
    if (type === 'plan') return 'Планы на день';
    return 'Отметка';
  }

  function dateTitle(date) {
    return date.getDate() + ' ' + MONTHS[date.getMonth()];
  }

  function habitMonthGrid(habit, monthDate) {
    var cells = '';
    orderedShort().forEach(function (day) {
      cells += '<div class="heatmap__weekday">' + day + '</div>';
    });
    for (var blank = 0; blank < position(startOfMonth(monthDate)); blank += 1) {
      cells += '<div class="heatmap__cell is-empty"></div>';
    }
    for (var number = 1; number <= daysInMonth(monthDate); number += 1) {
      var date = new Date(monthDate.getFullYear(), monthDate.getMonth(), number);
      var share = ratio(habit, date);
      var done = isDone(habit, date);
      var style = isFuture(date) || !runs(habit, date) || isResting(habit, date)
        ? ''
        : 'background:rgba(255,164,100,' + (0.14 + 0.66 * share).toFixed(2) + ');color:' + (share > 0.6 ? '#180f07' : 'var(--text)');
      cells += '<button class="heatmap__cell' + (isSameDay(date, new Date()) ? ' is-today' : '') + '" type="button" ' +
        'data-act="open" data-view="day" data-day="' + key(date) + '" style="' + style + '" ' +
        'aria-label="' + esc(header(date)) + (done ? ', сделано' : '') + '">' + number + '</button>';
    }
    return '<div class="heatmap">' + cells + '</div>';
  }

  function recentMarks(habit) {
    var now = startOfDay(new Date());
    var from = fromKey(habit.createdAt.slice(0, 10)) || now;
    var marks = [];

    daysBetween(from, now).slice().reverse().some(function (date) {
      if (value(habit, date) > 0) {
        marks.push('<div class="row"><span class="row__name">' + esc(capitalized(header(date))) + '</span>' +
          '<span class="row__value' + (isDone(habit, date) ? ' is-accent' : '') + '">' +
          esc(markValue(habit, date)) + '</span></div>');
      }
      return marks.length >= 8;
    });

    return card(label('ПОСЛЕДНИЕ ОТМЕТКИ') +
      (marks.length ? marks.join('') : '<p class="hint">Пока нет отметок — они появятся, как только закроешь привычку.</p>'));
  }

  function markValue(habit, date) {
    if (habit.type === 'check') return 'сделано';
    if (habit.type === 'count') return Math.round(value(habit, date)) + ' из ' + target(habit, date);
    if (habit.type === 'plan') return planCount(habit, date) + ' из ' + target(habit, date) + ' ' + habit.unit;
    return minutes(value(habit, date)) + ' мин из ' + target(habit, date);
  }

  // ---- наборы привычек

  var BUILT_SETS = [
    {
      id: 'health', title: 'Здоровье', emoji: '🥗',
      habits: [
        { name: 'Вода', emoji: '💧', type: 'count', target: 8, unit: 'стаканов', colorHex: '#38BDF8', days: ALL_DAYS.slice() },
        { name: 'Зарядка', emoji: '💪', type: 'check', target: 1, unit: 'раз', colorHex: '#FF8A3D', days: ALL_DAYS.slice() },
        { name: 'Сон 8 часов', emoji: '😴', type: 'check', target: 1, unit: 'раз', colorHex: '#A78BFA', days: ALL_DAYS.slice() },
        { name: 'Прогулка', emoji: '🚶', type: 'timer', target: 20, unit: 'минут', colorHex: '#34D399', days: ALL_DAYS.slice() },
        { name: 'Витамины', emoji: '💊', type: 'check', target: 1, unit: 'раз', colorHex: '#FFC145', days: ALL_DAYS.slice() }
      ]
    },
    {
      id: 'study', title: 'Учёба', emoji: '📚',
      habits: [
        { name: 'Чтение', emoji: '📚', type: 'timer', target: 20, unit: 'минут', colorHex: '#FFC145', days: ALL_DAYS.slice() },
        { name: 'Урок языка', emoji: '✍️', type: 'timer', target: 15, unit: 'минут', colorHex: '#38BDF8', days: ALL_DAYS.slice() },
        { name: 'Конспект', emoji: '🧠', type: 'check', target: 1, unit: 'раз', colorHex: '#A78BFA', days: [0, 2, 4] },
        { name: 'Повторение', emoji: '🎯', type: 'check', target: 1, unit: 'раз', colorHex: '#F472B6', days: [0, 1, 2, 3, 4] }
      ]
    },
    {
      id: 'morning', title: 'Утро', emoji: '☀️',
      habits: [
        { name: 'Стакан воды утром', emoji: '💧', type: 'check', target: 1, unit: 'раз', colorHex: '#38BDF8', days: ALL_DAYS.slice() },
        { name: 'Зарядка утром', emoji: '💪', type: 'timer', target: 10, unit: 'минут', colorHex: '#FF8A3D', days: ALL_DAYS.slice() },
        { name: 'Душ', emoji: '🌱', type: 'check', target: 1, unit: 'раз', colorHex: '#34D399', days: ALL_DAYS.slice() },
        { name: 'Планы на день', emoji: '🧠', type: 'check', target: 1, unit: 'раз', colorHex: '#FFC145', days: ALL_DAYS.slice() }
      ]
    },
    {
      id: 'sport', title: 'Спорт', emoji: '🏃',
      habits: [
        { name: 'Тренировка', emoji: '🏃', type: 'timer', target: 30, unit: 'минут', colorHex: '#FF6B6B', days: [0, 2, 4] },
        { name: 'Растяжка', emoji: '🧘', type: 'timer', target: 10, unit: 'минут', colorHex: '#34D399', days: ALL_DAYS.slice() },
        { name: '10 000 шагов', emoji: '🚶', type: 'count', target: 10000, unit: 'шагов', colorHex: '#38BDF8', days: ALL_DAYS.slice() },
        { name: 'Отжимания', emoji: '💪', type: 'count', target: 30, unit: 'раз', colorHex: '#FF8A3D', days: [0, 1, 2, 3, 4] }
      ]
    }
  ];

  function setsView() {
    var parts = [];
    var picks = '';

    if (activeHabits().length) {
      picks = activeHabits().map(function (habit) {
        var on = picked.indexOf(habit.id) >= 0;
        return '<button class="pick' + (on ? ' is-picked' : '') + '" type="button" data-act="pick" data-id="' + habit.id + '">' +
          '<span>' + esc(habit.emoji + ' ' + habit.name) + '</span><i>✓</i></button>';
      }).join('');
    }

    parts.push(card(
      label('СВОЙ НАБОР') +
      '<input class="input" id="ownSetName" type="text" maxlength="40" placeholder="Название набора" value="' + esc(ownSetName) + '" />' +
      (picks || '<p class="hint">Сначала добавь привычки на «Сегодня» — из них собирается набор.</p>') +
      '<button class="btn btn--primary btn--wide" type="button" data-act="saveOwnSet"' +
        (!ownSetName.trim() || !picked.length ? ' disabled' : '') + '>Сохранить набор</button>' +
      '<p class="hint">' + (picked.length ? picked.length + ' ' + plural(picked.length, 'привычка', 'привычки', 'привычек') + ' выбрано' : 'Отметь привычки для набора') + '</p>'
    ));

    var activeSet = activeOwnSet();
    if (activeSet) {
      parts.push(card(
        label('В «СЕГОДНЯ»') +
        '<p class="hint">Сейчас на вкладке «Сегодня» показываются только привычки набора «' + esc(activeSet.title) + '».</p>' +
        '<button class="btn btn--ghost btn--wide" type="button" data-act="showAllHabits">Показать все привычки</button>'
      ));
    }

    state.ownSets.forEach(function (set) {
      parts.push(setCard(set, true));
    });

    BUILT_SETS.forEach(function (set) {
      parts.push(setCard(set, false));
    });

    parts.push('<p class="hint">Набор добавляется разом: у привычек уже заданы тип, цель и дни. Уже существующие не задвоятся.</p>');
    return parts.join('');
  }

  function setCard(set, own) {
    var missing = set.habits.filter(function (blueprint) {
      return !state.habits.some(function (habit) {
        return habit.name.toLowerCase() === blueprint.name.toLowerCase();
      });
    }).length;

    var preview = set.habits.slice(0, 3).map(function (blueprint) {
      return blueprint.name.toLowerCase();
    }).join(', ') + (set.habits.length > 3 ? '…' : '');

    var action = missing
      ? '<button class="btn btn--primary" type="button" data-act="addSet" data-key="' + set.id + '" data-own="' + (own ? '1' : '0') + '">' +
        (missing === set.habits.length ? 'Добавить' : 'Добавить ' + missing) + '</button>'
      : '<span class="chip">уже есть</span>';

    var isActiveSet = own && state.activeSetId === set.id;
    var filterAction = own
      ? (isActiveSet
        ? '<p class="hint">Сейчас показывается в «Сегодня»</p>'
        : '<button class="quiet" type="button" data-act="activateSet" data-key="' + set.id + '">' +
          '<span>Показывать в «Сегодня»</span><span class="chev">›</span></button>')
      : '';

    return '<article class="set-card">' +
      '<div class="set-card__head">' +
        '<span class="set-card__emoji">' + esc(set.emoji) + '</span>' +
        '<span class="set-card__titles"><strong>' + esc(set.title) + '</strong>' +
        '<small>' + set.habits.length + ' ' + plural(set.habits.length, 'привычка', 'привычки', 'привычек') + ' · ' + esc(preview) + '</small></span>' +
      '</div>' +
      '<div class="set-card__actions">' +
        action +
        '<button class="icon-btn" type="button" data-act="shareSet" data-key="' + set.id + '" data-own="' + (own ? '1' : '0') + '" aria-label="Поделиться набором">↑</button>' +
        (own ? '<button class="icon-btn" type="button" data-act="deleteSet" data-key="' + set.id + '" aria-label="Удалить набор">🗑</button>' : '') +
      '</div>' +
      filterAction +
    '</article>';
  }

  // ---- экран «План на будущее»

  function futureDayLabel(date) {
    var today = startOfDay(new Date());
    if (isSameDay(date, today)) return 'Сегодня, ' + header(date);
    if (isSameDay(date, addDays(today, 1))) return 'Завтра, ' + header(date);
    return capitalized(header(date));
  }

  function futureShortDate(date) {
    var today = startOfDay(new Date());
    if (isSameDay(date, today)) return 'Сегодня';
    if (isSameDay(date, addDays(today, 1))) return 'Завтра';
    return SHORT[weekdayIndex(date)] + ', ' + date.getDate() + ' ' + MONTHS[date.getMonth()];
  }

  function futureScopeTitle() {
    if (futureMode === 'week') return capitalized(weekTitle(startOfWeek(futureDate)));
    if (futureMode === 'month') return monthTitle(futureMonth);
    return futureDayLabel(futureDate);
  }

  function futureScopeCount() {
    if (futureMode === 'week') {
      var start = startOfWeek(futureDate);
      return futureRangeCount(start, addDays(start, 6));
    }
    if (futureMode === 'month') {
      var first = startOfMonth(futureMonth);
      return futureRangeCount(first, addDays(first, daysInMonth(first) - 1));
    }
    return futureCount(futureDate);
  }

  function futureHeaderCard() {
    var modes = [
      ['day', 'День'],
      ['week', 'Неделя'],
      ['month', 'Месяц']
    ];
    var count = futureScopeCount();

    return card(
      label('ПЛАН НА БУДУЩЕЕ') +
      '<div class="future-head"><div class="future-head__title">' + esc(futureScopeTitle()) + '</div>' +
      '<div class="hint">' + count + ' ' + plural(count, 'дело', 'дела', 'дел') + ' в плане</div></div>' +
      '<div class="seg" role="group" aria-label="Вид плана">' +
        modes.map(function (item) {
          return '<button class="seg__btn' + (futureMode === item[0] ? ' is-active' : '') + '" type="button" ' +
            'data-act="futureMode" data-mode="' + item[0] + '" aria-pressed="' + (futureMode === item[0] ? 'true' : 'false') + '">' +
            item[1] + '</button>';
        }).join('') +
      '</div>'
    );
  }

  function futureCalendarCard() {
    var start = startOfMonth(futureMonth);
    var today = startOfDay(new Date());
    var count = daysInMonth(start);
    var canPrev = start.getTime() > startOfMonth(today).getTime();
    var cells = '';

    orderedShort().forEach(function (day) {
      cells += '<div class="future-cal__weekday">' + day + '</div>';
    });

    for (var blank = 0; blank < position(start); blank += 1) {
      cells += '<div class="future-cal__cell is-empty"></div>';
    }

    for (var number = 1; number <= count; number += 1) {
      var date = addDays(start, number - 1);
      var past = date.getTime() < today.getTime();
      var planned = futureCount(date);
      var selected = isSameDay(date, futureDate);
      var classes = 'future-cal__cell' +
        (isSameDay(date, today) ? ' is-today' : '') +
        (selected ? ' is-selected' : '') +
        (past ? ' is-past' : '') +
        (planned ? ' has-plan' : '');
      var aria = header(date) + (planned ? ', ' + planned + ' ' + plural(planned, 'дело', 'дела', 'дел') : '');

      cells += '<button class="' + classes + '" type="button" data-act="futurePick" data-day="' + key(date) + '"' +
        (past ? ' disabled' : '') + ' aria-label="' + esc(aria) + '"' +
        (selected ? ' aria-pressed="true"' : ' aria-pressed="false"') + '>' +
        '<span>' + number + '</span>' +
        (planned ? '<i class="future-cal__dot" aria-hidden="true"></i>' : '') +
      '</button>';
    }

    return card(
      '<div class="nav-row">' +
        '<div><div class="label">КАЛЕНДАРЬ</div><div class="nav-row__title">' + esc(monthTitle(start)) + '</div></div>' +
        '<button type="button" data-act="futureMonthNav" data-delta="-1" aria-label="Предыдущий месяц"' + (canPrev ? '' : ' disabled') + '>‹</button>' +
        '<button type="button" data-act="futureMonthNav" data-delta="1" aria-label="Следующий месяц">›</button>' +
      '</div>' +
      '<div class="future-cal">' + cells + '</div>' +
      '<p class="hint">Точка — в этот день есть дела. Нажми день, чтобы запланировать.</p>'
    );
  }

  function futureAddRow(date, placeholder) {
    return '<div class="future__add-row">' +
      '<input class="future__new" type="text" data-future-new="' + key(date) + '" ' +
        'placeholder="' + esc(placeholder || 'Что запланировать?') + '" ' +
        'aria-label="Новое дело на ' + esc(header(date)) + '">' +
      '<button class="future__add-btn" type="button" data-act="futureAdd" data-date="' + key(date) + '" aria-label="Добавить дело">＋</button>' +
    '</div>';
  }

  function futureEditRows(date) {
    var items = futureItems(date);
    if (!items.length) {
      return '<p class="plan-empty">Пока ничего не запланировано.</p>';
    }

    return items.map(function (item) {
      return '<div class="future__row">' +
        '<input class="future__input" type="text" data-future-title="' + esc(item.id) + '" data-date="' + key(date) + '" ' +
          'value="' + esc(item.title) + '" placeholder="Дело" aria-label="Дело на ' + esc(header(date)) + '">' +
        '<button class="future__remove" type="button" data-act="futureRemove" data-id="' + esc(item.id) + '" data-date="' + key(date) + '" ' +
          'aria-label="Убрать дело «' + esc(item.title || 'Новое дело') + '»">−</button>' +
      '</div>';
    }).join('');
  }

  function futureStaticRows(date) {
    var items = futureItems(date);
    if (!items.length) return '';

    return items.map(function (item) {
      return '<div class="future__row future__row--static">' +
        '<span class="future__text">' + esc(item.title || 'Новое дело') + '</span>' +
        '<button class="future__remove" type="button" data-act="futureRemove" data-id="' + esc(item.id) + '" data-date="' + key(date) + '" ' +
          'aria-label="Убрать дело «' + esc(item.title || 'Новое дело') + '»">−</button>' +
      '</div>';
    }).join('');
  }

  function futureDayCard(date) {
    var count = futureCount(date);
    return card(
      '<div class="future-day__head"><div class="label">ДЕНЬ</div>' +
      '<span class="chip">' + count + ' ' + plural(count, 'дело', 'дела', 'дел') + '</span></div>' +
      '<div class="future-list">' + futureEditRows(date) + '</div>' +
      futureAddRow(date) +
      '<p class="hint">Дела на этот день сохраняются в файле и видны на всех устройствах через копию.</p>'
    );
  }

  function futureWeekCard() {
    var today = startOfDay(new Date());
    var start = startOfWeek(futureDate);
    var canPrev = start.getTime() > startOfWeek(today).getTime();
    var blocks = '';

    for (var index = 0; index < 7; index += 1) {
      var date = addDays(start, index);
      var past = date.getTime() < today.getTime();
      var count = futureCount(date);
      blocks += '<section class="future-day-block' + (past ? ' is-past' : '') + '">' +
        '<button class="future-day-block__head" type="button" data-act="futureOpenDay" data-day="' + key(date) + '" ' +
          'aria-label="Открыть ' + esc(header(date)) + '">' +
          '<strong>' + esc(futureShortDate(date)) + '</strong>' +
          '<span class="chip">' + count + '</span>' +
        '</button>' +
        (count
          ? '<div class="future-list">' + futureStaticRows(date) + '</div>'
          : '<p class="hint future-day-block__empty">' + (past ? 'День прошёл' : 'Свободно — можно запланировать') + '</p>') +
        (!past ? futureAddRow(date, 'Дело на этот день') : '') +
      '</section>';
    }

    return card(
      label('НЕДЕЛЯ') +
      '<div class="nav-row">' +
        '<button type="button" data-act="futureWeekNav" data-delta="-1" aria-label="Прошлая неделя"' + (canPrev ? '' : ' disabled') + '>‹</button>' +
        '<div class="nav-row__title">' + esc(capitalized(weekTitle(start))) + '</div>' +
        '<button type="button" data-act="futureWeekNav" data-delta="1" aria-label="Следующая неделя">›</button>' +
      '</div>' +
      blocks
    );
  }

  function futureMonthCard() {
    var today = startOfDay(new Date());
    var start = startOfMonth(futureMonth);
    var count = daysInMonth(start);
    var total = futureRangeCount(start, addDays(start, count - 1));
    var blocks = '';

    for (var number = 1; number <= count; number += 1) {
      var date = addDays(start, number - 1);
      if (date.getTime() < today.getTime()) continue;
      var planned = futureCount(date);
      if (!planned) continue;
      blocks += '<section class="future-month-day">' +
        '<button class="future-day-block__head" type="button" data-act="futureOpenDay" data-day="' + key(date) + '" ' +
          'aria-label="Открыть ' + esc(header(date)) + '">' +
          '<strong>' + esc(futureShortDate(date)) + '</strong>' +
          '<span class="chip">' + planned + '</span>' +
        '</button>' +
        '<div class="future-list">' + futureEditRows(date) + '</div>' +
      '</section>';
    }

    if (!blocks) {
      blocks = '<p class="plan-empty">В этом месяце пока ничего не запланировано — выбери день в календаре и добавь дело.</p>';
    }

    return card(
      '<div class="future-day__head"><div class="label">МЕСЯЦ</div>' +
      '<span class="chip">' + total + ' ' + plural(total, 'дело', 'дела', 'дел') + '</span></div>' +
      '<p class="hint">Выбранный день: ' + esc(futureDayLabel(futureDate)) + '</p>' +
      futureAddRow(futureDate, 'Дело на выбранный день') +
      blocks
    );
  }

  function futureScreen() {
    var today = startOfDay(new Date());
    if (futureDate.getTime() < today.getTime()) futureDate = today;
    if (futureMonth.getTime() < startOfMonth(today).getTime()) futureMonth = startOfMonth(today);

    var parts = [];
    parts.push(futureHeaderCard());
    parts.push(futureCalendarCard());

    if (futureMode === 'week') {
      parts.push(futureWeekCard());
    } else if (futureMode === 'month') {
      parts.push(futureMonthCard());
    } else {
      parts.push(futureDayCard(futureDate));
    }

    return parts.join('');
  }

  // ---- отрисовка маршрутов

  function screenHtml() {
    if (route.name === 'day') return dayScreen();
    if (route.name === 'habit') return habitPage();
    if (route.name === 'week') return weekView();
    if (route.name === 'month') return monthView();
    if (route.name === 'year') return yearView();
    if (route.name === 'records') return recordsView();
    if (route.name === 'cmpMonth') return compareMonthView();
    if (route.name === 'cmpWeek') return compareWeekView();
    if (route.name === 'cmpHabit') return compareHabitView();
    if (route.name === 'cmpDay') return compareDayView();
    if (route.name === 'search') return searchView();
    if (route.name === 'sets') return setsView();
    if (route.name === 'stats') return statsScreen();
    if (route.name === 'future') return futureScreen();
    return todayScreen();
  }

  function titleForRoute() {
    if (route.name === 'day') return capitalized(header(fromKey(route.day) || new Date()));
    if (route.name === 'habit') {
      var habit = state.habits.filter(function (item) { return item.id === route.id; })[0];
      return habit ? habit.name : 'Привычка';
    }
    if (route.name === 'week') return 'Итоги недели';
    if (route.name === 'month') return 'Итоги месяца';
    if (route.name === 'year') return 'Итоги года';
    if (route.name === 'records') return 'Рекорды';
    if (route.name === 'cmpMonth') return 'Сравнение месяцев';
    if (route.name === 'cmpWeek') return 'Сравнение недель';
    if (route.name === 'cmpHabit') return 'Сравнение привычек';
    if (route.name === 'cmpDay') return 'Сравнение дней';
    if (route.name === 'search') return 'Поиск';
    if (route.name === 'sets') return 'Наборы привычек';
    if (route.name === 'stats') return 'Статистика';
    if (route.name === 'future') return 'План на будущее';
    return 'Сегодня';
  }

  function eyebrowForRoute() {
    if (route.name === 'today') return 'привычки дня';
    if (route.name === 'stats') return 'календарь · серия · промежутки';
    if (route.name === 'future') return 'календарь · день · неделя · месяц';
    return 'привычки дня · назад';
  }

  function render() {
    // Правка плиток живёт только на «Сегодня».
    if (route.name !== 'today' && editMode) editMode = false;

    els.screen.innerHTML = screenHtml();
    els.title.textContent = titleForRoute();
    els.eyebrow.textContent = eyebrowForRoute();
    els.back.hidden = route.name === 'today' || (stack.length === 0 && route.name !== 'stats' && route.name !== 'future');
    // Правка плиток: подсказка с «Готово» закреплена над вкладками,
    // поэтому списку оставляем место снизу.
    document.body.classList.toggle('is-editing', editMode);

    document.querySelectorAll('.tab').forEach(function (tab) {
      var active = tab.dataset.tab === 'future'
        ? route.name === 'future'
        : (route.name === 'today' || route.name === 'day' || route.name === 'habit') === (tab.dataset.tab === 'today');
      tab.classList.toggle('is-active', active);
      if (active) {
        tab.setAttribute('aria-current', 'page');
      } else {
        tab.removeAttribute('aria-current');
      }
    });

  }

  function go(next, replace) {
    if (!replace) stack.push(route);
    route = next;
    render();
    window.scrollTo(0, 0);
  }

  function back() {
    if (route.name === 'stats' || route.name === 'future') {
      route = { name: 'today' };
      stack = [];
    } else {
      if (!stack.length) return;
      route = stack.pop();
    }
    render();
    window.scrollTo(0, 0);
  }

  // ---- редактор привычки

  function openHabitEditor(id) {
    // Правка плиток — только про порядок и удаление: в редактор так не попадаем.
    if (editMode) return;

    var existing = id ? state.habits.filter(function (item) { return item.id === id; })[0] : null;
    var draft = existing
      ? JSON.parse(JSON.stringify(existing))
      : normalizeHabit({
        name: '',
        emoji: '🎯',
        type: 'check',
        target: 1,
        unit: 'раз',
        colorHex: PALETTE[0],
        days: ALL_DAYS.slice(),
        createdAt: new Date().toISOString()
      });

    editor = { draft: draft };
    draft.pauseOn = !!existing && !!existing.pausedUntil;
    draft.pausedUntil = existing ? existing.pausedUntil : '';

    els.habitTitle.textContent = existing ? 'Изменить привычку' : 'Новая привычка';
    els.archiveBtn.hidden = !existing;
    els.deleteHabitBtn.hidden = !existing;
    els.habitBody.innerHTML = editorHtml();
    els.habitDialog.showModal();
  }

  function editorHtml() {
    var draft = editor.draft;

    var emojis = EMOJIS.map(function (emoji) {
      return '<button type="button" data-emoji="' + emoji + '"' + (draft.emoji === emoji ? ' class="is-active"' : '') + '>' + emoji + '</button>';
    }).join('');

    var types = [['check', 'Отметка'], ['count', 'Счётчик'], ['timer', 'Таймер'], ['plan', 'Планы']].map(function (item) {
      return '<button type="button" class="seg__btn' + (draft.type === item[0] ? ' is-active' : '') + '" data-type="' + item[0] + '">' + item[1] + '</button>';
    }).join('');

    var days = ALL_DAYS.map(function (index) {
      return '<button type="button" class="' + (draft.days.indexOf(index) >= 0 ? 'is-active' : '') + '" data-day="' + index + '">' + SHORT[index] + '</button>';
    }).join('');

    var rest = ALL_DAYS.map(function (index) {
      return '<button type="button" class="' + (draft.restDays.indexOf(index) >= 0 ? 'is-active' : '') + '" data-rest="' + index + '">' + SHORT[index] + '</button>';
    }).join('');

    var colors = PALETTE.map(function (color) {
      return '<button type="button" style="background:' + color + '"' + (draft.colorHex === color ? ' class="is-active"' : '') +
        ' data-color="' + color + '" aria-label="Цвет ' + color + '"></button>';
    }).join('');

    var dailyRows = '';

    if (draft.usesDailyTargets) {
      dailyRows = '<div class="target-days">' + ALL_DAYS.map(function (index) {
        var value = draft.customTargets[String(index)] || draft.target;
        return '<label class="target-days__row"><b>' + SHORT[index] + '</b>' +
          '<input class="input" type="number" min="1" inputmode="numeric" data-daily="' + index + '" value="' + value + '" />' +
          '<small>' + esc(draft.unit) + '</small></label>';
      }).join('') + '</div>';
    }

    return '<div class="field"><div class="label">НАЗВАНИЕ</div>' +
        '<input class="input" id="hzName" type="text" maxlength="40" placeholder="Например, Вода" value="' + esc(draft.name) + '" />' +
      '</div>' +
      '<div class="field"><div class="label">ИКОНКА</div>' +
        '<div class="field__row"><span class="badge" style="--tint:' + draft.colorHex + '">' + esc(draft.emoji) + '</span>' +
        '<input class="input" id="hzEmoji" type="text" maxlength="8" placeholder="Своё эмодзи" value="' + esc(draft.emoji) + '" /></div>' +
        '<p class="hint">Можно вписать или вставить любой эмодзи — он заменит выбранный из набора.</p>' +
        '<div class="emoji-row">' + emojis + '</div>' +
      '</div>' +
      '<div class="field"><div class="label">ТИП</div><div class="seg">' + types + '</div></div>' +
      (draft.type === 'plan' ? planEditorField(draft) : '') +
      '<div class="field"><div class="label">' + (draft.type === 'timer' ? 'ЦЕЛЬ, МИНУТ' : draft.type === 'plan' ? 'ДЕЛ В ПЛАНЕ' : 'ЦЕЛЬ') + '</div>' +
        '<div class="seg">' +
          '<button type="button" class="seg__btn' + (draft.usesDailyTargets ? '' : ' is-active') + '" data-mode="one">Одна цель</button>' +
          '<button type="button" class="seg__btn' + (draft.usesDailyTargets ? ' is-active' : '') + '" data-mode="days">По дням</button>' +
        '</div>' +
        (draft.usesDailyTargets ? dailyRows :
          '<div class="field__row">' +
            '<input class="input" id="hzTarget" type="number" min="1" inputmode="numeric" value="' + draft.target + '" style="width:90px" />' +
            '<input class="input" id="hzUnit" type="text" maxlength="16" placeholder="раз" value="' + esc(draft.unit) + '" />' +
          '</div>') +
      '</div>' +
      '<div class="field"><div class="label">ДНИ НЕДЕЛИ</div><div class="days">' + days + '</div></div>' +
      '<div class="field"><div class="label">ДНИ ОТДЫХА</div><div class="days days--rest">' + rest + '</div>' +
        '<p class="hint">Отмеченный день не считается пропущенным и не рвёт серию.</p></div>' +
      '<div class="field"><div class="label">ПАУЗА</div>' +
        '<label class="toggle-row"><span><strong>Поставить на паузу</strong><small>Пропадёт из «Сегодня», серия не порвётся.</small></span>' +
          '<input type="checkbox" id="hzPauseOn"' + (draft.pauseOn ? ' checked' : '') + ' /></label>' +
        (draft.pauseOn
          ? '<label class="field__row"><span>До</span><input class="input" type="date" id="hzPauseDate" value="' + esc(draft.pausedUntil) + '" /></label>'
          : '') +
      '</div>' +
      '<div class="field"><div class="label">НАПОМИНАНИЕ</div>' +
        '<div class="field__row"><input class="input" id="hzReminder" type="time" value="' + esc(draft.reminder) + '" />' +
        '<input class="input" id="hzReminderText" type="text" maxlength="60" placeholder="Свой текст" value="' + esc(draft.reminderText) + '" /></div>' +
        '<p class="hint">Пустое время — без напоминания. Пустой текст — общий: «Пора отметить». В вебе напоминание приходит, пока приложение открыто.</p>' +
      '</div>' +
      '<div class="field"><div class="label">ЦВЕТ</div><div class="palette">' + colors + '</div></div>';
  }

  function planEditorField(draft) {
    var rows = draft.tasks.map(function (task, index) {
      return '<div class="field__row plan-row">' +
        '<b class="plan-row__num">' + (index + 1) + '</b>' +
        '<input class="input" type="text" maxlength="60" data-task="' + index + '" placeholder="Например, разобрать почту" value="' + esc(task.title) + '" />' +
        '<button type="button" class="plan-row__remove" data-task-remove="' + index + '" aria-label="Убрать дело">−</button>' +
      '</div>';
    }).join('');

    return '<div class="field"><div class="label">ПЛАНЫ НА ДЕНЬ</div>' +
      (draft.tasks.length ? rows : '<p class="hint">Впиши дела на день — каждое отмечается отдельно, а привычка закроется сама, когда всё сделано.</p>') +
      '<button class="btn btn--ghost" type="button" data-task-add>Добавить дело</button>' +
      '<p class="hint">Дел в плане: ' + Math.max(1, draft.tasks.length) + '. Привычка закрывается, когда отмечены все дела дня, — или кнопкой «Выполнить».</p>' +
    '</div>';
  }

  function collectEditorText() {
    var draft = editor.draft;
    var name = document.getElementById('hzName');
    var emoji = document.getElementById('hzEmoji');
    var targetField = document.getElementById('hzTarget');
    var unit = document.getElementById('hzUnit');
    var reminder = document.getElementById('hzReminder');
    var reminderText = document.getElementById('hzReminderText');
    var pauseOn = document.getElementById('hzPauseOn');
    var pauseDate = document.getElementById('hzPauseDate');

    if (name) draft.name = name.value;
    if (emoji) draft.emoji = emoji.value;
    if (targetField) draft.target = Math.max(1, Math.round(Number(targetField.value) || draft.target));
    if (unit) draft.unit = unit.value;
    if (reminder) draft.reminder = reminder.value;
    if (reminderText) draft.reminderText = reminderText.value;
    if (pauseOn) draft.pauseOn = pauseOn.checked;
    if (pauseDate) draft.pausedUntil = pauseDate.value;

    document.querySelectorAll('[data-daily]').forEach(function (input) {
      var index = String(input.dataset.daily);
      editor.draft.customTargets[index] = Math.max(1, Math.round(Number(input.value) || editor.draft.target));
    });

    document.querySelectorAll('[data-task]').forEach(function (input) {
      var index = Number(input.dataset.task);
      if (editor.draft.tasks[index]) editor.draft.tasks[index].title = input.value;
    });
  }

  function refreshEditor() {
    collectEditorText();
    els.habitBody.innerHTML = editorHtml();
  }

  /// Число дел в плане держится по самому списку.
  function keepPlanTarget() {
    if (!editor || editor.draft.type !== 'plan') return;
    editor.draft.target = Math.max(1, editor.draft.tasks.length);
    if (editor.draft.usesDailyTargets) {
      ALL_DAYS.forEach(function (index) {
        editor.draft.customTargets[String(index)] = Math.max(1, editor.draft.tasks.length);
      });
    }
  }

  function saveHabit() {
    collectEditorText();

    var draft = editor.draft;
    var name = String(draft.name || '').trim();
    if (!name) {
      toast('Впиши название');
      return;
    }

    var habit = normalizeHabit(Object.assign({}, draft, {
      name: name,
      emoji: String(draft.emoji || '').trim() || '🎯',
      pausedUntil: draft.pauseOn ? (draft.pausedUntil || key(addDays(new Date(), 6))) : '',
      days: draft.days.length ? draft.days : ALL_DAYS.slice(),
      tasks: draft.tasks,
      updatedAt: new Date().toISOString()
    }));

    if (state.habits.some(function (item) { return item.id === habit.id; })) {
      var index = state.habits.findIndex(function (item) { return item.id === habit.id; });
      habit.order = state.habits[index].order;
      state.habits[index] = habit;
    } else {
      habit.order = state.habits.reduce(function (max, item) { return Math.max(max, item.order); }, -1) + 1;
      state.habits.push(habit);
    }

    saveNow();
    els.habitDialog.close();
    render();
    toast('Привычка сохранена');
  }

  function archiveHabit() {
    var draft = editor.draft;
    var index = state.habits.findIndex(function (item) { return item.id === draft.id; });
    if (index < 0) return;
    state.habits[index].archived = true;
    state.habits[index].updatedAt = new Date().toISOString();
    delete state.running[draft.id];
    saveNow();
    els.habitDialog.close();
    if (route.name === 'habit') back(); else render();
    toast('Привычка в архиве');
  }

  function deleteHabit() {
    var draft = editor.draft;
    askConfirm('Удалить «' + draft.name + '» вместе с историей?', 'Отметки и заметки этой привычки исчезнут из файла.', function () {
      state.habits = state.habits.filter(function (item) { return item.id !== draft.id; });
      Object.keys(state.log).forEach(function (dayKey) {
        var day = state.log[dayKey];
        var prefix = 'task.' + draft.id + '.';
        var marker = 'plan.' + draft.id + '.daily';
        Object.keys(day).forEach(function (stored) {
          if (stored === draft.id || stored === marker || stored.indexOf(prefix) === 0) delete day[stored];
        });
        if (!Object.keys(day).length) delete state.log[dayKey];
      });
      Object.keys(state.habitNotes).forEach(function (dayKey) {
        var day = state.habitNotes[dayKey];
        delete day[draft.id];
        if (!Object.keys(day).length) delete state.habitNotes[dayKey];
      });
      delete state.running[draft.id];
      saveNow();
      els.habitDialog.close();
      if (route.name === 'habit') back(); else render();
      toast('Привычка удалена');
    });
  }

  // ---- наборы: действия

  function findSet(key, own) {
    if (own === '1' || own === true) {
      return state.ownSets.filter(function (set) { return set.id === key; })[0] || null;
    }
    return BUILT_SETS.filter(function (set) { return set.id === key; })[0] || null;
  }

  function addSet(key, own) {
    var set = findSet(key, own);
    if (!set) return;

    var order = state.habits.reduce(function (max, habit) { return Math.max(max, habit.order); }, -1) + 1;
    var added = 0;

    set.habits.forEach(function (blueprint) {
      var exists = state.habits.some(function (habit) {
        return habit.name.toLowerCase() === blueprint.name.toLowerCase();
      });
      if (exists) return;

      var habit = normalizeHabit({
        name: blueprint.name,
        emoji: blueprint.emoji,
        type: blueprint.type,
        target: blueprint.target,
        unit: blueprint.unit,
        colorHex: blueprint.colorHex,
        days: blueprint.days,
        order: order,
        createdAt: new Date().toISOString()
      });
      state.habits.push(habit);
      order += 1;
      added += 1;
    });

    saveNow();
    render();
    toast(added ? 'Добавлено привычек: ' + added : 'Эти привычки уже есть');
  }

  function shareSet(key, own) {
    var set = findSet(key, own);
    if (!set) return;

    download('privychki-set-' + set.id + '.json', JSON.stringify({
      title: set.title,
      emoji: set.emoji,
      habits: set.habits.map(function (blueprint) {
        return {
          name: blueprint.name,
          emoji: blueprint.emoji,
          type: blueprint.type,
          target: blueprint.target,
          unit: blueprint.unit,
          colorHex: blueprint.colorHex,
          days: blueprint.days
        };
      })
    }, null, 2));
    toast('Набор сохранён в файл');
  }

  function deleteSet(key) {
    var set = state.ownSets.filter(function (item) { return item.id === key; })[0];
    if (!set) return;

    askConfirm('Удалить набор «' + set.title + '»?', 'Встроенные наборы остаются, привычки не меняются.', function () {
      state.ownSets = state.ownSets.filter(function (item) { return item.id !== key; });
      if (state.activeSetId === key) state.activeSetId = '';
      saveNow();
      render();
      toast('Набор удалён');
    });
  }

  function saveOwnSet() {
    var name = ownSetName.trim();
    if (!name || !picked.length) return;

    var blueprints = activeHabits().filter(function (habit) {
      return picked.indexOf(habit.id) >= 0;
    }).map(function (habit) {
      return {
        habitId: habit.id,
        name: habit.name,
        emoji: habit.emoji,
        type: habit.type,
        target: habit.target,
        unit: habit.unit,
        colorHex: habit.colorHex,
        days: habit.days.slice()
      };
    });

    if (!blueprints.length) return;

    var id = 'own-' + Date.now().toString(36);
    state.ownSets.push({ id: id, title: name, emoji: '⭐', habits: blueprints });
    state.activeSetId = id;
    ownSetName = '';
    picked = [];
    saveNow();
    render();
    toast('Набор сохранён · в «Сегодня» только выбранные');
  }

  // ---- файлы

  function download(name, text, type) {
    var blob = new Blob([text], { type: type || 'application/json' });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(function () { URL.revokeObjectURL(url); }, 3000);
  }

  function exportData() {
    saveNow();
    download('privychki-' + key(new Date()) + '.json', JSON.stringify(state, null, 2));
    status('Копия сохранена в файл');
  }

  function importData(file) {
    var reader = new FileReader();
    reader.onload = function () {
      var saved = null;
      try { saved = JSON.parse(String(reader.result || '')); } catch (e) { saved = null; }
      if (!saved || typeof saved !== 'object') {
        status('Файл не прочитан');
        return;
      }

      mergeImport(adaptImport(saved));
      saveNow();
      applyTheme();
      fillSettings();
      render();
      status('Данные загружены');
    };
    reader.readAsText(file);
  }

  /// Копия может быть и из веб-версии, и из нативного приложения.
  function adaptImport(raw) {
    var result = {
      habits: Array.isArray(raw.habits) ? raw.habits.map(normalizeHabit) : [],
      log: raw.log && typeof raw.log === 'object' ? raw.log : {},
      notes: {},
      habitNotes: {},
      running: raw.running && typeof raw.running === 'object' ? raw.running : {},
      ownSets: Array.isArray(raw.ownSets) ? raw.ownSets.map(normalizeSet) : [],
      activeSetId: typeof raw.activeSetId === 'string' ? raw.activeSetId : '',
      futurePlans: normalizeFuturePlans(raw.futurePlans),
      settings: {},
      dayFilter: ['all', 'remaining', 'done'].indexOf(raw.dayFilter) >= 0 ? raw.dayFilter : ''
    };

    var notes = raw.notes || {};
    Object.keys(notes).forEach(function (dayKey) {
      var note = notes[dayKey];
      var text = typeof note === 'string' ? note : note && note.text ? String(note.text) : '';
      if (!text.trim()) return;

      var stamp = '';
      if (raw.noteUpdatedAt && raw.noteUpdatedAt[dayKey]) stamp = raw.noteUpdatedAt[dayKey];
      if (!stamp && note && note.updatedAt) stamp = note.updatedAt;
      if (!stamp) stamp = new Date().toISOString();

      result.notes[dayKey] = { text: text, updatedAt: stamp };
    });

    var habitNotes = raw.habitNotes || {};
    Object.keys(habitNotes).forEach(function (dayKey) {
      var day = habitNotes[dayKey] || {};
      var clean = {};
      Object.keys(day).forEach(function (habitId) {
        var note = day[habitId];
        if (!note) return;
        var text = typeof note === 'string' ? note : String(note.text || '');
        if (!text.trim()) return;
        clean[habitId] = { text: text, updatedAt: (note && note.updatedAt) || new Date().toISOString() };
      });
      if (Object.keys(clean).length) result.habitNotes[dayKey] = clean;
    });

    var settings = raw.settings || {};
    if (['dark', 'light', 'system'].indexOf(settings.theme) >= 0) result.settings.theme = settings.theme;
    if (settings.weekStart === 'sunday' || settings.weekStart === 'monday') result.settings.weekStart = settings.weekStart;
    if (typeof settings.vacationUntil === 'string') result.settings.vacationUntil = settings.vacationUntil.slice(0, 10);
    if (typeof settings.notifyOn === 'boolean') result.settings.notifyOn = settings.notifyOn;

    return result;
  }

  function normalizeSet(raw) {
    raw = raw || {};
    var title = String(raw.title || '').trim() || 'Свой набор';
    var habits = (Array.isArray(raw.habits) ? raw.habits : []).map(function (blueprint) {
      var type = ['check', 'count', 'timer'].indexOf(blueprint.type) >= 0 ? blueprint.type : 'check';
      var days = Array.isArray(blueprint.days) ? blueprint.days.filter(inRange) : [];
      return {
        habitId: typeof blueprint.habitId === 'string' ? blueprint.habitId : '',
        name: String(blueprint.name || '').trim() || 'Привычка',
        emoji: blueprint.emoji || '🎯',
        type: type,
        target: Math.max(1, Math.round(Number(blueprint.target) || (type === 'count' ? 8 : type === 'timer' ? 20 : 1))),
        unit: blueprint.unit || (type === 'timer' ? 'минут' : 'раз'),
        colorHex: blueprint.colorHex || '#FF8A3D',
        days: days.length ? days : ALL_DAYS.slice()
      };
    });

    return {
      id: raw.id || 'own-' + Date.now().toString(36),
      title: title,
      emoji: raw.emoji || '⭐',
      habits: habits
    };
  }

  /// Привычки не задваиваются по названию: записи переносятся на ту же привычку.
  function mergeImport(saved) {
    var map = {};

    saved.habits.forEach(function (habit) {
      var existing = state.habits.filter(function (item) {
        return item.name.toLowerCase() === habit.name.toLowerCase();
      })[0];

      if (existing) {
        map[habit.id] = existing.id;
        return;
      }

      habit.order = state.habits.reduce(function (max, item) { return Math.max(max, item.order); }, -1) + 1;
      state.habits.push(habit);
      map[habit.id] = habit.id;
    });

    Object.keys(saved.log).forEach(function (dayKey) {
      var incoming = saved.log[dayKey] || {};
      var day = state.log[dayKey] || {};

      Object.keys(incoming).forEach(function (habitId) {
        var targetId = map[habitId] || habitId;
        var exists = state.habits.some(function (item) { return item.id === targetId; });
        if (!exists) return;
        day[targetId] = incoming[habitId];
      });

      if (Object.keys(day).length) state.log[dayKey] = day;
    });

    Object.keys(saved.notes).forEach(function (dayKey) {
      var current = state.notes[dayKey];
      var incoming = saved.notes[dayKey];
      if (!current || (incoming.updatedAt || '') > (current.updatedAt || '')) {
        state.notes[dayKey] = incoming;
      }
    });

    Object.keys(saved.habitNotes).forEach(function (dayKey) {
      var incoming = saved.habitNotes[dayKey] || {};
      var day = state.habitNotes[dayKey] || {};

      Object.keys(incoming).forEach(function (habitId) {
        day[map[habitId] || habitId] = incoming[habitId];
      });

      state.habitNotes[dayKey] = day;
    });

    Object.keys(saved.running).forEach(function (habitId) {
      state.running[map[habitId] || habitId] = saved.running[habitId];
    });

    saved.ownSets.forEach(function (set) {
      if (!set.habits.length) return;
      var exists = state.ownSets.some(function (item) {
        return item.title.toLowerCase() === set.title.toLowerCase();
      });
      if (!exists) state.ownSets.push(set);
    });

    if (saved.activeSetId && state.ownSets.some(function (set) {
      return set.id === saved.activeSetId;
    })) {
      state.activeSetId = saved.activeSetId;
    }

    if (saved.futurePlans) {
      Object.keys(saved.futurePlans).forEach(function (dayKey) {
        var existing = state.futurePlans[dayKey] || [];
        var titles = {};
        existing.forEach(function (item) { titles[item.title.toLowerCase()] = true; });
        saved.futurePlans[dayKey].forEach(function (item) {
          if (!item.title || titles[item.title.toLowerCase()]) return;
          existing.push(item);
          titles[item.title.toLowerCase()] = true;
        });
        if (existing.length) state.futurePlans[dayKey] = existing;
      });
    }

    if (saved.settings.theme) state.settings.theme = saved.settings.theme;
    if (saved.settings.weekStart) state.settings.weekStart = saved.settings.weekStart;
    if (typeof saved.settings.vacationUntil === 'string') state.settings.vacationUntil = saved.settings.vacationUntil;
    if (typeof saved.settings.notifyOn === 'boolean') state.settings.notifyOn = saved.settings.notifyOn;
    if (saved.dayFilter) state.dayFilter = saved.dayFilter;

    state.settings.seeded = true;
  }

  function exportCSV() {
    var header = ['Дата', 'Привычка', 'Значение', 'Цель', 'Выполнено', 'Заметка'];
    var keys = {};
    Object.keys(state.log).forEach(function (dayKey) { keys[dayKey] = 1; });
    Object.keys(state.habitNotes).forEach(function (dayKey) { keys[dayKey] = 1; });

    var lines = [header.map(csvField).join(';')];

    Object.keys(keys).sort().forEach(function (dayKey) {
      var date = fromKey(dayKey);
      if (!date) return;
      var day = state.log[dayKey] || {};
      var notes = state.habitNotes[dayKey] || {};

      activeHabits().forEach(function (habit) {
        var entry = day[habit.id];
        var note = notes[habit.id] ? String(notes[habit.id].text || '').trim() : '';
        var planDone = habit.type === 'plan' ? planCount(habit, date) : 0;
        if (!entry && !note && !planDone) return;

        var stored = habit.type === 'plan' ? planDone : (entry ? Number(entry.value) || 0 : 0);
        var row = [
          dayKey,
          habit.name,
          numberText(habit, stored),
          String(target(habit, date)),
          isDone(habit, date) ? 'да' : 'нет',
          note
        ];
        lines.push(row.map(csvField).join(';'));
      });
    });

    download('privychki-' + key(new Date()) + '.csv', '\ufeff' + lines.join('\r\n'), 'text/csv;charset=utf-8');
    status('Таблица сохранена в файл');
  }

  function numberText(habit, raw) {
    var value = habit.type === 'timer' ? raw / 60 : raw;
    if (value === Math.round(value)) return String(Math.round(value));
    return value.toFixed(1);
  }

  function csvField(text) {
    var value = String(text == null ? '' : text);
    if (value.indexOf(';') >= 0 || value.indexOf('"') >= 0 || value.indexOf('\n') >= 0) {
      return '"' + value.replace(/"/g, '""') + '"';
    }
    return value;
  }

  // ---- тема, всплывающие сообщения

  function applyTheme() {
    var theme = state.settings.theme;
    var resolved = theme;

    if (theme === 'system') {
      resolved = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
    }

    document.documentElement.setAttribute('data-theme', resolved);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', resolved === 'light' ? '#FDFAF6' : '#0D0C0B');

    document.querySelectorAll('#themeSeg [data-theme-value]').forEach(function (button) {
      button.classList.toggle('is-active', button.dataset.themeValue === theme);
    });
  }

  var toastTimer = 0;

  function toast(text) {
    els.toast.textContent = text;
    els.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { els.toast.hidden = true; }, 2400);
  }

  function status(text) {
    if (!els.settingsStatus) return;
    els.settingsStatus.textContent = text;
  }

  function askConfirm(title, text, action) {
    els.confirmTitle.textContent = title;
    els.confirmText.textContent = text || '';
    confirmAction = action;
    els.confirm.showModal();
  }

  // ---- Выполнить: закрывает привычку как выполненную на этот день

  function completeHabit(habit, date) {
    var when = date || new Date();
    var limit = Math.max(1, Math.round(target(habit, when)));
    var partial = false;

    if (habit.type === 'timer') {
      // Запущенный таймер сначала закрываем, чтобы его минуты не потерялись.
      if (state.running[habit.id]) stopTimer(habit, when);
      var timerStored = value(habit, when);
      var timerGoal = limit * 60;
      if (timerStored > 0 && timerStored < timerGoal) {
        setValue(habit, when, timerStored, true);
        partial = true;
      } else {
        setValue(habit, when, timerGoal, false);
      }
    } else if (habit.type === 'plan') {
      // Все дела именно этого дня отмечаются разом.
      var dayKey = key(when);
      var day = ensureDailyPlan(habit, when);
      var stamp = new Date().toISOString();
      dailyPlanEntries(habit, when).forEach(function (task) {
        task.entry.value = 1;
        task.entry.updatedAt = stamp;
        day[task.key] = task.entry;
      });
      state.log[dayKey] = day;
      setValue(habit, when, target(habit, when), false);
    } else if (habit.type === 'count') {
      var countStored = value(habit, when);
      if (countStored > 0 && countStored < limit) {
        setValue(habit, when, countStored, true);
        partial = true;
      } else {
        setValue(habit, when, limit, false);
      }
    } else {
      setValue(habit, when, limit, false);
    }

    save();
    haptic();
    render();
    if (partial) {
      if (habit.type === 'timer') {
        toast('Закрыто · ' + minutes(value(habit, when)) + ' из ' + limit + ' ' + habit.unit);
      } else {
        toast('Закрыто · ' + Math.round(value(habit, when)) + ' из ' + limit + ' ' + habit.unit);
      }
    } else {
      toast('Выполнено · ' + subtitle(habit, when));
    }
  }

  function openTimerDialog(habit, date) {
    var dialog = document.getElementById('timerDialog');
    var minutesInput = document.getElementById('timerMinutes');
    var secondsInput = document.getElementById('timerSeconds');
    if (!dialog || !minutesInput || !secondsInput) return;

    var when = date || new Date();
    var total = state.running[habit.id] && isSameDay(when, new Date()) ? elapsed(habit) : value(habit, when);
    total = Math.max(0, Math.floor(total));

    timerEdit = { habit: habit, date: when };
    document.getElementById('timerDialogTitle').textContent = 'Время вручную · ' + habit.name;
    document.getElementById('timerDialogHint').textContent =
      'Цель дня — ' + target(habit, when) + ' ' + habit.unit + '. Впиши, сколько уже прошло; таймер не запускается.';
    minutesInput.value = Math.floor(total / 60);
    secondsInput.value = total % 60;
    dialog.showModal();
  }

  function saveTimerDialog() {
    if (!timerEdit) return;
    var minutesInput = document.getElementById('timerMinutes');
    var secondsInput = document.getElementById('timerSeconds');
    var dialog = document.getElementById('timerDialog');
    if (!minutesInput || !secondsInput) return;

    var minutes = Math.max(0, Math.floor(Number(minutesInput.value) || 0));
    var seconds = Math.min(59, Math.max(0, Math.floor(Number(secondsInput.value) || 0)));
    var goal = Math.max(1, Math.round(target(timerEdit.habit, timerEdit.date))) * 60;
    var total = Math.min(goal, minutes * 60 + seconds);

    if (state.running[timerEdit.habit.id]) {
      stopTimer(timerEdit.habit, timerEdit.date);
    }
    setValue(timerEdit.habit, timerEdit.date, total, false);
    saveNow();
    if (dialog && dialog.open) dialog.close();
    render();
    haptic();
    toast(isDone(timerEdit.habit, timerEdit.date)
      ? 'Выполнено · ' + subtitle(timerEdit.habit, timerEdit.date)
      : 'Время сохранено · ' + subtitle(timerEdit.habit, timerEdit.date));
    timerEdit = null;
  }

  function reopenHabit(habit, date) {
    var when = date || new Date();
    setValue(habit, when, value(habit, when), false);
    save();
    haptic();
    render();
    toast('Привычка снова открыта');
  }

  // ---- события

  function onClick(event) {
    var target = event.target.closest ? event.target.closest('[data-act]') : null;
    if (!target) return;

    if (suppressClick) {
      suppressClick = false;
      event.preventDefault();
      return;
    }

    var act = target.dataset.act;
    var now = new Date();

    if (act === 'open') {
      openView(target.dataset.view, target.dataset);
      return;
    }

    if (act === 'editDone') {
      editMode = false;
      haptic();
      render();
      return;
    }

    if (act === 'removeHabit') {
      var victim = state.habits.filter(function (item) { return item.id === target.dataset.id; })[0];
      if (victim) removeHabit(victim);
      return;
    }

    if (act === 'move') {
      moveTile(target.dataset.id, Number(target.dataset.delta));
      return;
    }

    if (act === 'filter') {
      state.dayFilter = target.dataset.filter;
      save();
      render();
      return;
    }

    if (act === 'complete') {
      var completeItem = state.habits.filter(function (item) { return item.id === target.dataset.id; })[0];
      if (!completeItem) return;
      completeHabit(completeItem, fromKey(target.dataset.date) || new Date());
      return;
    }

    if (act === 'reopen') {
      var reopenItem = state.habits.filter(function (item) { return item.id === target.dataset.id; })[0];
      if (!reopenItem) return;
      reopenHabit(reopenItem, fromKey(target.dataset.date) || new Date());
      return;
    }

    if (act === 'timerEdit') {
      var timerEditHabit = state.habits.filter(function (item) { return item.id === target.dataset.id; })[0];
      if (!timerEditHabit) return;
      openTimerDialog(timerEditHabit, fromKey(target.dataset.date) || now);
      return;
    }

    if (act === 'planAdd') {
      var planToAdd = state.habits.filter(function (item) { return item.id === target.dataset.id; })[0];
      var addDate = fromKey(target.dataset.date) || new Date();
      if (!planToAdd || !isSameDay(addDate, new Date())) return;
      addPlanTask(planToAdd, addDate);
      haptic();
      render();
      return;
    }

    if (act === 'planRemove') {
      var planToEdit = state.habits.filter(function (item) { return item.id === target.dataset.id; })[0];
      var removeDate = fromKey(target.dataset.date) || new Date();
      var removeItem = planToEdit && planItems(planToEdit, removeDate)[Number(target.dataset.index)];
      if (!planToEdit || !removeItem || !isSameDay(removeDate, new Date())) return;
      removePlanTask(planToEdit, removeItem.id, removeDate);
      haptic();
      render();
      return;
    }

    if (act === 'planTask') {
      var planItem = state.habits.filter(function (item) { return item.id === target.dataset.id; })[0];
      if (!planItem) return;
      var planDate = fromKey(target.dataset.date) || new Date();
      togglePlanTask(planItem, planDate, Number(target.dataset.index));
      haptic();
      render();
      if (isDone(planItem, planDate)) toast('«' + planItem.name + '» закрыта — все дела готовы');
      return;
    }

    if (act === 'toggle' || act === 'step' || act === 'timer') {
      var habit = state.habits.filter(function (item) { return item.id === target.dataset.id; })[0];
      if (!habit) return;

      var actingDate = route.name === 'day' ? (fromKey(route.day) || now) : now;

      if (act === 'toggle') toggle(habit, actingDate);
      if (act === 'step') step(habit, Number(target.dataset.delta) || 1, actingDate);
      if (act === 'timer') {
        if (state.running[habit.id]) stopTimer(habit, actingDate); else startTimer(habit, actingDate);
        save();
      }
      render();
      return;
    }

    if (act === 'habit') {
      if (editMode) return;
      go({ name: 'habit', id: target.dataset.id });
      return;
    }

    if (act === 'addHabit') { openHabitEditor(null); return; }
    if (act === 'editHabit') { openHabitEditor(target.dataset.id); return; }

    if (act === 'week') {
      var start = addDays(fromKey(route.week) || startOfWeek(now), 7 * Number(target.dataset.delta));
      go({ name: 'week', week: key(start) }, true);
      return;
    }

    if (act === 'monthNav') {
      var monthDate = shiftMonth(fromKey(route.month) || startOfMonth(now), Number(target.dataset.delta));
      go({ name: 'month', month: key(monthDate) }, true);
      return;
    }

    if (act === 'month') {
      monthStart = shiftMonth(monthStart, Number(target.dataset.delta));
      render();
      return;
    }

    if (act === 'yearNav') {
      yearValue = (Number(route.year) || now.getFullYear()) + Number(target.dataset.delta);
      go({ name: 'year', year: yearValue }, true);
      return;
    }

    if (act === 'cmpMonth') {
      if (target.dataset.side === 'left') {
        cmpLeftMonth = shiftMonth(cmpLeftMonth, Number(target.dataset.delta));
      } else {
        cmpRightMonth = shiftMonth(cmpRightMonth, Number(target.dataset.delta));
      }
      go({ name: 'cmpMonth', left: key(cmpLeftMonth), right: key(cmpRightMonth) }, true);
      return;
    }

    if (act === 'cmpWeek') {
      if (target.dataset.side === 'left') {
        cmpLeftWeek = addDays(cmpLeftWeek, 7 * Number(target.dataset.delta));
      } else {
        cmpRightWeek = addDays(cmpRightWeek, 7 * Number(target.dataset.delta));
      }
      go({ name: 'cmpWeek', left: key(cmpLeftWeek), right: key(cmpRightWeek) }, true);
      return;
    }

    if (act === 'cmpHabit') {
      shiftCompareHabit(target.dataset.side, Number(target.dataset.delta));
      return;
    }

    if (act === 'cmpDay') {
      if (target.dataset.side === 'left') {
        cmpLeftDay = addDays(cmpLeftDay, Number(target.dataset.delta));
      } else {
        cmpRightDay = addDays(cmpRightDay, Number(target.dataset.delta));
      }
      go({ name: 'cmpDay', left: key(cmpLeftDay), right: key(cmpRightDay) }, true);
      return;
    }

    if (act === 'install') {
      if (installEvent) {
        installEvent.prompt();
        installEvent = null;
        render();
      }
      return;
    }

    if (act === 'habitMonth') {
      var base = startOfMonth(fromKey(route.month) || new Date());
      var habitMonth = shiftMonth(base, Number(target.dataset.delta));
      go({ name: 'habit', id: target.dataset.id, month: key(habitMonth) }, true);
      return;
    }

    if (act === 'pauseOff') {
      var paused = state.habits.filter(function (item) { return item.id === target.dataset.id; })[0];
      if (!paused) return;
      paused.pausedUntil = '';
      paused.updatedAt = new Date().toISOString();
      saveNow();
      render();
      toast('Привычка снова в деле');
      return;
    }

    if (act === 'futureMode') {
      futureMode = ['day', 'week', 'month'].indexOf(target.dataset.mode) >= 0 ? target.dataset.mode : 'day';
      futureMonth = startOfMonth(futureDate);
      render();
      return;
    }

    if (act === 'futurePick') {
      var pickedDate = fromKey(target.dataset.day);
      if (!pickedDate || pickedDate.getTime() < startOfDay(now).getTime()) return;
      futureDate = pickedDate;
      futureMonth = startOfMonth(pickedDate);
      render();
      return;
    }

    if (act === 'futureMonthNav') {
      var nextMonth = shiftMonth(futureMonth, Number(target.dataset.delta));
      if (nextMonth.getTime() < startOfMonth(startOfDay(now)).getTime()) return;
      futureMonth = nextMonth;
      if (startOfMonth(futureDate).getTime() !== nextMonth.getTime()) {
        futureDate = nextMonth.getTime() <= startOfMonth(startOfDay(now)).getTime() ? startOfDay(now) : nextMonth;
      }
      render();
      return;
    }

    if (act === 'futureWeekNav') {
      var weekStart = startOfWeek(futureDate);
      var targetWeek = addDays(weekStart, 7 * Number(target.dataset.delta));
      if (targetWeek.getTime() < startOfWeek(startOfDay(now)).getTime()) return;
      futureDate = targetWeek.getTime() < startOfDay(now).getTime() ? startOfDay(now) : targetWeek;
      futureMonth = startOfMonth(futureDate);
      render();
      return;
    }

    if (act === 'futureOpenDay') {
      var openedDate = fromKey(target.dataset.day);
      if (!openedDate) return;
      futureDate = openedDate;
      futureMonth = startOfMonth(openedDate);
      futureMode = 'day';
      render();
      window.scrollTo(0, 0);
      return;
    }

    if (act === 'futureAdd') {
      var futureDateForAdd = fromKey(target.dataset.date);
      var addRow = target.closest ? target.closest('.future__add-row') : null;
      var newInput = addRow ? addRow.querySelector('.future__new') : null;
      if (!futureDateForAdd || !newInput) return;
      if (!futureAdd(futureDateForAdd, newInput.value)) {
        if (!newInput.value.trim()) newInput.focus();
        return;
      }
      newInput.value = '';
      haptic();
      render();
      toast('Дело запланировано');
      return;
    }

    if (act === 'futureRemove') {
      var futureDateForRemove = fromKey(target.dataset.date);
      if (!futureDateForRemove || !target.dataset.id) return;
      futureRemove(futureDateForRemove, target.dataset.id);
      haptic();
      render();
      toast('Дело убрано');
      return;
    }

    if (act === 'pick') {
      var pickedId = target.dataset.id;
      var at = picked.indexOf(pickedId);
      if (at >= 0) picked.splice(at, 1); else picked.push(pickedId);
      render();
      return;
    }

    if (act === 'saveOwnSet') { saveOwnSet(); return; }
    if (act === 'activateSet') {
      var activateKey = target.dataset.key;
      if (state.ownSets.some(function (set) { return set.id === activateKey; })) {
        state.activeSetId = activateKey;
        saveNow();
        haptic();
        render();
        toast('В «Сегодня» только выбранные привычки');
      }
      return;
    }
    if (act === 'showAllHabits') {
      state.activeSetId = '';
      saveNow();
      haptic();
      render();
      toast('Показаны все привычки');
      return;
    }
    if (act === 'addSet') { addSet(target.dataset.key, target.dataset.own); return; }
    if (act === 'shareSet') { shareSet(target.dataset.key, target.dataset.own); return; }
    if (act === 'deleteSet') { deleteSet(target.dataset.key); return; }
  }

  function openView(view, data) {
    if (!view) return;

    if (view === 'day') {
      go({ name: 'day', day: data.day || key(new Date()) });
      return;
    }
    if (view === 'habit') {
      go({ name: 'habit', id: data.id });
      return;
    }
    if (view === 'month') {
      go({ name: 'month', month: data.month || key(startOfMonth(new Date())) });
      return;
    }
    if (view === 'year') {
      go({ name: 'year', year: Number(data.year) || new Date().getFullYear() });
      return;
    }
    if (view === 'cmpMonth') {
      go({ name: 'cmpMonth', left: key(cmpLeftMonth), right: key(cmpRightMonth) });
      return;
    }
    if (view === 'cmpWeek') {
      go({ name: 'cmpWeek', left: key(cmpLeftWeek), right: key(cmpRightWeek) });
      return;
    }
    if (view === 'cmpHabit') {
      go({ name: 'cmpHabit' });
      return;
    }
    if (view === 'cmpDay') {
      go({ name: 'cmpDay', left: key(cmpLeftDay), right: key(cmpRightDay) });
      return;
    }
    if (view === 'search') {
      searchQuery = '';
      go({ name: 'search' });
      return;
    }
    if (view === 'sets') {
      go({ name: 'sets' });
      return;
    }

    go({ name: view });
  }

  function shiftCompareHabit(side, delta) {
    var habits = activeHabits();
    if (habits.length < 2) return;

    var left = habits.filter(function (habit) { return habit.id === cmpLeftHabit; })[0] || habits[0];
    var right = habits.filter(function (habit) { return habit.id === cmpRightHabit && habit.id !== left.id; })[0] ||
      habits.filter(function (habit) { return habit.id !== left.id; })[0];

    var list = side === 'left' ? left : right;
    var index = habits.indexOf(list);
    var next = (index + (delta >= 0 ? 1 : -1) + habits.length) % habits.length;
    var other = side === 'left' ? right : left;

    if (habits[next].id === other.id) {
      next = (next + (delta >= 0 ? 1 : -1) + habits.length) % habits.length;
    }

    if (side === 'left') {
      cmpLeftHabit = habits[next].id;
    } else {
      cmpRightHabit = habits[next].id;
    }

    render();
  }

  function onInput(event) {
    var target = event.target;

    if (target.id === 'searchInput') {
      searchQuery = target.value;
      var results = document.getElementById('searchResults');
      if (results) results.innerHTML = searchResults();
      return;
    }

    if (target.id === 'ownSetName') {
      ownSetName = target.value;
      var saveButton = document.querySelector('[data-act="saveOwnSet"]');
      if (saveButton) saveButton.disabled = !ownSetName.trim() || !picked.length;
      return;
    }

    if (target.dataset && target.dataset.futureTitle) {
      var futureDateForTitle = fromKey(target.dataset.date) || new Date();
      futureRename(futureDateForTitle, target.dataset.futureTitle, target.value);
      var futureRow = target.closest('.future__row');
      var futureRemoveButton = futureRow && futureRow.querySelector('.future__remove');
      if (futureRemoveButton) {
        futureRemoveButton.setAttribute('aria-label', 'Убрать дело «' + (target.value.trim() || 'Новое дело') + '»');
      }
      return;
    }

    if (target.dataset && target.dataset.planTitle) {
      var planHabit = state.habits.filter(function (item) { return item.id === target.dataset.planTitle; })[0];
      var planDate = fromKey(target.dataset.date) || new Date();
      if (planHabit && isSameDay(planDate, new Date())) {
        updatePlanTask(planHabit, target.dataset.planId, target.value, planDate);
      }

      var planRow = target.closest('.plan__row');
      var taskLabel = target.value.trim() || 'Новое дело';
      var checkbox = planRow && planRow.querySelector('.plan__check');
      var removeButton = planRow && planRow.querySelector('.plan__remove');
      if (checkbox) {
        checkbox.setAttribute('aria-label', (checkbox.classList.contains('is-done') ? 'Снять отметку: ' : 'Отметить: ') + taskLabel);
      }
      if (removeButton) removeButton.setAttribute('aria-label', 'Убрать дело «' + taskLabel + '»');
      return;
    }

    if (target.dataset && target.dataset.habitNote) {
      autoGrow(target);
      var habitId = target.dataset.habitNote;
      var habitDate = fromKey(route.day) || new Date();
      var habit = state.habits.filter(function (item) { return item.id === habitId; })[0];
      if (habit) setHabitNote(habit, habitDate, target.value);
      return;
    }

    if (target.dataset && target.dataset.dayNote) {
      autoGrow(target);
      var noteDay = fromKey(target.dataset.dayNote) || new Date();
      setDayNote(noteDay, target.value);
      var stateLabel = target.parentElement.querySelector('.note__state');
      if (stateLabel) stateLabel.textContent = target.value.trim() ? 'сохранено' : '';
    }
  }

  function autoGrow(area) {
    area.style.height = 'auto';
    area.style.height = Math.min(120, Math.max(18, area.scrollHeight)) + 'px';
  }

  function onEditorClick(event) {
    if (!editor) return;

    var addTask = event.target.closest ? event.target.closest('[data-task-add]') : null;
    if (addTask) {
      collectEditorText();
      editor.draft.tasks.push({ id: uid(), title: '' });
      keepPlanTarget();
      els.habitBody.innerHTML = editorHtml();
      return;
    }

    var removeTask = event.target.closest ? event.target.closest('[data-task-remove]') : null;
    if (removeTask) {
      collectEditorText();
      editor.draft.tasks.splice(Number(removeTask.dataset.taskRemove), 1);
      keepPlanTarget();
      els.habitBody.innerHTML = editorHtml();
      return;
    }

    var target = event.target.closest ? event.target.closest('[data-emoji],[data-type],[data-mode],[data-day],[data-rest],[data-color]') : null;
    if (!target) return;

    collectEditorText();
    var draft = editor.draft;

    if (target.dataset.emoji) {
      draft.emoji = target.dataset.emoji;
    } else if (target.dataset.type) {
      draft.type = target.dataset.type;
      draft.unit = draft.type === 'timer' ? 'минут' : draft.type === 'plan' ? 'дел' : 'раз';
      draft.target = draft.type === 'check' ? 1 : draft.type === 'timer' ? 20 : draft.type === 'plan' ? Math.max(1, draft.tasks.length) : 8;
    } else if (target.dataset.mode) {
      draft.usesDailyTargets = target.dataset.mode === 'days';
      if (draft.usesDailyTargets) {
        ALL_DAYS.forEach(function (index) {
          if (!draft.customTargets[String(index)]) draft.customTargets[String(index)] = draft.target;
        });
      }
    } else if (target.dataset.day !== undefined) {
      var dayIndex = Number(target.dataset.day);
      var dayAt = draft.days.indexOf(dayIndex);
      if (dayAt >= 0) {
        if (draft.days.length > 1) draft.days.splice(dayAt, 1);
      } else {
        draft.days.push(dayIndex);
        draft.days.sort();
      }
    } else if (target.dataset.rest !== undefined) {
      var restIndex = Number(target.dataset.rest);
      var restAt = draft.restDays.indexOf(restIndex);
      if (restAt >= 0) draft.restDays.splice(restAt, 1);
      else draft.restDays.push(restIndex);
      draft.restDays.sort();
    } else if (target.dataset.color) {
      draft.colorHex = target.dataset.color;
    }

    els.habitBody.innerHTML = editorHtml();
  }

  function onEditorChange(event) {
    if (!editor) return;
    var target = event.target;
    if (target.id !== 'hzPauseOn') return;

    collectEditorText();
    editor.draft.pauseOn = target.checked;
    if (target.checked && !editor.draft.pausedUntil) {
      editor.draft.pausedUntil = key(addDays(new Date(), 6));
    }
    refreshEditor();
  }

  // ---- перетаскивание и правка плиток «Сегодня»

  var dragId = null;

  /// Долгое нажатие на плитку включает режим правки: перестановка и удаление.
  function onPressStart(event) {
    var tile = event.target.closest ? event.target.closest('[data-tile]') : null;
    if (!tile || editMode) return;
    if (event.target.closest('[data-act="toggle"],[data-act="step"],[data-act="timer"],[data-act="timerEdit"],[data-act="complete"],[data-act="reopen"],[data-act="planTask"],[data-act="planAdd"],[data-act="planRemove"],[data-act="removeHabit"],.plan__input,.note-line')) return;
    if (!isSameDay(fromKey(route.day) || new Date(), new Date())) return;
    if (route.name !== 'today') return;

    pressStart = { x: event.clientX || 0, y: event.clientY || 0 };
    clearTimeout(pressTimer);
    pressTimer = setTimeout(function () {
      pressTimer = 0;
      pressStart = null;
      editMode = true;
      suppressClick = true;
      setTimeout(function () { suppressClick = false; }, 500);
      haptic();
      render();
    }, 480);
  }

  function onPressMove(event) {
    if (!pressTimer || !pressStart) return;
    var dx = Math.abs((event.clientX || 0) - pressStart.x);
    var dy = Math.abs((event.clientY || 0) - pressStart.y);
    if (dx > 10 || dy > 10) {
      clearTimeout(pressTimer);
      pressTimer = 0;
      pressStart = null;
    }
  }

  function onPressEnd() {
    if (!pressTimer) return;
    clearTimeout(pressTimer);
    pressTimer = 0;
    pressStart = null;
  }

  /// Сдвинуть плитку вверх или вниз внутри её группы.
  function moveTile(id, delta) {
    var habit = state.habits.filter(function (item) { return item.id === id; })[0];
    if (!habit) return;

    var ordered = state.habits.slice().sort(function (a, b) { return a.order - b.order; });
    var from = ordered.findIndex(function (item) { return item.id === id; });
    if (from < 0) return;

    var step = delta >= 0 ? 1 : -1;
    var to = from + step;
    for (var guard = 0; guard < ordered.length; guard += 1) {
      if (to < 0 || to >= ordered.length) return;
      if (partOf(ordered[to]) === partOf(habit)) break;
      to += step;
    }
    if (to < 0 || to >= ordered.length) return;

    var item = ordered.splice(from, 1)[0];
    ordered.splice(to, 0, item);
    ordered.forEach(function (entry, index) {
      entry.order = index;
      entry.updatedAt = new Date().toISOString();
    });

    saveNow();
    haptic();
    render();
  }

  function onDragStart(event) {
    var card = event.target.closest ? event.target.closest('[data-drag]') : null;
    if (!card) return;
    if (event.target.closest('.note-line')) {
      event.preventDefault();
      return;
    }
    dragId = card.dataset.drag;
    if (event.dataTransfer) {
      event.dataTransfer.setData('text/plain', dragId);
      event.dataTransfer.effectAllowed = 'move';
    }
  }

  function onDragOver(event) {
    var card = event.target.closest ? event.target.closest('[data-drag]') : null;
    if (card) event.preventDefault();
  }

  function onDrop(event) {
    var card = event.target.closest ? event.target.closest('[data-drag]') : null;
    if (!card || !dragId || card.dataset.drag === dragId) return;
    event.preventDefault();

    var dragged = state.habits.filter(function (habit) { return habit.id === dragId; })[0];
    var target = state.habits.filter(function (habit) { return habit.id === card.dataset.drag; })[0];
    dragId = null;

    if (!dragged || !target) return;
    if (partOf(dragged) !== partOf(target)) return;

    var ordered = state.habits.slice().sort(function (a, b) { return a.order - b.order; });
    var from = ordered.findIndex(function (habit) { return habit.id === dragged.id; });
    var to = ordered.findIndex(function (habit) { return habit.id === target.id; });
    if (from < 0 || to < 0) return;

    var item = ordered.splice(from, 1)[0];
    ordered.splice(to, 0, item);
    ordered.forEach(function (habit, index) { habit.order = index; });
    save();
    render();
  }

  // ---- напоминания в вебе

  function notifyStatus() {
    var label = document.getElementById('notifyStatus');
    if (!label) return;

    if (!('Notification' in window)) {
      label.textContent = 'Этот браузер не умеет уведомления.';
      return;
    }

    if (Notification.permission === 'granted') {
      label.textContent = state.settings.notifyOn
        ? 'Разрешение есть — напоминания приходят, пока приложение открыто.'
        : 'Разрешение есть — включи переключатель.';
      return;
    }

    if (Notification.permission === 'denied') {
      label.textContent = 'Уведомления запрещены в настройках браузера.';
      return;
    }

    label.textContent = 'Разрешение спросим при включении.';
  }

  function checkReminders() {
    if (!state.settings.notifyOn) return;
    if (!('Notification' in window) || Notification.permission !== 'granted') return;

    var now = new Date();
    if (isVacation(now)) return;

    var stamp = pad(now.getHours()) + ':' + pad(now.getMinutes());
    var dayKey = key(now);

    activeHabits().forEach(function (habit) {
      if (!habit.reminder || habit.reminder !== stamp) return;
      if (!runs(habit, now) || isResting(habit, now)) return;

      var firedKey = dayKey + ' ' + stamp;
      if (notifyFired[habit.id] === firedKey) return;
      notifyFired[habit.id] = firedKey;

      try {
        new Notification(habit.emoji + ' ' + habit.name, {
          body: habit.reminderText || 'Пора отметить — сделано?',
          tag: 'habit-' + habit.id
        });
      } catch (e) {}
    });

    Object.keys(notifyFired).forEach(function (id) {
      if (notifyFired[id].slice(0, 10) !== dayKey) delete notifyFired[id];
    });
  }

  // ---- запуск

  function bindChrome() {
    document.getElementById('gearBtn').addEventListener('click', function () {
      fillSettings();
      els.settings.showModal();
    });

    document.getElementById('backBtn').addEventListener('click', back);

    document.querySelectorAll('.tab').forEach(function (tab) {
      tab.addEventListener('click', function () {
        stack = [];
        route = { name: tab.dataset.tab || 'today' };
        render();
        window.scrollTo(0, 0);
      });
    });

    document.querySelectorAll('[data-close]').forEach(function (button) {
      button.addEventListener('click', function () {
        var dialog = button.closest('dialog');
        if (dialog) dialog.close();
      });
    });

    document.getElementById('confirmOk').addEventListener('click', function () {
      var action = confirmAction;
      confirmAction = null;
      els.confirm.close();
      if (action) action();
    });

    var backupDialog = document.getElementById('backupDialog');
    if (backupDialog) {
      backupDialog.addEventListener('cancel', function (event) {
        // Без выбора копию не трогаем: при следующем открытии спросим снова.
        event.preventDefault();
      });
    }
    var backupRestoreBtn = document.getElementById('backupRestoreBtn');
    if (backupRestoreBtn) backupRestoreBtn.addEventListener('click', restoreBackup);
    var backupKeepBtn = document.getElementById('backupKeepBtn');
    if (backupKeepBtn) backupKeepBtn.addEventListener('click', keepCurrentBackup);

    var timerSaveBtn = document.getElementById('timerSaveBtn');
    if (timerSaveBtn) timerSaveBtn.addEventListener('click', saveTimerDialog);
    var timerDialog = document.getElementById('timerDialog');
    if (timerDialog) {
      timerDialog.addEventListener('keydown', function (event) {
        if (event.key !== 'Enter' || !event.target || event.target.tagName !== 'INPUT') return;
        event.preventDefault();
        saveTimerDialog();
      });
    }

    els.screen.addEventListener('click', onClick);
    els.screen.addEventListener('keydown', function (event) {
      if (event.key !== 'Enter' || !event.target.dataset || !event.target.dataset.futureNew) return;
      event.preventDefault();
      var row = event.target.closest('.future__add-row');
      var button = row && row.querySelector('.future__add-btn');
      if (button) button.click();
    });
    els.screen.addEventListener('input', onInput);
    els.screen.addEventListener('change', onInput);
    els.screen.addEventListener('dragstart', onDragStart);
    els.screen.addEventListener('dragover', onDragOver);
    els.screen.addEventListener('drop', onDrop);
    els.screen.addEventListener('pointerdown', onPressStart);
    els.screen.addEventListener('pointermove', onPressMove);
    els.screen.addEventListener('pointerup', onPressEnd);
    els.screen.addEventListener('pointercancel', onPressEnd);
    els.screen.addEventListener('contextmenu', function (event) {
      // Долгое нажатие на телефоне не должно открывать меню браузера.
      var tile = event.target.closest ? event.target.closest('[data-tile]') : null;
      if (tile && editMode) event.preventDefault();
    });

    window.addEventListener('beforeinstallprompt', function (event) {
      event.preventDefault();
      installEvent = event;
      render();
    });

    window.addEventListener('appinstalled', function () {
      installEvent = null;
      installed = true;
      render();
    });

    var notifyToggle = document.getElementById('notifyToggle');
    if (notifyToggle) {
      notifyToggle.addEventListener('change', function (event) {
        var isOn = event.target.checked;
        state.settings.notifyOn = isOn;
        saveNow();

        if (!isOn) {
          notifyStatus();
          return;
        }

        if (!('Notification' in window)) {
          state.settings.notifyOn = false;
          event.target.checked = false;
          saveNow();
          notifyStatus();
          toast('Браузер не умеет уведомления');
          return;
        }

        Notification.requestPermission().then(function (permission) {
          state.settings.notifyOn = permission === 'granted';
          event.target.checked = state.settings.notifyOn;
          saveNow();
          notifyStatus();
          toast(permission === 'granted' ? 'Напоминания включены' : 'Уведомления запрещены');
        });
      });
    }

    els.habitBody.addEventListener('click', onEditorClick);
    els.habitBody.addEventListener('change', onEditorChange);

    document.getElementById('saveHabitBtn').addEventListener('click', saveHabit);
    document.getElementById('archiveBtn').addEventListener('click', archiveHabit);
    document.getElementById('deleteHabitBtn').addEventListener('click', deleteHabit);

    document.getElementById('themeSeg').addEventListener('click', function (event) {
      var button = event.target.closest('[data-theme-value]');
      if (!button) return;
      state.settings.theme = button.dataset.themeValue;
      saveNow();
      applyTheme();
    });

    document.getElementById('weekSeg').addEventListener('click', function (event) {
      var button = event.target.closest('[data-week-value]');
      if (!button) return;
      state.settings.weekStart = button.dataset.weekValue;
      saveNow();
      fillSettings();
      render();
    });

    document.getElementById('vacationToggle').addEventListener('change', function (event) {
      state.settings.vacationUntil = event.target.checked ? key(addDays(new Date(), 6)) : '';
      saveNow();
      fillSettings();
      render();
    });

    document.getElementById('vacationDate').addEventListener('change', function (event) {
      state.settings.vacationUntil = event.target.value || '';
      saveNow();
      render();
    });

    document.getElementById('setsBtn').addEventListener('click', function () {
      els.settings.close();
      go({ name: 'sets' });
    });

    document.getElementById('checkUpdateBtn').addEventListener('click', function () {
      haptic();
      checkUpdate(true);
    });
    // При переходе со старого кеша HTML может ещё не содержать эти кнопки.
    ['settingsUpdateNow', 'bannerUpdateNow'].forEach(function (id) {
      var button = document.getElementById(id);
      if (button) button.addEventListener('click', updateNow);
    });
    ['settingsUpdateLater', 'bannerUpdateLater'].forEach(function (id) {
      var button = document.getElementById(id);
      if (button) button.addEventListener('click', deferUpdate);
    });

    document.getElementById('exportBtn').addEventListener('click', exportData);
    document.getElementById('csvBtn').addEventListener('click', exportCSV);

    document.getElementById('importInput').addEventListener('change', function (event) {
      var file = event.target.files && event.target.files[0];
      if (file) importData(file);
      event.target.value = '';
    });

    document.getElementById('resetBtn').addEventListener('click', function () {
      askConfirm('Сбросить все привычки и историю?', 'Останутся только стартовые привычки.', function () {
        backupLocked = false;
        var theme = state.settings.theme;
        state = defaults();
        state.settings.theme = theme;
        seed();
        applyTheme();
        fillSettings();
        render();
        toast('Начинали заново');
      });
    });

    if (window.matchMedia) {
      var media = window.matchMedia('(prefers-color-scheme: light)');
      if (media.addEventListener) {
        media.addEventListener('change', function () {
          if (state.settings.theme === 'system') applyTheme();
        });
      }
    }
  }

  function fillSettings() {
    var settings = state.settings;
    applyTheme();

    document.querySelectorAll('#weekSeg [data-week-value]').forEach(function (button) {
      button.classList.toggle('is-active', button.dataset.weekValue === settings.weekStart);
    });

    var toggle = document.getElementById('vacationToggle');
    var row = document.getElementById('vacationRow');
    var date = document.getElementById('vacationDate');

    toggle.checked = !!settings.vacationUntil;
    row.hidden = !settings.vacationUntil;
    date.value = settings.vacationUntil || key(addDays(new Date(), 6));

    var notify = document.getElementById('notifyToggle');
    if (notify) notify.checked = !!settings.notifyOn;
    notifyStatus();

    var version = document.getElementById('versionText');
    if (version) version.textContent = 'ver.' + appVersion;
    syncUpdateUI();

    status('');
  }

  function start() {
    // Стартовый набор не должен затереть старую автоматическую копию до вопроса.
    if (readBackup() && !state.settings.seeded) backupLocked = true;
    seed();
    applyTheme();
    bindChrome();
    render();

    if ('serviceWorker' in navigator) {
      workerRegistration = navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
        .catch(function () { return null; });
    }

    window.addEventListener('beforeunload', saveNow);
    window.addEventListener('online', function () {
      if (document.visibilityState === 'visible') checkUpdate();
    });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') {
        saveNow();
      } else {
        render();
        checkReminders();
        checkUpdate();
      }
    });

    setInterval(checkReminders, 30000);
    setInterval(function () {
      if (document.visibilityState === 'visible') checkUpdate();
    }, 15 * 60 * 1000);
    checkReminders();
    checkUpdate();
    checkBackupOnStart();

    setInterval(function () {
      var ids = Object.keys(state.running);
      if (!ids.length) return;
      ids.forEach(function (id) {
        var habit = state.habits.filter(function (item) { return item.id === id; })[0];
        if (!habit) return;
        document.querySelectorAll('[data-clock="' + id + '"]').forEach(function (element) {
          element.textContent = clock(elapsed(habit));
        });
      });
    }, 1000);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
