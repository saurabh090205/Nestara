/* ========================================
   NESTARA - Luxury Furniture E-Commerce
   Enhanced JavaScript with all features
   ======================================== */

// ========================================
// API Configuration
// ========================================
const API_BASE_URL = 'http://localhost:5000/api';

// ========================================
// Authentication State
// ========================================
let currentUser = JSON.parse(localStorage.getItem('eco_user') || 'null');
let authToken = localStorage.getItem('eco_token');

// ========================================
// API Helper Functions
// ========================================

// Make API requests
async function apiRequest(endpoint, method = 'GET', data = null) {
  const options = {
    method,
    headers: {
      'Content-Type': 'application/json'
    }
  };

  // Add auth token if available
  if (authToken) {
    options.headers['Authorization'] = `Bearer ${authToken}`;
  }

  if (data) {
    options.body = JSON.stringify(data);
  }

  try {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, options);
    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.message || 'Request failed');
    }

    return result;
  } catch (error) {
    console.error('API Error:', error);
    throw error;
  }
}

// ========================================
// Authentication Functions
// ========================================

// Check if user is logged in
async function checkAuth() {
  if (!authToken) return false;

  try {
    const result = await apiRequest('/auth/me');
    currentUser = result.user;
    return true;
  } catch (error) {
    // Token invalid, clear it
    logoutUser();
    return false;
  }
}

// Login user
async function loginUser(email, password) {
  try {
    const result = await apiRequest('/auth/login', 'POST', { email, password });
    
    // Save token and user
    authToken = result.token;
    currentUser = result.user;
    localStorage.setItem('eco_token', result.token);
    localStorage.setItem('eco_user', JSON.stringify(result.user));
    
    // Update UI
    updateAuthUI();
    
    // Sync local cart with server
    syncCartWithServer();
    
    return { success: true, user: result.user };
  } catch (error) {
    return { success: false, message: error.message };
  }
}

// Register user
async function registerUser(name, email, password, phone = '') {
  try {
    const result = await apiRequest('/auth/signup', 'POST', { name, email, password, phone });
    
    // Save token and user
    authToken = result.token;
    currentUser = result.user;
    localStorage.setItem('eco_token', result.token);
    localStorage.setItem('eco_user', JSON.stringify(result.user));
    
    // Update UI
    updateAuthUI();
    
    return { success: true, user: result.user };
  } catch (error) {
    return { success: false, message: error.message };
  }
}

// Logout user
function logoutUser() {
  authToken = null;
  currentUser = null;
  localStorage.removeItem('eco_token');
  localStorage.removeItem('eco_user');
  updateAuthUI();
}

// Fetch cart count from server and update badge
async function updateCartCountFromServer() {
  if (!authToken) return;
  try {
    const result = await apiRequest('/cart');
    const items = result.cart?.items || [];
    const total = items.reduce((s, i) => s + (i.quantity || 1), 0);
    document.querySelectorAll('.cart-icon .navbar-badge').forEach(b => b.textContent = total);
  } catch(e) { /* silent */ }
}

// Update UI based on auth state
function updateAuthUI() {
  const loginLink = document.querySelector('.login-link, a[href="login.html"]');
  const profileIcon = document.querySelector('.profile-icon');
  
  if (currentUser) {
    document.querySelectorAll('.user-name').forEach(el => { el.textContent = currentUser.name; });
    updateCartCountFromServer();
  } else {
    if (profileIcon) profileIcon.setAttribute('href', 'login.html');
  }
}

// Update cart badge from server on every page load
async function updateCartBadge() {
  if (!authToken) return;
  try {
    const res = await fetch(`${API_BASE_URL}/cart`, {
      headers: { 'Authorization': `Bearer ${authToken}` }
    });
    const data = await res.json();
    const items = data.cart?.items || [];
    const total = items.reduce((s, i) => s + (i.quantity || 1), 0);
    document.querySelectorAll('.cart-icon .navbar-badge').forEach(b => {
      b.textContent = total > 99 ? '99+' : total;
      b.style.display = total > 0 ? 'flex' : 'none';
    });
    // Also update index.html's cart-count badge
    const cc = document.getElementById('cart-count');
    if (cc) { cc.textContent = total > 99 ? '99+' : total; cc.style.display = total > 0 ? 'flex' : 'none'; }
  } catch(e) { /* silent */ }
}

// ========================================
// Products API Functions
// ========================================

// Fetch products from API
async function fetchProducts() {
  try {
    const result = await apiRequest('/products');
    return result.products;
  } catch (error) {
    console.error('Failed to fetch products:', error);
    return [];
  }
}

// Fetch featured products
async function fetchFeaturedProducts() {
  try {
    const result = await apiRequest('/products/featured');
    return result.products;
  } catch (error) {
    console.error('Failed to fetch featured products:', error);
    return [];
  }
}

// Fetch single product
async function fetchProduct(productId) {
  try {
    const result = await apiRequest(`/products/${productId}`);
    return result.product;
  } catch (error) {
    console.error('Failed to fetch product:', error);
    return null;
  }
}

