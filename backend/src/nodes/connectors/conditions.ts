// Condition expressions. Pure functions of their params: no I/O, and never an
// evaluation of user-supplied code — a condition compares data, it does not
// run it (subject, page 7).
import { ConditionType } from '../node.types';

export const CONDITIONS: ConditionType[] = [
  {
    id: 'text.contains',
    name: 'Text contains',
    params: [
      { id: 'value', type: 'string', required: true },
      { id: 'needle', type: 'string', required: true },
      { id: 'case_sensitive', type: 'boolean', required: false },
    ],
    evaluate: (p) =>
      p.case_sensitive === 'true'
        ? p.value.includes(p.needle)
        : p.value.toLowerCase().includes(p.needle.toLowerCase()),
  },
  {
    id: 'text.equals',
    name: 'Text equals',
    params: [
      { id: 'value', type: 'string', required: true },
      { id: 'expected', type: 'string', required: true },
    ],
    evaluate: (p) => p.value === p.expected,
  },
  {
    id: 'number.gt',
    name: 'Number is greater than',
    params: [
      { id: 'value', type: 'integer', required: true },
      { id: 'threshold', type: 'integer', required: true },
    ],
    evaluate: (p) => Number(p.value) > Number(p.threshold),
  },
];
