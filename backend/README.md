# MAISON Backend

Node.js, Express and MySQL API for the MAISON furniture frontend.

## Setup

1. Create a local environment file:

```bash
copy .env.example .env
```

2. Edit `.env` with your MySQL credentials:

```env
DB_USER=root
DB_PASSWORD=your_mysql_password
DB_NAME=maison_db
JWT_SECRET=use-a-long-random-secret
```

3. Install and run:

```bash
npm install
npm run dev
```

The API runs on `http://localhost:5000/api`.

## What It Creates

On startup the server creates the database and these tables if they do not exist:

- `users`
- `products`
- `cart_items`
- `orders`
- `order_items`
- `contact_messages`

It also seeds demo products and two development accounts:

- `customer@maison.com` / `password123`
- `seller@maison.com` / `password123`

## Main Endpoints

- `POST /api/auth/signup`
- `POST /api/auth/login`
- `GET /api/auth/me`
- `PUT /api/auth/profile`
- `PUT /api/auth/password`
- `GET /api/products`
- `GET /api/products/:id`
- `POST /api/products`
- `GET /api/cart`
- `POST /api/cart/add`
- `POST /api/orders`
- `GET /api/orders/my`
- `GET /api/orders/:id`
- `POST /api/contact`
- `GET /api/manage/stats`
