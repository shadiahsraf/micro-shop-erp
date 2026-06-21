FROM node:20-alpine

WORKDIR /app

# Install production deps only
COPY package*.json ./
RUN npm install --omit=dev

# App source
COPY . .

ENV NODE_ENV=production
# shop.json will be written here; Fly mounts the persistent volume at /data
ENV DATA_DIR=/data

EXPOSE 3000
CMD ["node", "server.js"]
