import { expect, it } from 'vitest';
import { chooseSpeakTopic, mergeSpeakTopics, speakClock } from './speakLab';

it('deduplicates pasted Vietnamese topics and preserves original wording', () => {
  expect(
    mergeSpeakTopics(
      ['Luyện nói'],
      ' luyện  NÓI\r\n  Làm việc  \n\nLàm việc\rĐọc sách',
    ),
  ).toEqual(['Luyện nói', 'Làm việc', 'Đọc sách']);
  expect(mergeSpeakTopics(['Đọc sách'], 'Đọc sách'.normalize('NFD'))).toEqual([
    'Đọc sách',
  ]);
});
it('selects from the real topic bank and rounds do not repeat immediately', () => {
  expect(chooseSpeakTopic(['A', 'B', 'C'], 'A', () => 0.9)).toBe('C');
  expect(chooseSpeakTopic(['A'], 'A')).toBe('A');
  expect(chooseSpeakTopic([])).toBeUndefined();
  expect(speakClock(120)).toBe('02:00');
});
