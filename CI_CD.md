# SHARNAQA - CI/CD

## Continuous Integration

The project uses GitHub Actions to automate the build and testing process.

The workflow is located at:

`.github/workflows/ci.yml`

It runs automatically when code is pushed to the `main` branch or when a Pull Request targets `main`.

## Pipeline Steps

1. Checkout the repository.
2. Set up Node.js.
3. Install dependencies using `npm ci`.
4. Generate Prisma Client.
5. Build the application using `npm run build`.
6. Run unit tests using `npm test`.
7. Run E2E tests using `npm run test:e2e`.

## Build

```bash
npm run build
```

## Testing

```bash
npm test
npm run test:e2e
```

## Deployment

Production deployment is performed by configuring the production environment, applying database migrations, and starting the application:

```bash
npx prisma migrate deploy
npm run start:prod
```

## Required Environment Variables

- `DATABASE_URL`
- `ACCESS_TOKEN_SECRET`
- `PORT`
