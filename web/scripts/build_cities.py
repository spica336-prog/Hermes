"""產生離線城市資料 web/lib/cities-data.ts（出生地搜尋用）。

資料來源：GeoNames（CC BY 4.0），經 geonamescache 套件取得。
  pip download --no-deps geonamescache && unzip geonamescache-*.whl
  pip install opencc-python-reimplemented
  python build_cities.py path/to/geonamescache/data ../lib/cities-data.ts
"""
import json, re, sys
from opencc import OpenCC

CJK = re.compile("[一-鿿]")
s2t = OpenCC("s2twp")

COUNTRY_ZH = {
    "TW": "台灣", "CN": "中國", "HK": "香港", "MO": "澳門", "JP": "日本", "KR": "韓國", "SG": "新加坡", "MY": "馬來西亞",
    "TH": "泰國", "VN": "越南", "PH": "菲律賓", "ID": "印尼", "IN": "印度", "AU": "澳洲", "NZ": "紐西蘭", "US": "美國",
    "CA": "加拿大", "MX": "墨西哥", "BR": "巴西", "AR": "阿根廷", "GB": "英國", "IE": "愛爾蘭", "FR": "法國", "DE": "德國",
    "IT": "義大利", "ES": "西班牙", "PT": "葡萄牙", "NL": "荷蘭", "BE": "比利時", "CH": "瑞士", "AT": "奧地利",
    "SE": "瑞典", "NO": "挪威", "DK": "丹麥", "FI": "芬蘭", "PL": "波蘭", "CZ": "捷克", "RU": "俄羅斯", "TR": "土耳其",
    "GR": "希臘", "IL": "以色列", "EG": "埃及", "ZA": "南非", "AE": "阿聯", "SA": "沙烏地阿拉伯", "MM": "緬甸",
    "KH": "柬埔寨", "LA": "寮國", "NP": "尼泊爾", "PK": "巴基斯坦", "BD": "孟加拉", "LK": "斯里蘭卡", "MN": "蒙古",
    "UA": "烏克蘭", "HU": "匈牙利", "RO": "羅馬尼亞", "CL": "智利", "PE": "秘魯", "CO": "哥倫比亞",
}
TW_FIX = {"臺": "台"}  # 搜尋時兩種寫法都能找到，顯示用「台」


def zh_names(c):
    names = []
    for n in c.get("alternatenames", []):
        if CJK.search(n) and not re.search("[぀-ヿ가-힯]", n):  # 排除日文假名、韓文
            t = s2t.convert(n)
            if t not in names:
                names.append(t)
    return names[:4]


def main(data_dir, out):
    c15 = json.load(open(f"{data_dir}/cities15000.json")).values()
    c500 = json.load(open(f"{data_dir}/cities500.json")).values()
    chosen = {c["geonameid"]: c for c in c15 if c["population"] >= 50000}
    for c in c500:
        if c["countrycode"] in ("TW", "HK", "MO"):
            chosen[c["geonameid"]] = c
    for c in c15:
        if c["countrycode"] in ("TW", "HK", "MO", "CN", "JP", "SG", "MY") and c["population"] >= 15000:
            chosen[c["geonameid"]] = c
    zones = sorted({c["timezone"] for c in chosen.values()})
    zi = {z: i for i, z in enumerate(zones)}
    rows = []
    for c in sorted(chosen.values(), key=lambda c: -c["population"]):
        zh = zh_names(c)
        if c["countrycode"] == "TW":
            zh = [n.replace("臺", "台") for n in zh]
            zh = list(dict.fromkeys(zh))
        zh.sort(key=len)
        rows.append("\t".join([
            c["name"].replace("\t", " "), "|".join(zh), f'{c["latitude"]:.4f}', f'{c["longitude"]:.4f}',
            str(zi[c["timezone"]]), c["countrycode"], str(c["population"]),
        ]))
    with open(out, "w") as f:
        f.write("// 由 scripts/build_cities.py 產生，請勿手動修改。資料來源：GeoNames（CC BY 4.0）。\n")
        f.write("// 每行：英文名\\t中文名（|分隔）\\t緯度\\t經度\\t時區索引\\t國碼\\t人口\n")
        f.write(f"export const ZONES = {json.dumps(zones)};\n")
        f.write(f"export const COUNTRY_ZH: Record<string, string> = {json.dumps(COUNTRY_ZH, ensure_ascii=False)};\n")
        f.write(f"export const CITY_ROWS = {json.dumps(chr(10).join(rows), ensure_ascii=False)};\n")
    print(len(rows), "cities", sum(len(r) for r in rows) // 1024, "KB")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
