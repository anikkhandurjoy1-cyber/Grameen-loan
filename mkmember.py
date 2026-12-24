# index.html থেকে গ্রাহক অ্যাপের পেজ (member/index.html) বানায় — প্রতি রিলিজে ভার্সন বাড়ানোর পর চালান
s = open('index.html', encoding='utf-8').read()
s = s.replace('<head>', '<head>\n<base href="/">\n<script>window.GAA_MODE = \'member\';</script>', 1)
s = s.replace('<link rel="manifest" href="manifest.webmanifest">', '<link rel="manifest" href="/member/manifest.webmanifest">', 1)
s = s.replace('<title>গ্রামীন আশার আলো কৃষি সমবায় সমিতি লিঃ — Grameen Ashar Alo</title>', '<title>গ্রাহক — গ্রামীন আশার আলো কৃষি সমবায় সমিতি লিঃ</title>', 1)
s = s.replace('<meta name="apple-mobile-web-app-title" content="আশার আলো">', '<meta name="apple-mobile-web-app-title" content="আশার আলো গ্রাহক">', 1)
s = s.replace('<link rel="canonical" href="https://grameenasharalo.com/">', '<link rel="canonical" href="https://grameenasharalo.com/member/">', 1)
open('member/index.html', 'w', encoding='utf-8').write(s)
print('member/index.html ok')
