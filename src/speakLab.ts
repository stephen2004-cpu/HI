export const speakDefaults = { preparation: 30, presentation: 120 };
export type SpeakSettings = typeof speakDefaults;

export const speakOutlineFields = [
  { key: 'hook', name: 'Hook', hint: 'Câu mở đầu để thu hút người nghe' },
  { key: 'point1', name: 'Ý 1', hint: 'Luận điểm đầu tiên' },
  { key: 'example1', name: 'Ví dụ 1', hint: 'Chi tiết minh họa cho ý 1' },
  { key: 'point2', name: 'Ý 2', hint: 'Luận điểm tiếp theo' },
  { key: 'example2', name: 'Ví dụ 2', hint: 'Chi tiết minh họa cho ý 2' },
  { key: 'point3', name: 'Ý 3', hint: 'Luận điểm cuối' },
  { key: 'example3', name: 'Ví dụ 3', hint: 'Chi tiết minh họa cho ý 3' },
  { key: 'closing', name: 'Tổng kết', hint: 'Thông điệp muốn người nghe nhớ' },
] as const;

export type SpeakOutline = Partial<
  Record<(typeof speakOutlineFields)[number]['key'], string>
>;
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