// ========================================
// Cart API Functions
// ========================================

// Sync local cart with server
async function syncCartWithServer() {
  if (!authToken) return;

  try {
    const localCart = JSON.parse(localStorage.getItem('NESTARA-cart')) || [];
    if (localCart.length > 0) {
      await apiRequest('/cart/sync', 'POST', { items: localCart });
      localStorage.removeItem('NESTARA-cart');
    }
    
    // Fetch server cart
    await fetchCartFromServer();
  } catch (error) {
    console.error('Failed to sync cart:', error);
  }
}

// Fetch cart from server
async function fetchCartFromServer() {
  if (!authToken) return null;

  try {
    const result = await apiRequest('/cart');
    return result.cart;
  } catch (error) {
    console.error('Failed to fetch cart:', error);
    return null;
  }
}

// Add to cart on server
async function addToCartServer(productId, quantity = 1) {
  if (!authToken) {
    // Use local cart if not logged in
    return false;
  }

  try {
    await apiRequest('/cart/add', 'POST', { productId, quantity });
    return true;
  } catch (error) {
    console.error('Failed to add to cart:', error);
    return false;
  }
}

// Remove from cart on server
async function removeFromCartServer(productId) {
  if (!authToken) return false;

  try {
    await apiRequest(`/cart/remove/${productId}`, 'DELETE');
    return true;
  } catch (error) {
    console.error('Failed to remove from cart:', error);
    return false;
  }
}

// ========================================
// Contact Form API
// ========================================

// Submit contact form
async function submitContactForm(formData) {
  try {
    const result = await apiRequest('/contact', 'POST', formData);
    return { success: true, message: result.message };
  } catch (error) {
    return { success: false, message: error.message };
  }
}

// ========================================
// Profile API Functions
// ========================================

// Update user profile
async function updateProfile(data) {
  try {
    const result = await apiRequest('/auth/profile', 'PUT', data);
    currentUser = result.user;
    localStorage.setItem('eco_user', JSON.stringify(result.user));
    return { success: true, user: result.user };
  } catch (error) {
    return { success: false, message: error.message };
  }
}

// Load user data on page
async function loadUserProfile() {
  if (!authToken) return null;

  try {
    const result = await apiRequest('/auth/me');
    currentUser = result.user;
    return result.user;
  } catch (error) {
    console.error('Failed to load profile:', error);
    return null;
  }
}

document.addEventListener('DOMContentLoaded', function() {
  // Initialize all components
  initCustomCursor();
  initNavbar();
  initMobileMenu();
  initSearch();
  initScrollAnimations();
  initLightToggle();
  initPremiumThemeToggle();
  initWishlistSystem();
  initCartSystem();
  initToastNotifications();
  initQuantitySteppers();
  initLazyLoading();
  initMobileSwipe();
  initPageLoader();
  
  // Check authentication status
  checkAuth();
  
  // Update cart badge on every page
  if (authToken) updateCartBadge();
  
  // Initialize auth forms
  initAuthForms();
  
  // Initialize contact form
  initContactForm();
  
  // Load products if on shop page
  if (document.querySelector('.products-grid, .products-scroll, .shop-products')) {
    loadProductsFromAPI();
  }
});

/* ========================================
   Initialize Auth Forms (Login/Signup)
   ======================================== */

function initAuthForms() {
  // Login form
  const loginForm = document.querySelector('.login-form, #login-form');
  if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      
      const email = loginForm.querySelector('input[type="email"]')?.value;
      const password = loginForm.querySelector('input[type="password"]')?.value;
      const submitBtn = loginForm.querySelector('button[type="submit"]');
      
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Logging in...';
      }
      
      const result = await loginUser(email, password);
      
      if (result.success) {
        showToast('Welcome back!', 'success');
        setTimeout(() => {
          window.location.href = 'index.html';
        }, 1000);
      } else {
        showToast(result.message || 'Login failed', 'error');
      }
      
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Login';
      }
    });
  }
  
  // Signup form
  const signupForm = document.querySelector('.signup-form, #signup-form, .register-form');
  if (signupForm) {
    signupForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      
      const name = signupForm.querySelector('input[name="name"]')?.value;
      const email = signupForm.querySelector('input[type="email"]')?.value;
      const password = signupForm.querySelector('input[type="password"]')?.value;
      const phone = signupForm.querySelector('input[name="phone"]')?.value || '';
      const submitBtn = signupForm.querySelector('button[type="submit"]');
      
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Creating account...';
      }
      
      const result = await registerUser(name, email, password, phone);
      
      if (result.success) {
        showToast('Account created successfully!', 'success');
        setTimeout(() => {
          window.location.href = 'index.html';
        }, 1000);
      } else {
        showToast(result.message || 'Registration failed', 'error');
      }
      
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Create Account';
      }
    });
  }
  
  // Logout button
  const logoutBtn = document.querySelector('.logout-btn, .btn-logout');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', (e) => {
      e.preventDefault();
      logoutUser();
      showToast('Logged out successfully', 'success');
      setTimeout(() => {
        window.location.href = 'index.html';
      }, 500);
    });
  }
}

