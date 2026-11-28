import { toPng } from 'html-to-image';

function download(href, filename) {
  const a = document.createElement('a');
  a.href = href;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export async function exportPng(node, filename = 'global-market-pulse') {
  if (!node) return;
  const bg = getComputedStyle(document.body).backgroundColor;
  const dataUrl = await toPng(node, {
    backgroundColor: bg,
    pixelRatio: 2,
    cacheBust: true,
    filter: (el) => !(el.dataset && el.dataset.noExport === 'true'),
  });
  download(dataUrl, `${filename}.png`);
}

const esc = (v) => {
  if (v == null) return '';
  const s = typeof v === 'number' ? (Number.isInteger(v) ? String(v) : v.toFixed(3)) : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function exportCsv(rows, filename = 'global-market-pulse') {
  if (!rows || !rows.length) return;
  const cols = [...rows.reduce((set, r) => { Object.keys(r).forEach((k) => set.add(k)); return set; }, new Set())];
  const csv = [cols.join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  download(url, `${filename}.csv`);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
