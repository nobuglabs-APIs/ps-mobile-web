import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Eye, Plus, Search, Trash2, Truck, X } from 'lucide-react';
import {
  createPurchase,
  getPurchase,
  listProducts,
  listPurchases,
  type Product,
  type Purchase,
  type PurchaseDetail,
} from '../../api/psMobile';
import { Feedback, formatDate, formatMoney, PageHeading } from '../../components/feedback/Feedback';

type PurchaseLine = {
  key: string;
  productId: string;
  quantityText: string;
  unitCostText: string;
};

const emptyLine = (): PurchaseLine => ({
  key: crypto.randomUUID(),
  productId: '',
  quantityText: '1',
  unitCostText: '0.00',
});

const today = () => new Date().toISOString().slice(0, 10);

const toInputAmount = (cents?: number | null) => ((cents ?? 0) / 100).toFixed(2);

const normalizeNumber = (value: string) => {
  let cleaned = value.replace(/[^\d.,]/g, '');
  if (cleaned.includes(',') && cleaned.includes('.')) {
    const decimal = cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.') ? ',' : '.';
    cleaned = cleaned.replace(decimal === ',' ? /\./g : /,/g, '').replace(decimal, '.');
  } else {
    const separator = cleaned.includes(',') ? ',' : cleaned.includes('.') ? '.' : '';
    if (separator) {
      const parts = cleaned.split(separator);
      if (parts.length === 2 && parts[1].length === 3 && parts[0].length <= 3) cleaned = parts.join('');
      else if (separator === ',') cleaned = cleaned.replace(',', '.');
    }
  }
  return Number(cleaned);
};

