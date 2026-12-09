// Timer — internal service, no OAuth2. Also the reliable demo trigger when a
// provider is down (services.md, "Known risks").
import { Connector, Occurrence } from '../node.types';

/**
 * The clock, in one place so a test can move it.
 *
 * A schedule that can only be tested by waiting until Tuesday is a schedule
 * nobody tests.
 */
export const clock = { now: (): Date => new Date() };

const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;

export const timer: Connector = {
  service: { id: 'timer', name: 'Timer', auth: 'none' },
  actions: [
    {
      id: 'timer.weekly_at',
      name: 'At a chosen time on chosen weekdays',
      params: [
        { id: 'time', type: 'string', required: true, description: 'HH:MM, 24-hour, UTC' },
        { id: 'weekdays', type: 'string', required: true, description: 'Comma-separated: mon,tue,wed,thu,fri,sat,sun' },
      ],
      publishes: [
        { id: 'date', type: 'string' },
        { id: 'weekday', type: 'string' },
      ],
      /**
       * M20 (Murchid). Detection for a schedule, which is the one Action with
       * no third party to ask.
       *
       * **What "the same occurrence" means here**, which is the whole question
       * the scheduler (M19) deduplicates on: one occurrence per *scheduled
       * instant*, identified by `<date>T<time>`. Not per poll, and not per
       * minute. The scheduler polls on its own interval and has no idea what a
       * week is; it only promises never to run the same `Occurrence.id` twice.
       *
       * So this returns the occurrence for today **for as long as today's time
       * has passed** - every poll, all day - and relies on that promise. That
       * looks wasteful and is the deliberate choice: the alternative is to
       * answer only in a narrow window around the instant, which silently
       * skips the whole day if the server was restarting, deploying or simply
       * slow during that window. Repeating a known id costs a table lookup;
       * missing the window costs the run, and a scheduled trigger that
       * sometimes does not fire is the hardest kind of bug to see.
       *
       * It also means a workflow created at 18:00 for 09:00 fires immediately
       * on its first poll, for the same reason - today's instant has passed and
       * has never run. Firing once on creation is visible and explainable;
       * waiting a week to find out whether it works is not.
       */
      poll: async (ctx): Promise<Occurrence[]> => {
        const time = parseTime(ctx.params.time);
        const days = parseWeekdays(ctx.params.weekdays);
        if (!time || days.length === 0) return [];

        const now = clock.now();
        const weekday = WEEKDAYS[now.getUTCDay()];
        if (!days.includes(weekday)) return [];

        const minutesNow = now.getUTCHours() * 60 + now.getUTCMinutes();
        if (minutesNow < time.hour * 60 + time.minute) return [];

        const date = now.toISOString().slice(0, 10);
        return [{ id: `${date}T${ctx.params.time}`, values: { date, weekday } }];
      },
    },
  ],
  reactions: [],
};

/**
 * Returns null rather than throwing on a malformed value.
 *
 * A hook runs unattended, every minute, with nobody reading its output. A
 * throw here would be an error logged forever for a workflow that simply
 * cannot fire; the save-time validator is where a bad `time` should be
 * refused, once, to the user's face.
 */
function parseTime(value: string | undefined): { hour: number; minute: number } | null {
  const m = /^([01][0-9]|2[0-3]):([0-5][0-9])$/.exec(value ?? '');
  return m ? { hour: Number(m[1]), minute: Number(m[2]) } : null;
}

function parseWeekdays(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((d) => d.trim().toLowerCase())
    .filter((d): d is (typeof WEEKDAYS)[number] => (WEEKDAYS as readonly string[]).includes(d));
}