/* ========================================
   Initialize Contact Form
   ======================================== */

function initContactForm() {
  const contactForm = document.querySelector('.contact-form, #contact-form');
  if (!contactForm) return;
  
  contactForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const name = contactForm.querySelector('input[name="name"]')?.value;
    const email = contactForm.querySelector('input[name="email"]')?.value;
    const phone = contactForm.querySelector('input[name="phone"]')?.value;
    const subject = contactForm.querySelector('input[name="subject"]')?.value;
    const message = contactForm.querySelector('textarea[name="message"]')?.value;
    const submitBtn = contactForm.querySelector('button[type="submit"]');
    
    if (!name || !email || !message) {
      showToast('Please fill in all required fields', 'error');
      return;
    }
    
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Sending...';
    }
    
    const result = await submitContactForm({ name, email, phone, subject, message });
    
    if (result.success) {
      showToast(result.message || 'Message sent successfully!', 'success');
      contactForm.reset();
    } else {
      showToast(result.message || 'Failed to send message', 'error');
    }
    
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Send Message';
    }
  });
}

/* ========================================
   Load Products from API
   ======================================== */

async function loadProductsFromAPI() {
  const productContainer = document.querySelector('.products-grid, .products-scroll, .shop-products');
  if (!productContainer) return;
  
  // Show loading state
  productContainer.innerHTML = '<div class="loading">Loading products...</div>';
  
  try {
    const products = await fetchProducts();
    
    if (products && products.length > 0) {
      renderProducts(products);
    } else {
      // No products in database, try to seed
      try {
        await apiRequest('/products/seed');
        const seededProducts = await fetchProducts();
        renderProducts(seededProducts);
      } catch (e) {
        productContainer.innerHTML = '<p>No products available</p>';
      }
    }
  } catch (error) {
    console.error('Failed to load products:', error);
    productContainer.innerHTML = '<p>Failed to load products</p>';
  }
}

function renderProducts(products) {
  const productContainer = document.querySelector('.products-grid, .products-scroll, .shop-products');
  if (!productContainer) return;
  
  productContainer.innerHTML = products.map(product => `
    <div class="product-card" data-product-id="${product._id}">
      <div class="product-image">
        <img src="${product.images[0] || 'https://via.placeholder.com/400'}" alt="${product.name}">
        ${product.isOnSale ? '<span class="product-badge sale">Sale</span>' : ''}
        ${product.isFeatured ? '<span class="product-badge featured">Featured</span>' : ''}
        <button class="product-wishlist" aria-label="Add to wishlist">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
            <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path>
          </svg>
        </button>
      </div>
      <div class="product-info">
        <p class="product-material">${product.material}</p>
        <h3 class="product-name">${product.name}</h3>
        <p class="product-price">₹${Number(product.price).toLocaleString('en-IN')}</p>
        <button class="product-add-cart btn-add-cart">Add to Cart</button>
      </div>
    </div>
  `).join('');
  
  // Reinitialize cart system for new products
  initCartSystem();
  initWishlistSystem();
}

/* ========================================
   1. CUSTOM CURSOR
   ======================================== */

function initCustomCursor() {
  const cursor = document.createElement('div');
  cursor.className = 'cursor';
  document.body.appendChild(cursor);
  
  let mouseX = 0, mouseY = 0;
  let cursorX = 0, cursorY = 0;
  
  document.addEventListener('mousemove', (e) => {
    mouseX = e.clientX;
    mouseY = e.clientY;
  });
  
  function animateCursor() {
    const dx = mouseX - cursorX;
    const dy = mouseY - cursorY;
    
    cursorX += dx * 0.65;
    cursorY += dy * 0.15;
    
    cursor.style.left = cursorX + 'px';
    cursor.style.top = cursorY + 'px';
    
    requestAnimationFrame(animateCursor);
  }
  
  animateCursor();
  
  // Add hover effect to interactive elements
  const hoverElements = document.querySelectorAll('a, button, .navbar-icon, .product-wishlist, .category-card, .toggle-btn, input, textarea');
  
  hoverElements.forEach(el => {
    el.addEventListener('mouseenter', () => cursor.classList.add('hover'));
    el.addEventListener('mouseleave', () => cursor.classList.remove('hover'));
  });
}

/* ========================================
   2. STICKY NAVBAR
   ======================================== */

function initNavbar() {
  const navbar = document.querySelector('.navbar');
  
  if (!navbar) return;
  
  // Initial state check
  if (window.scrollY > 50) {
    navbar.classList.add('scrolled');
  }
  
  window.addEventListener('scroll', () => {
    if (window.scrollY > 50) {
      navbar.classList.add('scrolled');
    } else {
      navbar.classList.remove('scrolled');
    }
  });
}

/* ========================================
   3. MOBILE MENU
   ======================================== */

