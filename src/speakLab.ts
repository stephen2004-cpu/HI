export const speakDefaults = { preparation: 30, presentation: 120 };
export type SpeakSettings = typeof speakDefaults;
export const speakTopics = [
  'Tại sao việc tập bổ trợ lại quan trọng với người chơi cầu lông?',
  'Làm thế nào để duy trì thói quen đọc sách?',
  'Vai trò của AI trong việc học tập?',
];

export const speakCriteria = [
  { key: 'clear', name: 'Dễ hiểu' },
  { key: 'correct', name: 'Đúng' },
  { key: 'concise', name: 'Gọn' },
] as const;
type CriterionKey = (typeof speakCriteria)[number]['key'];
export type SpeakFeedback = {
  criteria: Record<
    CriterionKey,
    {
      status: 'met' | 'improve' | 'insufficient';
      comment: string;
      evidence: string;
    }
  >;
  priorities: string[];
};

export type SpeakSession = {
  id: string;
  topic: string;
  time: number;
  preparation: number;
  presentation: number;
  duration: number;
  notes: string;
  transcript: string;
  video?: Blob;
  audio?: Blob;
  feedback?: SpeakFeedback;
};
export type SpeakData = {
  topics: string[];
  settings: SpeakSettings;
  history: SpeakSession[];
};

export function mergeSpeakTopics(current: string[], input: string) {
  const identify = (topic: string) =>
    topic.normalize('NFC').toLocaleLowerCase('vi').replace(/\s+/g, ' ').trim();
  const used = new Set(current.map(identify));
  return [
    ...current,
    ...input.split(/\r\n?|\n/).flatMap((line) => {
      const topic = line.trim();
      const key = identify(topic);
      if (!topic || used.has(key)) return [];
      used.add(key);
      return [topic];
    }),
  ];
}

export function chooseSpeakTopic(
  topics: string[],
  last?: string,
  random = Math.random,
) {
  const candidates =
    topics.length > 1 ? topics.filter((topic) => topic !== last) : topics;
  return candidates[Math.floor(random() * candidates.length)];
}

export function speakClock(seconds: number) {
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}
