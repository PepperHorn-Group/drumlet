import { describe, expect, it } from 'vitest';
import { TIME_SIGNATURES } from '../state/sequencerReducer.js';
import { countAt, planCountIn } from './countIn.js';

/** At 60 beats a minute of the meter's own beats: `number@seconds`, `!` on an accent, then the length of two bars. */
const EXPECTED: Record<string, [string, number]> = {
  '4/4': ['1!@0 2@2 1!@4 2@5 3@6 4@7', 8],
  '3/4': ['1!@0 1!@3 2@4 3@5', 6],
  '2/4': ['1!@0 1!@2 2@3', 4],
  '6/8': ['1!@0 1!@6 2@9', 12],
  '12/8': ['1!@0 2@6 1!@12 2@15 3@18 4@21', 24],
  '5/4': ['1!@0 1!@5 2@6 3@7 4@8 5@9', 10],
  '7/8': ['1!@0 1!@7 2@8 3@9 4@10 5@11 6@12 7@13', 14],
  '2/2': ['1!@0 1!@2 2@3', 4],
};

describe('the count-in', () => {
  it.each(TIME_SIGNATURES.map(({ label, num, noteValue }) => ({ label, beatsPerBar: num, noteValue })))(
    'counts two bars of $label', ({ label, beatsPerBar, noteValue }) => {
      for (const bpm of [60, 137]) {
        const { counts, duration } = planCountIn({ bpm, beatsPerBar, noteValue });
        const seconds = (time: number) => +(time * bpm / 60).toFixed(9);
        const said = counts.map(({ number, time, accent }) => `${number}${accent ? '!' : ''}@${seconds(time)}`).join(' ');
        expect([said, seconds(duration)]).toEqual(EXPECTED[label]);
      }
    },
  );

  it('keeps the last number, resting, until the next one', () => {
    const plan = planCountIn({ bpm: 60, beatsPerBar: 4, noteValue: '1/4' });
    const at = (time: number) => {
      const count = countAt(plan, time);
      return count && `${count.number}${count.resting ? ' rests' : ''}${count.last ? ' last' : ''}`;
    };
    expect([-0.01, 0, 0.99, 1, 1.99, 2, 3, 4, 5, 7, 7.99, 8].map(at)).toEqual(
      [null, '1', '1', '1 rests', '1 rests', '2', '2 rests', '1', '2', '4 last', '4 last', null],
    );
  });
});
