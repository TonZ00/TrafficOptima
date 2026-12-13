const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
}[char]));

function linePath(values, px, py, smooth) {
  const points = values.map((value, index) => ({ x: px(index), y: py(Number(value)) }));
  if (!smooth || points.length < 3) {
    return points.map((point, index) => `${index ? 'L' : 'M'}${point.x},${point.y}`).join(' ');
  }

  const slopes = points.slice(0, -1).map((point, index) =>
    (points[index + 1].y - point.y) / (points[index + 1].x - point.x)
  );
  const tangents = points.map((_, index) => {
    if (index === 0) return slopes[0];
    if (index === points.length - 1) return slopes.at(-1);
    const before = slopes[index - 1];
    const after = slopes[index];
    return before * after <= 0 ? 0 : (2 * before * after) / (before + after);
  });

  let path = `M${points[0].x},${points[0].y}`;
  for (let index = 0; index < points.length - 1; index++) {
    const start = points[index];
    const end = points[index + 1];
    const width = end.x - start.x;
    const slope = slopes[index];
    if (slope === 0) {
      tangents[index] = 0;
      tangents[index + 1] = 0;
    } else {
      const alpha = tangents[index] / slope;
      const beta = tangents[index + 1] / slope;
      const norm = alpha * alpha + beta * beta;
      if (norm > 9) {
        const scale = 3 / Math.sqrt(norm);
        tangents[index] = scale * alpha * slope;
        tangents[index + 1] = scale * beta * slope;
      }
    }
    path += ` C${start.x + width / 3},${start.y + tangents[index] * width / 3}`
      + ` ${end.x - width / 3},${end.y - tangents[index + 1] * width / 3}`
      + ` ${end.x},${end.y}`;
  }
  return path;
}

export function lineChart(host, series, { title = 'Traffic chart', yLabel = 'Vehicles', labels = [], smooth = false } = {}) {
  if (!host) return;
  const W = 700, H = 240, L = 45, R = 16, T = 20, B = 34;
  const all = series.flatMap(item => item.values.map(Number));
  const max = Math.max(1, ...all);
  const count = Math.max(2, ...series.map(item => item.values.length));
  const px = index => L + index * (W - L - R) / (count - 1);
  const py = value => T + (H - T - B) * (1 - value / max);
  let svg = `<svg class="chart" role="img" aria-label="${esc(title)}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">`;

  for (let index = 0; index < 4; index++) {
    const y = T + (H - T - B) * index / 3;
    svg += `<line x1="${L}" x2="${W - R}" y1="${y}" y2="${y}" stroke="#e2e8f0"/>`;
    svg += `<text x="${L - 8}" y="${y + 4}" text-anchor="end" fill="#64748b" font-size="10">${Math.round(max * (1 - index / 3))}</text>`;
  }

  for (const item of series) {
    const path = linePath(item.values, px, py, smooth);
    svg += `<path d="${path}" fill="none" stroke="${item.color}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>`;
    item.values.forEach((value, index) => {
      const radius = smooth ? 2 : 3;
      const opacity = smooth ? 0.55 : 1;
      svg += `<circle cx="${px(index)}" cy="${py(value)}" r="${radius}" fill="${item.color}" fill-opacity="${opacity}"><title>${esc(labels[index] || index)}: ${value}</title></circle>`;
    });
  }

  labels.forEach((label, index) => {
    if (index % Math.ceil(labels.length / 7 || 1) === 0) {
      svg += `<text x="${px(index)}" y="${H - 7}" text-anchor="middle" fill="#64748b" font-size="10">${esc(label)}</text>`;
    }
  });
  svg += '</svg>';

  const rows = labels.map((label, index) => `<tr><th scope="row">${esc(label)}</th>${series.map(item => `<td>${esc(item.values[index] ?? '')}</td>`).join('')}</tr>`).join('');
  host.innerHTML = `${svg}<div class="chart-legend">${series.map(item => `<span><i class="legend-dot" style="background:${item.color}"></i>${esc(item.name)}</span>`).join('')}<span class="text-muted">${esc(yLabel)}</span></div><details><summary>View chart data</summary><div class="table-wrap"><table class="data-table"><caption>${esc(title)} — data table</caption><thead><tr><th>Period</th>${series.map(item => `<th>${esc(item.name)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div></details>`;
}

export function barChart(host, rows, { title = 'Queue by direction' } = {}) {
  if (!host) return;
  const max = Math.max(1, ...rows.map(row => row.value));
  host.innerHTML = `<div role="img" aria-label="${esc(title)}">${rows.map(row => `<div style="display:grid;grid-template-columns:62px 1fr 38px;gap:8px;align-items:center;margin:13px 0;font-size:12px"><span>${esc(row.label)}</span><div style="height:9px;background:#e2e8f0;border-radius:9px"><i style="display:block;height:100%;width:${Math.max(0, row.value / max * 100)}%;background:${row.color || '#2563eb'};border-radius:9px"></i></div><b>${esc(row.value)}</b></div>`).join('')}</div><details><summary>View chart data</summary><ul>${rows.map(row => `<li>${esc(row.label)}: ${esc(row.value)} vehicles</li>`).join('')}</ul></details>`;
}
