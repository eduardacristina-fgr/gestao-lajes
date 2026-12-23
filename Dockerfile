FROM nginx:alpine
COPY index.html sw.js manifest.json icon-192.png icon-512.png icon-maskable-512.png apple-touch-icon.png favicon.png /usr/share/nginx/html/
EXPOSE 80
