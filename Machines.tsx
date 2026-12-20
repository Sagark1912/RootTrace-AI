import React from "react";
const steel = ["#8699ac", "#cad6df", "#46586d"],
  dark = ["#314052", "#617388", "#1c2734"],
  teal = ["#159e97", "#71edda", "#0b635f"],
  gold = ["#e69326", "#ffd481", "#975314"];
const seq = (n: number) => Array.from({ length: n }, (_, i) => i);
function box(x: number, y: number, w: number, h: number, d = 10, p = steel) {
  return (
    <g
      transform={`translate(${x} ${y})`}
      stroke="#101822"
      strokeWidth=".7"
      strokeLinejoin="round"
    >
      <rect width={w} height={h} fill={p[0]} />
      <path d={`M0 0l${d} ${-d * 0.54}h${w}l-${d} ${d * 0.54}Z`} fill={p[1]} />
      <path
        d={`M${w} 0l${d} ${-d * 0.54}v${h}l-${d} ${d * 0.54}Z`}
        fill={p[2]}
      />
    </g>
  );
}
function screen(x: number, y: number) {
  return (
    <g transform={`translate(${x} ${y})`}>
      {box(0, 0, 18, 26, 3, dark)}
      <rect x="3" y="3" width="12" height="8" fill="#62d4ce" />
      {seq(6).map((i) => (
        <circle
          key={i}
          cx={4 + (i % 3) * 5}
          cy={15 + Math.floor(i / 3) * 5}
          r="1.35"
          fill={i === 5 ? "#fe7554" : "#aec1cd"}
        />
      ))}
    </g>
  );
}
export default function Machine({
  i,
  active = true,
}: {
  i: number;
  active?: boolean;
}) {
  return (
    <svg viewBox="0 0 180 135" className={active ? "running" : ""} aria-hidden>
      <defs>
        <linearGradient id="rod" x2="0" y2="1">
          <stop stopColor="#70869a" />
          <stop offset=".28" stopColor="#e0e8ed" />
          <stop offset=".65" stopColor="#677e93" />
          <stop offset="1" stopColor="#364555" />
        </linearGradient>
      </defs>
      <ellipse cx="91" cy="113" rx="75" ry="17" opacity=".35" />
      {box(16, 109, 116, 10, 34, dark)}
      {box(16, 104, 116, 5, 34, steel)}
      {seq(9).map((j) => (
        <path
          key={j}
          d={`M${22 + j * 12} 111v5`}
          stroke="#15202b"
          strokeWidth="3"
        />
      ))}
      {i === 0 ? (
        <>
          {box(30, 88, 92, 12, 29, dark)}
          {seq(3).map((j) => (
            <g key={j}>
              {seq(4 - j).map((k) => (
                <g
                  key={k}
                  transform={`translate(${38 + k * 23 + j * 11} ${87 - j * 19})`}
                >
                  <path
                    d="M0 -11l33 -18a11 11 0 0 1 10 20L5 10Z"
                    fill="url(#rod)"
                    stroke="#273647"
                  />
                  <circle r="11" fill="#aabac8" stroke="#314459" />
                  <circle r="7.5" fill="#233142" stroke="#e0ebf3" />
                  <path d="M-6 4Q-2 10 6 4" stroke="#62778c" fill="none" />
                </g>
              ))}
            </g>
          ))}
          {box(22, 69, 6, 33, 4, teal)}
          {box(122, 69, 6, 33, 4, teal)}
        </>
      ) : i === 1 ? (
        <>
          {box(47, 15, 15, 28, 8, dark)}
          {box(44, 11, 21, 6, 7)}
          {box(31, 40, 90, 60, 25)}
          {box(37, 46, 61, 51, 4, dark)}
          <rect x="43" y="54" width="49" height="36" fill="#822e15" />
          <rect
            x="46"
            y="57"
            width="43"
            height="31"
            fill="#ff7425"
            className="fire"
          />
          {seq(4).map((j) => (
            <path
              key={j}
              d={`M50 ${61 + j * 7}h35`}
              stroke="#ffdb74"
              strokeWidth="3"
            />
          ))}
          {box(36, 90, 62, 8, 10, dark)}
          {screen(102, 53)}
          {seq(5).map((j) => (
            <path
              key={j}
              d={`M126 ${53 + j * 6}l15 -8`}
              stroke="#202c39"
              strokeWidth="3"
            />
          ))}
        </>
      ) : i === 2 ? (
        <>
          {box(26, 36, 101, 64, 24)}
          {box(26, 87, 101, 13, 24, dark)}
          {box(26, 34, 101, 10, 24, dark)}
          {box(44, 46, 59, 40, 2, dark)}
          <rect x="48" y="49" width="51" height="32" fill="#101d29" />
          <g className="drill">
            {box(65, 49, 13, 14, 3)}
            {box(69, 63, 5, 10, 2, teal)}
          </g>
          {box(54, 78, 37, 5, 6)}
          {screen(107, 50)}
          {box(30, 46, 6, 39, 2, gold)}
          {box(112, 16, 5, 14, 3, dark)}
          {box(111, 10, 7, 9, 3, gold)}
          {seq(4).map((j) => (
            <path
              key={j}
              d={`M132 ${49 + j * 5}l13 -7`}
              stroke="#233345"
              strokeWidth="2"
            />
          ))}
        </>
      ) : i === 3 ? (
        <>
          {box(32, 88, 43, 12, 16, dark)}
          {box(41, 75, 24, 14, 11, teal)}
          <g className="arm">
            <path
              d="M55 77L78 28L119 54"
              fill="none"
              stroke="#182836"
              strokeWidth="26"
              strokeLinejoin="round"
            />
            <path
              d="M55 77L78 28L119 54"
              fill="none"
              stroke="#9fadb9"
              strokeWidth="19"
              strokeLinejoin="round"
            />
            {[
              [55, 77],
              [78, 28],
              [119, 54],
            ].map(([x, y]) => (
              <g key={x}>
                <circle
                  cx={x}
                  cy={y}
                  r="12"
                  fill="#223544"
                  stroke="#56cebd"
                  strokeWidth="4"
                />
                <circle cx={x} cy={y} r="5" fill="#718599" />
              </g>
            ))}
            <path
              d="M119 66v8m-7 7v-8h14v8"
              stroke="#bbcbd8"
              strokeWidth="4"
              fill="none"
            />
          </g>
          {box(94, 94, 36, 7, 12, dark)}
          {box(102, 86, 21, 8, 6)}
        </>
      ) : (
        <>
          {box(29, 88, 97, 12, 24, dark)}
          {box(36, 35, 12, 54, 10)}
          {box(113, 35, 12, 54, 10)}
          {box(33, 29, 94, 15, 11)}
          {box(68, 39, 24, 15, 7, dark)}
          {box(74, 54, 11, 7, 3, teal)}
          <path
            className="scan"
            d="M74 61L53 86H108L85 61Z"
            fill="#36ffda"
            opacity=".29"
          />
          {box(61, 79, 33, 10, 12)}
          {screen(123, 55)}
          <path d="M54 79h54" stroke="#45ffda" strokeWidth="2" />
        </>
      )}
    </svg>
  );
}
