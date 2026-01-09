# Multi-stage build for optimized development and production
FROM node:18-alpine AS base

# Install pnpm globally
RUN npm install -g pnpm@latest

# Set working directory
WORKDIR /app

# Copy package files for dependency installation
COPY package.json pnpm-lock.yaml ./

# Development stage
FROM base AS development
# Install dependencies
RUN pnpm install --frozen-lockfile
# Copy source code
COPY . .
# Expose port
EXPOSE 3000
# Start development server
CMD ["sh", "-c", "pnpm install && pnpm dev --port 3000 --hostname 0.0.0.0"]

# Build stage
FROM base AS builder
# Install dependencies
RUN pnpm install --frozen-lockfile
# Copy source code
COPY . .
# Build the application
RUN pnpm build

# Production stage
FROM node:18-alpine AS production
# Install pnpm
RUN npm install -g pnpm@latest
WORKDIR /app

# Copy package files
COPY package.json pnpm-lock.yaml ./
# Install only production dependencies
RUN pnpm install --prod --frozen-lockfile

# Copy built application from builder stage
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/public ./public

# Expose port
EXPOSE 3000
# Start production server
CMD ["pnpm", "start", "--port", "3000", "--hostname", "0.0.0.0"]
