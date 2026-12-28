FROM python:3.12-slim AS source
WORKDIR /src
COPY . .
RUN python scripts/package_source.py --source

FROM node:22-bookworm-slim AS frontend
WORKDIR /build
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY index.html tsconfig.json vite.config.ts ./
COPY web/*.ts web/*.tsx web/*.css ./web/
COPY backend/providers.json ./backend/
COPY public/ ./public/
COPY --from=source /src/public/downloads/ ./public/downloads/
RUN npm run build

FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    LINO_PUBLIC=1
WORKDIR /app
COPY requirements.txt ./
RUN python -m pip install --no-cache-dir --disable-pip-version-check -r requirements.txt \
    && groupadd --system --gid 10001 lino \
    && useradd --system --uid 10001 --gid 10001 --create-home --shell /usr/sbin/nologin lino
COPY LICENSE ./
COPY backend/*.py backend/providers.json ./backend/
COPY --from=frontend /build/dist/ ./dist/
COPY LICENSE ./dist/LICENSE
USER 10001:10001
EXPOSE 8765
CMD ["python", "-m", "uvicorn", "backend.main:app", "--host", "0.0.0.0", "--port", "8765", "--no-access-log"]
