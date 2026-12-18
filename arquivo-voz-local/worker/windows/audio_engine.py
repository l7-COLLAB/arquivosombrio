"""Arquivo Voz Local. Uses the already validated L7 Kokoro Studio runtime."""
from __future__ import annotations
import argparse, base64, ctypes, hashlib, json, logging, os, re, sys, tempfile, threading, time
from logging.handlers import RotatingFileHandler
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.error import HTTPError
from urllib.parse import urlparse

URL = "https://iuhotznurbyujzbyhizf.supabase.co/functions/v1/arquivo-voz-local"
BASE = Path(os.getenv("LOCALAPPDATA", str(Path.home()))) / "Arquivo Voz Local"
STUDIO = Path(os.getenv("LOCALAPPDATA", str(Path.home()))) / "L7 Kokoro Studio" / "config.json"
SETTINGS = BASE / "worker-token.dpapi"
VOICES = {"pf_dora", "pm_alex", "pm_santa"}
STOP = threading.Event()
log = logging.getLogger("arquivo_voz")

class LeaseLost(Exception): pass
class RemoteError(Exception):
    def __init__(self, code):
        super().__init__(f"HTTP {code}"); self.code = code

def dpapi(data: bytes, encrypt: bool) -> bytes:
    """Windows DPAPI, current user only; never write the raw token."""
    if os.name != "nt": raise RuntimeError("DPAPI requires Windows")
    from ctypes import wintypes
    class Blob(ctypes.Structure):
        _fields_ = [("cbData", wintypes.DWORD), ("pbData", ctypes.POINTER(ctypes.c_ubyte))]
    buf = (ctypes.c_ubyte * len(data)).from_buffer_copy(data)
    source, target = Blob(len(data), ctypes.cast(buf, ctypes.POINTER(ctypes.c_ubyte))), Blob()
    crypt = ctypes.windll.crypt32
    fn = crypt.CryptProtectData if encrypt else crypt.CryptUnprotectData
    if not fn(ctypes.byref(source), None, None, None, None, 1, ctypes.byref(target)):
        raise OSError("Windows DPAPI could not process token")
    try: return ctypes.string_at(target.pbData, target.cbData)
    finally: ctypes.windll.kernel32.LocalFree(target.pbData)

def split_text(text: str, limit: int = 280) -> list[str]:
    """Match the studio's conservative block size, never cut a normal word."""
    text = text.replace("\\n", "\n")
    text = re.sub(r"<[^>]{1,120}>", " ", text)
    text = re.sub(r"https?://\S+", "", text)
    text = re.sub(r"[ \t]+", " ", text).strip()
    out = []
    for para in re.split(r"\n\s*\n", text):
        current = ""
        for sentence in re.split(r"(?<=[.!?;:…])\s+", para.strip()):
            for word in sentence.split():
                if len(word) > limit:
                    if current: out.append(current); current = ""
                    out.extend(word[i:i+limit] for i in range(0, len(word), limit))
                elif current and len(current) + len(word) + 1 > limit:
                    out.append(current); current = word
                else: current = (current + " " + word).strip()
            if len(current) > limit * .65:
                out.append(current); current = ""
        if current: out.append(current)
    return [x for x in out if x.strip()]

def api(token: str, action: str, **fields):
    req = Request(URL, json.dumps({"action":action,**fields}).encode(), {"Content-Type":"application/json","x-worker-token":token}, method="POST")
    try:
        with urlopen(req, timeout=45) as r: return json.load(r)
    except HTTPError as e: raise RemoteError(e.code) from None

def load_token() -> str:
    return dpapi(SETTINGS.read_bytes(),False).decode()

def clipboard_token(stream):
    # The installer passes clipboard text via a private stdin pipe, never argv.
    token = stream.read(4096).strip()
    if not re.fullmatch("[0-9a-f]{64}", token):
        raise ValueError("Token invalido. Copie o token pelo painel e execute INSTALAR.bat novamente.")
    return token

def configure():
    token = clipboard_token(sys.stdin)
    if api(token,"probe").get("ok") is not True: raise RuntimeError("Conexao nao validada.")
    BASE.mkdir(parents=True,exist_ok=True)
    tmp = SETTINGS.with_suffix(".tmp")
    tmp.write_bytes(dpapi(token.encode(),True)); tmp.replace(SETTINGS)
    print("Hospedeiro conectado. Token protegido no Windows.")

