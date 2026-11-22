# Build stage — install all deps, compile frontend
FROM node:20-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci --ignore-scripts --legacy-peer-deps
COPY . .
ENV VITE_FIREBASE_API_KEY="AIzaSyAzfWIW3yVQuyeCOTVlfFDlXT5OITS9fc8" \
    VITE_FIREBASE_AUTH_DOMAIN="memento-7d7c1.firebaseapp.com" \
    VITE_FIREBASE_PROJECT_ID="memento-7d7c1" \
    VITE_FIREBASE_STORAGE_BUCKET="memento-7d7c1.firebasestorage.app" \
    VITE_FIREBASE_MESSAGING_SENDER_ID="549440688582" \
    VITE_FIREBASE_APP_ID="1:549440688582:web:02e9bdc14c63bcb7bfe2c7" \
    VITE_FIREBASE_MEASUREMENT_ID="G-PH26322477"
RUN npm run build

# Production stage — lean runtime with only server-side code + compiled frontend
FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json* ./
RUN npm ci --omit=dev --ignore-scripts --legacy-peer-deps
COPY --from=builder /app/dist ./dist
COPY server.ts ./
COPY server/ ./server/
COPY src/lib/personaLogic.ts ./src/lib/personaLogic.ts
COPY src/types/ ./src/types/
COPY tsconfig.json ./
RUN chown -R node:node /app
USER node
EXPOSE 8080
CMD ["./node_modules/.bin/tsx", "server.ts"]
