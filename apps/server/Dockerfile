# Build context = REPO ROOT (lockfile-pinned workspace install).
# From repo root: fly deploy . --config apps/server/fly.toml --dockerfile apps/server/Dockerfile
FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production

# Workspace manifests first (layer cache): root lockfile + both workspace
# package.json files so `npm ci` sees a complete workspaces tree.
# apps/web/package.json is copied ONLY for the workspaces tree — the image
# contains no Next.js (post-split; PLAN-robust step 12 supersedes doc 01 §3).
COPY package.json package-lock.json ./
COPY apps/server/package.json ./apps/server/
COPY apps/web/package.json ./apps/web/
RUN npm ci --workspace @meandyoutube/server --omit=dev

# Runtime code only.
COPY apps/server/server.js ./apps/server/
COPY apps/server/lib ./apps/server/lib

CMD ["node", "apps/server/server.js"]