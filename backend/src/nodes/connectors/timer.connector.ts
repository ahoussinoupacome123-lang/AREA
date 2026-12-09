// Timer — internal service, no OAuth2. Also the reliable demo trigger when a
// provider is down (services.md, "Known risks").
import { Connector } from '../node.types';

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
      // poll(): M20 (Murchid) — dedup on the date.
    },
  ],
  reactions: [],
};
