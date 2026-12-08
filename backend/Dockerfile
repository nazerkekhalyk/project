FROM node:22-alpine
WORKDIR /app
COPY backend/package.json ./package.json
RUN npm install --omit=dev
COPY backend/server.mjs backend/schema.sql backend/account-core.mjs backend/booking-core.mjs ./
ENV NODE_ENV=production
EXPOSE 3000
CMD ["npm","start"]
