FROM node:20-alpine

WORKDIR /app

# Install system dependencies for Sharp
RUN apk add --no-cache \
  vips-dev \
  libc6-compat \
  python3 \
  make \
  g++

# Install dependencies
COPY package*.json ./
RUN npm ci --only=production

# Copy source
COPY . .

# Create required directories
RUN mkdir -p captures logs .tmp

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=15s --retries=3 \
  CMD wget -q --spider http://localhost:3001/health || exit 1

USER node
EXPOSE 3001
CMD ["node", "index.js"]
