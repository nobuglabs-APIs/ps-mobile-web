import { useEffect, useMemo, useRef, useState } from 'react';
import { DoorOpen, FileText, Minus, Plus, ShoppingCart, Trash2, Wrench } from 'lucide-react';
import {
  cancelSale,
  closeCash,
  createSale,
  getFiscalSettings,
  getCurrentCash,
  getSaleInvoice,
  listCustomers,
  listProducts,
  listSales,
  listServices,
  openCash,
  type CashSummary,
  type Customer,
  type FiscalSettings,
  type InvoiceDetail,
  type Product,
  type Sale,
  type Service,
} from '../../api/psMobile';
import { Feedback, formatDate, formatMoney, PageHeading } from '../../components/feedback/Feedback';
import { PaymentMethodLogo } from '../../components/payments/PaymentMethodLogo';
import { mediaUrl } from '../../api/client';
import { InvoiceSheet } from '../invoices/InvoiceSheet';

const paymentOptions = [
  { value: 'cash', label: 'Numerário' },
  { value: 'multicaixa_express', label: 'Multicaixa Express' },
  { value: 'card', label: 'Cartão' },
  { value: 'bank_transfer', label: 'Transferência bancária' },
  { value: 'other', label: 'Outro' },
];

const documentOptions = [
  { value: 'invoice', label: 'Fatura normal' },
  { value: 'receipt', label: 'Fatura recibo' },
];

