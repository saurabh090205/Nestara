export function publicUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    _id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone || '',
    role: user.role,
    status: user.status,
    createdAt: user.created_at
  };
}

export function publicProduct(product) {
  if (!product) return null;
  return {
    id: product.id,
    _id: product.id,
    name: product.name,
    description: product.description || '',
    price: Number(product.price || 0),
    image: product.image || '',
    images: product.image ? [product.image] : [],
    material: product.material || '',
    category: product.category || '',
    room: product.room || '',
    stock: Number(product.stock || 0),
    isFeatured: Boolean(product.is_featured),
    featured: Boolean(product.is_featured),
    isOnSale: Boolean(product.is_on_sale),
    discount: Number(product.discount_percent || 0),
    sellerId: product.seller_id || null,
    createdAt: product.created_at
  };
}

export function publicOrder(order, items = []) {
  return {
    id: order.id,
    _id: order.id,
    orderNumber: order.order_number,
    status: order.status,
    subtotal: Number(order.subtotal || 0),
    gst: Number(order.gst || 0),
    deliveryFee: Number(order.delivery_fee || 0),
    totalAmount: Number(order.total_amount || 0),
    paymentMethod: order.payment_method,
    paymentStatus: order.payment_status,
    shipping: typeof order.shipping_json === 'string' ? JSON.parse(order.shipping_json || '{}') : (order.shipping_json || {}),
    items,
    createdAt: order.created_at,
    updatedAt: order.updated_at
  };
}
