import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';

const LEGACY_ROOT = '/legacy';

const routes = {
  '/': 'customers/login.html',
  '/index': 'customers/index.html',
  '/home': 'customers/index.html',
  '/shop': 'customers/shop.html',
  '/about': 'customers/about.html',
  '/contact': 'customers/contact.html',
  '/cart': 'customers/cart.html',
  '/wishlist': 'customers/wishlist.html',
  '/product': 'customers/product.html',
  '/orders': 'customers/orders.html',
  '/profile': 'customers/profile.html',
  '/login': 'customers/login.html',
  '/seller/management': 'manager/management.html',
  '/seller/customers': 'manager/customers.html',
  '/seller/staff': 'manager/staff.html',
  '/seller': 'seller/dashboard.html',
  '/seller/dashboard': 'seller/dashboard.html',
  '/seller/add-product': 'seller/add-product.html',
  '/seller/manage-products': 'seller/manage-products.html',
  '/seller/orders': 'seller/orders.html',
  '/seller/offers': 'seller/offers.html'
};

const routeAliases = {
  'index.html': '/home',
  'shop.html': '/shop',
  'about.html': '/about',
  'contact.html': '/contact',
  'cart.html': '/cart',
  'wishlist.html': '/wishlist',
  'product.html': '/product',
  'orders.html': '/orders',
  'profile.html': '/profile',
  'login.html': '/login',
  'customers/login.html': '/login',
  '../customers/login.html': '/login',
  '../login.html': '/login',
  'management.html': '/seller/management',
  'manage_users.html': '/seller/customers',
  'customers.html': '/seller/customers',
  'manage_sellers.html': '/seller/staff',
  'staff.html': '/seller/staff',
  'seller/dashboard.html': '/seller/dashboard',
  'seller/seller_dashboard.html': '/seller/dashboard',
  'seller_dashboard.html': '/seller/dashboard',
  'dashboard.html': '/seller/dashboard',
  'seller/add-product.html': '/seller/add-product',
  'add-product.html': '/seller/add-product',
  'seller/manage-products.html': '/seller/manage-products',
  'manage-products.html': '/seller/manage-products',
  'seller/orders.html': '/seller/orders',
  'seller/offers.html': '/seller/offers',
  'offers.html': '/seller/offers'
};

function normalizePath(pathname) {
  const clean = pathname.replace(/\/+$/, '') || '/';
  return routes[clean] ? clean : '/';
}

function toReactRoute(href, pagePath) {
  if (!href || href.startsWith('#') || href.startsWith('http') || href.startsWith('mailto:') || href.startsWith('tel:')) {
    return null;
  }

  const [pathPart, query = ''] = href.split('?');
  const normalized = pathPart.replace(/\\/g, '/').replace(/^(\.\/|(\.\.\/)+)/, '');
  const direct = routeAliases[normalized];
  if (direct) return query ? `${direct}?${query}` : direct;

  const baseDir = pagePath.split('/').slice(0, -1).join('/');
  const joined = `${baseDir}/${normalized}`.replace(/\/\.\//g, '/');
  const byJoined = routeAliases[joined];
  return byJoined ? (query ? `${byJoined}?${query}` : byJoined) : null;
}

function patchScript(script, pagePath) {
  let patched = script;
  Object.entries(routeAliases).forEach(([legacy, route]) => {
    const escaped = legacy.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    patched = patched.replace(new RegExp(`window\\.location\\.href\\s*=\\s*(['"])${escaped}(\\?[^'"]*)?\\1`, 'g'), (_, quote, query = '') => {
      return `window.__NESTARANavigate('${route}${query || ''}')`;
    });
  });

  patched = patched.replace(/window\.location\.href\s*=\s*(['"])([^'"]+\.html(?:\?[^'"]*)?)\1/g, (_, __, href) => {
    const route = toReactRoute(href, pagePath);
    return route ? `window.__NESTARANavigate('${route}')` : `window.location.href='${href}'`;
  });

  return patched;
}

function resolveAssetUrls(markup, pagePath) {
  const baseDir = `${LEGACY_ROOT}/${pagePath.split('/').slice(0, -1).join('/')}`;
  return markup
    .replace(/\b(src|href)=["'](?!https?:|data:|#|mailto:|tel:|\/)([^"']+)["']/g, (_, attr, url) => `${attr}="${baseDir}/${url}"`)
    .replace(/url\(['"]?(?!https?:|data:|\/)([^'")]+)['"]?\)/g, (_, url) => `url("${baseDir}/${url}")`);
}

