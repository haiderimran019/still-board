// The rules of the web board: what a note is, where it goes, and how many fit
// in Now. No page and no storage in here, so Node can test it as it is
// (see tests/web-board.test.mjs). app.js does the drawing and the saving.
(() => {
  'use strict';

  const NOW_LIMIT = 7;
  /** The gap between notes added one after another. */
  const STEP = 1000;
  const SECTIONS = [
    { key: 'now', name: 'Now', sub: 'Just today. The rest can wait.', empty: 'A little space for what matters.' },
    { key: 'next', name: 'Next', sub: 'Soon, but not all at once.', empty: "Nothing waiting right now. That's fine." },
    { key: 'nextweek', name: 'Next week', sub: 'the week ahead', empty: 'Nothing waiting for next week.' },
    { key: 'someday', name: 'Someday', sub: 'A soft landing for your maybes.', empty: 'Good things can take their sweet time.' },
  ];

  function validNote(n) {
    return Boolean(n) && typeof n === 'object' && typeof n.id === 'string' && n.id.length > 0 &&
      typeof n.text === 'string' && SECTIONS.some((s) => s.key === n.section) &&
      Number.isFinite(n.position) && Number.isFinite(n.createdAt) && Number.isFinite(n.updatedAt) &&
      (n.completedAt == null || Number.isFinite(n.completedAt)) &&
      (n.remindAt == null || Number.isFinite(n.remindAt));
  }

  function active(notes) { return notes.filter((n) => n.completedAt == null); }

  /** The notes of one section, in the order the board shows them. */
  function inSection(notes, section) {
    return active(notes).filter((n) => n.section === section)
      .sort((a, b) => a.position - b.position || a.createdAt - b.createdAt);
  }

  function nowCount(notes, excludeId) {
    return active(notes).filter((n) => n.section === 'now' && n.id !== excludeId).length;
  }

  function nowIsFull(notes, excludeId) { return nowCount(notes, excludeId) >= NOW_LIMIT; }

  /** The position that puts a note at the end of a section. */
  function endOf(notes, section) {
    return Math.max(0, ...inSection(notes, section).map((n) => n.position)) + STEP;
  }

  /** Measured from midnight, not from 24 hours ago: "today" means today. */
  function matches(note, filter, now = new Date()) {
    const midnight = (daysBack) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysBack).getTime();
    if (filter === 'today') return note.createdAt >= midnight(0);
    if (filter === 'week') return note.createdAt >= midnight(6);
    if (filter === 'older') return note.createdAt < midnight(6);
    return true;
  }

  /**
   * Moves a note to just above or just below another one, or to the end of a
   * section when neither is given. Placed by neighbour rather than by number,
   * so notes hidden by a filter cannot throw the count off.
   *
   * Returns the new notes, the same array when nothing would change, or null
   * when the note would be the eighth in Now.
   */
  function place(notes, id, section, { before = null, after = null } = {}, now = Date.now()) {
    const note = notes.find((n) => n.id === id);
    if (!note || note.completedAt != null) return notes;
    if (section === 'now' && nowIsFull(notes, id)) return null;

    const current = inSection(notes, section).map((n) => n.id);
    const rest = inSection(notes, section).filter((n) => n.id !== id);
    let index = rest.length;
    if (before != null) index = rest.findIndex((n) => n.id === before);
    else if (after != null) index = rest.findIndex((n) => n.id === after) + 1;
    if (index < 0) index = rest.length;
    if (note.section === section && current.indexOf(id) === index) return notes;

    const above = rest[index - 1];
    const below = rest[index];
    let position;
    if (!above && !below) position = STEP;
    else if (!above) position = below.position - STEP;
    else if (!below) position = above.position + STEP;
    else position = (above.position + below.position) / 2;

    const moved = { ...note, section, position, remindAt: section === 'now' ? note.remindAt : null, updatedAt: now };
    const crowded = (above && position <= above.position) || (below && position >= below.position);
    if (!crowded) return notes.map((n) => (n.id === id ? moved : n));

    // The gap has been halved until it ran out. Space the section out again.
    const order = [...rest.slice(0, index), moved, ...rest.slice(index)];
    const spread = new Map(order.map((n, i) => [n.id, { ...n, position: (i + 1) * STEP }]));
    return notes.map((n) => spread.get(n.id) ?? n);
  }

  /**
   * Adds the notes of a backup that are not here yet and leaves the rest
   * alone. The whole file is used or none of it: throws with a reason the
   * person can read.
   */
  function mergeBackup(notes, data) {
    if (!data || data.version !== 1 || !Array.isArray(data.notes) || !data.notes.every(validNote)) {
      throw new Error('That file is not a valid still. backup.');
    }
    if (new Set(data.notes.map((n) => n.id)).size !== data.notes.length) {
      throw new Error('That backup lists the same note twice.');
    }
    const existing = new Set(notes.map((n) => n.id));
    const incoming = data.notes.filter((n) => !existing.has(n.id)).map((n) => ({
      ...n,
      priority: [0, 1, 2, 3].includes(n.priority) ? n.priority : 0,
      tint: Number.isFinite(n.tint) ? n.tint : 0,
    }));
    if (incoming.length && nowCount([...notes, ...incoming]) > NOW_LIMIT) {
      throw new Error('That backup would put more than seven notes in Now. Move some current notes first.');
    }
    return { notes: [...notes, ...incoming], added: incoming.length };
  }

  /** Dated by the clock on the wall, not by UTC. */
  function backupFilename(d = new Date()) {
    const two = (n) => String(n).padStart(2, '0');
    return `board-${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}.json`;
  }

  const api = { NOW_LIMIT, SECTIONS, validNote, active, inSection, nowCount, nowIsFull, endOf, matches, place, mergeBackup, backupFilename };
  globalThis.StillBoard = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
