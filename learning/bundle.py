from pathlib import Path
import subprocess
here=Path(__file__).resolve().parent
root=here.parent
js=subprocess.check_output([str(root/'node_modules/.bin/rolldown'),'app.mjs','--format','iife','--minify'],cwd=here).decode()
(root/'docs/learning.html').write_text((here/'index.html').read_text().replace('APP_JS',js))
