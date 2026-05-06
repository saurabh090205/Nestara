/* ========================================
   NESTARA - Seller Panel JavaScript
   Shared functionality across all pages
   ======================================== */

/* =======================
   CONSTANTS
   ======================= */
const SELLER_ID = 'seller1';
const PRODUCTS_KEY = 'seller_products';      // seller-specific list
const ALL_PRODUCTS_KEY = 'nestara_products';  // master product list
const ORDERS_KEY = 'nestara_orders';          // master orders list

/* =======================
   PRODUCT MANAGEMENT
   ======================= */

// Load seller's products
function loadProducts() {
  const products = JSON.parse(localStorage.getItem(PRODUCTS_KEY) || '[]');
  return products.filter(p => p.sellerId === SELLER_ID);
}

// Save to both seller-specific and master storage
function saveProducts(products) {
  localStorage.setItem(PRODUCTS_KEY, JSON.stringify(products));
  
  const allProducts = JSON.parse(localStorage.getItem(ALL_PRODUCTS_KEY) || '[]');
  const otherSellers = allProducts.filter(p => p.sellerId !== SELLER_ID);
  const updated = [...otherSellers, ...products];
  localStorage.setItem(ALL_PRODUCTS_KEY, JSON.stringify(updated));
}

// Add product
function addProduct(product) {
  const products = loadProducts();
  product.id = product.id || Date.now().toString(36) + Math.random().toString(36).substr(2);
  product.sellerId = SELLER_ID;
  product.discount = product.discount || 0;
  product.finalPrice = product.finalPrice || product.price;
  products.push(product);
  saveProducts(products);
  return product;
}

// Update product
function updateProduct(id, updates) {
  const products = loadProducts();
  const index = products.findIndex(p => p.id === id);
  if (index !== -1) {
    products[index] = { ...products[index], ...updates };
    if (!products[index].finalPrice) products[index].finalPrice = products[index].price;
    saveProducts(products);
    return products[index];
  }
  return null;
}

// Delete product
function deleteProduct(id) {
  let products = loadProducts();
  products = products.filter(p => p.id !== id);
  saveProducts(products);
}

// Get product by ID
function getProduct(id) {
  const products = loadProducts();
  return products.find(p => p.id === id);
}

/* =======================
   ORDERS MANAGEMENT
   ======================= */

