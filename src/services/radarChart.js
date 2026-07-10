// src/services/radarChart.js
// Direct port of radar_chart.php. Renders a 5-axis radar/spider chart as
// an inline SVG string. All values expected 0-100.

function renderRadarChart(scores) {
  const cx = 150, cy = 150, r = 120;
  const labels = Object.keys(scores);
  const values = Object.values(scores);
  const n = labels.length;

  // Grid rings at 25/50/75/100%
  let rings = '';
  for (const pct of [0.25, 0.5, 0.75, 1.0]) {
    const pts = [];
    for (let i = 0; i < n; i++) {
      const angle = -Math.PI / 2 + (2 * Math.PI * i / n);
      const x = cx + r * pct * Math.cos(angle);
      const y = cy + r * pct * Math.sin(angle);
      pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
    }
    const opacity = pct === 1.0 ? '0.35' : '0.15';
    rings += `<polygon points="${pts.join(' ')}" fill="none" stroke="#2a3038" stroke-width="1" opacity="${opacity}" />`;
  }

  let axisLines = '';
  const labelPoints = [];
  const valuePoints = [];
  for (let i = 0; i < n; i++) {
    const angle = -Math.PI / 2 + (2 * Math.PI * i / n);
    const lx = cx + r * Math.cos(angle);
    const ly = cy + r * Math.sin(angle);
    axisLines += `<line x1="${cx}" y1="${cy}" x2="${lx.toFixed(1)}" y2="${ly.toFixed(1)}" stroke="#2a3038" stroke-width="1" opacity="0.4" />`;

    const labelR = r + 28;
    const labx = cx + labelR * Math.cos(angle);
    const laby = cy + labelR * Math.sin(angle);
    let anchor = 'middle';
    if (labx > cx + 10) anchor = 'start';
    if (labx < cx - 10) anchor = 'end';
    labelPoints.push({ x: labx.toFixed(1), y: laby.toFixed(1), anchor, text: labels[i] });

    const pct = Math.max(0, Math.min(100, values[i])) / 100;
    const vx = cx + r * pct * Math.cos(angle);
    const vy = cy + r * pct * Math.sin(angle);
    valuePoints.push([vx.toFixed(1), vy.toFixed(1)]);
  }

  const valuePolygon = `<polygon points="${valuePoints.map((p) => p.join(',')).join(' ')}" fill="rgba(124,255,107,0.15)" stroke="#7cff6b" stroke-width="2" stroke-linejoin="round" />`;

  let valueDots = '';
  for (const [vx, vy] of valuePoints) {
    valueDots += `<circle cx="${vx}" cy="${vy}" r="4" fill="#7cff6b" stroke="#0a0b0d" stroke-width="1.5" />`;
  }

  let labelText = '';
  for (const lp of labelPoints) {
    const escaped = String(lp.text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    labelText += `<text x="${lp.x}" y="${lp.y}" text-anchor="${lp.anchor}" font-family="IBM Plex Mono" font-size="10" letter-spacing="0.5" fill="#7b8390" dominant-baseline="middle">${escaped}</text>`;
  }

  return `<svg viewBox="0 0 300 300" style="width:100%; max-width:340px; height:auto; display:block; margin:0 auto;">${rings}${axisLines}${valuePolygon}${valueDots}${labelText}</svg>`;
}

module.exports = { renderRadarChart };
