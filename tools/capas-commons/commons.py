"""Busca e baixa capas documentais no Wikimedia Commons com licença livre verificada."""
import hashlib, os, urllib.error, io, json, re, sys, time, urllib.parse, urllib.request
API = "https://commons.wikimedia.org/w/api.php"
UA = "ArquivoSombrioCoverBot/1.0 (https://arquivosombrio.net.br; contato via site)"
FREE = re.compile(r"^(CC0|Public domain|PD|CC BY(-SA)? \d(\.\d)?( [A-Za-z\-]+)?|CC BY(-SA)?)", re.I)
BAD = re.compile(r"NC|ND|fair use|non-free", re.I)
def get(params):
    params = dict(params, format="json", formatversion="2")
    req = urllib.request.Request(API + "?" + urllib.parse.urlencode(params), headers={"User-Agent": UA})
    for i in range(4):
        try:
            with urllib.request.urlopen(req, timeout=40) as r: return json.load(r)
        except Exception as e:
            time.sleep(3 * (i + 1)); err = e
    raise err
def strip(html): return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "", html or "")).strip()
def info(pages):
    out = []
    for p in pages:
        ii = (p.get("imageinfo") or [{}])[0]; m = ii.get("extmetadata", {})
        lic = strip(m.get("LicenseShortName", {}).get("value"))
        out.append(dict(title=p["title"], url=ii.get("url"), w=ii.get("width"), h=ii.get("height"), mime=ii.get("mime"),
            license=lic, license_url=m.get("LicenseUrl", {}).get("value", ""), artist=strip(m.get("Artist", {}).get("value"))[:160],
            credit=strip(m.get("Credit", {}).get("value"))[:160], date=strip(m.get("DateTimeOriginal", {}).get("value"))[:40],
            desc=strip(m.get("ImageDescription", {}).get("value"))[:300], page="https://commons.wikimedia.org/wiki/" + urllib.parse.quote(p["title"].replace(" ", "_")),
            free=bool(FREE.match(lic)) and not BAD.search(lic)))
    return out
IIP = dict(prop="imageinfo", iiprop="url|size|mime|extmetadata", iiextmetadatafilter="LicenseShortName|LicenseUrl|Artist|Credit|ImageDescription|DateTimeOriginal")
def search(mode):
    q = json.load(open("tools/capas-commons/queries.json")); res = {}
    for key, terms in q.items():
        seen = {}; 
        for t in terms:
            d = get(dict(action="query", generator="search", gsrsearch=t + " filetype:bitmap", gsrnamespace=6, gsrlimit=10, **IIP))
            for c in info(d.get("query", {}).get("pages", [])):
                if c["free"] and (c["w"] or 0) >= 800 and c["mime"] in ("image/jpeg", "image/png"):
                    seen.setdefault(c["title"], dict(c, q=t))
            time.sleep(0.5)
        res[key] = list(seen.values())[:14]
        print(key, len(res[key]), flush=True)
    json.dump(res, open("tools/capas-commons/candidatos.json", "w"), ensure_ascii=False, indent=1)
def fetch():
    from PIL import Image
    import os
    sel = json.load(open("tools/capas-commons/selecao.json")); manifest = []
    feitos = {m["table"] + "-" + m["id"]: m for m in (json.load(open("tools/capas-commons/baixadas.json")) if os.path.exists("tools/capas-commons/baixadas.json") else [])}
    erros = {}
    for key, s in sel.items():
      try:
        if os.path.exists(f"assets/capas-reais/{key}.webp") and key in feitos:
            manifest.append(feitos[key]); continue
        d = get(dict(action="query", titles=s["file"], iiurlwidth=1280, **IIP)); pg = d["query"]["pages"]; c = info(pg)[0]
        assert c["free"], (key, c["license"])
        url = pg[0]["imageinfo"][0].get("thumburl") or c["url"]
        raw = None
        for tent in range(6):
            try:
                raw = urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": UA, "Referer": "https://commons.wikimedia.org/"}), timeout=90).read(); break
            except urllib.error.HTTPError as e:
                if e.code != 429 or tent == 5: raise
                time.sleep(20 * (tent + 1))
        im = Image.open(io.BytesIO(raw)).convert("RGB"); im.thumbnail((1200, 1200))
        buf = io.BytesIO(); im.save(buf, "WEBP", quality=82); data = buf.getvalue()
        path = f"assets/capas-reais/{key}.webp"; open(path, "wb").write(data)
        table, rid = key.split("-", 1)
        manifest.append(dict(table=table, id=rid, asset_path=path, source_url=c["page"], caption=s["caption"],
            credit=s.get("credit") or (c["artist"] or c["credit"] or "Autoria indicada na fonte") + " / Wikimedia Commons",
            license=c["license"], license_url=c["license_url"] or "https://creativecommons.org/publicdomain/mark/1.0/",
            changes="Redimensionamento proporcional e conversão para WebP; sem recorte ou alteração de conteúdo.",
            commons_meta=dict(artist=c["artist"], date=c["date"], desc=c["desc"]),
            sha256=hashlib.sha256(data).hexdigest(), dimensions=list(im.size)))
        print(key, c["license"], im.size, flush=True); time.sleep(4)
      except Exception as e:
        erros[key] = repr(e); print("ERRO", key, e, flush=True)
    json.dump(erros, open("tools/capas-commons/erros.json", "w"), ensure_ascii=False, indent=1)
    json.dump(manifest, open("tools/capas-commons/baixadas.json", "w"), ensure_ascii=False, indent=1)
if __name__ == "__main__": {"search": search, "fetch": lambda _: fetch()}[sys.argv[1]](None)