function initMobileMenu() {
  const menuToggle = document.querySelector('.menu-toggle');
  const mobileNav = document.querySelector('.mobile-nav');
  const body = document.body;
  
  if (!menuToggle || !mobileNav) return;
  
  menuToggle.addEventListener('click', () => {
    mobileNav.classList.toggle('active');
    body.style.overflow = mobileNav.classList.contains('active') ? 'hidden' : '';
    
    // Animate hamburger
    const spans = menuToggle.querySelectorAll('span');
    if (mobileNav.classList.contains('active')) {
      spans[0].style.transform = 'rotate(45deg) translate(5px, 5px)';
      spans[1].style.opacity = '0';
      spans[1].style.transform = 'translateX(-10px)';
      spans[2].style.transform = 'rotate(-45deg) translate(5px, -5px)';
    } else {
      spans[0].style.transform = '';
      spans[1].style.opacity = '';
      spans[1].style.transform = '';
      spans[2].style.transform = '';
    }
  });
  
  // Close menu when clicking a link
  const mobileLinks = mobileNav.querySelectorAll('a');
  mobileLinks.forEach(link => {
    link.addEventListener('click', () => {
      mobileNav.classList.remove('active');
      body.style.overflow = '';
      
      const spans = menuToggle.querySelectorAll('span');
      spans[0].style.transform = '';
      spans[1].style.opacity = '';
      spans[1].style.transform = '';
      spans[2].style.transform = '';
    });
  });
}

/* ========================================
   4. SEARCH OVERLAY WITH LIVE FILTER
   ======================================== */

function initSearch() {
  const searchIcon = document.querySelector('.navbar-icon.search-icon, .search-icon');
  const searchOverlay = document.querySelector('.search-overlay');
  const searchClose = document.querySelector('.search-close');
  const searchInput = document.querySelector('.search-input');
  const body = document.body;
  
  if (!searchIcon || !searchOverlay) return;
  
  searchIcon.addEventListener('click', () => {
    searchOverlay.classList.add('active');
    body.style.overflow = 'hidden';
    if (searchInput) {
      setTimeout(() => searchInput.focus(), 100);
    }
  });
  
  if (searchClose) {
    searchClose.addEventListener('click', closeSearch);
  }
  
  // Close on escape key
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && searchOverlay.classList.contains('active')) {
      closeSearch();
    }
  });
  
  // Close when clicking outside
  searchOverlay.addEventListener('click', (e) => {
    if (e.target === searchOverlay) {
      closeSearch();
    }
  });
  
  // Live search filter on shop page
  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      const query = e.target.value.toLowerCase();
      const products = document.querySelectorAll('.product-card');
      
      products.forEach(product => {
        const name = product.querySelector('.product-name')?.textContent.toLowerCase() || '';
        const material = product.querySelector('.product-material')?.textContent.toLowerCase() || '';
        
        if (name.includes(query) || material.includes(query)) {
          product.style.display = '';
        } else {
          product.style.display = 'none';
        }
      });
    });
  }
  
  function closeSearch() {
    searchOverlay.classList.remove('active');
    body.style.overflow = '';
  }
}

/* ========================================
   5. SCROLL ANIMATIONS (Intersection Observer)
   ======================================== */

function initScrollAnimations() {
  const fadeElements = document.querySelectorAll('.fade-in');
  
  if (!fadeElements.length) return;
  
  const observerOptions = {
    root: null,
    rootMargin: '0px',
    threshold: 0.1
  };
  
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('visible');
        observer.unobserve(entry.target);
      }
    });
  }, observerOptions);
  
  fadeElements.forEach(el => observer.observe(el));
}

/* ========================================
   6. LIGHT/DARK TOGGLE WITH LOCALSTORAGE
   ======================================== */

function initLightToggle() {
  const toggleBtn = document.querySelector('.toggle-btn:not([data-form])');
  const toggleLabels = document.querySelectorAll('.toggle-label');
  const body = document.body;
  
  // Check saved preference
  const savedTheme = localStorage.getItem('NESTARA-theme');
  if (savedTheme === 'light') {
    body.classList.add('light-mode');
    if (toggleBtn) toggleBtn.classList.add('active');
    if (toggleLabels.length) {
      toggleLabels[0].classList.remove('active');
      toggleLabels[1].classList.add('active');
    }
  }
  
  if (!toggleBtn) return;
  
  toggleBtn.addEventListener('click', () => {
    toggleBtn.classList.toggle('active');
    
    // Toggle labels
    toggleLabels.forEach(label => {
      label.classList.toggle('active');
    });
    
    // Toggle light mode on body
    body.classList.toggle('light-mode');
    
    // Save preference
    if (body.classList.contains('light-mode')) {
      localStorage.setItem('NESTARA-theme', 'light');
    } else {
      localStorage.setItem('NESTARA-theme', 'dark');
    }
  });
}

/* ========================================
   PREMIUM NAVBAR THEME TOGGLE
   ======================================== */

