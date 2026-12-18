import { useEffect, useState } from 'react';
import { X, Trash2, MapPin, FileDown, UserRound, User, Store as StoreIcon, Truck, Minus, Plus, Copy, Check, MessageCircle, Banknote, Smartphone, KeyRound, Building2, Shirt as ShirtIcon, Clock, Ruler } from 'lucide-react';
import type { CartItem, Currency } from '../data';
import { SHIRT_COLORS, formatPrice, whatsappLink } from '../data';
import { useSettings, certDownloadUrl } from '../settings';
import ShirtMockup from './ShirtMockup';
import { orderCode, submitOrder, toOrderItems } from '../lib/ordersApi';
import { bogotaDateKey } from '../lib/format';

type PayMethod = 'nequi' | 'breb' | 'efectivo';

interface CartProps {
  open: boolean;
  onClose: () => void;
  items: CartItem[];
  currency: Currency;
  subtotal: number;
  setQty: (key: string, qty: number) => void;
  remove: (key: string) => void;
  clear: () => void;
}

function CopyButton({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      onClick={() => {
        const fallback = () => {
          const ta = document.createElement('textarea');
          ta.value = value;
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          try { document.execCommand('copy'); } catch { /* ignore */ }
          document.body.removeChild(ta);
        };
        if (navigator.clipboard?.writeText) navigator.clipboard.writeText(value).catch(fallback);
        else fallback();
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
      className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition-colors ${
        copied ? 'bg-olive text-white' : 'bg-espresso text-bone hover:bg-brand'
      }`}
    >
      {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
      {copied ? 'Copiado' : 'Copiar'}
    </button>
  );
}

interface Customer {
  name: string;
  phone: string;
  city: string;
  address: string;
  pickup: boolean;
  isCompany: boolean;
  company: string;   // razón social
  nit: string;
  billingEmail: string; // optional, for the electronic invoice
}

const CUSTOMER_KEY = 'romstil_customer_v1';
const EMPTY_CUSTOMER: Customer = {
  name: '', phone: '', city: '', address: '', pickup: false,
  isCompany: false, company: '', nit: '', billingEmail: '',
};

/** Colombian NIT: 6–10 digits, optional check digit (900.123.456-7). */
function nitOk(nit: string): boolean {
  return /^\d{6,10}(-?\d)?$/.test(nit.replace(/[\s.]/g, ''));
}

function loadCustomer(): Customer {
  try {
    const raw = localStorage.getItem(CUSTOMER_KEY);
    return raw ? { ...EMPTY_CUSTOMER, ...JSON.parse(raw) } : EMPTY_CUSTOMER;
  } catch {
    return EMPTY_CUSTOMER;
  }
}

/** The owner's real QR, uploaded in Admin → Ajustes. */
function PaymentQr({ src, alt }: { src: string; label?: string; alt: string }) {
  const [broken, setBroken] = useState(false);
  if (!broken) {
    return <img src={src} alt={alt} className="w-full h-full object-contain bg-white" onError={() => setBroken(true)} />;
  }
  return <span className="w-full h-full grid place-items-center text-[10px] text-mocha text-center p-2">QR no disponible</span>;
}

export default function Cart({ open, onClose, items, currency, subtotal, setQty, remove, clear }: CartProps) {
  const [method, setMethod] = useState<PayMethod>('nequi');
  const settings = useSettings();
  const NEQUI_PHONE = settings.nequiPhone;
  const BREB_KEY = settings.brebKey;
  const [customer, setCustomer] = useState<Customer>(loadCustomer);
  const [showErrors, setShowErrors] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(CUSTOMER_KEY, JSON.stringify(customer));
    } catch {
      /* ignore */
    }
  }, [customer]);

  const phoneOk = customer.phone.replace(/\D/g, '').length >= 7;
  const missing = {
    name: !customer.name.trim(),
    phone: !phoneOk,
    city: !customer.city.trim(),
    address: !customer.pickup && !customer.address.trim(),
    company: customer.isCompany && !customer.company.trim(),
    nit: customer.isCompany && !nitOk(customer.nit),
    billingEmail: customer.isCompany && !!customer.billingEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer.billingEmail.trim()),
  };
  const customerReady = !Object.values(missing).some(Boolean);
  const field = (k: keyof Omit<Customer, 'pickup' | 'isCompany'>) => ({
    value: customer[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setCustomer(c => ({ ...c, [k]: e.target.value })),
    'aria-invalid': showErrors && missing[k] ? true : undefined,
    className: `w-full min-w-0 rounded-xl border bg-bone px-3 py-2 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-brand/40 ${
      showErrors && missing[k] ? 'border-red-400' : 'border-border'
    }`,
  });
  // WhatsApp buttons: block sending until the delivery details are complete
  const guard = (e: React.MouseEvent) => {
    if (!customerReady) {
      e.preventDefault();
      setShowErrors(true);
      document.getElementById('cart-customer')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    // Save the order for the admin panel ("Pedidos"). Never blocks WhatsApp: if it fails, the chat still has everything.
    const c = customer;
    submitOrder({
      code,
      customer: {
        name: c.name.trim(),
        phone: c.phone.trim(),
        city: c.city.trim(),
        address: c.pickup ? '' : c.address.trim(),
        pickup: c.pickup,
        isCompany: c.isCompany,
        company: c.isCompany ? c.company.trim() : '',
        nit: c.isCompany ? c.nit.trim() : '',
        billingEmail: c.isCompany ? c.billingEmail.trim() : '',
      },
      items: toOrderItems(items),
      subtotal,
      payment: method,
    }).catch(() => {
      /* offline or not configured: the WhatsApp message is the backup */
    });
  };

  const orderLines = items.map(i => `• ${i.qty} x ${i.name} (${i.detail}) — ${formatPrice(i.price * i.qty, 'COP')} COP`).join('\n');
  const hasCustomArt = items.some(i => i.mockup?.image || i.mockup?.back?.image);
  const hasDtfMeters = items.some(i => i.dtfMeters);
  const delivery = customer.pickup
    ? `Entrega: recojo en el punto/taller (${customer.city.trim()})`
    : `Entrega a domicilio: ${customer.address.trim()}, ${customer.city.trim()}`;
  const certUrl = certDownloadUrl(settings);
  const companyBlock = customer.isCompany
    ? `\n\nCOMPRA EMPRESA\nRazón social: ${customer.company.trim()}\nNIT: ${customer.nit.trim()}${
        customer.billingEmail.trim() ? `\nCorreo para factura: ${customer.billingEmail.trim()}` : ''
      }${certUrl ? `\nCertificado bancario de Romstil: ${certUrl}` : '\nPor favor envíenme el certificado bancario de Romstil.'}`
    : '';
  // Same cart + customer + payment on the same day → same code, so re-sending never duplicates the order
  const code = orderCode(
    JSON.stringify([items.map(i => [i.key, i.qty, i.price]), customer.name.trim(), customer.phone.trim(), method, bogotaDateKey()]),
  );
  const summary = `Hola Romstil, quiero hacer este pedido (${code}):\n${orderLines}\n\nSubtotal: ${formatPrice(subtotal, 'COP')} COP\n\n${
    customer.isCompany ? 'Contacto' : 'Nombre'
  }: ${customer.name.trim()}\nCelular: ${customer.phone.trim()}\n${delivery}${companyBlock}${
    hasCustomArt ? '\n\nTe envío por este chat la imagen de mi diseño DTF personalizado.' : ''
  }${
    hasDtfMeters ? '\n\nTe envío por este chat el archivo para el DTF por metro (PNG con fondo transparente).' : ''
  }\n\nConsulta el estado de tu pedido: ${location.origin}${location.pathname}#pedido=${code}`;

  const methods: { id: PayMethod; label: string; icon: typeof Smartphone }[] = [
    { id: 'nequi', label: 'Nequi', icon: Smartphone },
    { id: 'breb', label: 'Llave (Bre-B)', icon: KeyRound },
    { id: 'efectivo', label: 'Efectivo', icon: Banknote },
  ];

  return (
    <>
      {open && <div className="fixed inset-0 bg-espresso/50 z-50 animate-fade-in" onClick={onClose} />}
      <aside
        className={`fixed top-0 right-0 h-full w-full max-w-md bg-bone z-50 shadow-soft transition-transform duration-300 ${
          open ? 'translate-x-0' : 'translate-x-full'
        }`}
        role="dialog"
        aria-modal="true"
        aria-hidden={!open}
        aria-label="Carrito de compras"
      >
        <div className="flex items-center justify-between px-5 h-16 border-b border-border bg-bone">
          <h2 className="font-display text-xl font-bold">Tu carrito</h2>
          <button onClick={onClose} className="p-2 rounded-full hover:bg-sand transition-colors" aria-label="Cerrar">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex flex-col h-[calc(100%-4rem)] overflow-y-auto overscroll-contain">
          <div className="flex-1 px-5 py-4 space-y-3">
            {items.length === 0 ? (
              <p className="text-center text-mocha py-16 text-sm">
                Tu carrito está vacío. Explora el catálogo o crea tu diseño DTF.
              </p>
            ) : (
              items.map(item => (
                <div key={item.key} className="bg-white rounded-2xl border border-border p-3 flex gap-3">
                  <div className="w-14 h-16 rounded-lg bg-sand overflow-hidden shrink-0 grid place-items-center">
                    {item.image ? (
                      <img src={item.image} alt={item.name} className="w-full h-full object-cover" />
                    ) : item.mockup && SHIRT_COLORS[item.mockup.base] ? (
                      <ShirtMockup
                        compact
                        color={SHIRT_COLORS[item.mockup.base]}
                        view={item.mockup.view ?? 'Frente'}
                        placement={item.mockup.placement ?? 'pecho-central'}
                        scale={item.mockup.scale ?? 45}
                        text={item.mockup.text}
                        font={item.mockup.font}
                        ink={item.mockup.ink}
                        image={item.mockup.image}
                        dx={item.mockup.dx}
                        dy={item.mockup.dy}
                        showGuides={false}
                      />
                    ) : item.dtfMeters ? (
                      <Ruler className="w-6 h-6 text-brand" />
                    ) : (
                      <ShirtIcon className="w-6 h-6 text-mocha/50" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-sm leading-tight truncate">{item.name}</p>
                    <p className="text-xs text-mocha truncate">{item.detail}</p>
                    <div className="flex items-center justify-between mt-2">
                      <div className="flex items-center gap-1 border border-border rounded-full">
                        <button
                          onClick={() => setQty(item.key, item.qty - 1)}
                          className="p-1.5 text-mocha hover:text-brand"
                          aria-label="Restar"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="text-sm font-semibold w-6 text-center">{item.qty}</span>
                        <button
                          onClick={() => setQty(item.key, item.qty + 1)}
                          className="p-1.5 text-mocha hover:text-brand"
                          aria-label="Sumar"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                      <span className="font-display font-bold">{formatPrice(item.price * item.qty, currency)}</span>
                    </div>
                  </div>
                  <button
                    onClick={() => remove(item.key)}
                    className="self-start p-1.5 text-mocha hover:text-red-600 transition-colors"
                    aria-label="Eliminar"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>

          {items.length > 0 && (
            <div className="border-t border-border bg-white px-5 py-4 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-sm text-mocha">Subtotal</span>
                <span className="font-display text-2xl font-bold">{formatPrice(subtotal, currency)}</span>
              </div>

              <div id="cart-customer" className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-mocha">¿Quién compra?</p>
                <div className="grid grid-cols-2 gap-1.5">
                  {([
                    [false, 'Persona', UserRound],
                    [true, 'Soy empresa', Building2],
                  ] as const).map(([isCompany, label, Icon]) => (
                    <button
                      key={label}
                      onClick={() => setCustomer(c => ({ ...c, isCompany }))}
                      aria-pressed={customer.isCompany === isCompany}
                      className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-[11px] font-semibold transition-colors ${
                        customer.isCompany === isCompany ? 'bg-espresso text-bone border-espresso' : 'bg-bone text-espresso border-border hover:border-brand'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" /> {label}
                    </button>
                  ))}
                </div>
                {customer.isCompany && (
                  <div className="rounded-2xl border border-peach bg-linen p-3 space-y-2 animate-fade-in">
                    <div className="grid grid-cols-2 gap-1.5">
                      <label className="col-span-2">
                        <span className="sr-only">Razón social</span>
                        <input {...field('company')} placeholder="Razón social" autoComplete="organization" />
                      </label>
                      <label>
                        <span className="sr-only">NIT</span>
                        <input {...field('nit')} placeholder="NIT (900123456-7)" inputMode="numeric" />
                      </label>
                      <label>
                        <span className="sr-only">Correo para factura (opcional)</span>
                        <input {...field('billingEmail')} placeholder="Correo factura" type="email" autoComplete="email" />
                      </label>
                    </div>
                    {certUrl ? (
                      <a
                        href={certUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        download
                        className="w-full flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold bg-espresso text-bone hover:bg-brand transition-colors"
                      >
                        <FileDown className="w-4 h-4" /> Descargar certificado bancario
                      </a>
                    ) : (
                      <p className="text-[11px] text-mocha">Te enviaremos el certificado bancario por WhatsApp al confirmar tu pedido.</p>
                    )}
                    {certUrl && (
                      <p className="text-[11px] text-mocha">El enlace al certificado también va incluido en tu pedido por WhatsApp.</p>
                    )}
                  </div>
                )}
                <p className="text-xs font-semibold uppercase tracking-wider text-mocha pt-1">Datos de entrega</p>
                <div className="grid grid-cols-2 gap-1.5">
                  {([
                    [false, 'Envío a domicilio', Truck],
                    [true, 'Recojo en el taller', StoreIcon],
                  ] as const).map(([pickup, label, Icon]) => (
                    <button
                      key={label}
                      onClick={() => setCustomer(c => ({ ...c, pickup }))}
                      aria-pressed={customer.pickup === pickup}
                      className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-[11px] font-semibold transition-colors ${
                        customer.pickup === pickup ? 'bg-espresso text-bone border-espresso' : 'bg-bone text-espresso border-border hover:border-brand'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" /> {label}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <label className="relative">
                    <span className="sr-only">Nombre</span>
                    <input {...field('name')} placeholder={customer.isCompany ? 'Nombre de contacto' : 'Nombre'} autoComplete="name" />
                  </label>
                  <label>
                    <span className="sr-only">Celular</span>
                    <input {...field('phone')} placeholder="Celular" inputMode="tel" autoComplete="tel" />
                  </label>
                  <label className={customer.pickup ? 'col-span-2' : ''}>
                    <span className="sr-only">Ciudad</span>
                    <input {...field('city')} placeholder="Ciudad" autoComplete="address-level2" />
                  </label>
                  {!customer.pickup && (
                    <label>
                      <span className="sr-only">Dirección</span>
                      <input {...field('address')} placeholder="Dirección" autoComplete="street-address" />
                    </label>
                  )}
                </div>
                {showErrors && !customerReady ? (
                  <p className="text-xs text-red-600 flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5" /> Completa los campos marcados para enviar tu pedido.
                  </p>
                ) : (
                  <p className="text-[11px] text-mocha flex items-center gap-1.5">
                    <MapPin className="w-3 h-3" /> {settings.shipping}. El costo de envío te lo confirmamos por WhatsApp.
                  </p>
                )}
                {settings.hours && (
                  <p className="text-[11px] text-mocha flex items-center gap-1.5">
                    <Clock className="w-3 h-3" /> Atendemos {(settings.hours.charAt(0).toLowerCase() + settings.hours.slice(1)).replace(/\.?$/, '.')}
                  </p>
                )}
              </div>

              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-mocha mb-2">Método de pago</p>
                {hasCustomArt && (
                  <p className="text-xs text-mocha bg-bone border border-border rounded-xl px-3 py-2 mb-2">
                    Al enviar el pedido por WhatsApp, adjunta también la imagen de tu diseño en alta calidad.
                  </p>
                )}
                {hasDtfMeters && (
                  <p className="text-xs text-espresso bg-peach/30 border border-brand/30 rounded-xl px-3 py-2 mb-2">
                    <strong>DTF por metro:</strong> al enviar el pedido por WhatsApp, adjunta en ese chat tu archivo PNG con fondo transparente.
                  </p>
                )}
                <div className="grid grid-cols-3 gap-1.5">
                  {methods.map(({ id, label, icon: Icon }) => (
                    <button
                      key={id}
                      onClick={() => setMethod(id)}
                      className={`flex flex-col items-center gap-1 rounded-xl border py-2.5 text-[11px] font-semibold transition-colors ${
                        method === id
                          ? 'bg-espresso text-bone border-espresso'
                          : 'bg-bone text-espresso border-border hover:border-brand'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {method === 'nequi' && (
                <div className="rounded-2xl bg-linen border border-peach p-4 animate-fade-in space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="font-bold text-sm flex items-center gap-2">
                      <Smartphone className="w-4 h-4 text-brand" /> Paga con Nequi
                    </p>
                    <span className="font-display font-bold text-brand">{formatPrice(subtotal, 'COP')} COP</span>
                  </div>
                  <div className="flex gap-4 items-center">
                    {settings.nequiQr && (
                      <div className="w-28 h-28 rounded-xl overflow-hidden border border-border bg-white shrink-0">
                        <PaymentQr src={settings.nequiQr} label="nequi-romstil" alt="Código QR de Nequi" />
                      </div>
                    )}
                    <div className="text-sm space-y-1.5">
                      <p className="text-mocha">Celular Nequi:</p>
                      <div className="flex items-center gap-2">
                        <span className="font-bold tracking-wide">{NEQUI_PHONE}</span>
                        <CopyButton value={NEQUI_PHONE} />
                      </div>
                      <p className="text-xs text-mocha">{settings.nequiQr ? 'Escanea el QR o envía al celular.' : 'Envía el pago a este celular.'}</p>
                    </div>
                  </div>
                  <a
                    href={whatsappLink(`${summary}\n\nMétodo de pago: Nequi. Adjunto el comprobante de pago.`)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={guard}
                    aria-disabled={!customerReady}
                    className={`w-full flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold bg-[#25D366] text-white hover:brightness-95 transition ${customerReady ? '' : 'opacity-60'}`}
                  >
                    <MessageCircle className="w-4 h-4" /> Enviar comprobante por WhatsApp
                  </a>
                </div>
              )}

              {method === 'breb' && (
                <div className="rounded-2xl bg-linen border border-peach p-4 animate-fade-in space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="font-bold text-sm flex items-center gap-2">
                      <KeyRound className="w-4 h-4 text-brand" /> Paga con tu Llave Bre-B
                    </p>
                    <span className="font-display font-bold text-brand">{formatPrice(subtotal, 'COP')} COP</span>
                  </div>
                  <div className="flex gap-4 items-center">
                    {settings.brebQr && (
                      <div className="w-28 h-28 rounded-xl overflow-hidden border border-border bg-white shrink-0">
                        <PaymentQr src={settings.brebQr} label="breb-romstil" alt="Código QR de Llave Bre-B" />
                      </div>
                    )}
                    <div className="text-sm space-y-1.5">
                      <p className="text-mocha">Llave de destino:</p>
                      <div className="flex items-center gap-2">
                        <span className="font-bold tracking-wide text-brand">{BREB_KEY}</span>
                        <CopyButton value={BREB_KEY} />
                      </div>
                      <p className="text-xs text-mocha">{settings.brebQr ? 'Copia la llave o escanea el QR desde tu banco.' : 'Copia la llave y paga desde tu app bancaria.'}</p>
                    </div>
                  </div>
                  <a
                    href={whatsappLink(`${summary}\n\nMétodo de pago: Llave Bre-B ${BREB_KEY}. Confirmo el pago desde mi app bancaria.`)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={guard}
                    aria-disabled={!customerReady}
                    className={`w-full flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold bg-[#25D366] text-white hover:brightness-95 transition ${customerReady ? '' : 'opacity-60'}`}
                  >
                    <MessageCircle className="w-4 h-4" /> Confirmar pago por WhatsApp
                  </a>
                </div>
              )}

              {method === 'efectivo' && (
                <div className="rounded-2xl bg-linen border border-peach p-4 animate-fade-in space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="font-bold text-sm flex items-center gap-2">
                      <Banknote className="w-4 h-4 text-brand" /> Pago en efectivo
                    </p>
                    <span className="font-display font-bold text-brand">{formatPrice(subtotal, 'COP')} COP</span>
                  </div>
                  <div className="text-sm space-y-2">
                    <p className="flex items-start gap-2 text-mocha">
                      <Building2 className="w-4 h-4 text-brand shrink-0 mt-0.5" />
                      Pago contra entrega o directamente en nuestro punto/taller.
                    </p>
                  </div>
                  <a
                    href={whatsappLink(`${summary}\n\nMétodo de pago: EFECTIVO (contra entrega / en punto-taller).`)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={guard}
                    aria-disabled={!customerReady}
                    className={`w-full flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold bg-[#25D366] text-white hover:brightness-95 transition ${customerReady ? '' : 'opacity-60'}`}
                  >
                    <MessageCircle className="w-4 h-4" /> Enviar pedido por WhatsApp
                  </a>
                </div>
              )}

              <button
                onClick={clear}
                className="w-full text-xs font-semibold text-mocha hover:text-red-600 transition-colors"
              >
                Vaciar carrito
              </button>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
