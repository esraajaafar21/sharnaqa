# SHARNAQA – Testing Documentation

## 1. Overview

This document describes the automated and manual testing performed for the SHARNAQA backend application.

The testing process aims to verify authentication, authorization, session validation, and the behavior of selected API endpoints.

## 2. Testing Types

The project uses the following testing approaches:

- **Unit Testing:** Tests individual components and business logic independently using mocked dependencies.
- **End-to-End (E2E) Testing:** Tests HTTP endpoints through the NestJS application.
- **Manual API Testing:** Uses Postman to send requests and verify API responses.

## 3. Automated Tests

### 3.1 Unit Tests

| Test File | Tested Component | Test Cases |
|---|---|---:|
| `roles.guard.spec.ts` | RolesGuard | 3 |
| `jwt.strategy.spec.ts` | JwtStrategy | 4 |
| **Total** | | **7** |

#### RolesGuard Tests

- Allows users with the PARENT role when authorized.
- Rejects users with unauthorized roles.
- Allows ADMIN users.

#### JwtStrategy Tests

- Validates an active session.
- Rejects missing or invalid sessions.
- Rejects invalid user IDs.
- Rejects invalid session IDs.

### 3.2 End-to-End Tests

| Test File | Endpoint | Test Cases |
|---|---|---:|
| `app.e2e-spec.ts` | `GET /api/clothing-item` | 1 |

Test case:

- Verifies that unauthenticated requests are rejected with HTTP 401 Unauthorized.

## 4. Manual API Testing

Postman was used to manually test selected backend operations, including:

- User authentication and access control.
- Trade-in approval and rejection.
- Wallet balance updates and transaction history.
- Clothing item creation and image uploads.
- Clothing item listing and details.
- Shopping cart operations and item validation.

### Trade-in and Wallet Verification

The following scenarios were tested:

- Successful trade-in approval.
- Wallet credit after approval.
- Prevention of duplicate trade-in approval.
- Trade-in rejection without wallet credit.
- Verification of wallet transaction records.

### Clothing Items and Images

- Creating and retrieving clothing items.
- Uploading clothing item images using multipart/form-data.
- Retrieving clothing items with their associated images.

### Shopping Cart

- Retrieving an empty cart.
- Adding a purchase item.
- Verifying item details and cart total.
- Checking unavailable clothing item handling.

## 5. Running Automated Tests

Run all Unit Tests:

```bash
npm test
```

Run End-to-End Tests:

```bash
npm run test:e2e
```

Run Unit Tests in watch mode:

```bash
npm run test:watch
```

Run tests with coverage:

```bash
npm run test:cov
```

## 6. Test Results

The following automated test results were verified:

| Test Type | Passed |
|---|---:|
| Unit Tests | 7 |
| E2E Tests | 1 |
| **Total** | **8** |

All 8 verified automated test cases passed.

## 7. Testing Scope and Limitations

Automated tests currently cover selected authentication, authorization, session validation, and API access-control scenarios.

Additional business operations were verified manually using Postman.

Not all application modules have automated test coverage yet. Further unit, integration, and E2E tests can be added in future development.