// 產生「美國經濟概況與投資觀察」週報的 Email HTML。
// 用法：node tools/weekly_report.js <index.html 路徑> <網站網址> [關鍵指標圖 PNG 路徑] > report.html
// 同資料夾若有 ai-cycle.html，會附上「AI 投資景氣循環位置」摘要。
// 給了 PNG 路徑時，會把「關鍵指標一覽」截成圖片，信中以 cid:att0 內嵌（寄信時把該 PNG 當第一個 inline 附件）。
// 需要 playwright 與 Chrome（雲端排程環境已內建）。
const path = require('path');
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node-tools/node_modules/playwright'); }
(async () => {
  const file = path.resolve(process.argv[2] || 'index.html');
  const site = process.argv[3] || '';
  const png = process.argv[4] || '';
  const b = await pw.chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: 740, height: 900 }, deviceScaleFactor: 2 });
  await p.goto('file://' + file);
  await p.evaluate(() => { document.documentElement.dataset.theme = 'light'; });
  await p.waitForTimeout(500);
  let hasImg = false;
  if (png) { const k = await p.$('#kviz'); if (k) { await k.screenshot({ path: png }); hasImg = true; } }
  const r = await p.evaluate(() => {
    const o = document.getElementById('p-outlook');
    const txt = s => (s || '').replace(/\s+/g, ' ').trim();
    const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const stage = txt(o.querySelector('.stage .big')?.textContent);
    const sdesc = txt(o.querySelector('.stage .big')?.nextElementSibling?.innerText);
    const boxes = [...o.querySelectorAll('.obox')].map(bx => {
      const h = txt(bx.querySelector('h3')?.textContent);
      let body = '';
      bx.querySelectorAll(':scope > p, :scope > ul > li, :scope table tbody tr').forEach(n => {
        if (n.tagName === 'TR') { const c = [...n.cells].map(x => txt(x.innerText)); body += `<tr><td style="padding:4px 8px;border-bottom:1px solid #e5e7eb;white-space:nowrap"><b>${esc(c[0])}</b></td><td style="padding:4px 8px;border-bottom:1px solid #e5e7eb;white-space:nowrap">${esc(c[1])}</td><td style="padding:4px 8px;border-bottom:1px solid #e5e7eb">${esc(c[2])}</td></tr>`; }
        else if (n.tagName === 'LI') body += `<li style="margin:0 0 6px">${esc(txt(n.innerText))}</li>`;
        else body += `<p style="margin:0 0 8px">${esc(txt(n.innerText))}</p>`;
      });
      if (body.includes('<tr>')) body = body.replace(/(<tr>[\s\S]*<\/tr>)/, '<table style="border-collapse:collapse;width:100%;font-size:13px;margin:0 0 8px">$1</table>');
      if (body.includes('<li')) body = body.replace(/(<li[\s\S]*<\/li>)/, '<ul style="padding-left:18px;margin:0">$1</ul>');
      return { h, body };
    });
    const disc = txt(o.querySelector('.disc')?.innerText);
    const updated = txt(document.getElementById('meta')?.textContent);
    return { stage, sdesc, boxes, disc, updated };
  });
  // AI 投資景氣循環（同資料夾的 ai-cycle.html；沒有就略過）
  let ai = null;
  const aiFile = path.join(path.dirname(file), 'ai-cycle.html');
  if (require('fs').existsSync(aiFile)) {
    await p.goto('file://' + aiFile);
    await p.waitForTimeout(300);
    ai = await p.evaluate(() => {
      const txt = s => (s || '').replace(/\s+/g, ' ').trim();
      const v = document.querySelector('.verdict');
      const g = [...document.querySelectorAll('.gauge div')].map(d => txt(d.querySelector('b')?.textContent) + ' ' + txt(d.childNodes[d.childNodes.length - 1]?.textContent));
      return {
        title: txt(document.querySelector('header h1 .meta')?.textContent).replace(/[（）]/g, '').replace(/，每週更新/, ''),
        stage: txt(v?.firstChild?.textContent),
        sdesc: txt(v?.querySelector('small')?.textContent),
        wow: txt(document.getElementById('wow')?.innerText).replace(/^與上週比較[:：]\s*/, ''),
        gauge: g.join('｜'),
        bullets: [...document.querySelectorAll('.top .card:nth-child(2) ul.tight li')].map(li => txt(li.innerText)),
        hype: txt(document.querySelector('#gartner .verdict')?.firstChild?.textContent),
      };
    });
  }
  await b.close();
  const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const img = hasImg ? `<img src="cid:att0" alt="關鍵指標一覽：就業、通膨、利率、房市、企業、消費的最新值、趨勢與近 10 年位置" width="720" style="width:100%;max-width:720px;height:auto;border:1px solid #e5e7eb;border-radius:8px">` : '';
  const html = `<div style="font-family:'Microsoft JhengHei','PingFang TC',Arial,sans-serif;font-size:14px;line-height:1.7;color:#191919;max-width:720px">
<h2 style="margin:0 0 4px">📝 美國經濟概況與投資觀察｜週報</h2>
<div style="color:#666;font-size:12px;margin-bottom:10px">${esc(r.updated)}</div>
${site ? `<p style="margin:0 0 12px">完整儀表板：<a href="${esc(site)}">${esc(site)}</a></p>` : ''}
<div style="background:#fff7e0;border:1px solid #f2c94c;border-radius:8px;padding:10px 12px;margin-bottom:14px"><div style="font-size:12px;color:#666">目前景氣階段判斷</div><div style="font-size:20px;font-weight:700">${esc(r.stage)}</div><div style="font-size:13px">${esc(r.sdesc)}</div></div>
${img}
${r.boxes.map(x => `<h3 style="margin:16px 0 6px;font-size:16px">${esc(x.h)}</h3>${x.body}`).join('\n')}
${ai ? `<h3 style="margin:20px 0 6px;font-size:16px">🤖 AI 投資景氣循環位置${ai.title ? `（${esc(ai.title)}）` : ''}</h3>
<div style="background:#fdeee6;border:1px solid #f18a59;border-radius:8px;padding:10px 12px;margin-bottom:8px"><div style="font-size:12px;color:#666">資本支出循環：① 導入 → ② 加速擴張 → ③ 高峰／過熱 → ④ 修正／消化</div><div style="font-size:18px;font-weight:700">${esc(ai.stage)}</div><div style="font-size:13px">${esc(ai.sdesc)}</div><div style="font-size:13px;margin-top:4px">10 項指標：${esc(ai.gauge)}</div></div>
${ai.wow ? `<p style="margin:0 0 8px"><b>與上週比較：</b>${esc(ai.wow)}</p>` : ''}
<ul style="padding-left:18px;margin:0">${ai.bullets.map(x => `<li style="margin:0 0 6px">${esc(x)}</li>`).join('')}</ul>
${ai.hype ? `<p style="margin:8px 0 0">Gartner 技術成熟度曲線：${esc(ai.hype)}</p>` : ''}
${site ? `<p style="margin:8px 0 0"><a href="${esc(site.replace(/\/?$/, '/'))}ai-cycle.html">看完整 AI 循環頁面</a></p>` : ''}` : ''}
<p style="font-size:12px;color:#777;margin-top:16px">${esc(r.disc)}</p>
</div>`;
  process.stdout.write(html);
})();
