import { db } from '../db/client.js';
import { schedules, agentProfiles, executions } from '../db/schema.js';
import { eq, desc } from 'drizzle-orm';
import { executeAgent } from './runtime.js';

const now = () => new Date().toISOString();

// Minimal cron parser supporting standard 5-field expressions with *, lists, steps
function cronToNext(cronExpr, from = new Date()) {
  const parts = cronExpr.trim().split(/\s+/);
  if (parts.length !== 5) return null;
  const [minute, hour, dom, month, dow] = parts;

  const matches = (field, value, min, max) => {
    if (field === '*') return true;
    return field.split(',').some((part) => {
      const [range, step] = part.split('/');
      const stepNum = step ? parseInt(step, 10) : 1;
      let start, end;
      if (range.includes('-')) {
        [start, end] = range.split('-').map(Number);
      } else {
        start = end = parseInt(range, 10);
      }
      if (isNaN(start) || isNaN(end)) return false;
      for (let v = start; v <= end; v += stepNum) {
        if (v === value) return true;
      }
      return false;
    });
  };

  const candidate = new Date(from);
  candidate.setSeconds(0, 0);
  candidate.setMinutes(candidate.getMinutes() + 1);

  for (let i = 0; i < 366 * 24 * 60; i++) {
    if (matches(minute, candidate.getMinutes(), 0, 59) &&
        matches(hour, candidate.getHours(), 0, 23) &&
        matches(dom, candidate.getDate(), 1, 31) &&
        matches(month, candidate.getMonth() + 1, 1, 12) &&
        matches(dow, candidate.getDay(), 0, 6)) {
      return candidate.toISOString();
    }
    candidate.setMinutes(candidate.getMinutes() + 1);
  }
  return null;
}

export function startScheduler() {
  console.log('Scheduler started.');

  async function runSchedule(s) {
    const profile = db.select().from(agentProfiles).where(eq(agentProfiles.id, s.agentProfileId)).get();
    if (!profile) return;
    try {
      const existing = db.select().from(executions).where(eq(executions.status, 'running')).all();
      await executeAgent({
        agentProfileId: profile.id,
        input: { source: 'schedule', schedule: s.name },
        actor: 'scheduler',
      });
      console.log(`[scheduler] Ran schedule ${s.name}`);
    } catch (err) {
      console.error(`[scheduler] Schedule ${s.name} failed:`, err.message);
    }
  }

  const tick = async () => {
    const nowMs = Date.now();
    const active = db.select().from(schedules).where(eq(schedules.enabled, 1)).all();
    for (const s of active) {
      if (!s.nextRunAt) {
        const next = cronToNext(s.cron);
        if (next) db.update(schedules).set({ nextRunAt: next }).where(eq(schedules.id, s.id)).run();
        continue;
      }
      if (new Date(s.nextRunAt).getTime() <= nowMs) {
        await runSchedule(s);
        const next = cronToNext(s.cron);
        db.update(schedules).set({ lastRunAt: now(), nextRunAt: next || s.nextRunAt }).where(eq(schedules.id, s.id)).run();
      }
    }
  };

  tick();
  const interval = setInterval(tick, 30_000);
  return () => clearInterval(interval);
}