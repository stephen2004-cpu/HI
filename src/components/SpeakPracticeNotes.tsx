import { useEffect, useId, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  GripHorizontal,
  NotebookPen,
} from 'lucide-react';
import { speakOutlineFields, type SpeakOutline } from '../speakLab';
import { readSpeakOutline, saveSpeakOutline } from '../speakStorage';

const minHeight = 112;
const maxHeight = 560;
const defaultHeight = 244;
const fitHeight = (height: number) =>
  Math.min(maxHeight, Math.max(minHeight, Math.round(height)));

function OutlineFields({ scope, topic }: { scope: string; topic: string }) {
  const [outline, setOutline] = useState<SpeakOutline | null>(null);
  const [error, setError] = useState('');
  const pending = useRef<SpeakOutline>({});
  const fieldId = useId();

  useEffect(() => {
    let active = true;
    void readSpeakOutline(scope, topic)
      .then((saved) => {
        if (active) setOutline(saved);
      })
      .catch(() => {
        if (active) {
          setOutline({});
          setError('Chưa mở được ghi chú đã lưu trên trình duyệt này.');
        }
      });
    return () => {
      active = false;
    };
  }, [scope, topic]);

  function change(key: keyof SpeakOutline, value: string) {
    setOutline((current) => ({ ...current, [key]: value }));
    pending.current[key] = value;
    const fields = { ...pending.current };
    void saveSpeakOutline(scope, topic, fields)
      .then(() => {
        for (const { key } of speakOutlineFields) {
          if (pending.current[key] === fields[key]) delete pending.current[key];
        }
        if (!Object.keys(pending.current).length) setError('');
      })
      .catch(() =>
        setError('Chưa lưu được ghi chú. Hãy thử chỉnh lại để lưu.'),
      );
  }

  if (!outline)
    return (
      <p className="speak-muted" role="status">
        Đang mở ghi chú…
      </p>
    );
  return (
    <>
      {error && (
        <p className="speak-alert" role="alert">
          {error}
        </p>
      )}
      <div className="speak-draft-fields">
        {speakOutlineFields.map(({ key, name, hint }) => (
          <div
            key={key}
            data-full={key === 'hook' || key === 'closing' || undefined}
          >
            <label htmlFor={`${fieldId}-${key}`}>{name}</label>
            <textarea
              id={`${fieldId}-${key}`}
              rows={2}
              maxLength={1500}
              placeholder={hint}
              value={outline[key] ?? ''}
              onChange={(event) => change(key, event.target.value)}
            />
          </div>
        ))}
      </div>
    </>
  );
}

export default function SpeakPracticeNotes({
  scope,
  topic,
}: {
  scope: string;
  topic: string;
}) {
  const [expanded, setExpanded] = useState(true);
  const [height, setHeight] = useState(defaultHeight);
  const contentId = useId();
  const titleId = useId();
  const drag = useRef<{ pointer: number; y: number; height: number } | null>(
    null,
  );

  return (
    <section className="speak-draft" aria-labelledby={titleId}>
      <header className="speak-draft-heading">
        <h3 id={titleId}>
          <NotebookPen size={18} aria-hidden="true" /> Ghi chú luyện nói
        </h3>
        <button
          type="button"
          className="speak-text"
          aria-expanded={expanded}
          aria-controls={contentId}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          {expanded ? 'Thu gọn ghi chú' : 'Mở ghi chú'}
        </button>
      </header>
      <div id={contentId} hidden={!expanded}>
        <div
          className="speak-draft-resize"
          role="separator"
          aria-label="Đổi chiều cao ghi chú"
          aria-controls={contentId}
          aria-orientation="horizontal"
          aria-valuemin={minHeight}
          aria-valuemax={maxHeight}
          aria-valuenow={height}
          tabIndex={0}
          title="Kéo hoặc dùng phím mũi tên để chỉnh chiều cao"
          onPointerDown={(event) => {
            if (event.button !== 0 || !event.isPrimary) return;
            drag.current = {
              pointer: event.pointerId,
              y: event.clientY,
              height,
            };
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={(event) => {
            const start = drag.current;
            if (start?.pointer === event.pointerId)
              setHeight(fitHeight(start.height + event.clientY - start.y));
          }}
          onLostPointerCapture={() => {
            drag.current = null;
          }}
          onKeyDown={(event) => {
            if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
            event.preventDefault();
            const step = event.key === 'ArrowUp' ? -24 : 24;
            setHeight((current) => fitHeight(current + step));
          }}
        >
          <GripHorizontal size={19} aria-hidden="true" />
        </div>
        <div className="speak-draft-content" style={{ height }}>
          <OutlineFields
            key={JSON.stringify([scope, topic])}
            scope={scope}
            topic={topic}
          />
        </div>
      </div>
    </section>
  );
}
