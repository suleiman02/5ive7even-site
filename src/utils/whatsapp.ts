import {OrderRecord} from '../types/controlSheet';
import {formatNaira} from './geo';

export function buildWhatsAppOrderMessage(
  order: OrderRecord,
  businessName = '5ive7even'
): string {
  const receiptLine = order.payment_reference?.trim()
    ? order.payment_reference.trim()
    : 'Sending transaction receipt screenshot right below';

  const lines = [
    `Hello ${businessName}! Please confirm my order:`,
    '',
    `*Order Number:* #${order.order_id}`,
    `*Customer:* ${order.customer_name}`,
    `*Phone:* ${order.phone}`,
    '',
    `*Items Ordered:*`,
    order.items,
    '',
    `*Subtotal:* ${formatNaira(order.subtotal)}`,
    `*Delivery Fee:* ${formatNaira(order.delivery_fee)}`,
    `*Total:* ${formatNaira(order.total)}`,
    `*Payment Status:* ${order.payment_status}`,
    `*Transaction Receipt / Ref:* ${receiptLine}`,
    '',
    `*Delivery Address:* ${order.address}`,
    `*Map Pin:* ${order.map_link}`,
  ];

  if (order.notes?.trim()) {
    lines.push(`*Notes:* ${order.notes.trim()}`);
  }

  return lines.join('\n');
}

export function buildWhatsAppOrderUrl(
  whatsappNumber: string,
  order: OrderRecord,
  businessName = '5ive7even'
): string {
  const digits = whatsappNumber.replace(/\D/g, '');
  const text = buildWhatsAppOrderMessage(order, businessName);
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

export function buildWhatsAppQuickOrderUrl(
  whatsappNumber: string,
  businessName = '5ive7even'
): string {
  const digits = whatsappNumber.replace(/\D/g, '');
  const text = `Hello ${businessName}! I would like to place an order.`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

export function triggerWhatsAppLink(url: string): void {
  if (!url.startsWith('https://wa.me/')) return;
  const link = document.createElement('a');
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
