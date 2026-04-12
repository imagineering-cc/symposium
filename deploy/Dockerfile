FROM node:20-slim
WORKDIR /app

# Copy viewer package (has the dependencies)
COPY viewer/package.json viewer/package-lock.json* ./
RUN npm install --production

# Copy server and token dispenser
COPY viewer/server.js viewer/token-dispenser.js ./
COPY viewer/index.html viewer/viewer.js viewer/avatar-renderer.js ./

# Copy HeadAudio files
COPY viewer/headaudio/ ./headaudio/

# Copy avatar GLB models (if present — they're gitignored but may exist locally)
COPY viewer/avatars/ ./avatars/

EXPOSE 3000
ENV PORT=3000
CMD ["node", "server.js"]