def model_paths():
    cfg = json.loads(STUDIO.read_text(encoding="utf-8"))
    paths = [Path(cfg[k]) for k in ("model_file","voices_file")]
    if not all(p.is_file() and p.stat().st_size>0 for p in paths): raise FileNotFoundError("Abra o L7 Kokoro Studio e confirme os arquivos do modelo e das vozes.")
    return paths

class Lease:
    def __init__(self, token, job):
        self.token=token; self.job=job; self.progress=0; self.lost=threading.Event(); self.stop=threading.Event()
        self.fields={"job":job["id"],"lease":job["lease"]}
        self.th=threading.Thread(target=self._loop,daemon=True)
    def pulse(self):
        if STOP.is_set() or self.lost.is_set(): raise LeaseLost()
        result=api(self.token,"heartbeat",**self.fields,progress=self.progress)
        if result.get("ok") is not True: raise LeaseLost()
    def _loop(self):
        last=time.monotonic()
        while not self.stop.wait(25):
            try: self.pulse(); last=time.monotonic()
            except RemoteError as e:
                if e.code in (401,403,409): self.lost.set(); return
            except Exception: pass
            if time.monotonic()-last>210: self.lost.set(); return
    def __enter__(self): self.pulse(); self.th.start(); return self
    def __exit__(self,*_): self.stop.set(); self.th.join(timeout=50)
    def check(self):
        if self.lost.is_set() or STOP.is_set(): raise LeaseLost()

def synthesize(engine, job, lease, path: Path):
    import numpy as np
    import lameenc
    phrases=split_text(job["text"]); voice=job["voice"]; speed=float(job["speed"])
    if not phrases or voice not in VOICES or not .5<=speed<=1.5: raise ValueError("invalid synthesis parameters")
    encoder=None; rate=None; total_samples=0
    with path.open("wb") as out:
        for i,part in enumerate(phrases):
            lease.check()
            samples,sr=engine.create(part,voice=voice,speed=speed,lang="pt-br")
            samples=np.asarray(samples,dtype=np.float32).flatten()
            if samples.size<1000 or samples.size>sr*240 or not np.isfinite(samples).all() or np.max(np.abs(samples))<0.00001: raise ValueError("invalid audio segment")
            if encoder is None:
                rate=int(sr);encoder=lameenc.Encoder();encoder.set_bit_rate(96);encoder.set_in_sample_rate(rate);encoder.set_channels(1);encoder.set_quality(2)
            if int(sr)!=rate: raise ValueError("inconsistent sample rate")
            pcm=(np.clip(samples,-1,1)*32767).astype("<i2").tobytes()
            for n in range(0,len(pcm),32768):out.write(encoder.encode(pcm[n:n+32768]))
            total_samples+=samples.size
            lease.progress=int((i+1)*90/len(phrases))
            log.info("Job %s: %d/%d blocks",job["id"],i+1,len(phrases))
        out.write(encoder.flush())
    if not rate or path.stat().st_size<1024: raise ValueError("empty MP3")
    with path.open("rb") as f: head=f.read(3)
    if not (head==b"ID3" or head[0]==255 and head[1]&224==224): raise ValueError("invalid MP3 header")
    duration=total_samples/rate
    # Constant-rate encode sanity: detects severe truncation without requiring FFmpeg.
    estimated=path.stat().st_size*8/96000
    if abs(estimated-duration)>max(3,duration*.10): raise ValueError("unexpected MP3 length")
    return duration

def file_digest(path):
    h=hashlib.sha256()
    with path.open("rb") as f:
        for block in iter(lambda:f.read(1<<20),b""): h.update(block)
    return h.hexdigest()

def check_signed_url(url):
    p=urlparse(url)
    if p.scheme!="https" or not p.hostname or not p.hostname.endswith(".r2.cloudflarestorage.com"): raise ValueError("unexpected storage URL")
    return url

