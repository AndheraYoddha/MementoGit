# Build stage — install all deps, compile frontend
FROM node:20-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci --ignore-scripts
COPY . .
RUN npm run build

# Production stage — lean runtime with only server-side code + compiled frontend
FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json* ./
RUN npm ci --omit=dev --ignore-scripts
COPY --from=builder /app/dist ./dist
COPY server.ts ./
COPY src/lib/personaLogic.ts ./src/lib/personaLogic.ts
COPY src/types/ ./src/types/
COPY tsconfig.json ./
EXPOSE 8080
CMD ["npx", "tsx", "server.ts"]