export function SalesPage({
  workspaceId,
  currency,
  canCancel,
}: {
  workspaceId: string;
  currency: string;
  canCancel: boolean;
}) {
  const [products, setProducts] = useState<Product[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [customerSearch, setCustomerSearch] = useState('');
  const customerLookupId = useRef(0);
  const [sales, setSales] = useState<Sale[]>([]);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [serviceCart, setServiceCart] = useState<Record<string, number>>({});
  const [customerId, setCustomerId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [docType, setDocType] = useState<'invoice' | 'receipt'>('invoice');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState<InvoiceDetail | null>(null);
  const [openingReceiptId, setOpeningReceiptId] = useState('');
  const [issuer, setIssuer] = useState<FiscalSettings | null>(null);
  const [cash, setCash] = useState<CashSummary | null>(null);
  const [cashLoading, setCashLoading] = useState(true);
  const [cashBusy, setCashBusy] = useState(false);

  const load = async () => {
    setError('');
    setLoading(true);
    try {
      const [productPage, servicePage, salePage] = await Promise.all([
        listProducts(workspaceId),
        listServices(workspaceId),
        listSales(workspaceId),
      ]);
      setProducts(productPage.items);
      setServices(servicePage.items);
      setSales(salePage.items);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível carregar as vendas.');
    } finally {
      setLoading(false);
    }
  };

  const loadCash = async () => {
    setCashLoading(true);
    try {
      setCash(await getCurrentCash(workspaceId));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível carregar a caixa.');
    } finally {
      setCashLoading(false);
    }
  };

  useEffect(() => {
    void load();
    void loadCash();
  }, [workspaceId]);

  useEffect(() => {
    let active = true;
    getFiscalSettings(workspaceId)
      .then((settings) => { if (active) setIssuer(settings); })
      .catch(() => { /* a folha imprime na mesma, sem os dados do emitente */ });
    return () => { active = false; };
  }, [workspaceId]);

  useEffect(() => {
    const requestId = ++customerLookupId.current;
    const timer = window.setTimeout(() => {
      listCustomers(workspaceId, customerSearch)
        .then((page) => {
          if (requestId === customerLookupId.current) setCustomers(page.items);
        })
        .catch((reason: unknown) => {
          if (requestId === customerLookupId.current) {
            setError(reason instanceof Error ? reason.message : 'Não foi possível carregar os clientes.');
          }
        });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [workspaceId, customerSearch]);

  const cartItems = useMemo(() => {
    const productLines = products
      .filter((product) => (cart[product.id] || 0) > 0)
      .map((product) => ({
        key: `product:${product.id}`,
        kind: 'product' as const,
        id: product.id,
        name: product.name,
        price_cents: product.price_cents,
        quantity: cart[product.id],
      }));
    const serviceLines = services
      .filter((service) => (serviceCart[service.id] || 0) > 0)
      .map((service) => ({
        key: `service:${service.id}`,
        kind: 'service' as const,
        id: service.id,
        name: service.name,
        price_cents: service.price_cents,
        quantity: serviceCart[service.id],
      }));
    return [...productLines, ...serviceLines];
  }, [cart, serviceCart, products, services]);
  const total = cartItems.reduce((sum, line) => sum + line.price_cents * line.quantity, 0);

  const setQuantity = (productId: string, value: number) => {
    setCart((items) => {
      const next = { ...items };
      if (value <= 0) delete next[productId];
      else next[productId] = Math.min(value, 1_000_000);
      return next;
    });
  };

  const setServiceQuantity = (serviceId: string, value: number) => {
    setServiceCart((items) => {
      const next = { ...items };
      if (value <= 0) delete next[serviceId];
      else next[serviceId] = Math.min(value, 1_000_000);
      return next;
    });
  };

  const openRegister = async () => {
    if (cashBusy) return;
    setCashBusy(true);
    setError('');
    setNotice('');
    try {
      await openCash(workspaceId, 0);
      setNotice('Caixa aberta. Já pode registar vendas.');
      await loadCash();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível abrir a caixa.');
    } finally {
      setCashBusy(false);
    }
  };

  const closeRegister = async () => {
    if (!cash || cashBusy || !window.confirm('Fechar a caixa com o saldo esperado?')) return;
    setCashBusy(true);
    setError('');
    setNotice('');
    try {
      await closeCash(workspaceId, cash.current_expected_cents);
      setNotice('Caixa fechada.');
      await loadCash();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível fechar a caixa.');
    } finally {
      setCashBusy(false);
    }
  };

  const submitSale = async () => {
    if (!cartItems.length || busy) return;
    if (!cash) {
      setError('Abra o caixa antes de registar uma venda.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const sale = await createSale(workspaceId, {
        items: cartItems.map((line) => line.kind === 'product'
          ? { product_id: line.id, quantity: line.quantity }
          : { service_id: line.id, quantity: line.quantity }),
        payment_method: paymentMethod,
        customer_id: customerId || undefined,
        doc_type: docType,
      });
      setCart({});
      setServiceCart({});
      setCustomerId('');
      setNotice(`Venda #${sale.number} registada. O documento fiscal foi emitido automaticamente.`);
      await Promise.all([load(), loadCash()]);
      try {
        setReceipt(await getSaleInvoice(workspaceId, sale.id));
      } catch {
        setError(`Venda #${sale.number} registada, mas não foi possível abrir a fatura. Consulte os documentos fiscais.`);
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível registar a venda.');
    } finally {
      setBusy(false);
    }
  };

  const openReceipt = async (sale: Sale) => {
    if (openingReceiptId) return;
    setError('');
    setOpeningReceiptId(sale.id);
    try {
      setReceipt(await getSaleInvoice(workspaceId, sale.id));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível abrir a fatura desta venda.');
    } finally {
      setOpeningReceiptId('');
    }
  };

  const voidSale = async (sale: Sale) => {
    if (sale.status === 'cancelled' || !window.confirm(`Anular a venda #${sale.number}? O stock será reposto se a caixa ainda estiver aberta.`)) return;
    setError('');
    setNotice('');
    try {
      await cancelSale(workspaceId, sale.id);
      setNotice(`Venda #${sale.number} anulada.`);
      await Promise.all([load(), loadCash()]);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível anular a venda.');
    }
  };

  return (
    <div className="page-stack">
      <PageHeading eyebrow="OPERAÇÃO" title="Vendas" description="Registe uma venda; o total, o stock e o documento fiscal são processados pela API." />
      {error && <Feedback message={error} />}
      {notice && <Feedback kind="success" message={notice} />}

      <div className={cash ? 'sales-layout' : 'sales-layout sales-layout--closed'}>
        <section className={`surface-card sales-cash-panel${cash ? '' : ' sales-cash-panel--closed'}`}>
          {cashLoading ? <div className="loading-panel">A carregar caixa…</div> : cash ? (
            <>
              <div className="section-heading">
                <div><h2><DoorOpen size={17} /> Caixa aberta</h2><p>Iniciada {formatDate(cash.opened_at)}. Já pode registar vendas.</p></div>
                <span className="status-pill status-pill--success">Aberta</span>
              </div>
              <div className="sales-cash-balance"><span>Saldo esperado</span><strong>{formatMoney(cash.current_expected_cents, currency)}</strong></div>
              <div className="sales-cash-details">
                <span>Fundo inicial <strong>{formatMoney(cash.opening_float_cents, currency)}</strong></span>
                <span>Vendas em numerário <strong>{formatMoney(cash.cash_sales_cents, currency)}</strong></span>
              </div>
              <div className="sales-cash-actions">
                <button className="button button--danger button--full" disabled={cashBusy} onClick={() => void closeRegister()} type="button">
                  {cashBusy ? 'A fechar…' : 'Fechar caixa'}
                </button>
              </div>
            </>
          ) : (
            <div className="sales-cash-open">
              <span className="metric-card__icon"><DoorOpen size={19} /></span>
              <h2>Abrir caixa</h2>
              <p>Comece o turno com fundo inicial de {formatMoney(0, currency)} para aceder às vendas.</p>
              <button className="button button--primary button--full" disabled={cashBusy} onClick={() => void openRegister()} type="button">
                {cashBusy ? 'A abrir…' : 'Abrir caixa'}
              </button>
            </div>
          )}
        </section>

        {cash && (
          <>
            <section className="surface-card">
              <div className="section-heading">
                <div><h2>Nova venda</h2><p>Escolha os produtos, os serviços e as quantidades.</p></div>
                <span className="count-pill">{products.length} produtos · {services.length} serviços</span>
              </div>
              <div className="form-grid">
                <label className="form-field"><span>Tipo de documento</span><select onChange={(event) => setDocType(event.target.value as 'invoice' | 'receipt')} value={docType}>{documentOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select><small className="form-hint">Escolha entre fatura normal e fatura recibo.</small></label>
                <label className="form-field sale-customer-select"><span>Cliente na fatura</span><input aria-label="Pesquisar cliente" onChange={(event) => { setCustomerId(''); setCustomerSearch(event.target.value); }} placeholder="Pesquisar clientes" value={customerSearch} /><select aria-label="Selecionar cliente da fatura" onChange={(event) => setCustomerId(event.target.value)} value={customerId}><option value="">Consumidor Final</option>{customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.name}{customer.tax_id ? ` · NIF ${customer.tax_id}` : ''}</option>)}</select><small className="form-hint">Opcional. Pesquise pelo nome ou NIF, ou deixe como Consumidor Final.</small></label>
              </div>
              {loading ? <div className="loading-panel">A carregar catálogo…</div> : (
                <>
                  {products.length ? (
                    <>
                      <div className="sale-list-caption">Produtos</div>
                      <div className="sale-product-list">
                        {products.map((product) => (
                          <article className="sale-product" key={product.id}>
                            {product.cover_url ? <img alt="" className="sale-product__image" loading="lazy" src={mediaUrl(product.cover_url) || undefined} /> : <span className="row-icon row-icon--blue"><ShoppingCart size={17} /></span>}
                            <span className="row-main"><strong>{product.name}</strong><small>{product.track_stock ? `${product.stock_quantity ?? 0} em stock` : 'Stock não controlado'}</small></span>
                            <strong className="row-amount">{formatMoney(product.price_cents, currency)}</strong>
                            <div className="quantity-stepper">
                              <button aria-label={`Diminuir quantidade de ${product.name}`} disabled={!cart[product.id]} onClick={() => setQuantity(product.id, (cart[product.id] || 0) - 1)} type="button"><Minus size={14} /></button>
                              <span>{cart[product.id] || 0}</span>
                              <button aria-label={`Aumentar quantidade de ${product.name}`} disabled={product.track_stock === true && (cart[product.id] || 0) >= (product.stock_quantity ?? 0)} onClick={() => setQuantity(product.id, (cart[product.id] || 0) + 1)} type="button"><Plus size={14} /></button>
                            </div>
                          </article>
                        ))}
                      </div>
                    </>
                  ) : null}
                  {services.length ? (
                    <>
                      <div className="sale-list-caption">Serviços</div>
                      <div className="sale-product-list">
                        {services.map((service) => (
                          <article className="sale-product" key={service.id}>
                            <span className="row-icon row-icon--blue"><Wrench size={17} /></span>
                            <span className="row-main"><strong>{service.name}</strong><small>Serviço · {service.tax_percentage_bps / 100}% IVA</small></span>
                            <strong className="row-amount">{formatMoney(service.price_cents, currency)}</strong>
                            <div className="quantity-stepper">
                              <button aria-label={`Diminuir quantidade de ${service.name}`} disabled={!serviceCart[service.id]} onClick={() => setServiceQuantity(service.id, (serviceCart[service.id] || 0) - 1)} type="button"><Minus size={14} /></button>
                              <span>{serviceCart[service.id] || 0}</span>
                              <button aria-label={`Aumentar quantidade de ${service.name}`} onClick={() => setServiceQuantity(service.id, (serviceCart[service.id] || 0) + 1)} type="button"><Plus size={14} /></button>
                            </div>
                          </article>
                        ))}
                      </div>
                    </>
                  ) : null}
                  {!products.length && !services.length && <div className="empty-state"><span><ShoppingCart size={20} /></span><strong>Adicione produtos ou serviços ao catálogo</strong><p>É necessário ter pelo menos um artigo ativo para registar vendas.</p></div>}
                </>
              )}
            </section>

            <aside className="surface-card cart-panel">
              <div className="section-heading"><div><h2>Resumo da venda</h2><p>Confirme antes de registar.</p></div></div>
              {cartItems.length ? (
                <div className="cart-items">
                  {cartItems.map((line) => (
                    <div className="cart-item" key={line.key}>
                      <div><strong>{line.name}</strong><small>{line.kind === 'service' ? 'Serviço · ' : ''}{line.quantity} × {formatMoney(line.price_cents, currency)}</small></div>
                      <strong>{formatMoney(line.price_cents * line.quantity, currency)}</strong>
                      <button className="icon-button icon-button--danger" aria-label={`Remover ${line.name}`} onClick={() => line.kind === 'product' ? setQuantity(line.id, 0) : setServiceQuantity(line.id, 0)} type="button"><Trash2 size={15} /></button>
                    </div>
                  ))}
                  <label className="form-field"><span>Meio de pagamento</span>
                    <select onChange={(event) => setPaymentMethod(event.target.value)} value={paymentMethod}>
                      {paymentOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                    </select>
                    {paymentMethod === 'multicaixa_express' && (
                      <span className="sales-payment-brand"><PaymentMethodLogo method={paymentMethod} /><span>Multicaixa Express</span></span>
                    )}
                  </label>
                  <div className="cart-total"><span>Total</span><strong>{formatMoney(total, currency)}</strong></div>
                  <button className="button button--primary button--full" disabled={busy || !cash} onClick={() => void submitSale()} type="button">
                    {busy ? 'A registar venda…' : 'Confirmar venda'}
                  </button>
                  <p className="form-hint">O servidor valida novamente o preço e o stock no momento da confirmação.</p>
                </div>
              ) : <div className="empty-cart"><ShoppingCart size={22} /><span>O carrinho está vazio.</span><small>Selecione os artigos que pretende vender.</small></div>}
            </aside>
          </>
        )}
      </div>

      {cash && (
        <section className="surface-card">
          <div className="section-heading"><div><h2>Histórico de vendas <span className="count-pill">{sales.length}</span></h2><p>Vendas recentes deste espaço de trabalho.</p></div></div>
          {loading ? <div className="loading-panel">A carregar histórico…</div> : sales.length ? (
            <div className="table-scroll">
              <table className="data-table">
                <thead><tr><th>Venda</th><th>Data</th><th>Pagamento</th><th>Valor</th><th>Estado</th><th><span className="sr-only">Ações</span></th></tr></thead>
                <tbody>
                  {sales.map((sale) => (
                    <tr key={sale.id}>
                      <td><span className="table-primary">#{sale.number}</span></td>
                      <td>{formatDate(sale.created_at)}</td>
                      <td>{paymentOptions.find((option) => option.value === sale.payment_method)?.label || sale.payment_method}</td>
                      <td><strong>{formatMoney(sale.total_cents, currency)}</strong></td>
                      <td><span className={`status-pill${sale.status === 'paid' ? ' status-pill--success' : ' status-pill--danger'}`}>{sale.status === 'paid' ? 'Concluída' : 'Anulada'}</span></td>
                      <td><div className="inline-actions">
                        {sale.status === 'paid' && <button className="button button--subtle button--small" disabled={openingReceiptId === sale.id} onClick={() => void openReceipt(sale)} type="button"><FileText size={14} /> {openingReceiptId === sale.id ? 'A abrir…' : 'Fatura'}</button>}
                        {canCancel && sale.status === 'paid' && <button className="button button--subtle button--small" onClick={() => void voidSale(sale)} type="button">Anular</button>}
                      </div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : !loading && <div className="empty-state"><span><ShoppingCart size={20} /></span><strong>Sem vendas registadas</strong><p>Quando registar uma venda, o histórico aparece nesta área.</p></div>}
        </section>
      )}

      {receipt && <InvoiceSheet invoice={receipt} issuer={issuer} onClose={() => setReceipt(null)} />}
    </div>
  );
}
