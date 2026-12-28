import { useEffect, useRef, useState, type CSSProperties } from 'react';
import {
  AudioLines,
  BookOpen,
  Camera,
  ChartNoAxesColumnIncreasing,
  Check,
  ChevronRight,
  Clock3,
  Flag,
  Layers,
  Mic,
  Pencil,
  Play,
  RotateCcw,
  Settings2,
  Sparkles,
  Square,
  Target,
  Trash2,
  Zap,
} from 'lucide-react';
import {
  chooseSpeakTopic,
  mergeSpeakTopics,
  speakClock,
  speakCriteria,
  type SpeakData,
  type SpeakFeedback,
  type SpeakSession,
  type SpeakSettings,
} from '../speakLab';
import {
  readSpeakData,
  saveSpeakSession,
  seedSpeakOutline,
  updateSpeakData,
} from '../speakStorage';
import { supabase } from '../supabase';
import useSpeakMedia from '../useSpeakMedia';
import SpeakPracticeNotes from './SpeakPracticeNotes';
import './speakLab.css';

type Round = SpeakSettings & {
  id: string;
  topic: string;
  start: number;
  end: number;
  phase: 'preparation' | 'presentation';
};
const tabs = [
  { key: 'practice', name: 'Luyện tập', icon: Play },
  { key: 'topics', name: 'Kho chủ đề', icon: Layers },
  { key: 'history', name: 'Lịch sử', icon: ChartNoAxesColumnIncreasing },
  { key: 'settings', name: 'Cài đặt', icon: Settings2 },
] as const;
type Tab = (typeof tabs)[number]['key'];
const outline = [
  [
    'Hook',
    'Mở đầu bằng một câu hỏi, câu chuyện hoặc hình ảnh khiến người nghe chú ý.',
  ],
  [
    'Ý 1',
    'Nêu luận điểm đầu tiên → kể một ví dụ cụ thể → kết lại ý bằng một câu.',
  ],
  [
    'Ý 2',
    'Nêu luận điểm tiếp theo → kể một ví dụ cụ thể → kết lại ý bằng một câu.',
  ],
  ['Ý 3', 'Nêu luận điểm cuối → kể một ví dụ cụ thể → kết lại ý bằng một câu.'],
  [
    'Ví dụ',
    'Mỗi luận điểm có một ví dụ ngắn và một câu nối ví dụ với luận điểm.',
  ],
  ['Tổng kết', 'Chốt điều quan trọng nhất bạn muốn người nghe nhớ.'],
];
const showTime = (seconds: number) =>
  seconds >= 60 && seconds % 60 === 0
    ? `${seconds / 60} phút`
    : `${seconds} giây`;

function SavedFeedback({ result }: { result: SpeakFeedback }) {
  return (
    <details className="speak-feedback">
      <summary>Kết quả đánh giá</summary>
      {speakCriteria.map(({ key, name }) => {
        const row = result.criteria[key];
        return (
          <div className="speak-criterion" data-status={row.status} key={key}>
            <span className="speak-criterion-mark" aria-hidden="true">
              {row.status === 'met'
                ? '✓'
                : row.status === 'improve'
                  ? '!'
                  : '−'}
            </span>
            <strong>{name}</strong>
            <span>
              {row.comment}
              {row.evidence && <small>“{row.evidence}”</small>}
            </span>
          </div>
        );
      })}
      {!!result.priorities.length && (
        <ul>
          {result.priorities.map((issue, i) => (
            <li key={i}>{issue}</li>
          ))}
        </ul>
      )}
    </details>
  );
}