function initPremiumThemeToggle() {
  const body = document.body;
  
  // Check saved preference
  const savedTheme = localStorage.getItem('NESTARA-theme');
  if (savedTheme === 'light') {
    body.classList.add('light-mode');
    document.querySelectorAll('.theme-toggle').forEach(t => t.classList.add('active'));
  }
  
  // Make function globally available for onclick
  window.toggleTheme = function() {
    const isLight = body.classList.toggle('light-mode');
    document.documentElement.setAttribute('data-theme', isLight ? 'light' : 'dark');
    localStorage.setItem('NESTARA-theme', isLight ? 'light' : 'dark');
    document.querySelectorAll('.theme-toggle').forEach(t => t.classList.toggle('active', isLight));
  };
}

/* ========================================
   7. WISHLIST SYSTEM WITH LOCALSTORAGE
   ======================================== */

let wishlist = JSON.parse(localStorage.getItem('NESTARA-wishlist')) || [];

function initWishlistSystem() {
  // Update initial wishlist count
  updateWishlistCount();
  
  // Add click handlers to wishlist buttons
  const wishlistBtns = document.querySelectorAll('.product-wishlist');
  
  wishlistBtns.forEach(btn => {
    // Check if product is already in wishlist
    const productCard = btn.closest('.product-card, [data-product-id]');
    const productId = productCard?.dataset.productId || 
                      productCard?.querySelector('.product-name')?.textContent;
    
    if (wishlist.includes(productId)) {
      btn.classList.add('active');
    }
    
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      
      const product = {
        id: productId,
        name: productCard?.querySelector('.product-name')?.textContent || 'Product',
        price: productCard?.querySelector('.product-price')?.textContent || '$0',
        image: productCard?.querySelector('.product-image img')?.src || '',
        material: productCard?.querySelector('.product-material')?.textContent || ''
      };
      
      toggleWishlist(product, btn);
    });
  });
  
  // Also handle buttons in other contexts
  document.querySelectorAll('.btn-wishlist').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      btn.classList.toggle('active');
      
      if (btn.classList.contains('active')) {
        showToast('Added to wishlist ♡', 'success');
      } else {
        showToast('Removed from wishlist', 'info');
      }
      
      updateWishlistCount();
    });
  });
}

function toggleWishlist(product, btn) {
  const index = wishlist.findIndex(item => item.id === product.id);
  
  if (index === -1) {
    wishlist.push(product);
    btn.classList.add('active');
    showToast('Saved to wishlist ♡', 'success');
  } else {
    wishlist.splice(index, 1);
    btn.classList.remove('active');
    showToast('Removed from wishlist', 'info');
  }
  
  localStorage.setItem('NESTARA-wishlist', JSON.stringify(wishlist));
  updateWishlistCount();
}

function updateWishlistCount() {
  const badges = document.querySelectorAll('.wishlist-icon .navbar-badge');
  badges.forEach(badge => {
    const count = wishlist.length;
    badge.textContent = count > 99 ? '99+' : count;
    badge.style.display = count > 0 ? 'flex' : 'none';
  });
  // Also update index.html's wishlist-count badge
  const wc = document.getElementById('wishlist-count');
  if (wc) {
    wc.textContent = wishlist.length > 99 ? '99+' : wishlist.length;
    wc.style.display = wishlist.length > 0 ? 'flex' : 'none';
  }
}

/* ========================================
   8. CART SYSTEM WITH LOCALSTORAGE
   ======================================== */

let cart = JSON.parse(localStorage.getItem('NESTARA-cart')) || [];

function initCartSystem() {
  // Update initial cart count from server if logged in
  if (authToken) updateCartBadge();
  
  // Add to cart buttons — only handle ones with valid data-product-id
  const addToCartBtns = document.querySelectorAll('.product-add-cart, .btn-add-cart');
  
  addToCartBtns.forEach(btn => {
    // Avoid double-binding
    if (btn.dataset.cartBound) return;
    btn.dataset.cartBound = '1';

    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      
      const productCard = btn.closest('[data-product-id]');
      if (!productCard) return;
      
      const productId = productCard.dataset.productId;
      if (!productId || productId.length < 10) return; // skip non-ObjectId
      
      const name = productCard.querySelector('.product-name')?.textContent || 'Product';
      
      if (!authToken) {
        showToast('Please login to add items to cart', 'info');
        setTimeout(() => { window.location.href = 'login.html'; }, 1000);
        return;
      }

      btn.disabled = true;
      btn.textContent = 'Adding...';

      fetch(`${API_BASE_URL}/cart/add`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}`
        },
        body: JSON.stringify({ productId, quantity: 1 })
      })
      .then(r => r.json())
      .then(data => {
        if (data.success) {
          btn.textContent = 'Added ✓';
          showToast(`${name} added to cart`, 'success');
          const total = (data.cart?.items || []).reduce((s, i) => s + i.quantity, 0);
          document.querySelectorAll('.cart-icon .navbar-badge').forEach(b => b.textContent = total);
          setTimeout(() => { btn.disabled = false; btn.textContent = 'Add to Cart'; }, 2000);
        } else {
          showToast(data.message || 'Failed to add to cart', 'error');
          btn.disabled = false;
          btn.textContent = 'Add to Cart';
        }
      })
      .catch(() => {
        showToast('Server error. Is the server running?', 'error');
        btn.disabled = false;
        btn.textContent = 'Add to Cart';
      });
    });
  });
}

function addToCart(product) {
  // If not logged in, redirect to login
  if (!authToken) {
    showToast('Please login to add items to cart', 'info');
    setTimeout(() => { window.location.href = 'login.html'; }, 1000);
    return;
  }

  // Use server API with auth header
  fetch(`${API_BASE_URL}/cart/add`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${authToken}`
    },
    body: JSON.stringify({ productId: product.id, quantity: product.quantity || 1 })
  })
    .then(r => r.json())
    .then(data => {
      if (data.success) {
        updateCartCountFromServer();
        showToast(`Added to cart: ${product.name}`, 'success');
      } else {
        showToast(data.message || 'Failed to add to cart', 'error');
      }
    })
    .catch(() => showToast('Failed to add to cart', 'error'));
}