def transfer(token,job,lease,path,duration):
    digest=file_digest(path); size=path.stat().st_size
    params=dict(**lease.fields,size=size,sha256=digest,duration=duration)
    lease.check()
    auth=api(token,"upload",**params)
    # Read only one generated file at a time, size is capped by server.
    if size>100*1024*1024: raise ValueError("file exceeds limit")
    with path.open("rb") as f:
        headers={**auth["upload_headers"],"Content-Length":str(size)}
        with urlopen(Request(check_signed_url(auth["upload_url"]),f,headers,method="PUT"),timeout=240) as response:
            if response.status not in (200,201,204): raise RuntimeError("upload not accepted")
    # Stream the private staged object back and compare byte-for-byte digest.
    lease.progress=95; lease.check()
    received=0; h=hashlib.sha256()
    with urlopen(Request(check_signed_url(auth["read_url"]),method="GET"),timeout=240) as response:
        while True:
            lease.check(); block=response.read(1<<20)
            if not block: break
            received+=len(block); h.update(block)
            if received>size: raise ValueError("remote object too large")
    if received!=size or h.hexdigest()!=digest: raise ValueError("remote object verification failed")
    lease.check()
    if api(token,"finish",**params).get("status")!="review": raise RuntimeError("review submission not confirmed")

def run(once=False):
    from kokoro_onnx import Kokoro
    token=load_token(); model,voices=model_paths()
    engine=Kokoro(str(model),str(voices))
    last_sync=0
    while not STOP.is_set():
        try:
            if time.monotonic()-last_sync>=180 or last_sync==0:
                api(token,"sync"); last_sync=time.monotonic()
            job=api(token,"claim").get("job")
            if not job:
                if once:return
                STOP.wait(60);continue
            log.info("Claimed %s (%s/%s)",job["id"],job["content_type"],job["content_id"])
            lease=Lease(token,job)
            try:
                with tempfile.TemporaryDirectory(prefix="arquivo-voz-",dir=BASE) as folder:
                    path=Path(folder)/"audio.mp3"
                    with lease:
                        duration=synthesize(engine,job,lease,path)
                        transfer(token,job,lease,path,duration)
                log.info("Job %s awaiting review",job["id"])
            except Exception as e:
                reason="validation_error" if isinstance(e,ValueError) else "network_error" if isinstance(e,(RemoteError,OSError)) else "stopped" if isinstance(e,LeaseLost) else "engine_error"
                log.warning("Job %s stopped (%s)",job["id"],reason)
                try:api(token,"fail",**lease.fields,reason=reason)
                except Exception:pass
            if once:return
            STOP.wait(5)
        except RemoteError as e:
            log.warning("Queue unavailable: HTTP %s",e.code)
            if e.code==401:return
            if once:raise
            STOP.wait(60)
        except Exception as e:
            log.warning("Queue unavailable (%s)",type(e).__name__)
            if once:raise
            STOP.wait(60)

def main():
    parser=argparse.ArgumentParser();parser.add_argument("--configure",action="store_true");parser.add_argument("--once",action="store_true")
    args=parser.parse_args()
    BASE.mkdir(parents=True,exist_ok=True)
    log.setLevel(logging.INFO);handler=RotatingFileHandler(BASE/"audio-engine.log",maxBytes=1_000_000,backupCount=3,encoding="utf-8")
    handler.setFormatter(logging.Formatter("%(asctime)s %(levelname)s %(message)s"));log.addHandler(handler)
    if args.configure:
        try:
            configure()
        except ValueError:
            print("Token invalido na area de transferencia. Copie o token pelo painel e tente novamente.")
            sys.exit(1)
        except RemoteError as exc:
            print(f"Servidor recusou a conexao (HTTP {exc.code}). Confira se o token esta ativo.")
            sys.exit(1)
        except Exception:
            print("Nao foi possivel validar a conexao ou proteger o token no Windows.")
            sys.exit(1)
        return
    # OS releases the exclusive lock if Windows turns off or the process crashes.
    import msvcrt
    with (BASE/"worker.lock").open("a+b") as f:
        f.seek(0);f.write(b"0");f.flush();f.seek(0)
        try:msvcrt.locking(f.fileno(),msvcrt.LK_NBLCK,1)
        except OSError:return
        try:run(args.once)
        except KeyboardInterrupt: STOP.set()
        except Exception as e:log.error("Worker stopped (%s)",type(e).__name__);raise
        finally:f.seek(0);msvcrt.locking(f.fileno(),msvcrt.LK_UNLCK,1)

if __name__=="__main__":main()
