import { useState, useEffect } from 'react';
import {
  Feather,
  Settings,
  Coins,
  Play,
  Heart,
  TreePalm,
  BookOpen,
  ShoppingBag,
  Network,
} from 'lucide-react';
import {
  createFalcon,
  stage,
  goods,
  unlock,
  thresholds,
  stages,
  transaction,
  buy,
  type Falcon,
  type Activity,
} from '../falcon';
import { Bird, Nest } from './FalconArt';
import './falcon.css';
const pages = ['Đảo', 'Cửa hàng', 'Gia phả', 'Nhật ký'];
const colors = ['Đại ngàn', 'Tuyết', 'Bóng đêm'];
const mates = ['Luna', 'Snow', 'Shadow'];
export default function FalconIsland({
  game: f,
  activity,
  write,
  focus,
  settings,
}: {
  game?: Falcon;
  activity: Activity;
  write: (next: Falcon) => boolean;
  focus: () => void;
  settings: () => void;
}) {
  const [tab, go] = useState(0),
    [name, setName] = useState('Mây'),
    [color, choose] = useState(0);
  const [reaction, feel] = useState(''),
    [preview, tryOn] = useState<number>(),
    [count, more] = useState(25);
  const [partner, setPartner] = useState(0),
    [mateName, rename] = useState('Luna');
  const [kids, setKids] = useState(['Nắng', 'Gió']);
  const [milestone, celebrate] = useState('');
  const level = f ? stage(f) : 0;
  useEffect(() => {
    if (f && f.mode !== 'Tắt' && tab === 0 && level > f.seen) {
      const next = structuredClone(f);
      for (let i = f.seen + 1; i <= level; i++) transaction(next, stages[i]);
      next.seen = level;
      if (write(next) && f.mode !== 'Yên tĩnh') celebrate(stages[level]);
    }
  }, [level, tab, f?.seen]);
  useEffect(() => {
    if (reaction) {
      const t = setTimeout(() => feel(''), 1600);
      return () => clearTimeout(t);
    }
  }, [reaction]);
  useEffect(() => {
    if (milestone) {
      const t = setTimeout(() => celebrate(''), 3400);
      return () => clearTimeout(t);
    }
  }, [milestone]);
  if (f?.mode === 'Tắt')
    return (
      <button className="button outline" onClick={settings}>
        Bật lại Falcon trong Cài đặt
      </button>
    );
  const hour = new Date().getHours(),
    night = hour < 6 || hour >= 19;
  const bird = f?.family.at(-1);
  const gear = f?.gear ?? [];
  const equipped =
    preview === undefined ? gear : [...gear.filter((i) => i >= 7), preview];
  const next = thresholds[level + 1];
  function edit(change: (g: Falcon, b: Falcon['family'][number]) => void) {
    if (!f) return false;
    const g = structuredClone(f);
    change(g, g.family.at(-1)!);
    return write(g);
  }
  function shop(i: number) {
    if (!f) return;
    const g = structuredClone(f);
    if (buy(g, i) && write(g)) {
      tryOn(undefined);
      if (i < 3) {
        go(0);
        feel(goods[i][2] + ' Ngon quá!');
      }
    }
  }
  const scene = (
    <div
      className={
        'fa-scene ' +
        (night ? 'fa-night ' : '') +
        (gear.includes(10) ? 'fa-pink' : gear.includes(11) ? 'fa-cloud' : '')
      }
    >
      <div className="fa-world">
        {level >= 5 && <Bird color={bird?.mate ?? 1} level={4} />}
        <Bird
          key={level}
          color={bird?.color ?? color}
          level={level}
          gear={equipped}
          crack={(f?.xp ?? 0) >= 25}
        />
        {level >= 6 && (
          <div className="fa-young">
            {[0, 1].map((i) => (
              <Bird
                key={i}
                level={level === 7 ? 1 : 0}
                color={(i ? bird?.mate : bird?.color) ?? 0}
              />
            ))}
          </div>
        )}
        <Nest gear={gear} />
      </div>
      {reaction && <b className="fa-bubble">{reaction}</b>}
      {milestone && <strong className="fa-milestone">✦ {milestone} ✦</strong>}
    </div>
  );
  return (
    <section className="fa" data-mode={f?.mode}>
      <header>
        <strong>
          <Feather size={22} /> LBD FALCON
        </strong>
        {f && (
          <>
            <span>
              <Coins size={18} />
              {f.coins.toLocaleString('vi-VN')} xu
            </span>
            <button aria-label="Cài đặt Falcon" onClick={settings}>
              <Settings size={18} />
            </button>
          </>
        )}
      </header>
      {!f ? (
        <div className="fa-card">
          {scene}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (name.trim())
                write(createFalcon(name.trim(), color, activity, Date.now()));
            }}
          >
            <h2>Chọn người bạn đồng hành</h2>
            <p>
              Nhận 50 xu và một tổ ấm. Hoàn thành phiên Focus 25 phút đầu tiên
              để đón chim non.
            </p>
            <div className="fa-row">
              {colors.map((c, i) => (
                <button
                  key={c}
                  type="button"
                  aria-pressed={color === i}
                  onClick={() => choose(i)}
                >
                  {c}
                </button>
              ))}
            </div>
            <div className="fa-row">
              <input
                aria-label="Tên chim"
                maxLength={24}
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <button disabled={!name.trim()} className="fa-gold">
                Bắt đầu hành trình
              </button>
            </div>
          </form>
        </div>
      ) : (
        <>
          <nav>
            {pages.map((p, i) => {
              const Icon = [TreePalm, ShoppingBag, Network, BookOpen][i];
              return (
                <button
                  key={p}
                  aria-pressed={tab === i}
                  onClick={() => {
                    go(i);
                    tryOn(undefined);
                  }}
                >
                  <Icon size={17} />
                  {p}
                </button>
              );
            })}
          </nav>
          {tab === 0 && bird && (
            <div className="fa-card">
              {scene}
              <div className="fa-info">
                <div>
                  <small>
                    THẾ HỆ {f.family.length} · {level + 1}/8
                  </small>
                  <h2>
                    {bird.name}
                    {bird.partner ? ' & ' + bird.partner : ''}
                  </h2>
                  <p>
                    {stages[level]} · {f.xp.toLocaleString('vi-VN')} EXP
                  </p>
                </div>
                <div>
                  <progress
                    value={Math.min(f.xp, next ?? 3000)}
                    max={next ?? 3000}
                  />
                  <p>
                    {!next
                      ? 'Gia đình đã đón hai chim non'
                      : f.xp < next
                        ? 'Còn ' + (next - f.xp) + ' EXP · ' + stages[level + 1]
                        : 'Sẵn sàng · ' + stages[level + 1]}
                  </p>
                </div>
                <div className="fa-row">
                  {level > 0 && (
                    <>
                      <button
                        onClick={() => feel('♥ ' + bird.name + ' thích lắm!')}
                      >
                        <Heart size={16} />
                        Vuốt ve
                      </button>
                      <button onClick={() => go(1)}>Cho ăn</button>
                    </>
                  )}
                  <button className="fa-gold" onClick={focus}>
                    <Play size={16} />
                    Focus
                  </button>
                </div>
              </div>
              {level === 4 && f.xp >= 1800 && (
                <div className="fa-event">
                  <h3>Chọn bạn đời cho {bird.name}</h3>
                  <div className="fa-row">
                    {mates.map((m, i) => (
                      <button
                        key={m}
                        aria-pressed={partner === i}
                        onClick={() => {
                          setPartner(i);
                          rename(m);
                        }}
                      >
                        <Bird color={i} level={4} />
                        {m}
                      </button>
                    ))}
                  </div>
                  <div className="fa-row">
                    <input
                      aria-label="Tên bạn đời"
                      maxLength={24}
                      value={mateName}
                      onChange={(e) => rename(e.target.value)}
                    />
                    <button
                      className="fa-gold"
                      disabled={!mateName.trim()}
                      onClick={() =>
                        edit((_, b) => {
                          b.partner = mateName.trim();
                          b.mate = partner;
                        })
                      }
                    >
                      Kết đôi
                    </button>
                  </div>
                </div>
              )}
              {level === 5 && f.xp >= 2400 && (
                <div className="fa-event">
                  <button
                    className="fa-gold"
                    onClick={() =>
                      edit((_, b) => {
                        b.nest = true;
                      })
                    }
                  >
                    Xây tổ chung miễn phí
                  </button>
                </div>
              )}
              {level === 6 && f.xp >= 3000 && (
                <div className="fa-event">
                  <h3>Đặt tên cho hai chim non</h3>
                  <div className="fa-row">
                    {kids.map((n, i) => (
                      <input
                        key={i}
                        aria-label={'Chim con ' + (i + 1)}
                        value={n}
                        maxLength={24}
                        onChange={(e) =>
                          setKids(
                            kids.map((v, j) => (i === j ? e.target.value : v)),
                          )
                        }
                      />
                    ))}
                    <button
                      disabled={
                        kids.some((n) => !n.trim()) ||
                        kids[0].trim() === kids[1].trim()
                      }
                      onClick={() =>
                        edit((_, b) => {
                          b.children = kids.map((n) => n.trim());
                          b.born = Date.now();
                        })
                      }
                    >
                      Đón con
                    </button>
                  </div>
                </div>
              )}
              {level === 7 && (
                <div className="fa-event">
                  <h3>Chọn chim đồng hành tiếp theo</h3>
                  <p>
                    Bố mẹ vẫn ở trong gia phả. Chim con bắt đầu với 50 EXP và
                    phần dư trên 3.000 EXP.
                  </p>
                  <div className="fa-row">
                    {bird.children?.map((n, i) => (
                      <button
                        key={i}
                        onClick={() => {
                          if (confirm('Đồng hành cùng ' + n + ' ở thế hệ mới?'))
                            edit((g) => {
                              g.xp = g.xp - 3000 + 50;
                              g.seen = 1;
                              g.family.push({
                                name: n,
                                color: (i ? bird.mate : bird.color) ?? 0,
                              });
                              transaction(
                                g,
                                'Bắt đầu thế hệ ' + g.family.length,
                              );
                            });
                        }}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
          {tab === 1 && (
            <>
              <div className="fa-shop-preview">
                <Bird
                  color={bird!.color}
                  level={Math.max(1, level)}
                  gear={equipped}
                />
                <div>
                  <h2>
                    {preview === undefined
                      ? 'Cửa hàng'
                      : 'Thử · ' + goods[preview][0]}
                  </h2>
                  <p>
                    Phụ kiện, tổ và cảnh nền dùng được cho mọi thế hệ. Thức ăn
                    dùng một lần.
                  </p>
                </div>
              </div>
              <div className="fa-grid">
                {goods.map(([title, cost, icon], i) => {
                  const own = f.owned.includes(i),
                    locked = level < unlock[i];
                  return (
                    <article key={title}>
                      <div className="fa-icon">{icon}</div>
                      <strong>{title}</strong>
                      <p>
                        {locked
                          ? 'Mở khi ' + stages[unlock[i]].toLowerCase()
                          : own
                            ? 'Đã sở hữu'
                            : cost + ' xu'}
                      </p>
                      <div className="fa-row">
                        {i >= 3 && i <= 6 && !locked && (
                          <button
                            onClick={() => tryOn(i === preview ? undefined : i)}
                          >
                            Thử
                          </button>
                        )}
                        <button
                          disabled={locked || (!own && f.coins < cost)}
                          onClick={() => shop(i)}
                        >
                          {locked
                            ? 'Chưa mở'
                            : own
                              ? gear.includes(i)
                                ? 'Tháo'
                                : 'Dùng'
                              : i < 3
                                ? 'Mua & cho ăn'
                                : 'Mua & dùng'}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </>
          )}
          {tab === 2 &&
            f.family.map((b, i) => (
              <article className="fa-event" key={i}>
                <small>THẾ HỆ {i + 1}</small>
                <div className="fa-row">
                  <Bird
                    level={i === f.family.length - 1 ? level : 4}
                    color={b.color}
                  />
                  <h2>{b.name}</h2>
                  {b.partner && (
                    <>
                      <Heart color="#ff907d" />
                      <h2>{b.partner}</h2>
                      <Bird level={4} color={b.mate ?? 1} />
                    </>
                  )}
                </div>
                {b.children && (
                  <>
                    <p>└────────┬────────┘</p>
                    <h3>{b.children.join('　·　')}</h3>
                    <small>
                      Chào đời {new Date(b.born!).toLocaleDateString('vi-VN')}
                    </small>
                  </>
                )}
              </article>
            ))}
          {tab === 3 && (
            <article>
              <h2>Nhật ký · {f.total} EXP</h2>
              <details>
                <summary>Cách nhận xu và EXP</summary>
                <p>
                  Mỗi 5 phút Focus trong giờ đầu nhận 5 EXP và 4 xu. Giờ thứ hai
                  nhận 4 EXP và 3 xu. Giờ thứ ba và thứ tư nhận 2 EXP và 2 xu.
                  Từ giờ thứ năm nhận 1 EXP và 1 xu.
                </p>
                <p>
                  Phiên đầu tiên đủ 10 phút được tặng thêm 25 EXP một lần. Thời
                  gian lẻ cộng dồn trong ngày.
                </p>
                <p>
                  Mỗi Task hoặc thói quen hoàn thành nhận 5 EXP và 5 xu. Mỗi
                  ngày thưởng tối đa 5 Task và 3 thói quen.
                </p>
                <p>
                  Trong Tuần của mình, hoàn thành 3 việc gắn sao hoặc 80% kế
                  hoạch có ít nhất 5 việc. Mỗi mốc thưởng 25 EXP và 50 xu một
                  lần mỗi tuần.
                </p>
                <p>Ngày nghỉ giữ nguyên thành tích.</p>
              </details>
              {f.log.slice(0, count).map((e) => (
                <div className="fa-log" key={e.id}>
                  <div>
                    {e.label}
                    <p>
                      {e.bird} · {new Date(e.at).toLocaleString('vi-VN')}
                    </p>
                  </div>
                  <small>
                    {e.xp ? '+' + e.xp + ' EXP ' : ''}
                    {e.coins ? e.coins + ' xu' : ''}
                  </small>
                </div>
              ))}
              {count < f.log.length && (
                <button onClick={() => more(count + 25)}>Xem thêm</button>
              )}
            </article>
          )}
        </>
      )}
    </section>
  );
}