function removeFromCart(productId) {
  // If logged in, use server API
  if (authToken) {
    removeFromCartServer(productId);
  }
  
  cart = cart.filter(item => item.id !== productId);
  localStorage.setItem('NESTARA-cart', JSON.stringify(cart));
  updateCartCount();
  updateCartUI();
  
  // If on cart page, reload to show changes
  if (document.querySelector('.cart-items')) {
    renderCartItems();
  }
}

function updateCartQuantity(productId, change) {
  const item = cart.find(item => item.id === productId);
  
  if (item) {
    item.quantity += change;
    
    if (item.quantity <= 0) {
      removeFromCart(productId);
    } else {
      localStorage.setItem('NESTARA-cart', JSON.stringify(cart));
      updateCartCount();
      
      if (document.querySelector('.cart-items')) {
        renderCartItems();
      }
    }
  }
}

function updateCartCount() {
  const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0);
  const badges = document.querySelectorAll('.cart-icon .navbar-badge');
  badges.forEach(badge => {
    badge.textContent = totalItems;
  });
}

function updateCartUI() {
  const cartItemsContainer = document.querySelector('.cart-items');
  
  if (!cartItemsContainer) return;
  
  renderCartItems();
}

function renderCartItems() {
  const cartItemsContainer = document.querySelector('.cart-items');
  if (!cartItemsContainer) return;
  
  if (cart.length === 0) {
    cartItemsContainer.innerHTML = '<p class="empty-cart">Your cart is empty</p>';
    updateCartTotal();
    return;
  }
  
  cartItemsContainer.innerHTML = cart.map(item => `
    <div class="cart-item" data-id="${item.id}">
      <img src="${item.image}" alt="${item.name}" class="cart-item-image">
      <div class="cart-item-info">
        <h4 class="cart-item-name">${item.name}</h4>
        <p class="cart-item-price">$${item.price.toLocaleString()}</p>
        <div class="cart-item-quantity">
          <button onclick="updateCartQuantity('${item.id}', -1)">−</button>
          <span>${item.quantity}</span>
          <button onclick="updateCartQuantity('${item.id}', 1)">+</button>
        </div>
      </div>
      <button class="cart-item-remove" onclick="removeFromCart('${item.id}')">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
          <line x1="18" y1="6" x2="6" y2="18"></line>
          <line x1="6" y1="6" x2="18" y2="18"></line>
        </svg>
      </button>
    </div>
  `).join('');
  
  updateCartTotal();
}

function updateCartTotal() {
  const total = cart.reduce((sum, item) => sum + (item.price * item.quantity), 0);
  const subtotalElement = document.querySelector('.summary-value');
  const totalElement = document.querySelector('.cart-total .summary-value');
  
  if (subtotalElement) {
    subtotalElement.textContent = `$${total.toLocaleString()}`;
  }
  if (totalElement) {
    // Add tax (10%)
    const tax = Math.round(total * 0.1);
    const grandTotal = total + tax;
    totalElement.textContent = `$${grandTotal.toLocaleString()}`;
  }
}

// Make functions available globally
window.updateCartQuantity = updateCartQuantity;
window.removeFromCart = removeFromCart;

/* ========================================
   9. TOAST NOTIFICATIONS
   ======================================== */

function initToastNotifications() {
  // Create toast container if not exists
  if (!document.getElementById('toast-container')) {
    const container = document.createElement('div');
    container.id = 'toast-container';
    container.style.cssText = `
      position: fixed;
      bottom: 24px;
      right: 24px;
      z-index: 10000;
      display: flex;
      flex-direction: column;
      gap: 12px;
    `;
    document.body.appendChild(container);
  }
}

