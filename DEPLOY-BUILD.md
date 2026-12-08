# Build (দ্রুত লোড)
js/ ও css/ এর সোর্স ফাইল বদলালে প্রতিবার: `./build.sh` চালাও (terser + clean-css লাগবে),
তারপর index.html এ `app.min.js?v=` / `app.min.css?v=` ভার্সন বাড়াও।
index.html এখন শুধু `js/app.min.js` ও `css/app.min.css` লোড করে।
