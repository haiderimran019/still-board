import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const board = createRequire(import.meta.url)('../web/app/board.js');

let made = 0;
const note = (id, section = 'now', over = {}) => ({
  id,
  text: `Note ${id}`,
  section,
  position: ++made * 1000,
  tint: 0,
  createdAt: 1_700_000_000_000,
  updatedAt: 1_700_000_000_000,
  completedAt: null,
  remindAt: null,
  priority: 0,
  ...over,
});
const ids = (notes, section) => board.inSection(notes, section).map((n) => n.id);
const full = () => Array.from({ length: board.NOW_LIMIT }, (_, i) => note(`now${i}`));

test('a note can be placed above, below, or at the end of a list', () => {
  const notes = [note('a'), note('b'), note('c')];
  assert.deepEqual(ids(board.place(notes, 'c', 'now', { before: 'a' }), 'now'), ['c', 'a', 'b']);
  assert.deepEqual(ids(board.place(notes, 'c', 'now', { after: 'a' }), 'now'), ['a', 'c', 'b']);
  assert.deepEqual(ids(board.place(notes, 'a', 'now'), 'now'), ['b', 'c', 'a']);
});

test('a move that changes nothing hands back the same notes', () => {
  const notes = [note('a'), note('b')];
  assert.equal(board.place(notes, 'a', 'now', { before: 'b' }), notes);
  assert.equal(board.place(notes, 'b', 'now', { after: 'a' }), notes);
  assert.equal(board.place(notes, 'gone', 'now'), notes);
});

test('moving to another section keeps the note and drops a reminder with Now', () => {
  const notes = [note('a', 'now', { remindAt: 5 }), note('b', 'next')];
  const moved = board.place(notes, 'a', 'next', { before: 'b' }, 42);
  assert.deepEqual(ids(moved, 'next'), ['a', 'b']);
  const a = moved.find((n) => n.id === 'a');
  assert.equal(a.remindAt, null);
  assert.equal(a.updatedAt, 42);
  assert.equal(notes[0].section, 'now', 'the notes passed in are not touched');
});

test('an eighth note is refused, but a full Now can still be reordered', () => {
  const notes = [...full(), note('extra', 'next')];
  assert.equal(board.place(notes, 'extra', 'now'), null);
  const moved = board.place(notes, 'now6', 'now', { before: 'now0' });
  assert.equal(ids(moved, 'now')[0], 'now6');
  assert.equal(board.nowCount(moved), 7);
});

test('finished notes take no room in Now', () => {
  const notes = full();
  notes[0].completedAt = 1;
  assert.equal(board.nowIsFull(notes), false);
  assert.equal(board.nowIsFull([...notes, note('x')]), true);
  assert.equal(board.nowIsFull([...notes, note('x')], 'x'), false);
});

test('hundreds of moves into the same gap never lose the order', () => {
  let notes = [note('a'), note('b'), note('c')];
  for (let i = 0; i < 200; i++) {
    const mover = i % 2 ? 'b' : 'c';
    notes = board.place(notes, mover, 'now', { after: 'a' });
    assert.deepEqual(ids(notes, 'now'), i % 2 ? ['a', 'b', 'c'] : ['a', 'c', 'b']);
  }
});

test('the filters count from midnight', () => {
  const now = new Date(2026, 11, 24, 9);
  const at = (day, hour) => ({ createdAt: new Date(2026, 11, day, hour).getTime() });
  assert.equal(board.matches(at(24, 0), 'today', now), true);
  assert.equal(board.matches(at(23, 23), 'today', now), false);
  assert.equal(board.matches(at(18, 0), 'week', now), true);
  assert.equal(board.matches(at(17, 23), 'week', now), false);
  assert.equal(board.matches(at(17, 23), 'older', now), true);
  assert.equal(board.matches(at(1, 0), 'all', now), true);
});

test('a backup only adds, and adding it twice changes nothing', () => {
  const mine = [note('a', 'next', { text: 'mine, edited since' })];
  const file = { version: 1, notes: [note('a', 'next'), note('b', 'someday', { priority: 9, tint: undefined })] };
  const first = board.mergeBackup(mine, file);
  assert.equal(first.added, 1);
  assert.equal(first.notes[0].text, 'mine, edited since');
  assert.equal(first.notes[1].priority, 0);
  assert.equal(first.notes[1].tint, 0);
  assert.equal(board.mergeBackup(first.notes, file).added, 0);
});

test('a backup that is damaged or would overfill Now is refused whole', () => {
  const refuse = (file, why) => assert.throws(() => board.mergeBackup(full(), file), why);
  refuse(null, /not a valid/);
  refuse({ version: 2, notes: [] }, /not a valid/);
  refuse({ version: 1, notes: [note('a'), { id: 'half' }] }, /not a valid/);
  refuse({ version: 1, notes: [note('same', 'next'), note('same', 'next')] }, /twice/);
  refuse({ version: 1, notes: [note('eighth')] }, /more than seven/);
});

test('a backup from the phone app is accepted by the web board', async () => {
  const { toBackup } = await import('../src/backup/format.ts');
  const file = JSON.parse(JSON.stringify(toBackup([note('phone', 'nextweek', { priority: 2 })], 1)));
  assert.equal(board.mergeBackup([], file).added, 1);
});

test('and the other way round', async () => {
  const { parseBackup } = await import('../src/backup/format.ts');
  const read = parseBackup(JSON.stringify({ app: 'still.', version: 1, exportedAt: 1, notes: [note('web')] }));
  assert.equal(read.ok, true);
});

test('the backup file is named after the local date', () => {
  assert.equal(board.backupFilename(new Date(2026, 0, 5, 0, 30)), 'board-2026-01-05.json');
});