function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;
  
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.textContent = message;
  toast.style.cssText = `
    padding: 16px 24px;
    background: ${type === 'success' ? '#C9A96E' : '#6B6560'};
    color: #0D0D0D;
    font-size: 13px;
    letter-spacing: 1px;
    border-radius: 4px;
    box-shadow: 0 8px 24px rgba(0,0,0,0.3);
    animation: slideIn 0.4s ease, fadeOut 0.4s ease 2.6s forwards;
    cursor: none;
  `;
  
  container.appendChild(toast);
  
  // Add animation keyframes if not exists
  if (!document.getElementById('toast-animations')) {
    const style = document.createElement('style');
    style.id = 'toast-animations';
    style.textContent = `
      @keyframes slideIn {
        from { transform: translateX(100%); opacity: 0; }
        to { transform: translateX(0); opacity: 1; }
      }
      @keyframes fadeOut {
        from { opacity: 1; }
        to { opacity: 0; transform: translateY(10px); }
      }
    `;
    document.head.appendChild(style);
  }
  
  // Remove after animation
  setTimeout(() => {
    toast.remove();
  }, 3000);
}

// Make showToast available globally
window.showToast = showToast;

/* ========================================
   10. QUANTITY STEPPER
   ======================================== */

function initQuantitySteppers() {
  const steppers = document.querySelectorAll('.quantity-selector, .quantity-btn');
  
  steppers.forEach(stepper => {
    if (stepper.classList.contains('quantity-selector')) {
      const minusBtn = stepper.querySelector('.quantity-btn:first-child, button:first-child');
      const plusBtn = stepper.querySelector('.quantity-btn:last-child, button:last-child');
      const valueSpan = stepper.querySelector('.quantity-value, span:not(.quantity-btn)');
      
      if (minusBtn && valueSpan) {
        minusBtn.addEventListener('click', () => {
          let value = parseInt(valueSpan.textContent) || 1;
          if (value > 1) {
            value--;
            valueSpan.textContent = value;
            animateValueChange(valueSpan);
          }
        });
      }
      
      if (plusBtn && valueSpan) {
        plusBtn.addEventListener('click', () => {
          let value = parseInt(valueSpan.textContent) || 1;
          if (value < 99) {
            value++;
            valueSpan.textContent = value;
            animateValueChange(valueSpan);
          }
        });
      }
    }
  });
}

function animateValueChange(element) {
  element.style.transform = 'scale(1.2)';
  setTimeout(() => {
    element.style.transform = 'scale(1)';
  }, 150);
}

/* ========================================
   11. IMAGE LAZY LOADING
   ======================================== */

function initLazyLoading() {
  // Add loading="lazy" to all product images
  const images = document.querySelectorAll('.product-image img, .hero-bg img, .category-card img, .cart-item-image, .order-item-image');
  
  images.forEach(img => {
    if (!img.hasAttribute('loading')) {
      img.setAttribute('loading', 'lazy');
    }
  });
  
  // Also use IntersectionObserver for fade-in effect on images
  const imageObserver = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        const img = entry.target;
        img.style.opacity = '0';
        img.onload = () => {
          img.style.transition = 'opacity 0.5s ease';
          img.style.opacity = '1';
        };
        if (img.complete) {
          img.style.opacity = '1';
        }
        imageObserver.unobserve(img);
      }
    });
  }, { threshold: 0.1 });
  
  images.forEach(img => imageObserver.observe(img));
}

/* ========================================
   12. MOBILE SWIPE FOR CAROUSELS
   ======================================== */

function initMobileSwipe() {
  const carousels = document.querySelectorAll('.products-scroll');
  
  carousels.forEach(carousel => {
    let isDown = false;
    let startX;
    let scrollLeft;
    
    carousel.addEventListener('mousedown', (e) => {
      isDown = true;
      startX = e.pageX - carousel.offsetLeft;
      scrollLeft = carousel.scrollLeft;
    });
    
    carousel.addEventListener('mouseleave', () => {
      isDown = false;
    });
    
    carousel.addEventListener('mouseup', () => {
      isDown = false;
    });
    
    carousel.addEventListener('mousemove', (e) => {
      if (!isDown) return;
      e.preventDefault();
      const x = e.pageX - carousel.offsetLeft;
      const walk = (x - startX) * 2;
      carousel.scrollLeft = scrollLeft - walk;
    });
    
    // Touch support
    carousel.addEventListener('touchstart', (e) => {
      startX = e.touches[0].pageX - carousel.offsetLeft;
      scrollLeft = carousel.scrollLeft;
    });
    
    carousel.addEventListener('touchmove', (e) => {
      const x = e.touches[0].pageX - carousel.offsetLeft;
      const walk = (x - startX) * 2;
      carousel.scrollLeft = scrollLeft - walk;
    });
  });
}

/* ========================================
   13. PAGE LOADER
   ======================================== */

function initPageLoader() {
  const loader = document.querySelector('.page-loader');
  
  if (!loader) return;
  
  window.addEventListener('load', () => {
    setTimeout(() => {
      loader.classList.add('hidden');
    }, 1200);
  });
}