export default function SpeakLab({ scope }: { scope: string }) {
  const [data, setData] = useState<SpeakData | null>(null);
  const [tab, setTab] = useState<Tab>('practice');
  const [batch, setBatch] = useState('');
  const [editing, setEditing] = useState<{
    index: number;
    title: string;
  } | null>(null);
  const [round, setRound] = useState<Round | null>(null);
  const [clock, setClock] = useState(Date.now);
  const [session, setSession] = useState<SpeakSession | null>(null);
  const [last, setLast] = useState('');
  const [outlineIndex, setOutlineIndex] = useState(0);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [notes, setNotes] = useState('');
  const [transcript, setTranscript] = useState('');
  const [provider, setProvider] = useState<boolean | null>(null);
  const [asking, setAsking] = useState(false);
  const [deletingRecording, setDeletingRecording] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [playback, setPlayback] = useState('');
  const live = useRef<HTMLVideoElement>(null);
  const handling = useRef(false);
  const lastOpened = useRef('');
  const media = useSpeakMedia();

  useEffect(() => {
    let active = true;
    const abort = new AbortController();
    void readSpeakData(scope)
      .then((saved) => {
        if (active) setData(saved);
      })
      .catch(() => {
        if (active)
          setError('Không mở được dữ liệu Speak Lab trên trình duyệt này.');
      });
    void fetch('/api/speak-feedback', { signal: abort.signal })
      .then(
        async (response) =>
          response.ok && (await response.json()).available === true,
      )
      .then((available) => {
        if (active) setProvider(available);
      })
      .catch(() => {
        if (active) setProvider(false);
      });
    return () => {
      active = false;
      abort.abort();
    };
  }, [scope]);

  useEffect(() => {
    const element = live.current;
    if (element) element.srcObject = media.stream;
  }, [media.stream, tab]);

  useEffect(() => {
    if (!session?.video) {
      setPlayback('');
      return;
    }
    const url = URL.createObjectURL(session.video);
    setPlayback(url);
    return () => URL.revokeObjectURL(url);
  }, [session?.video]);

  const commit = async (change: (current: SpeakData) => SpeakData) => {
    try {
      const saved = await updateSpeakData(scope, change);
      setData(saved);
      setError('');
      return saved;
    } catch {
      setError(
        'Chưa lưu được dữ liệu Speak Lab. Kiểm tra dung lượng rồi thử lại.',
      );
      return null;
    }
  };

  const open = (item: SpeakSession) => {
    lastOpened.current = item.id;
    setSession(item);
    setNotes(item.notes);
    setTranscript(item.transcript);
    setTab('practice');
    setMessage('');
  };

  const finish = async (current: Round) => {
    if (handling.current) return;
    handling.current = true;
    setFinishing(true);
    const duration =
      current.phase === 'presentation'
        ? Math.max(
            0,
            Math.min(
              current.presentation,
              Math.round((Date.now() - current.start) / 1000),
            ),
          )
        : 0;
    const capture = await media.finish();
    const item: SpeakSession = {
      id: current.id,
      topic: current.topic,
      preparation: current.preparation,
      presentation: current.presentation,
      duration,
      time: Date.now(),
      notes: '',
      transcript: '',
      ...capture,
    };
    setRound(null);
    open(item);
    await commit((saved) => saveSpeakSession(saved, item));
    setFinishing(false);
    handling.current = false;
  };

  useEffect(() => {
    if (!round) return;
    const tick = () => {
      const now = Date.now();
      setClock(now);
      if (now < round.end || handling.current) return;
      if (round.phase === 'preparation') {
        setRound((current) =>
          current === round
            ? {
                ...round,
                start: now,
                end: now + round.presentation * 1000,
                phase: 'presentation',
              }
            : current,
        );
      } else void finish(round);
    };
    const interval = window.setInterval(tick, 160);
    const alarm = window.setTimeout(tick, Math.max(0, round.end - Date.now()));
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(interval);
      window.clearTimeout(alarm);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [round]);

  useEffect(() => {
    if (round?.phase === 'presentation' && media.stream) media.start();
  }, [round?.phase, media.stream]);

  const start = (topic?: string) => {
    if (!data || round || finishing) return;
    const picked = topic ?? chooseSpeakTopic(data.topics, last);
    if (!picked) {
      setTab('topics');
      return;
    }
    const time = Date.now();
    if (!topic && !session)
      void seedSpeakOutline(scope, picked).catch(() =>
        setError('Chưa chép được dàn ý chung vào chủ đề này.'),
      );
    const { preparation, presentation } = data.settings;
    lastOpened.current = '';
    setSession(null);
    setLast(picked);
    setClock(time);
    setRound({
      ...data.settings,
      topic: picked,
      id: crypto.randomUUID(),
      start: time,
      phase: preparation ? 'preparation' : 'presentation',
      end: time + (preparation || presentation) * 1000,
    });
    setTab('practice');
    setOutlineIndex(0);
    setMessage('');
  };

  const updateSession = async (
    item: SpeakSession,
    patch: Partial<SpeakSession>,
  ) => {
    const saved = await commit((current) =>
      saveSpeakSession(current, {
        ...(current.history.find((s) => s.id === item.id) ?? item),
        ...patch,
      }),
    );
    if (saved && lastOpened.current === item.id)
      setSession(saved.history.find((s) => s.id === item.id)!);
    return !!saved;
  };

  const deleteRecording = async (item: SpeakSession) => {
    if (
      deletingRecording ||
      !window.confirm(
        'Xóa video và âm thanh của buổi luyện này khỏi trình duyệt? Ghi chú và bản chép lời sẽ được giữ lại.',
      )
    )
      return;
    setDeletingRecording(true);
    setMessage('');
    try {
      if (await updateSession(item, { video: undefined, audio: undefined })) {
        setMessage('Đã xóa bản ghi khỏi thiết bị này.');
      }
    } finally {
      setDeletingRecording(false);
    }
  };

  const review = async () => {
    if (!session || !provider || asking) return;
    const item = session;
    setAsking(true);
    setError('');
    try {
      const token = (await supabase?.auth.getSession())?.data.session
        ?.access_token;
      if (!token) throw Error('Đăng nhập LBD Focus để nhận xét bằng AI.');
      const text = transcript.trim();
      let audio: string | undefined;
      if (!text && item.audio) {
        if (item.audio.size > 2250000)
          throw Error('Bản ghi âm quá lớn. Hãy nhập bản chép lời để gửi AI.');
        audio = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result).split(',')[1]);
          reader.onerror = reject;
          reader.readAsDataURL(item.audio!);
        });
      }
      const response = await fetch('/api/speak-feedback', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          topic: item.topic,
          transcript: text,
          audio,
          mime: item.audio?.type,
        }),
        signal: AbortSignal.timeout(70000),
      });
      const result = await response.json();
      if (!response.ok || !result.feedback)
        throw Error(result.error || 'Chưa nhận được nhận xét AI.');
      if (
        await updateSession(item, {
          transcript: result.transcript,
          feedback: result.feedback,
          notes,
        })
      ) {
        if (lastOpened.current === item.id) setTranscript(result.transcript);
        setMessage('Đã lưu kết quả đánh giá trong Lịch sử.');
      }
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Không nhận được nhận xét. Hãy thử lại.',
      );
    } finally {
      setAsking(false);
    }
  };

  const addTopics = async (text: string) => {
    if (!text.trim()) return;
    let added = 0;
    const saved = await commit((current) => {
      const topics = mergeSpeakTopics(current.topics, text);
      added = topics.length - current.topics.length;
      return { ...current, topics };
    });
    if (saved) {
      setBatch('');
      setMessage(
        added ? `Đã thêm ${added} chủ đề.` : 'Các chủ đề này đã có trong kho.',
      );
    }
  };

  const topicPanel = data && (
    <section className="speak-card speak-topics">
      <h2>
        <BookOpen size={18} /> Ngân hàng chủ đề
      </h2>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void addTopics(batch);
        }}
      >
        <label className="speak-muted" htmlFor="speak-batch">
          Dán hoặc nhập nhiều chủ đề, mỗi dòng một chủ đề.
        </label>
        <textarea
          id="speak-batch"
          value={batch}
          rows={5}
          placeholder="Nhập một chủ đề trên mỗi dòng…"
          onChange={(event) => setBatch(event.target.value)}
          onPaste={(event) => {
            const text = event.clipboardData.getData('text/plain');
            if (!text.trim()) return;
            event.preventDefault();
            void addTopics([batch, text].filter(Boolean).join('\n'));
          }}
        />
        <div className="speak-topic-actions">
          <button className="speak-secondary" disabled={!batch.trim()}>
            Thêm chủ đề
          </button>
          <span>{data.topics.length} chủ đề</span>
        </div>
      </form>
      <ol className="speak-topic-list">
        {data.topics.map((topic, index) => (
          <li
            data-current={topic === (round?.topic ?? session?.topic)}
            key={topic}
          >
            <span className="speak-index">{index + 1}</span>
            {editing?.index === index ? (
              <form
                onSubmit={async (event) => {
                  event.preventDefault();
                  const title = editing.title.trim();
                  if (!title) return;
                  if (
                    mergeSpeakTopics(
                      data.topics.filter((_, i) => i !== index),
                      title,
                    ).at(-1) !== title ||
                    mergeSpeakTopics(
                      data.topics.filter((_, i) => i !== index),
                      title,
                    ).length !== data.topics.length
                  ) {
                    setError('Chủ đề đã tồn tại.');
                    return;
                  }
                  if (
                    await commit((saved) => ({
                      ...saved,
                      topics: saved.topics.map((t) =>
                        t === topic ? title : t,
                      ),
                    }))
                  )
                    setEditing(null);
                }}
              >
                <input
                  autoFocus
                  aria-label="Sửa nội dung chủ đề"
                  required
                  value={editing.title}
                  onChange={(event) =>
                    setEditing({ index, title: event.target.value })
                  }
                />
                <button className="speak-icon" aria-label="Lưu chủ đề">
                  <Check size={15} />
                </button>
              </form>
            ) : (
              <>
                <span className="speak-topic-text">{topic}</span>
                <button
                  className="speak-icon"
                  aria-label={`Sửa chủ đề ${index + 1}`}
                  onClick={() => setEditing({ index, title: topic })}
                >
                  <Pencil size={14} />
                </button>
                <button
                  className="speak-icon"
                  aria-label={`Xóa chủ đề ${index + 1}`}
                  onClick={() =>
                    void commit((saved) => ({
                      ...saved,
                      topics: saved.topics.filter((t) => t !== topic),
                    }))
                  }
                >
                  <Trash2 size={14} />
                </button>
              </>
            )}
          </li>
        ))}
      </ol>
      {data.topics.length > 0 && (
        <button
          className="speak-text"
          onClick={() => {
            if (window.confirm('Xóa toàn bộ chủ đề trong kho?'))
              void commit((saved) => ({ ...saved, topics: [] }));
          }}
        >
          <Trash2 size={14} /> Xóa tất cả chủ đề
        </button>
      )}
    </section>
  );

  if (!data)
    return (
      <section className="speak-lab">
        <h1>Training</h1>
        <p role={error ? 'alert' : 'status'}>{error || 'Đang mở Speak Lab…'}</p>
      </section>
    );
  const seconds = round
    ? Math.max(0, Math.ceil((round.end - clock) / 1000))
    : session
      ? 0
      : data.settings.preparation;
  const total =
    round?.phase === 'presentation'
      ? round.presentation
      : (round?.preparation ?? data.settings.preparation);
  const phase = round?.phase ?? (session ? 'review' : 'idle');
  const label =
    phase === 'presentation'
      ? 'Trình bày'
      : phase === 'review'
        ? 'Đã kết thúc'
        : 'Chuẩn bị';
  const setupTime = (name: keyof SpeakSettings, value: number) =>
    void commit((current) => ({
      ...current,
      settings: { ...current.settings, [name]: value },
    }));

  return (
    <section
      className="speak-lab"
      data-workspace-editing={!!round || asking || finishing || undefined}
      aria-labelledby="speak-title"
    >
      <header className="speak-heading">
        <div>
          <h1 id="speak-title">Training</h1>
          <p>Feynman · Giải thích cho người mới, tìm chỗ chưa rõ và trình bày lại.</p>
        </div>
        <div className="speak-heading-actions">
          <button onClick={() => setTab('settings')}>
            <Clock3 size={21} />
            <span>
              <strong>Thời gian mặc định</strong>
              <small>
                Chuẩn bị {showTime(data.settings.preparation)} · Nói{' '}
                {showTime(data.settings.presentation)}
              </small>
            </span>
            <ChevronRight size={15} />
          </button>
          <button onClick={() => setTab('history')}>
            <ChartNoAxesColumnIncreasing size={21} />
            <span>
              <strong>Lịch sử luyện tập</strong>
              <small>Đã luyện {data.history.length} buổi</small>
            </span>
            <ChevronRight size={15} />
          </button>
        </div>
      </header>
      <div className="speak-subnav" aria-label="Các mục Speak Lab">
        {tabs.map(({ key, name, icon: Icon }) => (
          <button
            key={key}
            aria-current={tab === key ? 'page' : undefined}
            onClick={() => setTab(key)}
          >
            <Icon size={16} />
            {name}
          </button>
        ))}
      </div>
      {error && (
        <p className="speak-alert" role="alert">
          {error}
        </p>
      )}
      {message && (
        <p className="speak-message" role="status">
          {message}
        </p>
      )}
      {tab !== 'practice' && round && (
        <button className="speak-secondary" onClick={() => setTab('practice')}>
          {label} · {speakClock(seconds)} · Quay lại phiên
        </button>
      )}
      {tab === 'practice' && (
        <div className="speak-grid">
          <section className="speak-card speak-practice" data-phase={phase}>
            <h2>
              <Target size={18} /> Phiên luyện tập
            </h2>
            <div className="speak-time-options">
              {(['preparation', 'presentation'] as const).map((key) => (
                <label key={key}>
                  {key === 'preparation' ? (
                    <Clock3 size={18} />
                  ) : (
                    <Mic size={18} />
                  )}
                  <span>
                    {key === 'preparation'
                      ? 'Thời gian chuẩn bị'
                      : 'Thời gian trình bày'}
                    <select
                      aria-label={
                        key === 'preparation'
                          ? 'Thời gian chuẩn bị'
                          : 'Thời gian trình bày'
                      }
                      value={data.settings[key]}
                      disabled={!!round}
                      onChange={(event) => setupTime(key, +event.target.value)}
                    >
                      {[
                        ...new Set([
                          data.settings[key],
                          ...(key === 'preparation'
                            ? [0, 15, 30, 45, 60]
                            : [30, 60, 90, 120, 180, 300]),
                        ]),
                      ]
                        .sort((a, b) => a - b)
                        .map((time) => (
                          <option key={time} value={time}>
                            {showTime(time)}
                          </option>
                        ))}
                    </select>
                  </span>
                </label>
              ))}
            </div>
            <div className="speak-current">
              <small>
                <Target size={14} /> Chủ đề hiện tại
              </small>
              <strong>
                {round?.topic ??
                  session?.topic ??
                  'Bắt đầu để nhận chủ đề ngẫu nhiên'}
              </strong>
            </div>
            <div
              className="speak-clock"
              style={
                {
                  '--done': `${total ? (seconds / total) * 100 : 0}%`,
                } as CSSProperties
              }
              role="timer"
              aria-label={`${label} ${speakClock(seconds)}`}
            >
              <div>
                <strong>
                  {phase === 'preparation' || phase === 'idle'
                    ? seconds
                    : speakClock(seconds)}
                </strong>
                <small>{phase === 'idle' ? 'giây chuẩn bị' : label}</small>
              </div>
            </div>
            <p className="speak-outline-label">Sắp ý theo cấu trúc</p>
            <div className="speak-outline">
              {outline.map(([title], index) => (
                <button
                  key={title}
                  aria-pressed={outlineIndex === index}
                  onClick={() => setOutlineIndex(index)}
                >
                  {index === 0 ? (
                    <Zap size={14} />
                  ) : index === 5 ? (
                    <Flag size={14} />
                  ) : (
                    <Layers size={14} />
                  )}
                  {title}
                </button>
              ))}
            </div>
            <p className="speak-outline-tip">{outline[outlineIndex][1]}</p>
            {round ? (
              <div className="speak-actions">
                {round.phase === 'preparation' && (
                  <button
                    className="speak-primary"
                    onClick={() => {
                      const now = Date.now();
                      setClock(now);
                      setRound({
                        ...round,
                        phase: 'presentation',
                        start: now,
                        end: now + round.presentation * 1000,
                      });
                    }}
                  >
                    <Play size={17} /> Trình bày ngay
                  </button>
                )}
                <button
                  className={
                    round.phase === 'presentation'
                      ? 'speak-primary'
                      : 'speak-secondary'
                  }
                  disabled={finishing}
                  onClick={() => void finish(round)}
                >
                  <Square size={15} />{' '}
                  {finishing ? 'Đang lưu phiên…' : 'Kết thúc phiên'}
                </button>
              </div>
            ) : (
              <button
                className="speak-primary speak-start"
                disabled={finishing}
                onClick={() => start()}
              >
                <Play size={19} /> {session ? 'Chủ đề mới' : 'Bắt đầu'}
              </button>
            )}
            {session && (
              <button
                className="speak-text"
                disabled={finishing || asking}
                onClick={() => start(session.topic)}
              >
                <RotateCcw size={15} /> Luyện lại chủ đề này
              </button>
            )}
          </section>
          <section className="speak-card speak-camera">
            <h2>
              <Sparkles size={18} /> Trình bày <span>(Ghi hình)</span>
            </h2>
            <div className="speak-video">
              {media.stream ? (
                <video
                  ref={live}
                  autoPlay
                  muted
                  playsInline
                  aria-label="Xem trước camera"
                />
              ) : session?.video && playback ? (
                <video
                  src={playback}
                  controls
                  playsInline
                  aria-label="Bản ghi luyện tập"
                />
              ) : (
                <div className="speak-camera-empty">
                  <Camera size={32} />
                  <span>Camera và mic đang tắt</span>
                </div>
              )}
              {media.recording && <span className="speak-rec">● REC</span>}
              <span className="speak-video-clock">
                {speakClock(
                  round?.phase === 'presentation'
                    ? seconds
                    : session
                      ? session.duration
                      : data.settings.presentation,
                )}
              </span>
            </div>
            {media.error && (
              <p className="speak-muted" role="alert">
                {media.error}
              </p>
            )}
            <div className="speak-camera-actions">
              {media.recording ? (
                <button
                  className="speak-stop"
                  aria-label="Dừng ghi hình và kết thúc"
                  onClick={() => round && void finish(round)}
                >
                  <Square size={17} />
                </button>
              ) : media.stream ? (
                <button
                  className="speak-secondary"
                  onClick={() => void media.finish()}
                >
                  <Camera size={16} /> Tắt camera và mic
                </button>
              ) : (
                <button
                  className="speak-secondary"
                  disabled={media.requesting || finishing || !!session}
                  onClick={() => void media.enable()}
                >
                  <Camera size={16} />{' '}
                  {media.requesting ? 'Đang xin quyền…' : 'Bật camera và mic'}
                </button>
              )}
            </div>
            {!media.stream && !session && (
              <p className="speak-muted">
                Camera được bật theo lựa chọn của bạn. Bản ghi chỉ bắt đầu ở
                bước trình bày.
              </p>
            )}
            <SpeakPracticeNotes
              scope={scope}
              topic={round?.topic ?? session?.topic ?? ''}
            />
          </section>
          {session && (
            <section className="speak-card speak-session-notes">
              <h2>
                <AudioLines size={18} /> Bản chép lời và ghi chú
              </h2>
              <label>
                Bản chép lời
                <textarea
                  value={transcript}
                  maxLength={18000}
                  rows={4}
                  onChange={(event) => setTranscript(event.target.value)}
                />
              </label>
              <label>
                Ghi chú buổi luyện
                <textarea
                  value={notes}
                  maxLength={6000}
                  rows={3}
                  onChange={(event) => setNotes(event.target.value)}
                />
              </label>
              <div className="speak-actions">
                <button
                  className="speak-secondary"
                  onClick={async () => {
                    if (
                      await updateSession(session, {
                        notes,
                        transcript,
                        ...(transcript.trim() !== session.transcript
                          ? { feedback: undefined }
                          : {}),
                      })
                    )
                      setMessage('Đã lưu buổi luyện và ghi chú.');
                  }}
                >
                  <Check size={16} /> Lưu ghi chú
                </button>
                {provider && scope !== 'guest' && (
                  <button
                    className="speak-primary"
                    disabled={
                      asking ||
                      (!session.audio && transcript.trim().length < 12)
                    }
                    onClick={() => void review()}
                  >
                    <Sparkles size={16} />{' '}
                    {asking ? 'Đang nhận xét…' : 'Nhận xét bằng AI'}
                  </button>
                )}
              </div>
              {provider && scope !== 'guest' && (
                <p className="speak-muted">
                  Bấm nhận xét để gửi bản chép lời, hoặc âm thanh nếu chưa nhập
                  lời. Video được giữ trong trình duyệt.
                </p>
              )}
            </section>
          )}
        </div>
      )}
      {tab === 'topics' && topicPanel}
      {tab === 'settings' && (
        <section className="speak-card speak-settings">
          <h2>
            <Settings2 size={18} /> Thời gian mặc định
          </h2>
          <form
            onSubmit={async (event) => {
              event.preventDefault();
              const values = new FormData(event.currentTarget);
              const preparation = Number(values.get('preparation')),
                presentation = Number(values.get('presentation'));
              if (
                await commit((current) => ({
                  ...current,
                  settings: { preparation, presentation },
                }))
              )
                setMessage('Đã lưu thời gian luyện.');
            }}
          >
            <label>
              Giây chuẩn bị
              <input
                name="preparation"
                required
                type="number"
                min="0"
                max="300"
                defaultValue={data.settings.preparation}
              />
            </label>
            <label>
              Giây trình bày
              <input
                name="presentation"
                required
                type="number"
                min="1"
                max="600"
                defaultValue={data.settings.presentation}
              />
            </label>
            <button className="speak-primary">Lưu thời gian</button>
          </form>
        </section>
      )}
      {tab === 'history' && (
        <section className="speak-card speak-history">
          <h2>
            <ChartNoAxesColumnIncreasing size={18} /> Lịch sử luyện tập
          </h2>
          {!data.history.length && (
            <p className="speak-muted">Chưa có buổi luyện nào.</p>
          )}
          {data.history.map((item) => (
            <article key={item.id}>
              <div>
                <strong>{item.topic}</strong>
                <small>
                  {new Date(item.time).toLocaleString('vi-VN')} ·{' '}
                  {speakClock(item.duration)}
                </small>
                {item.notes && <p>{item.notes}</p>}
                {item.feedback && <SavedFeedback result={item.feedback} />}
              </div>
              <div className="speak-actions">
                <button
                  className="speak-secondary"
                  disabled={!!round || finishing}
                  onClick={() => open(item)}
                >
                  Xem buổi luyện
                </button>
                <button
                  className="speak-secondary"
                  disabled={!!round || finishing}
                  onClick={() => start(item.topic)}
                >
                  Luyện lại
                </button>
                {(item.video || item.audio) && (
                  <button
                    className="speak-secondary speak-delete-recording"
                    disabled={deletingRecording}
                    onClick={() => void deleteRecording(item)}
                  >
                    <Trash2 size={16} />{' '}
                    {item.video ? 'Xóa video' : 'Xóa âm thanh'}
                  </button>
                )}
              </div>
            </article>
          ))}
        </section>
      )}
    </section>
  );
}
