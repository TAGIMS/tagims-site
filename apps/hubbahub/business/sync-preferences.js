// Bridge the Business Center's existing storage keys to account data. Never
// accept a browser storage key (or a widget ID) from a remote snapshot.
(() => {
  'use strict';
  const cloudKeys = ['client-activity', 'client-leads', 'client-order', 'lead-contact',
    'project-stages', 'project-figures'];
  const accountKeys = ['operator-events', 'lead-walkthroughs', 'gameplan', 'ops-stickies',
    'runway-monthly', 'collection-target', 'revenue'];
  const padKey = /^(gameplan|ops-stickies):(job|client):([\w-]{1,128})$/;
  const pending = new Set();

  function checkOwner(uid) {
    if (typeof uid !== 'string' || !/^[\w-]+$/.test(uid) ||
        window.OpsStore?.mode !== 'cloud' || OpsStore.user?.id !== uid ||
        window.HubDocuments && HubDocuments.owner() !== 'account:' + uid) {
      throw Error('Sign in to the same account to sync this workspace.');
    }
  }

  function keysFor(uid) {
    checkOwner(uid);
    const scope = 'account:' + uid;
    const keys = new Map();
    for (const name of cloudKeys) keys.set(name, 'tagims:' + name + ':v1:cloud:' + uid);
    for (const name of accountKeys) keys.set(name, 'tagims:' + name + ':v1:' + scope);
    keys.set('project-order', 'tagims:project-order:v1:' + uid);
    keys.set('revenue:source', keys.get('revenue') + ':source');

    // Operations can share a widget's to-do list. Follow this account's
    // explicit binding only, never an arbitrary or another account's alias.
    const aliasKey = 'hub-operations-todo:' + scope;
    const own = 'operations-' + scope;
    const alias = localStorage.getItem(aliasKey) || own;
    const widget = /^widget\d+$/.test(alias);
    if (alias !== own && !widget) throw Error('Invalid Operations task binding.');
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;
      if (widget && key.startsWith('hub-operations-todo:') && key !== aliasKey &&
          localStorage.getItem(key) === alias) throw Error('This task list has multiple owners.');
      for (const name of ['gameplan', 'ops-stickies']) {
        const prefix = keys.get(name) + ':';
        if (!key.startsWith(prefix)) continue;
        const logical = name + ':' + key.slice(prefix.length);
        if (padKey.test(logical)) keys.set(logical, key);
      }
    }
    keys.set('tasks', 'hub-todo-items-v1-' + alias);
    return keys;
  }

  function storageKey(keys, name) {
    if (keys.has(name)) return keys.get(name);
    const match = padKey.exec(name);
    if (match) return keys.get(match[1]) + ':' + match[2] + ':' + match[3];
    throw Error('Unknown workspace setting.');
  }

  // Reject corrupt records before committing any changes. An empty list or a
  // blank note may be an intentional edit and must not be treated as absent.
  function validate(name, raw) {
    if (typeof raw === 'string') {
      if (name === 'revenue:source' && ['payments', 'sample'].includes(raw)) return;
      let value;
      try { value = JSON.parse(raw); } catch {}
      const record = x => !!x && typeof x === 'object' && !Array.isArray(x);
      const arrayOf = test => Array.isArray(value) && value.every(test);
      const text = x => typeof x?.text === 'string';
      switch (name.split(':')[0]) {
        case 'tasks':
        case 'ops-stickies': if (arrayOf(text)) return; break;
        case 'gameplan': if (Array.isArray(value?.items) && value.items.every(text)) return; break;
        case 'client-order':
        case 'project-order': if (arrayOf(id => typeof id === 'string')) return; break;
        case 'operator-events':
        case 'lead-walkthroughs': if (arrayOf(record)) return; break;
        case 'collection-target':
        case 'runway-monthly': if (Number.isSafeInteger(value) && value >= 0) return; break;
        case 'revenue':
          if (name === 'revenue' && Array.isArray(value?.entries) && Array.isArray(value.seeded)) return;
          break;
        default: if (record(value)) return;
      }
    }
    throw Error('Invalid saved data for ' + name + '.');
  }

  function snapshot(keys) {
    const result = {};
    for (const [name, key] of keys) {
      const value = localStorage.getItem(key);
      if (value === null) continue;
      validate(name, value);
      result[name] = value;
    }
    return result;
  }
  const read = uid => snapshot(keysFor(uid));
  const store = (key, value) => value === null ? localStorage.removeItem(key) : localStorage.setItem(key, value);
  const stale = () => Error('Workspace changed during sync. Please retry.');

  function apply(uid, expected, next) {
    const keys = keysFor(uid), actual = snapshot(keys), edits = [];
    for (const name of new Set([...Object.keys(actual), ...Object.keys(expected)])) {
      if ((actual[name] ?? null) !== (expected[name] ?? null)) throw stale();
    }
    for (const [name, value] of Object.entries(next)) {
      const key = storageKey(keys, name);
      if (value !== null) validate(name, value);
      const before = actual[name] ?? null;
      if (before !== value) edits.push({name, key, before, value});
    }
    if (!edits.length) return false;
    // A sync may finish before Operations mounts. Pin its own list so that
    // opening an unrelated personal to-do widget first cannot mask the import.
    if (edits.some(edit => edit.name === 'tasks' && edit.value !== null)) {
      const aliasKey = 'hub-operations-todo:account:' + uid;
      if (localStorage.getItem(aliasKey) === null) {
        edits.push({name: 'binding', key: aliasKey, before: null, value: 'operations-account:' + uid});
      }
    }
    const written = [];
    try {
      for (const edit of edits) {
        checkOwner(uid);
        if (localStorage.getItem(edit.key) !== edit.before) throw stale();
        store(edit.key, edit.value);
        written.push(edit);
      }
    } catch (error) {
      for (const {key, before, value} of written.reverse()) {
        if (localStorage.getItem(key) === value) store(key, before);
      }
      throw error;
    }
    for (const {name, key, before, value} of edits) {
      if (name === 'tasks') {
        // The originating window doesn't receive native storage events.
        window.dispatchEvent(new StorageEvent('storage', {
          key, oldValue: before, newValue: value, storageArea: localStorage
        }));
      } else if (name.startsWith('ops-stickies') || name.startsWith('gameplan')) pending.add(key);
    }
    return true;
  }

  function refresh() {
    // Operations preserves these two editors through an ordinary redraw.
    // Invalidate only the changed pads so all other drafts keep their focus.
    for (const el of document.querySelectorAll('.ops-stickies[data-key]')) {
      if (pending.has(el.dataset.key)) delete el.dataset.key;
    }
    for (const el of document.querySelectorAll('.day-plan[data-plan-key]')) {
      if (pending.has(el.dataset.planKey)) el.reloadPlan?.();
    }
    pending.clear();
    window.OpsWidgets?.refresh?.();
  }

  // A fresh account writes device layout, sample income and a task binding,
  // none of which belong to the allowlist above.
  window.HubSyncPreferences = {read, apply, refresh, isDefault: (name, value) => value == null};
})();
