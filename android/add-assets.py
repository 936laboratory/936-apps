import sys
import os
import zipfile

apk = sys.argv[1]
assets = sys.argv[2]
www = os.path.join(assets, 'www')
if not os.path.isdir(www):
    raise SystemExit('missing assets/www')
with zipfile.ZipFile(apk, 'a', zipfile.ZIP_DEFLATED) as z:
    for dirpath, dirnames, filenames in os.walk(www):
        for name in filenames:
            full = os.path.join(dirpath, name)
            rel = os.path.relpath(full, www).replace('\\', '/')
            z.write(full, 'assets/www/' + rel)
print('assets added:', apk)
