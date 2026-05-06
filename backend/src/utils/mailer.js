import nodemailer from 'nodemailer';

// Create transporter lazily so missing env vars don't crash the server
function createTransporter() {
  return nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: process.env.MAIL_USER,
      pass: process.env.MAIL_PASS   // Gmail App Password (not your login password)
    }
  });
}

/**
 * Send order confirmation email to the customer.
 * Fire-and-forget — never throws, just logs on failure.
 */
export async function sendOrderConfirmationEmail({ to, customerName, order }) {
  if (!process.env.MAIL_USER || !process.env.MAIL_PASS) {
    console.warn('[Mailer] MAIL_USER or MAIL_PASS not set — skipping email');
    return;
  }

  const {
    orderNumber,
    totalAmount,
    subtotal,
    gst,
    deliveryFee,
    paymentMethod,
    paymentStatus,
    items = [],
    shipping = {}
  } = order;

  const payLabel = {
    card: 'Credit / Debit Card',
    upi: 'UPI',
    cod: 'Cash on Delivery'
  }[paymentMethod] || paymentMethod || 'Online';

  const statusLabel = paymentStatus === 'paid' ? '✅ Paid' : '⏳ Pay on Delivery';

  const itemRows = items.map(item => `
    <tr>
      <td style="padding:10px 8px;border-bottom:1px solid #f0ebe3;">
        <img src="${item.image || ''}" width="48" height="48"
             style="border-radius:4px;object-fit:cover;vertical-align:middle;margin-right:10px;"
             onerror="this.style.display='none'">
        ${item.name}
      </td>
      <td style="padding:10px 8px;border-bottom:1px solid #f0ebe3;text-align:center;">
        ${item.quantity}
      </td>
      <td style="padding:10px 8px;border-bottom:1px solid #f0ebe3;text-align:right;color:#C9A96E;font-weight:600;">
        ₹${(item.price * item.quantity).toLocaleString('en-IN')}
      </td>
    </tr>
  `).join('');

  const shippingBlock = shipping.name ? `
    <p style="margin:4px 0;">${shipping.name}</p>
    <p style="margin:4px 0;">${shipping.address || ''}</p>
    <p style="margin:4px 0;">${shipping.city || ''}, ${shipping.state || ''} – ${shipping.pin || shipping.pincode || ''}</p>
    <p style="margin:4px 0;">📞 ${shipping.phone || ''}</p>
  ` : '<p style="margin:4px 0;">—</p>';

  const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
</head>
<body style="margin:0;padding:0;background:#f7f4ef;font-family:'Segoe UI',Arial,sans-serif;color:#2a2a2a;">

  <!-- Header -->
  <table width="100%" cellpadding="0" cellspacing="0">
    <tr>
      <td align="center" style="padding:40px 20px 0;">
        <table width="600" cellpadding="0" cellspacing="0"
               style="background:#0d0d0d;border-radius:12px 12px 0 0;overflow:hidden;">
          <tr>
            <td align="center" style="padding:32px 40px;">
              <h1 style="margin:0;font-family:'Times New Roman',serif;font-size:32px;
                         letter-spacing:8px;color:#C9A96E;font-weight:400;">NESTARA</h1>
              <p style="margin:8px 0 0;font-size:12px;letter-spacing:3px;
                        text-transform:uppercase;color:#888;">Luxury Furniture</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>

  <!-- Body -->
  <table width="100%" cellpadding="0" cellspacing="0">
    <tr>
      <td align="center" style="padding:0 20px 40px;">
        <table width="600" cellpadding="0" cellspacing="0"
               style="background:#ffffff;border-radius:0 0 12px 12px;overflow:hidden;
                      box-shadow:0 4px 24px rgba(0,0,0,0.08);">

          <!-- Greeting -->
          <tr>
            <td style="padding:40px 40px 24px;">
              <h2 style="margin:0 0 8px;font-size:24px;font-weight:600;color:#1a1a1a;">
                Order Confirmed! 🎉
              </h2>
              <p style="margin:0;font-size:15px;color:#555;line-height:1.6;">
                Hi <strong>${customerName || 'there'}</strong>, thank you for shopping with NESTARA.
                Your order has been confirmed and is being prepared.
              </p>
            </td>
          </tr>

          <!-- Order ID banner -->
          <tr>
            <td style="padding:0 40px 24px;">
              <div style="background:#f7f4ef;border-left:4px solid #C9A96E;
                          border-radius:4px;padding:16px 20px;">
                <p style="margin:0;font-size:12px;color:#888;text-transform:uppercase;
                           letter-spacing:1px;">Order Number</p>
                <p style="margin:4px 0 0;font-size:22px;font-weight:700;
                           color:#C9A96E;font-family:'Courier New',monospace;">
                  ${orderNumber}
                </p>
              </div>
            </td>
          </tr>

          <!-- Items table -->
          <tr>
            <td style="padding:0 40px 24px;">
              <h3 style="margin:0 0 12px;font-size:14px;text-transform:uppercase;
                         letter-spacing:1px;color:#888;">Items Ordered</h3>
              <table width="100%" cellpadding="0" cellspacing="0"
                     style="border-collapse:collapse;font-size:14px;">
                <thead>
                  <tr style="background:#f7f4ef;">
                    <th style="padding:10px 8px;text-align:left;font-weight:600;
                               color:#555;border-bottom:2px solid #e8e0d5;">Product</th>
                    <th style="padding:10px 8px;text-align:center;font-weight:600;
                               color:#555;border-bottom:2px solid #e8e0d5;">Qty</th>
                    <th style="padding:10px 8px;text-align:right;font-weight:600;
                               color:#555;border-bottom:2px solid #e8e0d5;">Price</th>
                  </tr>
                </thead>
                <tbody>${itemRows}</tbody>
              </table>
            </td>
          </tr>

          <!-- Price breakdown -->
          <tr>
            <td style="padding:0 40px 24px;">
              <table width="100%" cellpadding="0" cellspacing="0"
                     style="font-size:14px;border-top:1px solid #e8e0d5;">
                <tr>
                  <td style="padding:10px 0;color:#555;">Subtotal</td>
                  <td style="padding:10px 0;text-align:right;color:#555;">
                    ₹${Number(subtotal || 0).toLocaleString('en-IN')}
                  </td>
                </tr>
                <tr>
                  <td style="padding:4px 0;color:#555;">GST (18%)</td>
                  <td style="padding:4px 0;text-align:right;color:#555;">
                    ₹${Number(gst || 0).toLocaleString('en-IN')}
                  </td>
                </tr>
                <tr>
                  <td style="padding:4px 0;color:#555;">Delivery</td>
                  <td style="padding:4px 0;text-align:right;color:#555;">
                    ${Number(deliveryFee || 0) === 0 ? '<span style="color:#27ae60;">FREE</span>' : '₹' + Number(deliveryFee).toLocaleString('en-IN')}
                  </td>
                </tr>
                <tr style="border-top:2px solid #e8e0d5;">
                  <td style="padding:14px 0 4px;font-size:17px;font-weight:700;color:#1a1a1a;">
                    Total
                  </td>
                  <td style="padding:14px 0 4px;text-align:right;font-size:20px;
                             font-weight:700;color:#C9A96E;">
                    ₹${Number(totalAmount || 0).toLocaleString('en-IN')}
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Payment & Shipping side by side -->
          <tr>
            <td style="padding:0 40px 32px;">
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td width="48%" valign="top"
                      style="background:#f7f4ef;border-radius:8px;padding:20px;">
                    <p style="margin:0 0 8px;font-size:12px;text-transform:uppercase;
                               letter-spacing:1px;color:#888;">Payment</p>
                    <p style="margin:0;font-size:14px;font-weight:600;color:#1a1a1a;">
                      ${payLabel}
                    </p>
                    <p style="margin:4px 0 0;font-size:13px;color:#555;">${statusLabel}</p>
                  </td>
                  <td width="4%"></td>
                  <td width="48%" valign="top"
                      style="background:#f7f4ef;border-radius:8px;padding:20px;">
                    <p style="margin:0 0 8px;font-size:12px;text-transform:uppercase;
                               letter-spacing:1px;color:#888;">Shipping To</p>
                    <div style="font-size:13px;color:#555;line-height:1.7;">
                      ${shippingBlock}
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- CTA -->
          <tr>
            <td align="center" style="padding:0 40px 40px;">
              <a href="http://localhost:5173/orders"
                 style="display:inline-block;padding:14px 40px;background:#C9A96E;
                        color:#000;text-decoration:none;font-size:13px;font-weight:700;
                        letter-spacing:2px;text-transform:uppercase;border-radius:6px;">
                Track Your Order
              </a>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background:#0d0d0d;padding:24px 40px;border-radius:0 0 12px 12px;">
              <p style="margin:0;font-size:12px;color:#666;text-align:center;line-height:1.8;">
                Questions? Reply to this email or contact us at
                <a href="mailto:${process.env.MAIL_USER}"
                   style="color:#C9A96E;text-decoration:none;">${process.env.MAIL_USER}</a><br>
                © ${new Date().getFullYear()} NESTARA. All rights reserved.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>

</body>
</html>
  `;

  try {
    await createTransporter().sendMail({
      from: `"NESTARA" <${process.env.MAIL_USER}>`,
      to,
      subject: `Order Confirmed – ${orderNumber} | NESTARA`,
      html
    });
    console.log(`[Mailer] Confirmation email sent to ${to}`);
  } catch (err) {
    console.error('[Mailer] Failed to send email:', err.message);
  }
}
