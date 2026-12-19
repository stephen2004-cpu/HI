import { createContext, useEffect, useRef } from 'react';
import { ArrowRight } from 'lucide-react';
import './celebration.css';

export type Reward = { id: string; step: number; total: number };

export const RewardContext = createContext<(reward: Reward) => void>(() => {});

export default function Celebration({
  reward: { step, total },
  dismiss,
  silence,
}: {
  reward: Reward;
  silence?: () => void;
  dismiss: (value: null) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const finale = step === total;
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    const timer = window.setTimeout(() => dismiss(null), finale ? 6000 : 2500);
    return () => {
      window.clearTimeout(timer);
      node.close();
    };
  }, [dismiss, finale]);

  return (
    <dialog
      ref={dialog}
      className={`reward ${finale ? 'boss' : 'win'}`}
      aria-labelledby="reward-title"
      aria-describedby="reward-copy"
      onCancel={() => dismiss(null)}
    >
      <div className="reward-body">
        <div className="reward-brand">
          LBD <span>GO</span>
        </div>
        <div className="reward-track" aria-label={`Bước ${step} trên ${total}`}>
          {Array.from({ length: total }, (_, i) => (
            <i key={i} className={i < step ? 'lit' : ''} />
          ))}
        </div>
        <div className="reward-stage" aria-hidden="true">
          {finale && (
            <>
              <div className="pose snap" />
              <div className="sweep" />
            </>
          )}
          <div className="pose reveal" />
          {Array.from({ length: 16 }, (_, i) => (
            <i key={i} style={{ transform: `rotate(${i * 22.5}deg)` }}>
              <b
                style={{
                  animationDelay: `${(finale ? 1 : 0.28) + (i % 4) * 0.06}s`,
                }}
              />
            </i>
          ))}
        </div>
        <div className="reward-text">
          <h2 id="reward-title">{finale ? 'Đỉnh lắm, bro!' : 'Giỏi lắm!'}</h2>
          <p id="reward-copy">
            {finale ? (
              <>
                Sắp tới đích rồi.
                <br />
                Thêm một bước nhỏ nữa thôi!
              </>
            ) : (
              `Bạn đã hoàn thành ${step}/${total} bước.`
            )}
          </p>
        </div>
        {silence && (
          <button type="button" onClick={silence} style={{ marginBottom: 12 }}>
            Tắt chuông
          </button>
        )}
        <button type="button" onClick={() => dismiss(null)}>
          {finale ? 'Đi tiếp' : 'Tiếp tục'} <ArrowRight size={21} />
        </button>
      </div>
    </dialog>
  );
}
