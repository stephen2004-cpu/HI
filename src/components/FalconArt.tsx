import { useId } from 'react';
const colors = [
  ['#b27147', '#503042'],
  ['#f7f6ed', '#898db2'],
  ['#49547a', '#151932'],
];
export function Bird({
  color,
  level,
  gear = [],
  crack = false,
}: {
  color: number;
  level: number;
  gear?: number[];
  crack?: boolean;
}) {
  const id = useId().replaceAll(':', '');
  const paint = (s: string) => 'url(#' + id + s + ')';
  const [l, d] = colors[color] ?? colors[0];
  const adult = level >= 3;
  return (
    <svg
      viewBox="0 0 180 186"
      className={'fa-bird f-level-' + level}
      aria-hidden="true"
    >
      <defs>
        {[
          [l, d],
          ['#fffdf2', '#efbd89'],
          ['#fff4c3', '#cf7e26'],
          ['#4a3448', '#0c101e'],
        ].map(([light, dark], i) => (
          <radialGradient key={i} id={id + i} cx=".35" cy=".25" r=".8">
            <stop stopColor={light} />
            <stop offset="1" stopColor={dark} />
          </radialGradient>
        ))}
      </defs>
      <ellipse cx="90" cy="171" rx="62" ry="9" fill="#35132c" opacity=".3" />
      {level === 0 ? (
        <g className="fa-egg">
          <path
            d="M90 20C143 20 186 173 90 173S37 20 90 20"
            fill={paint('1')}
            stroke="#fff2c5"
            strokeWidth="3"
          />
          {Array.from({ length: 25 }, (_, i) => (
            <ellipse
              key={i}
              cx={90 + Math.sin(i * 5) * ((i % 5) * 6 + 13)}
              cy={49 + i * 4.4}
              rx={2 + (i % 4)}
              ry={1 + (i % 4)}
              fill={i % 3 ? d : l}
              opacity={0.35 + (i % 4) * 0.13}
            />
          ))}
          <ellipse
            cx="66"
            cy="58"
            rx="10"
            ry="18"
            transform="rotate(32 66 58)"
            fill="#fff"
            opacity=".55"
          />
          {crack && (
            <path
              d="M42 86L61 98L78 80L94 106L118 84L138 96"
              fill="none"
              stroke="#9a6840"
              strokeWidth="4"
            />
          )}
        </g>
      ) : (
        <g>
          <ellipse cx="90" cy="119" rx="54" ry="55" fill={paint('0')} />
          <ellipse cx="90" cy="128" rx="43" ry="42" fill={paint('1')} />
          {[0, 1].map((k) => (
            <g key={k} transform={k ? 'translate(180 0) scale(-1 1)' : ''}>
              <path
                className={level === 3 ? 'fa-wing' : ''}
                fill={paint('0')}
                stroke={d}
                strokeWidth="2"
                d="M49 83Q17 104 26 151L34 144L33 155Q61 142 57 99Z"
              />
              <path
                fill="#f4a536"
                stroke="#bc6430"
                strokeWidth="2"
                d="M53 173Q51 154 72 160Q83 162 82 174L73 170L65 175L60 170Z"
              />
              {adult &&
                [0, 1, 2].map((i) => (
                  <path
                    key={i}
                    transform={
                      'translate(' + (63 + 11 * i) + ' ' + (123 + 10 * i) + ')'
                    }
                    fill={d}
                    opacity=".6"
                    d="M0 0q4 6 8 0q-4 15-8 0"
                  />
                ))}
            </g>
          ))}
          <g
            className="fa-head"
            transform={adult ? 'translate(9 -3) scale(.9)' : 'translate(0 5)'}
          >
            <path
              d="M28 76Q22 31 72 24L64 12L90 22L102 13L105 24Q155 29 152 76Q151 117 90 117Q29 117 28 76"
              fill={paint('0')}
            />
            {[0, 1].map((k) => (
              <g key={k} transform={k ? 'translate(180 0) scale(-1 1)' : ''}>
                <path
                  d="M90 83 Q54 30 30 70Q18 110 90 117L91 85"
                  fill="#fff1d6"
                />
                <path d="M35 56L48 94L55 82L76 72L60 58Z" fill={d} />
                <g className="fa-eye">
                  <circle cx="60" cy="73" r="18" fill="#ffce78" />
                  <circle cx="60" cy="73" r="16" fill={paint('3')} />
                  <circle cx="55" cy="67" r="5" fill="white" />
                  <circle cx="65" cy="79" r="2" fill="white" />
                </g>
                <ellipse
                  cx="46"
                  cy="92"
                  rx="9"
                  ry="4"
                  fill="#f38b74"
                  opacity=".5"
                />
              </g>
            ))}
            <path
              d="M77 88Q89 74 103 88Q99 105 88 105L89 97Z"
              fill={paint('2')}
              stroke="#aa5e26"
              strokeWidth="1.5"
            />
            <path d="M81 92L90 95L99 92" stroke="#67301e" fill="none" />
            {gear.includes(3) && (
              <path
                d="M40 102Q90 125 140 102L136 119Q119 130 80 127L59 149L48 136L62 124L44 118Z"
                fill={paint('2')}
              />
            )}
            {gear.includes(4) && (
              <g stroke="#edb746" strokeWidth="3" fill="#121c35">
                <rect x="35" y="57" width="46" height="31" rx="13" />
                <rect x="99" y="57" width="46" height="31" rx="13" />
                <path d="M81 66H99" />
              </g>
            )}
            {gear.includes(5) && (
              <path
                d="M23 85V64C23 -4 157 -4 157 64V85M26 55V87M154 55V87"
                stroke="#192541"
                strokeWidth="13"
                strokeLinecap="round"
                fill="none"
              />
            )}
            {gear.includes(6) && (
              <path
                d="M65 35L56 6L77 20L90 1L103 20L124 6L115 35Z"
                fill={paint('2')}
                stroke="#ffda72"
                strokeWidth="2"
              />
            )}
          </g>
        </g>
      )}
    </svg>
  );
}
export function Nest({ gear }: { gear: number[] }) {
  return (
    <svg className="fa-nest" viewBox="0 0 330 95" aria-hidden="true">
      <path d="M9 15Q165 55 321 15Q286 95 165 89Q43 93 9 15" fill="#713c2b" />
      {Array.from({ length: 24 }, (_, i) => (
        <path
          key={i}
          d={`M${i * 2} ${8 + i * 2} Q${150 + i} ${45 + i * 3} ${328 - i * 2} ${11 + i * 2}`}
          stroke={['#84462a', '#bd7740', '#f3b462', '#5e3024'][i % 4]}
          strokeWidth={4}
          fill="none"
          transform={'rotate(' + ((i % 3) - 1) * 5 + ' 165 48)'}
        />
      ))}
      {gear.some((i) => i >= 7 && i <= 9) &&
        [45, 105, 165, 225, 285].map((x, i) => (
          <text
            key={i}
            fontSize={30}
            x={x - 15}
            y={44 + Math.sin(i * 0.79) * 30}
          >
            {gear.includes(8) ? '🌸' : gear.includes(7) ? '🪶' : '👑'}
          </text>
        ))}
    </svg>
  );
}
