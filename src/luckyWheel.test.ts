import { expect, it } from 'vitest';
import { nextWheelAngle, pickWheelIndex, wheelWinnerAngle } from './luckyWheel';

it('rejects the out-of-range values that would bias a wheel with three names', () => {
  const draws = [2 ** 32 - 1, 4];
  expect(pickWheelIndex(3, () => draws.shift()!)).toBe(1);
  expect(draws).toEqual([]);
});

it('stops the center of the chosen slice at the pointer after several turns', () => {
  const start = 1807;
  for (let winner = 0; winner < 7; winner++) {
    const stop = nextWheelAngle(start, 7, winner);
    expect(stop - start).toBeGreaterThanOrEqual(1440);
    expect((stop - wheelWinnerAngle(7, winner)) / 360).toBeCloseTo(
      Math.round((stop - wheelWinnerAngle(7, winner)) / 360),
    );
  }
});