// Load seller's orders (both quick-buy & cart formats)
function loadOrders() {
  const allOrders = JSON.parse(localStorage.getItem(ORDERS_KEY) || '[]');
  const myProducts = loadProducts();
  const myProductIds = myProducts.map(p => p.id);

  return allOrders.filter(order => {
    if (order.productId && myProductIds.includes(order.productId)) return true;
    if (order.items && order.items.some(item => myProductIds.includes(item.productId))) return true;
    return false;
  }).map(order => {
    let items = [];
    if (order.items) {
      items = order.items.filter(item => myProductIds.includes(item.productId));
    } else if (order.productId && myProductIds.includes(order.productId)) {
      items = [{
        productId: order.productId,
        name: order.productName,
        image: order.productImage,
        price: order.productPrice,
        quantity: order.quantity || 1
      }];
    }

    return {
      id: order.id || order.orderNumber || 'N/A',
      items,
      customerName: order.shipping?.name || order.customerName || 'Guest',
      address: order.shipping?.address || 'N/A',
      total: order.totalAmount || (items.reduce((sum, it) => sum + (it.price * it.quantity), 0)),
      status: order.status || 'Pending',
      createdAt: order.date || order.createdAt || new Date().toISOString()
    };
  }).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

// Update order status
function updateOrderStatus(orderId, status) {
  const orders = JSON.parse(localStorage.getItem(ORDERS_KEY) || '[]');
  const order = orders.find(o => o.id === orderId || o.orderNumber === orderId);
  if (order) {
    order.status = status;
    localStorage.setItem(ORDERS_KEY, JSON.stringify(orders));
    return true;
  }
  return false;
}

/* =======================
   OFFERS / DISCOUNTS
   ======================= */

function applyDiscount(productId, discountPercent) {
  const products = loadProducts();
  const product = products.find(p => p.id === productId);
  if (product) {
    product.discount = Number(discountPercent);
    product.finalPrice = product.price - (product.price * discountPercent / 100);
    saveProducts(products);
    return product;
  }
  return null;
}

function removeDiscount(productId) {
  const products = loadProducts();
  const product = products.find(p => p.id === productId);
  if (product) {
    product.discount = 0;
    product.finalPrice = product.price;
    saveProducts(products);
    return product;
  }
  return null;
}

/* =======================
   SELLER STATS & PROFILE
   ======================= */

function getSellerStats() {
  const products = loadProducts();
  const orders = loadOrders();

  const totalProducts = products.length;
  const totalOrders = orders.length;

  let totalSales = 0;
  orders.forEach(order => {
    order.items.forEach(item => {
      const product = products.find(p => p.id === item.productId);
      if (product) {
        const price = product.finalPrice || product.price;
        totalSales += price * (item.quantity || 1);
      }
    });
  });

  return { totalProducts, totalOrders, totalSales };
}

function getSellerInfo() {
  const info = JSON.parse(localStorage.getItem('seller_info') || '{}');
  return {
    name: info.name || 'NESTARA Seller',
    email: info.email || 'seller@nestara.com'
  };
}

/* =======================
   UI UTILITIES
   ======================= */

function showToast(message, type = 'info') {
  const toast = document.getElementById('toast');
  const msgEl = document.getElementById('toastMessage');
  if (toast && msgEl) {
    msgEl.textContent = message;
    toast.className = 'toast show ' + type;
    setTimeout(() => toast.classList.remove('show'), 3000);
  }
}

function formatPrice(price) {
  return '₹' + Number(price).toLocaleString('en-IN');
}

function formatDate(dateStr) {
  const d = new Date(dateStr);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function escapeHtml(text) {
  const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' };
  return (text || '').replace(/[&<>"']/g, m => map[m]);
}

function getPlaceholderImage() {
  return "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='400' height='400' viewBox='0 0 100 100'%3E%3Crect fill='%23242830' width='100' height='100'/%3E%3Ctext fill='%23666666' x='50' y='55' text-anchor='middle' font-size='10'%3ENo Image%3C/text%3E%3C/svg%3E";
}

/* =======================
   MODAL MANAGEMENT
   ======================= */

let productToDelete = null;

function openDeleteModal(productId) {
  productToDelete = productId;
  const modal = document.getElementById('deleteModal');
  if (modal) modal.classList.add('active');
}

function closeDeleteModal() {
  productToDelete = null;
  const modal = document.getElementById('deleteModal');
  if (modal) modal.classList.remove('active');
}

function confirmDelete() {
  if (productToDelete) {
    deleteProduct(productToDelete);
    closeDeleteModal();
    showToast('Product deleted', 'success');
    setTimeout(() => window.location.reload(), 500);
  }
}

/* =======================
   INITIALIZATION
   ======================= */

document.addEventListener('DOMContentLoaded', function() {
  setActiveNav();
  initMobileMenu();
});

function initMobileMenu() {
  const menuToggle = document.querySelector('.mobile-menu-toggle');
  const sidebar = document.querySelector('.admin-sidebar');
  if (!menuToggle || !sidebar) return;

  menuToggle.addEventListener('click', (e) => {
    e.stopPropagation();
    sidebar.classList.toggle('open');
  });

  // Close sidebar when clicking a nav link
  sidebar.querySelectorAll('.admin-nav-link').forEach(link => {
    link.addEventListener('click', () => sidebar.classList.remove('open'));
  });

  // Close when clicking outside
  document.addEventListener('click', (e) => {
    if (sidebar.classList.contains('open') && !sidebar.contains(e.target) && !menuToggle.contains(e.target)) {
      sidebar.classList.remove('open');
    }
  });

  // Close on Escape
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && sidebar.classList.contains('open')) {
      sidebar.classList.remove('open');
    }
  });
}
}

/* =======================
   GLOBAL EXPORTS
   ======================= */

window.editProduct = function(id) {
  localStorage.setItem('editProductId', id);
  window.location.href = 'add-product.html';
};

window.deleteProduct = deleteProduct;
window.openDeleteModal = openDeleteModal;
window.closeDeleteModal = closeDeleteModal;
window.confirmDelete = confirmDelete;
window.applyDiscountToProduct = function(id) {
  const input = document.getElementById(`discount-${id}`);
  const discount = parseInt(input.value);
  if (discount && discount > 0 && discount <= 100) {
    applyDiscount(id, discount);
    showToast(`${discount}% discount applied`, 'success');
    setTimeout(() => window.location.reload(), 800);
  } else {
    showToast('Enter valid discount (1-100)', 'error');
  }
};
window.removeDiscountFromProduct = function(id) {
  removeDiscount(id);
  showToast('Offer removed', 'success');
  setTimeout(() => window.location.reload(), 500);
};
window.logout = function() {
  if (confirm('Logout?')) {
    localStorage.clear();
    window.location.href = '../index.html';
  }
};

/* =======================
   INITIALIZATION
   ======================= */

document.addEventListener('DOMContentLoaded', setActiveNav);
