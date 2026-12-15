# Образ для запуска на VPS / в Docker. ВАЖНО: не проверялся автором (в среде разработки нет Docker).
FROM node:22-bookworm-slim

WORKDIR /app

# better-sqlite3 — нативный модуль: на случай, если готового бинарника не нашлось
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

# База лежит на томе /data, чтобы переписка и память переживали перезапуск контейнера
ENV DATABASE_URL="file:/data/dev.db"
ENV NEXT_TELEMETRY_DISABLED=1

RUN npm run db:generate && npm run build

ENV NODE_ENV=production
ENV PORT=3000
EXPOSE 3000
VOLUME ["/data"]

# при старте применяем миграции к базе на томе, затем запускаем сервер
CMD ["sh", "-c", "npm run db:deploy && npm start"]
