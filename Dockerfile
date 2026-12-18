
FROM node:20-slim
WORKDIR /app
COPY minia-portal-api/package*.json ./
RUN npm install --omit=dev
COPY minia-portal-api/ ./
ENV HOST=0.0.0.0
CMD ["npm","start"]
