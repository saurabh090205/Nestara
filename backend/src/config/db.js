import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';
import { nanoid } from 'nanoid';

let pool;

const config = {
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'nestara_db',
  waitForConnections: true,
  connectionLimit: 10,
  namedPlaceholders: true
};

const demoProducts = [
  ['Luxe Velvet Sofa', 45000, 'Sofas', 'Living', 'Premium velvet', 'https://images.unsplash.com/photo-1555041469-a586c61ea9bc', 1],
  ['Modern Lounge Chair', 28000, 'Chairs', 'Living', 'Walnut and fabric', 'https://images.unsplash.com/photo-1616594039964-ae9021a400a0', 1],
  ['Marble Coffee Table', 18500, 'Tables', 'Living', 'Italian marble', 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5', 1],
  ['Walnut TV Unit', 32000, 'Storage', 'Living', 'Solid walnut', 'https://images.unsplash.com/photo-1506439773649-6e0eb8cfb237', 0],
  ['Plush Platform Bed', 65000, 'Beds', 'Bedroom', 'Upholstered oak', 'https://images.unsplash.com/photo-1505693416388-ac5ce068fe85', 1],
  ['Sliding Wardrobe', 48000, 'Storage', 'Bedroom', 'Engineered wood', 'https://images.unsplash.com/photo-1493666438817-866a91353ca9', 0],
  ['Oak Dining Table', 55000, 'Tables', 'Dining', 'Natural oak', 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c', 1],
  ['Set of 4 Dining Chairs', 24000, 'Chairs', 'Dining', 'Teak wood', 'https://images.unsplash.com/photo-1595526114035-0d45ed16cfbf', 0],
  ['Executive Office Desk', 42000, 'Tables', 'Office', 'American walnut', 'https://images.unsplash.com/photo-1519710164239-da123dc03ef4', 1],
  ['Ergonomic Chair', 35000, 'Chairs', 'Office', 'Leather and steel', 'https://images.unsplash.com/photo-1503387762-592deb58ef4e', 0]
];

export async function initDb() {
  const bootstrap = await mysql.createConnection({
    host: config.host,
    port: config.port,
    user: config.user,
    password: config.password
  });

  await bootstrap.query(`CREATE DATABASE IF NOT EXISTS \`${config.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  await bootstrap.end();

  pool = mysql.createPool(config);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id VARCHAR(36) PRIMARY KEY,
      name VARCHAR(120) NOT NULL,
      email VARCHAR(180) NOT NULL UNIQUE,
      password_hash VARCHAR(255) NOT NULL,
      phone VARCHAR(30),
      role ENUM('customer','seller') NOT NULL DEFAULT 'customer',
      status ENUM('active','blocked') NOT NULL DEFAULT 'active',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    )
  `);

  await pool.query("UPDATE users SET role = 'seller' WHERE role NOT IN ('customer','seller')");
  await pool.query("ALTER TABLE users MODIFY role ENUM('customer','seller') NOT NULL DEFAULT 'customer'");

  await pool.query(`
    CREATE TABLE IF NOT EXISTS products (
      id VARCHAR(36) PRIMARY KEY,
      name VARCHAR(180) NOT NULL,
      description TEXT,
      price DECIMAL(12,2) NOT NULL,
      image LONGTEXT,
      material VARCHAR(120),
      category VARCHAR(80),
      room VARCHAR(80),
      stock INT NOT NULL DEFAULT 25,
      is_featured TINYINT(1) NOT NULL DEFAULT 0,
      is_on_sale TINYINT(1) NOT NULL DEFAULT 0,
      discount_percent DECIMAL(5,2) NOT NULL DEFAULT 0,
      seller_id VARCHAR(36),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (seller_id) REFERENCES users(id) ON DELETE SET NULL
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS cart_items (
      user_id VARCHAR(36) NOT NULL,
      product_id VARCHAR(36) NOT NULL,
      quantity INT NOT NULL DEFAULT 1,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (user_id, product_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS orders (
      id VARCHAR(36) PRIMARY KEY,
      order_number VARCHAR(32) NOT NULL UNIQUE,
      user_id VARCHAR(36) NOT NULL,
      status ENUM('pending','confirmed','processing','shipped','delivered','cancelled') NOT NULL DEFAULT 'pending',
      subtotal DECIMAL(12,2) NOT NULL DEFAULT 0,
      gst DECIMAL(12,2) NOT NULL DEFAULT 0,
      delivery_fee DECIMAL(12,2) NOT NULL DEFAULT 0,
      total_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
      payment_method VARCHAR(40) DEFAULT 'card',
      payment_status VARCHAR(40) DEFAULT 'paid',
      razorpay_order_id VARCHAR(80),
      razorpay_payment_id VARCHAR(80),
      shipping_json JSON,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS order_items (
      id BIGINT AUTO_INCREMENT PRIMARY KEY,
      order_id VARCHAR(36) NOT NULL,
      product_id VARCHAR(36),
      seller_id VARCHAR(36),
      name VARCHAR(180) NOT NULL,
      image LONGTEXT,
      price DECIMAL(12,2) NOT NULL,
      quantity INT NOT NULL DEFAULT 1,
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL,
      FOREIGN KEY (seller_id) REFERENCES users(id) ON DELETE SET NULL
    )
  `);

  await pool.query('ALTER TABLE products MODIFY image LONGTEXT');
  const [[sellerColumn]] = await pool.query(
    `SELECT COUNT(*) AS count
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'order_items' AND COLUMN_NAME = 'seller_id'`,
    [config.database]
  );
  if (!sellerColumn.count) {
    await pool.query('ALTER TABLE order_items ADD COLUMN seller_id VARCHAR(36) NULL AFTER product_id');
  }
  await pool.query(`
    UPDATE order_items oi
    JOIN products p ON p.id = oi.product_id
    SET oi.seller_id = p.seller_id
    WHERE oi.seller_id IS NULL AND p.seller_id IS NOT NULL
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS contact_messages (
      id BIGINT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(120) NOT NULL,
      email VARCHAR(180) NOT NULL,
      phone VARCHAR(30),
      subject VARCHAR(180),
      message TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS user_addresses (
      id VARCHAR(36) PRIMARY KEY,
      user_id VARCHAR(36) NOT NULL,
      label VARCHAR(60) NOT NULL DEFAULT 'Home',
      full_name VARCHAR(120) NOT NULL,
      phone VARCHAR(30) NOT NULL,
      address TEXT NOT NULL,
      city VARCHAR(80) NOT NULL,
      state VARCHAR(80) NOT NULL,
      pincode VARCHAR(10) NOT NULL,
      is_default TINYINT(1) NOT NULL DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS wishlist_items (
      user_id VARCHAR(36) NOT NULL,
      product_id VARCHAR(36) NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (user_id, product_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
    )
  `);

  await pool.query('ALTER TABLE order_items MODIFY image LONGTEXT');

  // Add Razorpay columns to orders if they don't exist yet (safe migration)
  const [[rzpOrderCol]] = await pool.query(
    `SELECT COUNT(*) AS count FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'razorpay_order_id'`,
    [config.database]
  );
  if (!rzpOrderCol.count) {
    await pool.query('ALTER TABLE orders ADD COLUMN razorpay_order_id VARCHAR(80) NULL AFTER payment_status');
    await pool.query('ALTER TABLE orders ADD COLUMN razorpay_payment_id VARCHAR(80) NULL AFTER razorpay_order_id');
  }

  await seedDefaults();
}

async function seedDefaults() {
  const [[userCount]] = await pool.query('SELECT COUNT(*) AS count FROM users');
  if (!userCount.count) {
    const hash = await bcrypt.hash('password123', 10);
    await pool.query(
      'INSERT INTO users (id, name, email, password_hash, phone, role) VALUES ?',
      [[
        [nanoid(), 'NESTARA Customer', 'customer@NESTARA.com', hash, '9876543210', 'customer'],
        [nanoid(), 'NESTARA Seller', 'seller@nestara.com', hash, '9876543211', 'seller']
      ]]
    );
  }

  const [[productCount]] = await pool.query('SELECT COUNT(*) AS count FROM products');
  if (!productCount.count) {
    const [[seller]] = await pool.query("SELECT id FROM users WHERE role = 'seller' LIMIT 1");
    const sellerId = seller?.id || null;
    const rows = demoProducts.map(([name, price, category, room, material, image, featured]) => [
      nanoid(), name, `${name} crafted for modern luxury interiors.`, price, image, material, category, room, 25, featured, sellerId
    ]);
    await pool.query(
      `INSERT INTO products
       (id, name, description, price, image, material, category, room, stock, is_featured, seller_id)
       VALUES ?`,
      [rows]
    );
  }
}

export function db() {
  if (!pool) throw new Error('Database is not initialized');
  return pool;
}
