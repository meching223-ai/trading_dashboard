# -*- coding: utf-8 -*-
"""
更新「總體經濟循環監控儀表板」的 FRED 資料。
用法：在此資料夾執行  python update_data.py
只用 Python 內建模組，不需另外安裝套件。會直接改寫同資料夾的 總經監控儀表板.html。
FRED 有流量限制，每個序列之間會暫停幾秒，全部約需 2~4 分鐘。
"""
import json, re, time, datetime, urllib.request, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
HTML = os.path.join(HERE, "總經監控儀表板.html")
START = "2014-01-01"
SERIES = ["A229RC0", "AMTMTI", "AWHAETP", "AWHMAN", "CCSA", "CP", "CPIAUCSL", "CPILFESL", "DFEDTARL", "DFEDTARU", "EXHOSLUSM495S", "FEDFUNDS", "HOUST", "HSN1F", "ICSA", "INDPRO", "ISRATIO", "M2SL", "MCUMFN", "MORTGAGE30US", "OPHMFG", "PALLFNFINDEXM", "PAYEMS", "PERMIT", "PPIFIS", "PRS30006101", "RRSFS", "TB3MS", "TCU", "TTLCONS", "UEMPMED", "ULCMFG", "UMCSENT", "UNRATE", "WPSFD49207"]

def fetch(sid):
    extra = "&fq=Monthly&fam=eop" if sid in ("DFEDTARU", "DFEDTARL") else ""  # 日資料取月底值
    url = f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={sid}&cosd={START}{extra}"
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 macro-dashboard"})
    with urllib.request.urlopen(req, timeout=20) as r:
        text = r.read().decode("utf-8")
    d, v = [], []
    for line in text.strip().splitlines()[1:]:
        a, b = line.split(",")[:2]
        d.append(a)
        try:
            v.append(round(float(b), 4))
        except ValueError:
            v.append(None)
    if sid == "MORTGAGE30US":  # 週資料轉月平均
        m = {}
        for a, b in zip(d, v):
            if b is not None:
                m.setdefault(a[:7], []).append(b)
        keys = sorted(m)
        return {"d": [k + "-01" for k in keys], "v": [round(sum(m[k]) / len(m[k]), 3) for k in keys]}
    return {"d": d, "v": v}

def main():
    html = open(HTML, encoding="utf-8").read()
    m = re.search(r'(<script id="fred-data" type="application/json">)(.*?)(</script>)', html, re.S)
    old = json.loads(m.group(2))
    series = old.get("series", {})
    failed = []
    for i, sid in enumerate(SERIES):
        for attempt in range(4):
            try:
                series[sid] = fetch(sid)
                print(f"[{i+1}/{len(SERIES)}] {sid} OK  最新 {series[sid]['d'][-1]}", flush=True)
                break
            except Exception as e:
                wait = 8 * (attempt + 1)
                print(f"  {sid} 失敗（{e}），{wait} 秒後重試", flush=True)
                time.sleep(wait)
        else:
            failed.append(sid)
        time.sleep(3)
    data = {"updated": datetime.datetime.now().strftime("%Y-%m-%d %H:%M"), "stale": failed, "series": series}  # stale＝這次沒抓到、沿用舊資料的序列
    blob = json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    html = html[:m.start(2)] + blob + html[m.end(2):]
    open(HTML, "w", encoding="utf-8").write(html)
    open(os.path.join(HERE, "index.html"), "w", encoding="utf-8").write(html)  # 網站首頁（Netlify）
    print("完成，已更新", HTML)
    if failed:
        print("以下序列這次沒抓到，保留舊資料：", ", ".join(failed))

if __name__ == "__main__":
    main()
