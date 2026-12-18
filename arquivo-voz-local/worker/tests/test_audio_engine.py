import sys, unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'windows'))
import audio_engine as a
class WorkerTest(unittest.TestCase):
    def test_text(self):
        text="Primeira frase, com acentuação.\\n\\nSegunda frase: investigação."
        chunks=a.split_text(text)
        self.assertEqual(" ".join(chunks), "Primeira frase, com acentuação. Segunda frase: investigação.")
    def test_limits(self):
        words=["palavra"]*500
        chunks=a.split_text(" ".join(words))
        self.assertTrue(all(0<len(x)<=280 for x in chunks))
        self.assertEqual(" ".join(chunks).split(),words)
    def test_url(self):
        self.assertTrue(a.check_signed_url("https://account.r2.cloudflarestorage.com/test"))
        for url in ["http://account.r2.cloudflarestorage.com/a","https://evil.example/a","https://r2.cloudflarestorage.com.evil.example/a"]:
            with self.assertRaises(ValueError):a.check_signed_url(url)
    def test_empty(self): self.assertEqual(a.split_text("   "),[])
if __name__=="__main__":unittest.main()
