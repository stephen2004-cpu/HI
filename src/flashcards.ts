export const ratings = [
  { id: 'again', label: 'Chưa nhớ', quality: 1 },
  { id: 'hard', label: 'Khó', quality: 3 },
  { id: 'good', label: 'Nhớ', quality: 4 },
  { id: 'easy', label: 'Rất nhớ', quality: 5 },
] as const;
export type Rating = (typeof ratings)[number]['id'];
export type FlashPlan = {
  ease: number;
  interval: number;
  repetitions: number;
  due: string;
};
export type FlashSide = { text: string; image?: string };
export type FlashCard = {
  id: string;
  deckId: string;
  front: FlashSide;
  back: FlashSide;
  plan?: FlashPlan;
};
export type FlashDeck = {
  id: string;
  name: string;
  category: string;
  updated: number;
};
export type FlashReview = {
  id: string;
  cardId: string;
  deckId: string;
  time: number;
  rating: Rating;
  plan: FlashPlan;
};
export type FlashLibrary = {
  version: 1;
  decks: FlashDeck[];
  cards: FlashCard[];
  reviews: FlashReview[];
};
export const emptyFlashcards: FlashLibrary = {
  version: 1,
  decks: [],
  cards: [],
  reviews: [],
};
export const flashImageBudget = 650000;

export function flashDay(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
export function flashDayAfter(day: string, distance: number) {
  const civil = new Date(`${day}T12:00:00Z`);
  civil.setUTCDate(civil.getUTCDate() + distance);
  return civil.toISOString().slice(0, 10);
}
const validDay = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T12:00:00Z');
  return Number.isFinite(+date) && date.toISOString().startsWith(value);
};
const validPlan = (plan: FlashPlan) =>
  plan &&
  Number.isFinite(plan.ease) &&
  plan.ease >= 1.3 &&
  Number.isSafeInteger(plan.interval) &&
  plan.interval >= 1 &&
  plan.interval <= 36500 &&
  Number.isSafeInteger(plan.repetitions) &&
  plan.repetitions >= 0 &&
  validDay(plan.due);
const validSide = (side: FlashSide) =>
  side &&
  typeof side.text === 'string' &&
  (side.image === undefined ||
    (typeof side.image === 'string' &&
      /^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/]+=*$/.test(
        side.image,
      )));
const unique = (items: { id: string }[]) =>
  new Set(items.map(({ id }) => id)).size === items.length;
export function validFlashcards(value: unknown): value is FlashLibrary {
  const library = value as FlashLibrary | undefined;
  return (
    !!library &&
    library.version === 1 &&
    Array.isArray(library.decks) &&
    library.decks.every(
      (d) =>
        !!d &&
        typeof d.id === 'string' &&
        !!d.id &&
        typeof d.name === 'string' &&
        !!d.name.trim() &&
        typeof d.category === 'string' &&
        Number.isFinite(d.updated),
    ) &&
    unique(library.decks) &&
    Array.isArray(library.cards) &&
    library.cards.every(
      (c) =>
        !!c &&
        typeof c.id === 'string' &&
        !!c.id &&
        library.decks.some((d) => d.id === c.deckId) &&
        validSide(c.front) &&
        validSide(c.back) &&
        (c.plan === undefined || validPlan(c.plan)),
    ) &&
    unique(library.cards) &&
    Array.isArray(library.reviews) &&
    library.reviews.every(
      (r) =>
        !!r &&
        typeof r.id === 'string' &&
        typeof r.cardId === 'string' &&
        typeof r.deckId === 'string' &&
        Number.isFinite(r.time) &&
        ratings.some((rating) => rating.id === r.rating) &&
        validPlan(r.plan),
    ) &&
    unique(library.reviews)
  );
}

/** SuperMemo SM-2 with four mapped quality scores and a one-day lapse interval. See docs/flashcards.md. */
export function flashSchedule(
  rating: Rating,
  day: string,
  previous?: FlashPlan,
): FlashPlan {
  const quality = ratings.find((option) => option.id === rating)!.quality;
  const oldEase = previous?.ease ?? 2.5;
  const distance = 5 - quality;
  const ease = Math.max(
    1.3,
    Math.round((oldEase + 0.1 - distance * (0.08 + distance * 0.02)) * 100) /
      100,
  );
  const repetitions = quality < 3 ? 0 : (previous?.repetitions ?? 0) + 1;
  const interval =
    repetitions <= 1
      ? 1
      : repetitions === 2
        ? 6
        : Math.min(36500, Math.ceil(previous!.interval * oldEase));
  return { ease, interval, repetitions, due: flashDayAfter(day, interval) };
}

export function flashQueue(cards: FlashCard[], today: string) {
  return cards
    .filter((card) => !card.plan || card.plan.due <= today)
    .sort((a, b) =>
      (a.plan?.due ?? '9999').localeCompare(b.plan?.due ?? '9999'),
    );
}

export async function flashImage(file: File) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    let scale = Math.min(
      1,
      860 / Math.max(image.naturalWidth, image.naturalHeight),
    );
    for (let attempt = 0; attempt < 5; attempt++, scale *= 0.68) {
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      canvas
        .getContext('2d')!
        .drawImage(image, 0, 0, canvas.width, canvas.height);
      const value = canvas.toDataURL('image/webp', 0.74);
      if (value.length <= 120000) return value;
    }
    throw Error('Ảnh quá lớn sau khi thu nhỏ.');
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function flashImagesSize(library: FlashLibrary) {
  return library.cards.reduce(
    (size, card) =>
      size + (card.front.image?.length ?? 0) + (card.back.image?.length ?? 0),
    0,
  );
}
