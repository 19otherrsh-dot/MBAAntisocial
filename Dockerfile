# Production image for one app: a standalone Next.js server, no dev
# dependencies, running as a non-root user. Build with:
#   docker build -t campus-student .
#   docker build -t campus-alumni --build-arg APP=alumni .
# Run with the environment from .env.example (at least MONGODB_URI, AUTH_SECRET,
# APP_URL):
#   docker run -p 3000:3000 --env-file .env.production campus-student

FROM node:22-alpine AS build
WORKDIR /repo
ENV NEXT_TELEMETRY_DISABLED=1 NEXT_OUTPUT=standalone
COPY . .
RUN npm ci --no-audit --no-fund
# The environment is validated at import time, including during the build.
# These placeholders satisfy the build only; real values are supplied at runtime.
# Pass the public origin so security headers match it, e.g.
#   docker build --build-arg APP_URL=https://app.example.com .
ARG APP=student
ARG APP_URL=http://localhost:3000
# `staging` for the rehearsal copy. Built in, because its label is part of every page.
ARG APP_ENV=production
RUN APP_URL=$APP_URL APP_ENV=$APP_ENV MONGODB_URI=mongodb://build-placeholder:27017/x \
    AUTH_SECRET=build-placeholder-build-placeholder-0000 \
    npm run build -w @campus/$APP
# One fixed place to copy from, whichever app was built.
RUN mkdir -p apps/$APP/public && mv apps/$APP/.next/static /static && mv apps/$APP/public /public

FROM node:22-alpine AS run
WORKDIR /app
ARG APP=student
ARG APP_ENV=production
ENV APP=$APP APP_ENV=$APP_ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
RUN addgroup -S app && adduser -S app -G app
COPY --from=build --chown=app:app /repo/apps/$APP/.next/standalone ./
COPY --from=build --chown=app:app /static ./apps/$APP/.next/static
COPY --from=build --chown=app:app /public ./apps/$APP/public
USER app
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD wget -qO- http://127.0.0.1:3000/api/health >/dev/null || exit 1
CMD ["sh", "-c", "node apps/$APP/server.js"]