const parseAmount = (value: string) => {
  const parsed = normalizeNumber(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
};

const parseQuantity = (value: string) => {
  const parsed = normalizeNumber(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
};

const formatPurchaseDate = (value: string) =>
  new Intl.DateTimeFormat('pt-AO', { dateStyle: 'medium' }).format(new Date(`${value}T00:00:00`));

export function PurchasesPage({ workspaceId, currency }: { workspaceId: string; currency: string }) {
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [search, setSearch] = useState('');
  const [products, setProducts] = useState<Product[]>([]);
  const [formOpen, setFormOpen] = useState(false);
  const [formLoading, setFormLoading] = useState(false);
  const [supplierName, setSupplierName] = useState('');
  const [documentNumber, setDocumentNumber] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(() => today());
  const [note, setNote] = useState('');
  const [lines, setLines] = useState<PurchaseLine[]>(() => [emptyLine()]);
  const [formError, setFormError] = useState('');
  const [detail, setDetail] = useState<PurchaseDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setError('');
    setLoading(true);
    try {
      const page = await listPurchases(workspaceId);
      setPurchases(page.items);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível carregar as compras.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, [workspaceId]);

  useEffect(() => {
    if (!detail) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDetail(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [detail]);

  const filtered = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    return purchases.filter((purchase) => !term
      || purchase.supplier_name.toLocaleLowerCase().includes(term)
      || (purchase.document_number || '').toLocaleLowerCase().includes(term));
  }, [purchases, search]);

  const totalCents = useMemo(
    () => lines.reduce((total, line) => total + parseQuantity(line.quantityText) * Math.round(parseAmount(line.unitCostText) * 100), 0),
    [lines],
  );

  const resetForm = () => {
    setSupplierName('');
    setDocumentNumber('');
    setPurchaseDate(today());
    setNote('');
    setLines([emptyLine()]);
    setFormError('');
  };

  const openCreate = async () => {
    resetForm();
    setError('');
    setNotice('');
    setFormOpen(true);
    setFormLoading(true);
    try {
      const page = await listProducts(workspaceId);
      setProducts(page.items.filter((item) => item.is_active && item.kind === 'product'));
    } catch (reason) {
      setFormError(reason instanceof Error ? reason.message : 'Não foi possível carregar os produtos.');
    } finally {
      setFormLoading(false);
    }
  };

  const closeForm = () => {
    resetForm();
    setFormOpen(false);
  };

  const updateLine = (key: string, patch: Partial<PurchaseLine>) => {
    setLines((current) => current.map((line) => (line.key === key ? { ...line, ...patch } : line)));
  };

  const selectProduct = (key: string, productId: string) => {
    const product = products.find((item) => item.id === productId);
    updateLine(key, {
      productId,
      unitCostText: product ? toInputAmount(product.cost_cents) : '0.00',
    });
  };

  const addLine = () => setLines((current) => [...current, emptyLine()]);
  const removeLine = (key: string) => setLines((current) => current.filter((line) => line.key !== key));

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError('');
    if (!supplierName.trim()) {
      setFormError('Indique o fornecedor da compra.');
      return;
    }
    const merged = new Map<string, { product_id: string; quantity: number; unit_cost_cents: number }>();
    for (const line of lines) {
      if (!line.productId) continue;
      const quantity = parseQuantity(line.quantityText);
      if (quantity <= 0) {
        setFormError('As quantidades devem ser maiores que zero.');
        return;
      }
      const unitCost = Math.round(parseAmount(line.unitCostText) * 100);
      const existing = merged.get(line.productId);
      if (existing) {
        existing.quantity += quantity;
        existing.unit_cost_cents = unitCost;
      } else {
        merged.set(line.productId, { product_id: line.productId, quantity, unit_cost_cents: unitCost });
      }
    }
    const items = [...merged.values()];
    if (!items.length) {
      setFormError('Adicione pelo menos um produto à compra.');
      return;
    }
    void (async () => {
      setBusy(true);
      setError('');
      setNotice('');
      try {
        await createPurchase(workspaceId, {
          supplier_name: supplierName.trim(),
          document_number: documentNumber.trim() || undefined,
          purchase_date: purchaseDate || undefined,
          note: note.trim() || undefined,
          items,
        });
        setNotice('Compra registada e stock atualizado.');
        closeForm();
        await load();
      } catch (reason) {
        setFormError(reason instanceof Error ? reason.message : 'Não foi possível registar a compra.');
      } finally {
        setBusy(false);
      }
    })();
  };

  const openDetail = async (purchase: Purchase) => {
    setDetail({ ...purchase, items: [] });
    setDetailLoading(true);
    setDetailError('');
    try {
      setDetail(await getPurchase(workspaceId, purchase.id));
    } catch (reason) {
      setDetailError(reason instanceof Error ? reason.message : 'Não foi possível carregar a compra.');
    } finally {
      setDetailLoading(false);
    }
  };

  return (
    <div className="page-stack">
      <PageHeading
        eyebrow="STOCK"
        title="Compras"
        description="Registe as compras a fornecedores. As entradas atualizam o stock e o custo dos produtos."
        action={<button className="button button--primary" type="button" onClick={() => void openCreate()}><Plus size={17} /> Nova compra</button>}
      />
      {error && <Feedback message={error} />}
      {notice && <Feedback kind="success" message={notice} />}

      {formOpen && <section className="surface-card">
        <div className="section-heading">
          <div>
            <h2>Registar compra</h2>
            <p>Indique o fornecedor e as linhas compradas. Os produtos com controlo de stock são repostos automaticamente.</p>
          </div>
          <button className="button button--subtle" type="button" onClick={closeForm}>Cancelar</button>
        </div>
        {formError && <Feedback message={formError} />}
        {formLoading ? <div className="loading-panel">A carregar produtos…</div> : (
          <form className="form-grid" onSubmit={save}>
            <Field label="Fornecedor" wide>
              <input maxLength={200} onChange={(event) => setSupplierName(event.target.value)} required value={supplierName} />
            </Field>
            <Field label="Documento / fatura">
              <input maxLength={100} onChange={(event) => setDocumentNumber(event.target.value)} value={documentNumber} />
            </Field>
            <Field label="Data da compra">
              <input onChange={(event) => setPurchaseDate(event.target.value)} type="date" value={purchaseDate} />
            </Field>
            <Field label="Nota (opcional)">
              <input maxLength={500} onChange={(event) => setNote(event.target.value)} value={note} />
            </Field>
            <div className="form-field form-field--wide">
              <span>Produtos comprados</span>
              <div className="purchase-lines">
                {lines.map((line) => (
                  <div className="purchase-line" key={line.key}>
                    <label className="form-field">
                      <span>Produto</span>
                      <select onChange={(event) => selectProduct(line.key, event.target.value)} value={line.productId}>
                        <option value="">Selecionar produto…</option>
                        {products.map((product) => (
                          <option key={product.id} value={product.id}>{product.name}{product.code ? ` · ${product.code}` : ''}</option>
                        ))}
                      </select>
                    </label>
                    <label className="form-field">
                      <span>Quantidade</span>
                      <input inputMode="numeric" onChange={(event) => updateLine(line.key, { quantityText: event.target.value })} value={line.quantityText} />
                    </label>
                    <label className="form-field">
                      <span>Custo unitário ({currency})</span>
                      <input inputMode="decimal" onBlur={() => updateLine(line.key, { unitCostText: toInputAmount(Math.round(parseAmount(line.unitCostText) * 100)) })} onChange={(event) => updateLine(line.key, { unitCostText: event.target.value })} value={line.unitCostText} />
                    </label>
                    <button aria-label="Remover linha" className="icon-button icon-button--danger" onClick={() => removeLine(line.key)} title="Remover linha" type="button"><Trash2 size={16} /></button>
                  </div>
                ))}
              </div>
              <div className="purchase-line-actions">
                <button className="button button--subtle" onClick={addLine} type="button"><Plus size={16} /> Adicionar linha</button>
                <strong>Total: {formatMoney(totalCents, currency)}</strong>
              </div>
            </div>
            <div className="form-actions">
              <button className="button button--primary" disabled={busy} type="submit">{busy ? 'A registar…' : 'Registar compra'}</button>
            </div>
          </form>
        )}
      </section>}

      <section className="surface-card">
        <div className="section-heading section-heading--wrap">
          <div><h2>Compras registadas <span className="count-pill">{purchases.length}</span></h2><p>Entradas de stock associadas a fornecedores.</p></div>
          <label className="search-field"><Search size={17} /><input aria-label="Pesquisar compras" onChange={(event) => setSearch(event.target.value)} placeholder="Pesquisar por fornecedor ou documento" value={search} /></label>
        </div>
        {loading ? <div className="loading-panel">A carregar compras…</div> : filtered.length ? (
          <div className="table-scroll">
            <table className="data-table">
              <thead><tr><th>Fornecedor</th><th>Documento</th><th>Data</th><th>Linhas</th><th>Total</th><th><span className="sr-only">Ações</span></th></tr></thead>
              <tbody>
                {filtered.map((purchase) => (
                  <tr key={purchase.id}>
                    <td><span className="table-primary">{purchase.supplier_name}</span><small className="table-secondary">{purchase.created_by_name || 'Utilizador'}</small></td>
                    <td>{purchase.document_number || <span className="table-secondary">Sem documento</span>}</td>
                    <td>{formatPurchaseDate(purchase.purchase_date)}</td>
                    <td>{purchase.item_count}</td>
                    <td>{formatMoney(purchase.total_cents, currency)}</td>
                    <td><div className="table-actions"><button aria-label={`Ver compra de ${purchase.supplier_name}`} className="icon-button" onClick={() => void openDetail(purchase)} title="Ver detalhe" type="button"><Eye size={16} /></button></div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <div className="empty-state"><span><Truck size={20} /></span><strong>{search ? 'Nenhum resultado' : 'Ainda não há compras'}</strong><p>{search ? 'Altere os termos da pesquisa.' : 'Registe a primeira compra para repor stock e atualizar custos.'}</p></div>}
      </section>

      {detail && <div aria-label="Detalhe da compra" aria-modal="true" className="modal-backdrop" onClick={() => setDetail(null)} role="dialog">
        <div className="dialog-card purchase-detail-dialog" onClick={(event) => event.stopPropagation()}>
          <div className="invoice-create-dialog__heading">
            <div><h2>Detalhe da compra</h2><p>{detail.supplier_name}{detail.document_number ? ` · ${detail.document_number}` : ''}</p></div>
            <button aria-label="Fechar" className="icon-button" onClick={() => setDetail(null)} type="button"><X size={17} /></button>
          </div>
          {detailError && <Feedback message={detailError} />}
          <p className="form-hint">{formatPurchaseDate(detail.purchase_date)} · {detail.created_by_name || 'Utilizador'} · {formatDate(detail.created_at)}</p>
          {detailLoading ? <p className="form-hint">A carregar linhas…</p> : detail.items.length ? (
            <div className="table-scroll">
              <table className="data-table">
                <thead><tr><th>Produto</th><th>Qtd.</th><th>Custo</th><th>Total</th></tr></thead>
                <tbody>
                  {detail.items.map((item) => (
                    <tr key={item.id}>
                      <td><span className="table-primary">{item.product_name}</span><small className="table-secondary">{item.product_code || 'Sem código'}</small></td>
                      <td>{item.quantity}</td>
                      <td>{formatMoney(item.unit_cost_cents, currency)}</td>
                      <td>{formatMoney(item.line_total_cents, currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="form-hint">Esta compra não tem linhas.</p>}
          <div className="purchase-detail-total"><span>Total</span><strong>{formatMoney(detail.total_cents, currency)}</strong></div>
          {detail.note && <p className="form-hint">Nota: {detail.note}</p>}
        </div>
      </div>}
    </div>
  );
}

function Field({ label, wide = false, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return <label className={`form-field${wide ? ' form-field--wide' : ''}`}><span>{label}</span>{children}</label>;
}
