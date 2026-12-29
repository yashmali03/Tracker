import { memo } from "react";
// Orthographic wireframe, sampled across overlapping ridgelines.
export default memo(function Terrain() {
  const paths: string[] = [];
  for (let j = 0; j < 58; j++) {
    const t = j / 57;
    let line = "";
    for (let x = 0; x <= 600; x += 3) {
      const hill = (c: number, w: number) => Math.exp(-(((x - c) / w) ** 2));
      const noise =
        5 * Math.sin(x * 0.052 + t * 10) +
        3 * Math.sin(x * 0.14 - t * 11) +
        1.3 * Math.cos(x * 0.32 + t * 22);
      const y =
        145 +
        110 * t +
        13 * Math.cos(x * 0.022 + t * 5) -
        hill(367 + 110 * t, 74 + 30 * t) * (106 - 74 * t) -
        hill(208 - 90 * t, 70) * 49 -
        hill(573 - 40 * t, 80) * 75 +
        noise * (1 - t);
      line += (x ? "L" : "M") + x + " " + y.toFixed(1);
    }
    paths.push(line);
  }
  return (
    <svg
      aria-hidden
      className="terrain"
      viewBox="0 0 600 240"
      preserveAspectRatio="none"
    >
      <defs>
        <linearGradient id="fade">
          <stop stopColor="white" stopOpacity="0" />
          <stop offset=".48" stopColor="white" />
        </linearGradient>
        <mask id="mask">
          <rect width="600" height="240" fill="url(#fade)" />
        </mask>
        <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
          <path
            d="M40 0H0V40"
            fill="none"
            stroke="#6c9ddd"
            strokeOpacity=".23"
          />
        </pattern>
      </defs>
      <g mask="url(#mask)">
        <rect width="600" height="240" fill="url(#grid)" />
        <circle cx="415" cy="54" r="29" fill="#DFC77C" />
        <circle
          cx="415"
          cy="54"
          r="37"
          fill="none"
          stroke="#DFC77C"
          opacity=".35"
        />
        {paths.map((p, j) => (
          <path
            key={j}
            d={p + "V300H0Z"}
            stroke={j < 5 ? "#dfc77c" : "#87b8f5"}
            strokeOpacity={0.85 - j * 0.009}
            strokeWidth=".86"
            fill="#122943"
          />
        ))}
      </g>
    </svg>
  );
});