// Auto-update copyright year in footer
document.addEventListener('DOMContentLoaded', function() {
  document.querySelectorAll('.footer-bottom p').forEach(el => {
    if (el.innerHTML && el.innerHTML.includes('©')) {
      el.innerHTML = el.innerHTML.replace(/© \d{4}/, '© ' + new Date().getFullYear());
    }
  });
});

/* ========================================
   PARALLAX EFFECT (Hero)
   ======================================== */

window.addEventListener('scroll', () => {
  const heroSection = document.querySelector('.hero-section');
  
  if (!heroSection) return;
  
  const scrolled = window.pageYOffset;
  const heroBg = heroSection.querySelector('.hero-bg img');
  
  if (heroBg) {
    heroBg.style.transform = `translateY(${scrolled * 0.4}px)`;
  }
});

/* ========================================
   SMOOTH SCROLL
   ======================================== */

document.querySelectorAll('a[href^="#"]').forEach(anchor => {
  anchor.addEventListener('click', function(e) {
    const href = this.getAttribute('href');
    
    if (href !== '#') {
      e.preventDefault();
      
      const target = document.querySelector(href);
      
      if (target) {
        target.scrollIntoView({
          behavior: 'smooth',
          block: 'start'
        });
      }
    }
  });
});

/* ========================================
   EMAIL VALIDATION
   ======================================== */

function validateEmail(email) {
  const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return re.test(email);
}

function showError(input, message) {
  const formGroup = input.closest('.form-group');
  const errorElement = formGroup?.querySelector('.error-message');
  
  if (formGroup) {
    if (!errorElement) {
      const error = document.createElement('span');
      error.className = 'error-message';
      error.style.cssText = 'color: #D4A5A5; font-size: 12px; display: block; margin-top: 8px;';
      formGroup.appendChild(error);
    }
    
    formGroup.querySelector('.error-message').textContent = message;
    if (input) input.style.borderColor = '#D4A5A5';
  }
}

function clearError(input) {
  if (input) {
    const formGroup = input.closest('.form-group');
    const errorElement = formGroup?.querySelector('.error-message');
    
    if (errorElement) {
      errorElement.remove();
    }
    
    input.style.borderColor = '';
  }
}

/* ========================================
   NEWSLETTER FORM
   ======================================== */

const newsletterForm = document.querySelector('.newsletter-form');

if (newsletterForm) {
  newsletterForm.addEventListener('submit', (e) => {
    e.preventDefault();
    
    const emailInput = newsletterForm.querySelector('.newsletter-input');
    const email = emailInput?.value;
    
    if (!email || !validateEmail(email)) {
      showError(emailInput, 'Please enter a valid email address');
      return;
    }
    
    clearError(emailInput);
    
    // Simulate subscription
    const btn = newsletterForm.querySelector('.newsletter-btn');
    const originalText = btn?.textContent;
    if (btn) {
      btn.textContent = 'Subscribed!';
      btn.style.background = '#4CAF50';
    }
    
    setTimeout(() => {
      if (btn) {
        btn.textContent = originalText;
        btn.style.background = '';
      }
      if (emailInput) emailInput.value = '';
    }, 2000);
    
    showToast('Thanks for subscribing!', 'success');
  });
}

/* ========================================
   PRODUCT DATA
   ======================================== */

const products = [
  {
    id: 'marble-side-table',
    name: 'Marble Side Table',
    price: 1240,
    material: 'Italian Marble',
    image: 'https://images.unsplash.com/photo-1555041469-a586c61ea9bc?w=400'
  },
  {
    id: 'linen-sofa',
    name: 'Linen Sofa',
    price: 3890,
    material: 'Belgian Linen',
    image: 'https://images.unsplash.com/photo-1493663284031-b7e3aefcae8e?w=400'
  },
  {
    id: 'oak-dining-chair',
    name: 'Oak Dining Chair',
    price: 640,
    material: 'Solid Oak',
    image: 'https://images.unsplash.com/photo-1592078615290-033ee584e267?w=400'
  },
  {
    id: 'brass-floor-lamp',
    name: 'Brass Floor Lamp',
    price: 980,
    material: 'Antique Brass',
    image: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=400'
  },
  {
    id: 'velvet-armchair',
    name: 'Velvet Armchair',
    price: 2100,
    material: 'Royal Velvet',
    image: 'https://images.unsplash.com/photo-1506439773649-6e0eb8cfb237?w=400'
  },
  {
    id: 'walnut-desk',
    name: 'Walnut Desk',
    price: 1750,
    material: 'American Walnut',
    image: 'https://images.unsplash.com/photo-1518455027359-f3f8164ba6bd?w=400'
  },
  {
    id: 'ceramic-pendant',
    name: 'Ceramic Pendant',
    price: 540,
    material: 'Handcrafted Ceramic',
    image: 'https://images.unsplash.com/photo-1513694203232-719a280e022f?w=400'
  },
  {
    id: 'stone-coffee-table',
    name: 'Stone Coffee Table',
    price: 2300,
    material: 'Natural Stone',
    image: 'https://images.unsplash.com/photo-1555041469-a586c61ea9bc?w=400'
  }
];

