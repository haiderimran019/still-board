import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { clearedToday } from '../board/whispers';
import { NOW_LIMIT } from '../config';
import * as repo from '../db/repository';
import type { FreeUp } from '../db/repository';
import type { Note, Priority, Section } from '../db/schema';
import { feel } from '../feel/haptics';
import * as reminders from '../feel/reminders';

/** A line the board says, and optionally the way to take it back. */
export type Notice = { text: string; undo?: () => Promise<void> };

/**
 * The board, and everything that changes it.
 *
 * Screens read from here and call these actions; nothing above this hook
 * touches the repository. Every action writes first and re-reads after, so
 * what is on screen is always what is on disk — no optimistic copy that can
 * drift out of step with the database.
 */
export function useBoard() {
  const [notes, setNotes] = useState<Note[] | null>(null);
  const [done, setDone] = useState<Note[]>([]);
  const [bootError, setBootError] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  /**
   * One line, briefly, for the few things the board has to say out loud —
   * and, where something was taken away, the way to get it back.
   */
  const say = useCallback((text: string, undo?: () => Promise<void>) => {
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    setNotice({ text, undo });
    noticeTimer.current = setTimeout(() => setNotice(null), undo ? 6000 : 4000);
  }, []);

  const hush = useCallback(() => {
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    setNotice(null);
  }, []);

  useEffect(() => () => {
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
  }, []);

  const refresh = useCallback(async () => {
    const [board, cleared] = await Promise.all([repo.listBoard(), repo.listDone()]);
    setNotes(board);
    setDone(cleared);
  }, []);

  useEffect(() => {
    (async () => {
      try {
        await repo.init();
        await repo.seedIfEmpty();
        await refresh();
      } catch (e) {
        setBootError(e instanceof Error ? e.message : String(e));
      }
    })();
  }, [refresh]);

  /** Something wanted into a full Now. Said once, quietly, then gone. */
  const refuse = useCallback(() => {
    say('Now is full. Finish or move something first.');
  }, [say]);

  /** Asked of the database, because an Undo can be tapped long after a render. */
  const nowIsFull = useCallback(async () => (await repo.countIn('now')) >= NOW_LIMIT, []);

  /** Said when a note that belonged to Now had to come back somewhere else. */
  const settledInNext = useCallback(() => {
    say('Now is full, so that note is in Next.');
  }, [say]);

  const create = useCallback(
    async (text: string, section: Section) => {
      await repo.create(text, section);
      await refresh();
    },
    [refresh]
  );

  /** Used only when Now is full: one note leaves, the new one takes its place. */
  const swapIntoNow = useCallback(
    async (text: string, outgoingId: string, how: FreeUp) => {
      await repo.createInNowBySwapping(text, outgoingId, how);
      // However it left, it is no longer something to be nudged about.
      await reminders.cancel(outgoingId);
      await refresh();
    },
    [refresh]
  );

  const edit = useCallback(
    async (id: string, text: string) => {
      await repo.edit(id, text);
      // The notification carries its own copy of the words, so it has to be
      // rewritten too or it would go off quoting the old ones.
      const at = (notes ?? []).find((n) => n.id === id)?.remindAt ?? null;
      if (at !== null && at > Date.now()) await reminders.schedule(id, text, at);
      await refresh();
    },
    [notes, refresh]
  );

  /** Moving out of Now drops the reminder, so the scheduled one has to go too. */
  const move = useCallback(
    async (id: string, section: Section) => {
      if (section === 'now' && (await nowIsFull())) {
        feel.refused();
        refuse();
        return;
      }
      if (section !== 'now') await reminders.cancel(id);
      await repo.moveToEnd(id, section);
      await refresh();
    },
    [nowIsFull, refresh, refuse]
  );

  /** Back onto the board, at the end of the section it came from. */
  const restore = useCallback(
    async (id: string) => {
      const displaced = await repo.uncomplete(id);
      await refresh();
      if (displaced) settledInNext();
    },
    [refresh, settledInNext]
  );

  /**
   * The note card plays the finishing animation and its own haptic, then
   * calls this. Nothing is destroyed — the note keeps its place in the table
   * with a completed_at, so Undo is one write and costs nothing.
   */
  const complete = useCallback(
    async (id: string) => {
      await reminders.cancel(id);
      await repo.complete(id);
      await refresh();
      say('Cleared.', () => restore(id));
    },
    [refresh, restore, say]
  );

  /**
   * Dropping a note, undoably.
   *
   * The whole note is held onto first, so Undo can put it back exactly as it
   * was — same id, same place in its section, same colour. That is better
   * than asking "are you sure?": a confirmation makes you stop and think
   * every single time, where an undo only costs you anything on the rare
   * occasion you were wrong.
   */
  const remove = useCallback(
    async (id: string) => {
      const gone = (await repo.exportAll()).find((n) => n.id === id);
      await reminders.cancel(id);
      await repo.remove(id);
      await refresh();
      say('Dropped.', gone ? async () => {
        await repo.importNotes([gone]);
        await refresh();
        const back = (await repo.listBoard()).find((n) => n.id === id);
        if (back && back.section !== gone.section) settledInNext();
      } : undefined);
    },
    [refresh, say, settledInNext]
  );

  /**
   * Stores the reminder and schedules the notification together, or does
   * neither. Showing "today 6pm" on a note that can never fire would be the
   * app lying to someone who is relying on it.
   */
  const remind = useCallback(
    async (id: string, at: number | null) => {
      if (at === null) {
        await reminders.cancel(id);
        await repo.setReminder(id, null);
        await refresh();
        return;
      }
      const allowed = await reminders.ensureAllowed();
      if (!allowed) {
        say('Notifications are off for this app, so the reminder was not set.');
        return;
      }
      // Read fresh: the note may have been reworded a moment ago, on the way here.
      const note = (await repo.listBoard()).find((n) => n.id === id);
      await repo.setReminder(id, at);
      await reminders.schedule(id, note?.text ?? 'A note is waiting for you', at);
      feel.added();
      await refresh();
    },
    [refresh, say]
  );

  const setUrgency = useCallback(
    async (id: string, priority: Priority) => {
      await repo.setPriority(id, priority);
      await refresh();
    },
    [refresh]
  );

  const exportAll = useCallback(() => repo.exportAll(), []);

  const importNotes = useCallback(
    async (incoming: Note[]) => {
      const added = await repo.importNotes(incoming);
      if (added > 0) await refresh();
      return added;
    },
    [refresh]
  );

  /** Where a drag ends up: section and position in one write. */
  const reorder = useCallback(
    async (id: string, section: Section, index: number) => {
      if (section !== 'now') await reminders.cancel(id);
      await repo.place(id, section, index);
      await refresh();
    },
    [refresh]
  );

  const nowNotes = useMemo(() => (notes ?? []).filter((n) => n.section === 'now'), [notes]);

  /** Recomputed on every refresh rather than stored, so it can't go stale at midnight. */
  const todayCount = useMemo(
    () => clearedToday(done.map((n) => n.completedAt ?? 0), new Date()),
    [done]
  );

  return {
    notes,
    nowNotes,
    done,
    doneCount: done.length,
    todayCount,
    bootError,
    notice,
    hush,
    refresh,
    create,
    swapIntoNow,
    edit,
    move,
    complete,
    remove,
    remind,
    reorder,
    refuse,
    restore,
    exportAll,
    importNotes,
    setUrgency,
  };
}