function extractPage(html, pagePath) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  const title = doc.querySelector('title')?.textContent || 'NESTARA';
  const styles = Array.from(doc.querySelectorAll('style')).map((node) => resolveAssetUrls(node.textContent, pagePath));
  const links = Array.from(doc.querySelectorAll('link[rel="stylesheet"]')).map((node) => node.getAttribute('href')).filter(Boolean);
  const scripts = Array.from(doc.querySelectorAll('script')).map((node) => ({
    src: node.getAttribute('src'),
    text: node.textContent || ''
  }));

  doc.querySelectorAll('script').forEach((node) => node.remove());
  doc.querySelectorAll('link[rel="stylesheet"]').forEach((node) => node.remove());
  const bodyClass = doc.body.getAttribute('class') || '';
  const bodyDataOn = doc.body.getAttribute('data-on');
  const body = resolveAssetUrls(doc.body.innerHTML, pagePath);

  return { title, styles, links, scripts, body, bodyClass, bodyDataOn };
}

function LegacyPage({ pagePath, navigate }) {
  const mountRef = useRef(null);
  const [page, setPage] = useState(null);
  const pageUrl = useMemo(() => `${LEGACY_ROOT}/${pagePath}`, [pagePath]);

  useEffect(() => {
    let alive = true;
    setPage(null);
    fetch(pageUrl)
      .then((res) => {
        if (!res.ok) throw new Error(`Unable to load ${pageUrl}`);
        return res.text();
      })
      .then((html) => alive && setPage(extractPage(html, pagePath)))
      .catch((error) => alive && setPage({ error: error.message }));
    return () => {
      alive = false;
    };
  }, [pagePath, pageUrl]);

  useEffect(() => {
    if (!page || page.error) return undefined;

    document.title = page.title;
    document.body.className = page.bodyClass;
    if (page.bodyDataOn !== null && page.bodyDataOn !== undefined) {
      document.body.setAttribute('data-on', page.bodyDataOn);
    } else {
      document.body.removeAttribute('data-on');
    }

    window.__NESTARANavigate = navigate;

    const created = [];
    page.links.forEach((href) => {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = href.startsWith('http') ? href : `${LEGACY_ROOT}/${pagePath.split('/').slice(0, -1).join('/')}/${href}`;
      link.dataset.legacyPage = pagePath;
      document.head.appendChild(link);
      created.push(link);
    });

    page.styles.forEach((css) => {
      const style = document.createElement('style');
      style.dataset.legacyPage = pagePath;
      style.textContent = css;
      document.head.appendChild(style);
      created.push(style);
    });

    const onClick = (event) => {
      const anchor = event.target.closest?.('a[href]');
      if (!anchor) return;
      const route = toReactRoute(anchor.getAttribute('href'), pagePath);
      if (!route) return;
      event.preventDefault();
      navigate(route);
    };

    mountRef.current?.addEventListener('click', onClick);

    const scriptNodes = [];
    page.scripts.forEach(({ src, text }) => {
      const script = document.createElement('script');
      script.dataset.legacyPage = pagePath;
      if (src) {
        script.src = src.startsWith('http') ? src : `${LEGACY_ROOT}/${pagePath.split('/').slice(0, -1).join('/')}/${src}`;
        script.onload = () => {
          document.dispatchEvent(new Event('DOMContentLoaded', { bubbles: true }));
          window.dispatchEvent(new Event('load'));
        };
      } else if (text.trim()) {
        script.textContent = patchScript(text, pagePath);
      }
      document.body.appendChild(script);
      scriptNodes.push(script);
    });

    document.dispatchEvent(new Event('DOMContentLoaded', { bubbles: true }));
    window.dispatchEvent(new Event('load'));

    return () => {
      mountRef.current?.removeEventListener('click', onClick);
      created.forEach((node) => node.remove());
      scriptNodes.forEach((node) => node.remove());
    };
  }, [page, pagePath, navigate]);

  if (!page) return <div className="react-loader">Loading NESTARA...</div>;
  if (page.error) return <div className="react-loader">{page.error}</div>;
  return <div ref={mountRef} dangerouslySetInnerHTML={{ __html: page.body }} />;
}

function App() {
  const [path, setPath] = useState(() => normalizePath(window.location.pathname));

  const navigate = React.useCallback((to) => {
    const [pathname, query = ''] = to.split('?');
    const next = normalizePath(pathname);
    const full = query ? `${next}?${query}` : next;
    window.history.pushState({}, '', full);
    setPath(next);
    window.scrollTo({ top: 0, left: 0 });
  }, []);

  useEffect(() => {
    const onPop = () => setPath(normalizePath(window.location.pathname));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  return <LegacyPage key={path} pagePath={routes[path]} navigate={navigate} />;
}

createRoot(document.getElementById('root')).render(<App />);
