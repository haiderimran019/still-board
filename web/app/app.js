(() => {
  'use strict';

  const KEY = 'still-board-web-v1';
  const THEME_KEY = 'still-board-theme';
  const { NOW_LIMIT, SECTIONS, validNote, inSection, nowIsFull, endOf, matches, place, mergeBackup, backupFilename } = StillBoard;
  const LANES = [
    { key: 'now', sections: ['now'] },
    { key: 'next', sections: ['next', 'nextweek'] },
    { key: 'someday', sections: ['someday'] },
  ];
  const PRIORITIES = ['Not urgent', 'Low', 'Somewhat', 'Urgent'];
  const $ = (id) => document.getElementById(id);
  let notes = [];
  let selectedFilter = 'all';
  let editingId = null;
  let editingOriginal = null;
  let showingDone = false;
  let toastTimer = null;
  let undo = null;
  let returnTo = null;

  function readStored(raw) {
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed) || !parsed.every(validNote)) throw new Error('invalid');
    return parsed;
  }

  function load() {
    try {
      notes = readStored(localStorage.getItem(KEY));
    } catch {
      message('Saved notes could not be read. Your browser data was left untouched.');
    }
  }

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(notes));
      return true;
    } catch {
      message('This browser could not save the change. Check available storage or browser settings.');
      return false;
    }
  }

  function commit(next, notice, previous) {
    // A second tab may have saved since this tab last read the board.
    try {
      const current = readStored(localStorage.getItem(KEY));
      if (JSON.stringify(current) !== JSON.stringify(notes)) {
        notes = current;
        render();
        message('The board changed in another tab. Review it and try again.');
        return false;
      }
    } catch {
      message('Saved notes could not be checked, so nothing was changed.');
      return false;
    }
    const before = notes;
    notes = next;
    if (!save()) { notes = before; return false; }
    render();
    message(notice, previous ? () => { commit(previous, 'Undone.'); } : null);
    return true;
  }

  function message(text, undoAction) {
    const toast = $('toast');
    if ($('note-dialog').open) {
      $('dialog-notice').textContent = text;
      $('dialog-notice').hidden = false;
    }
    clearTimeout(toastTimer);
    toast.replaceChildren(document.createTextNode(text));
    undo = undoAction;
    if (undoAction) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = 'Undo';
      button.addEventListener('click', () => { const action = undo; undo = null; if (action) action(); });
      toast.append(button);
    }
    toast.hidden = false;
    toastTimer = setTimeout(() => { toast.hidden = true; undo = null; }, undoAction ? 6500 : 4500);
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function renderNote(note, done = false) {
    const card = el('div', `note priority-${[0, 1, 2, 3].includes(note.priority) ? note.priority : 0}${done ? ' done-note' : ''}`);
    card.dataset.id = note.id;
    const check = el('button', 'check', done ? '↶' : '');
    check.type = 'button';
    check.setAttribute('aria-label', done ? `Restore ${note.text}` : `Mark ${note.text} done`);
    check.addEventListener('click', () => done ? restore(note.id) : complete(note.id));
    const main = el('button', 'note-main');
    main.type = 'button';
    main.textContent = note.text;
    main.setAttribute('aria-label', done ? note.text : `Edit ${note.text}`);
    if (!done) main.addEventListener('click', () => openDialog(note.id));
    else main.disabled = true;
    if (note.priority > 0) main.append(el('span', 'priority-label', PRIORITIES[note.priority]));
    card.append(check, main);
    if (!done) {
      const more = el('button', 'note-more', '⋯');
      more.type = 'button';
      more.setAttribute('aria-label', `Options for ${note.text}`);
      more.addEventListener('click', () => openDialog(note.id));
      card.append(more);
      card.addEventListener('pointerdown', (event) => startDrag(event, card, note.id));
    }
    return card;
  }

  /**
   * Every change redraws the board, which would drop a keyboard user back at
   * the top of the page. This finds the same button on the same note again,
   * or the note that took its place.
   */
  function rememberFocus() {
    const button = document.activeElement;
    const card = button?.closest?.('.note');
    if (!card) return () => {};
    const { id } = card.dataset;
    const control = ['check', 'note-main', 'note-more'].find((name) => button.classList.contains(name)) ?? 'check';
    const home = card.closest('[data-section], #done-list');
    const where = home.id ? '#done-list' : `[data-section="${home.dataset.section}"]`;
    const index = [...home.querySelectorAll('.note')].indexOf(card);
    return () => {
      const same = findCard(id);
      const left = document.querySelectorAll(`${where} .note`);
      const next = same ?? left[Math.min(index, left.length - 1)];
      (next?.querySelector(`.${control}`) ?? (showingDone ? $('done-toggle') : $('add-note'))).focus();
    };
  }

  /** On the view that is showing; the other one is in the page too, hidden. */
  function findCard(id) {
    return [...document.querySelectorAll(`${showingDone ? '#done-list' : '#board'} .note`)].find((card) => card.dataset.id === id);
  }

  function render() {
    const restoreFocus = rememberFocus();
    const current = StillBoard.active(notes);
    const board = $('board');
    board.replaceChildren();
    const count = StillBoard.nowCount(notes);
    $('date-label').textContent = new Date().toLocaleDateString(undefined, {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
    });
    $('subtitle').textContent = current.length ? `${count} in Now · ${current.length} on your board` : 'A little room to think.';
    const doneRecent = notes.filter((n) => n.completedAt != null && n.completedAt >= Date.now() - 30 * 86400000).sort((a, b) => b.completedAt - a.completedAt);
    $('done-count').textContent = doneRecent.length ? `(${doneRecent.length})` : '';
    $('done-toggle').setAttribute('aria-pressed', String(showingDone));
    board.hidden = showingDone;
    $('done-view').hidden = !showingDone;
    $('add-note').hidden = showingDone;
    document.querySelector('.filters').hidden = showingDone;
    $('filter-note').hidden = showingDone || selectedFilter === 'all';
    document.querySelector('.intro h1').textContent = showingDone ? 'What you cleared' : 'A little less on your mind.';
    $('intro-copy').textContent = showingDone ? 'A quiet record of the last 30 days.' : "One calm board for everything you're carrying.";

    for (const laneSpec of LANES) {
      const section = SECTIONS.find((candidate) => candidate.key === laneSpec.key);
      const laneCount = laneSpec.sections.reduce((total, key) => total + inSection(notes, key).length, 0);
      const lane = el('section', 'lane');
      lane.setAttribute('aria-label', laneSpec.sections.length > 1 ? 'Next and next week' : section.name);
      const head = el('div', 'section-heading');
      const words = el('div');
      words.append(el('h2', '', section.name), el('p', '', section.sub));
      const sectionCount = section.key === 'now' ? `${count} / ${NOW_LIMIT}` : String(laneCount);
      head.append(words, el('span', `count${section.key === 'now' && count >= NOW_LIMIT ? ' full' : ''}`, sectionCount));
      lane.append(head);
      if (section.key === 'now') {
        const gauge = el('div', 'gauge');
        gauge.setAttribute('role', 'img');
        gauge.setAttribute('aria-label', `${count} of ${NOW_LIMIT} places filled`);
        for (let i = 0; i < NOW_LIMIT; i++) gauge.append(el('i', i < count ? 'on' : ''));
        lane.append(gauge);
      }
      for (const sectionKey of laneSpec.sections) {
        const group = SECTIONS.find((candidate) => candidate.key === sectionKey);
        if (sectionKey === 'nextweek') {
          const subheading = el('div', 'lane-subheading');
          subheading.append(
            el('h3', '', group.name),
            el('span', 'count', String(inSection(notes, sectionKey).length)),
          );
          lane.append(subheading);
        }
        const items = visibleIn(sectionKey);
        const slot = el('div');
        slot.dataset.section = sectionKey;
        if (items.length) {
          const list = el('div', 'note-list');
          items.forEach((n) => list.append(renderNote(n)));
          slot.append(list);
        } else {
          const empty = el('div', 'empty');
          empty.append(el('p', '', selectedFilter === 'all' ? group.empty : 'No notes from this time here.'));
          if (selectedFilter === 'all') {
            const add = el('button', '', `Add to ${group.name}`);
            add.type = 'button'; add.addEventListener('click', () => openDialog(null, sectionKey)); empty.append(add);
          }
          slot.append(empty);
        }
        lane.append(slot);
      }
      board.append(lane);
    }

    const doneList = $('done-list'); doneList.replaceChildren();
    if (!doneRecent.length) doneList.append(el('div', 'empty', 'Nothing cleared in the last 30 days.'));
    else {
      let lastDay = '';
      for (const n of doneRecent) {
        const day = new Date(n.completedAt).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
        if (day !== lastDay) doneList.append(el('h3', 'done-date', day));
        doneList.append(renderNote(n, true)); lastDay = day;
      }
    }
    document.querySelectorAll('.filter').forEach((button) => {
      const on = button.dataset.filter === selectedFilter;
      button.classList.toggle('active', on);
      button.setAttribute('aria-pressed', String(on));
    });
    restoreFocus();
  }

  /** The notes of a section that the current filter lets through. */
  function visibleIn(section) { return inSection(notes, section).filter((n) => matches(n, selectedFilter)); }

  /** Up or down one place among the notes on screen. False at either end. */
  function shift(id, by) {
    const note = notes.find((n) => n.id === id);
    if (!note || note.completedAt != null) return false;
    const visible = visibleIn(note.section);
    const index = visible.findIndex((n) => n.id === id);
    const neighbour = visible[index + by];
    if (index < 0 || !neighbour) return false;
    const next = place(notes, id, note.section, by < 0 ? { before: neighbour.id } : { after: neighbour.id });
    return commit(next, `${by < 0 ? 'Moved up' : 'Moved down'}, ${index + by + 1} of ${visible.length}.`);
  }

  function drop(id, section, spot) {
    const next = place(notes, id, section, spot);
    if (next === null) { message('Now is full. Finish or move a note first.'); return; }
    if (next === notes) return;
    const before = notes.slice();
    const stayed = notes.find((n) => n.id === id).section === section;
    commit(next, stayed ? 'Moved.' : `Moved to ${SECTIONS.find((s) => s.key === section).name}.`, before);
  }

  /**
   * Dragging with a mouse or a pen. A finger is left alone because it has to
   * scroll the page; on a phone the note's own Move up and Move down do this.
   */
  function startDrag(event, card, id) {
    if (event.button !== 0 || event.pointerType === 'touch') return;
    // Page coordinates, so the note stays under the pointer if the page scrolls.
    const from = { x: event.pageX, y: event.pageY };
    let lifted = false;
    let target = null;

    const clearMark = () => document.querySelectorAll('.drop-before, .drop-after, .drop-into')
      .forEach((node) => node.classList.remove('drop-before', 'drop-after', 'drop-into', 'drop-full'));

    const aim = (x, y) => {
      clearMark();
      // Everything under the pointer, because the last toast may be on top.
      const lane = document.elementsFromPoint(x, y).find((node) => node.classList.contains('lane'));
      if (!lane) return null;
      const slots = [...lane.querySelectorAll('[data-section]')];
      const slot = slots.filter((s) => s.getBoundingClientRect().top <= y).pop() ?? slots[0];
      const { section } = slot.dataset;
      const cards = [...slot.querySelectorAll('.note')].filter((c) => c !== card);
      const below = cards.find((c) => { const r = c.getBoundingClientRect(); return y < r.top + r.height / 2; });
      const last = cards[cards.length - 1];
      const mark = below ?? last ?? slot;
      mark.classList.add(below ? 'drop-before' : last ? 'drop-after' : 'drop-into');
      mark.classList.toggle('drop-full', section === 'now' && nowIsFull(notes, id));
      return { section, spot: below ? { before: below.dataset.id } : last ? { after: last.dataset.id } : {} };
    };

    const move = (e) => {
      const dx = e.pageX - from.x;
      const dy = e.pageY - from.y;
      if (!lifted) {
        if (Math.hypot(dx, dy) < 6) return;
        lifted = true;
        card.classList.add('dragging');
        document.body.classList.add('is-dragging');
      }
      card.style.transform = `translate(${dx}px, ${dy}px)`;
      target = aim(e.clientX, e.clientY);
    };
    const end = (commitIt) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      window.removeEventListener('keydown', escape, true);
      if (!lifted) return;
      clearMark();
      card.classList.remove('dragging');
      card.style.transform = '';
      document.body.classList.remove('is-dragging');
      // The release would otherwise count as a click and open the note.
      const swallow = (e) => { e.stopPropagation(); e.preventDefault(); };
      window.addEventListener('click', swallow, { capture: true, once: true });
      setTimeout(() => window.removeEventListener('click', swallow, true), 0);
      if (commitIt && target) drop(id, target.section, target.spot);
    };
    const up = () => end(true);
    const cancel = () => end(false);
    const escape = (e) => { if (e.key === 'Escape') end(false); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    window.addEventListener('keydown', escape, true);
  }

  function openDialog(id = null, section = 'now') {
    const note = notes.find((n) => n.id === id);
    editingId = id;
    editingOriginal = note ? JSON.stringify(note) : null;
    $('dialog-title').textContent = note ? 'Your note' : 'Write a note';
    $('note-text').value = note ? note.text : '';
    $('save-note').textContent = note ? 'Save note' : 'Add note';
    $('delete-note').hidden = !note;
    $('priority-wrap').hidden = !note;
    $('order-wrap').hidden = !note;
    $('section-options').replaceChildren();
    $('priority-options').replaceChildren();
    const selectedSection = note ? note.section : section;
    for (const s of SECTIONS) {
      const label = el('label', `choice${s.key === selectedSection ? ' selected' : ''}`, s.name);
      const input = el('input', 'sr-only'); input.type = 'radio'; input.name = 'section'; input.value = s.key; input.checked = s.key === selectedSection;
      label.prepend(input); $('section-options').append(label);
    }
    if (note) for (let p = 0; p < PRIORITIES.length; p++) {
      const label = el('label', `choice${p === (note.priority || 0) ? ' selected' : ''}`, PRIORITIES[p]);
      const input = el('input', 'sr-only'); input.type = 'radio'; input.name = 'priority'; input.value = String(p); input.checked = p === (note.priority || 0);
      label.prepend(input); $('priority-options').append(label);
    }
    updateOrderButtons();
    returnTo = id;
    $('limit-message').hidden = true;
    $('dialog-notice').hidden = true;
    $('note-dialog').showModal();
    $('note-text').focus();
  }

  /** Greyed out at the ends of a list, and once another section is picked. */
  function updateOrderButtons() {
    const note = notes.find((n) => n.id === editingId);
    const visible = note ? visibleIn(note.section) : [];
    const index = visible.findIndex((n) => n.id === editingId);
    const staying = note && selected('section') === note.section;
    $('move-up').disabled = !staying || index <= 0;
    $('move-down').disabled = !staying || index < 0 || index === visible.length - 1;
  }

  /** Moves the open note at once. Whatever is typed in the sheet is kept. */
  function shiftOpenNote(by) {
    const note = notes.find((n) => n.id === editingId);
    if (!note || JSON.stringify(note) !== editingOriginal) {
      message('This note changed in another tab. Close and reopen it before moving it.');
      return;
    }
    if (!shift(editingId, by)) return;
    editingOriginal = JSON.stringify(notes.find((n) => n.id === editingId));
    updateOrderButtons();
    const pressed = $(by < 0 ? 'move-up' : 'move-down');
    if (pressed.disabled) $(by < 0 ? 'move-down' : 'move-up').focus();
  }

  function closeDialog() { $('note-dialog').close(); editingId = null; editingOriginal = null; }
  function selected(name) { return document.querySelector(`input[name="${name}"]:checked`)?.value; }
  function saveDialog(event) {
    event.preventDefault();
    const text = $('note-text').value.trim();
    if (!text) { $('note-text').focus(); return; }
    const section = selected('section');
    if (section === 'now' && nowIsFull(notes, editingId)) { $('limit-message').hidden = false; return; }
    const now = Date.now();
    if (editingId) {
      const prior = notes.find((n) => n.id === editingId);
      if (!prior || JSON.stringify(prior) !== editingOriginal) {
        message('This note changed in another tab. Close and reopen it before editing.');
        return;
      }
      const nextPosition = prior.section === section ? prior.position : endOf(notes, section);
      const updated = { ...prior, text, section, position: nextPosition, priority: Number(selected('priority')), remindAt: section === 'now' ? prior.remindAt : null, updatedAt: now };
      if (!commit(notes.map((n) => n.id === editingId ? updated : n), 'Saved.')) return;
    } else {
      const id = crypto.randomUUID ? crypto.randomUUID() : `${now}-${Math.random().toString(36).slice(2)}`;
      const created = { id, text, section, position: endOf(notes, section), tint: Math.floor(Math.random() * 4), createdAt: now, updatedAt: now, completedAt: null, remindAt: null, priority: 0 };
      if (!commit([...notes, created], 'Added.')) return;
    }
    closeDialog();
  }

  function complete(id) {
    const before = notes.slice();
    commit(notes.map((n) => n.id === id ? { ...n, completedAt: Date.now(), remindAt: null, updatedAt: Date.now() } : n), 'Cleared.', before);
  }
  function restore(id) {
    const note = notes.find((n) => n.id === id);
    if (note.section === 'now' && nowIsFull(notes)) { message('Now is full. Move or finish a note before restoring this one.'); return; }
    const before = notes.slice();
    commit(notes.map((n) => n.id === id ? { ...n, completedAt: null, updatedAt: Date.now() } : n), 'Back on the board.', before);
  }
  function remove(id) {
    const current = notes.find((n) => n.id === id);
    if (!current || JSON.stringify(current) !== editingOriginal) {
      message('This note changed in another tab. Close and reopen it before dropping it.');
      return;
    }
    const before = notes.slice();
    if (commit(notes.filter((n) => n.id !== id), 'Dropped.', before)) closeDialog();
  }

  function exportBackup() {
    const file = { app: 'still.', version: 1, exportedAt: Date.now(), notes };
    const blob = new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url; link.download = backupFilename();
    document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    message('Backup downloaded.');
  }

  async function importBackup(file) {
    if (!file) return;
    try {
      const { notes: merged, added } = mergeBackup(notes, JSON.parse(await file.text()));
      if (!added) { message('All notes from that backup are already here.'); return; }
      commit(merged, `${added} ${added === 1 ? 'note' : 'notes'} added from backup.`);
    } catch (error) { message(error instanceof SyntaxError ? 'That file is not a valid still. backup.' : error.message); }
  }

  function theme() {
    let saved = null;
    try { saved = localStorage.getItem(THEME_KEY); } catch {}
    if (saved === 'light' || saved === 'dark') document.documentElement.dataset.theme = saved;
    const dark = document.documentElement.dataset.theme === 'dark' || (!saved && matchMedia('(prefers-color-scheme: dark)').matches);
    $('theme-toggle').textContent = dark ? 'Light' : 'Dark';
    $('theme-toggle').setAttribute('aria-label', `Switch to ${dark ? 'light' : 'dark'} theme`);
  }

  $('add-note').addEventListener('click', () => openDialog());
  $('done-toggle').addEventListener('click', () => { showingDone = !showingDone; render(); });
  $('theme-toggle').addEventListener('click', () => {
    const dark = $('theme-toggle').textContent === 'Light';
    document.documentElement.dataset.theme = dark ? 'light' : 'dark';
    try { localStorage.setItem(THEME_KEY, document.documentElement.dataset.theme); } catch {}
    theme();
  });
  $('menu-toggle').addEventListener('click', () => { $('menu').hidden = !$('menu').hidden; $('menu-toggle').setAttribute('aria-expanded', String(!$('menu').hidden)); });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !$('menu').hidden && !$('note-dialog').open) { $('menu-toggle').click(); $('menu-toggle').focus(); }
    const card = event.target.closest?.('#board .note');
    if (card && event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
      event.preventDefault();
      shift(card.dataset.id, event.key === 'ArrowUp' ? -1 : 1);
    }
  });
  $('export').addEventListener('click', exportBackup);
  $('import').addEventListener('click', () => $('import-file').click());
  $('import-file').addEventListener('change', (event) => { void importBackup(event.target.files[0]); event.target.value = ''; });
  $('close-dialog').addEventListener('click', closeDialog);
  $('note-form').addEventListener('submit', saveDialog);
  $('move-up').addEventListener('click', () => shiftOpenNote(-1));
  $('move-down').addEventListener('click', () => shiftOpenNote(1));
  $('section-options').addEventListener('change', updateOrderButtons);
  $('delete-note').addEventListener('click', () => remove(editingId));
  document.querySelectorAll('.filter').forEach((button) => button.addEventListener('click', () => { selectedFilter = button.dataset.filter; render(); }));
  document.querySelectorAll('.choice-row').forEach((row) => row.addEventListener('change', () => row.querySelectorAll('.choice').forEach((label) => label.classList.toggle('selected', label.querySelector('input').checked))));
  $('note-dialog').addEventListener('close', () => {
    editingId = null;
    editingOriginal = null;
    // The browser hands focus back to the button that opened the sheet, unless
    // saving redrew the board and that button is gone.
    const focused = document.activeElement;
    if (!focused || focused === document.body || $('note-dialog').contains(focused)) {
      (findCard(returnTo)?.querySelector('.note-main') ?? $('add-note')).focus();
    }
  });
  window.addEventListener('storage', (event) => {
    if (event.key !== KEY) return;
    try {
      notes = readStored(event.newValue);
      render();
      message('Board updated in another tab.');
    } catch {
      message('Another tab saved unreadable notes. This board was left as it was.');
    }
  });

  load(); theme(); render();
})();
