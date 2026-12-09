import { Fragment, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Boxes, Camera, ChevronLeft, ChevronRight, Edit3, History, ImagePlus, PackagePlus, Plus, Search, Star, Tags, Trash2, Upload, X } from 'lucide-react';
import { adjustStock, createProduct, deactivateProduct, deleteProductImage, listProductImages, listProductHistory, listProducts, setProductImageCover, updateProduct, uploadProductImages, type Product, type ProductHistoryEntry, type ProductImage, type ProductInput } from '../../api/psMobile';
import { Feedback, formatDate, formatMoney, PageHeading } from '../../components/feedback/Feedback';
import { mediaUrl } from '../../api/client';
import { CategoriesModal } from '../catalog/CategoriesModal';
import { CategorySelect } from '../catalog/CategorySelect';

const newProduct = (): ProductInput => ({
  kind: 'product',
  name: '',
  code: '',
  price_cents: 0,
  cost_cents: 0,
  track_stock: true,
  min_stock: 0,
  initial_stock: 0,
  pinned: false,
  tax_code: 'NOR',
  tax_percentage_bps: 1400,
  tax_exemption_code: '',
});

const PAGE_SIZE = 3;
const toInputAmount = (cents?: number | null) => ((cents ?? 0) / 100).toFixed(2);
const toCountText = (value?: number | null) => String(value ?? 0);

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
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
};

const parseCount = (value: string) => {
  const parsed = normalizeNumber(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
};

const historyActionLabels: Record<string, string> = {
  'product.created': 'Produto criado',
  'product.updated': 'Produto atualizado',
  'product.pinned': 'Destacado em venda rápida',
  'product.unpinned': 'Removido da venda rápida',
  'product.deactivated': 'Produto desativado',
  'product.stock_adjusted': 'Stock ajustado',
};

export function ProductsPage({
  workspaceId,
  currency,
  canManage,
}: {
  workspaceId: string;
  currency: string;
  canManage: boolean;
}) {
  const [products, setProducts] = useState<Product[]>([]);
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [reloadKey, setReloadKey] = useState(0);
  const [editing, setEditing] = useState<Product | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<ProductInput>(newProduct());
  const [priceText, setPriceText] = useState(() => toInputAmount(newProduct().price_cents));
  const [costText, setCostText] = useState(() => toInputAmount(newProduct().cost_cents));
  const [taxText, setTaxText] = useState(() => toInputAmount(newProduct().tax_percentage_bps));
  const [minStockText, setMinStockText] = useState(() => toCountText(newProduct().min_stock));
  const [initialStockText, setInitialStockText] = useState(() => toCountText(newProduct().initial_stock));
  const [selectedImages, setSelectedImages] = useState<File[]>([]);
  const [existingImages, setExistingImages] = useState<ProductImage[]>([]);
  const [historyProduct, setHistoryProduct] = useState<Product | null>(null);
  const [history, setHistory] = useState<ProductHistoryEntry[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [stockProduct, setStockProduct] = useState<Product | null>(null);
  const [stockMode, setStockMode] = useState<'in' | 'out' | 'set'>('in');
  const [stockQtyText, setStockQtyText] = useState('0');
  const [stockNote, setStockNote] = useState('');
  const [stockError, setStockError] = useState('');
  const [stockBusy, setStockBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const selectedPreviews = useMemo(() => selectedImages.map((file) => ({ file, url: URL.createObjectURL(file) })), [selectedImages]);
  useEffect(() => () => selectedPreviews.forEach(({ url }) => URL.revokeObjectURL(url)), [selectedPreviews]);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timeout);
  }, [search]);

  useEffect(() => {
    let active = true;
    setError('');
    setLoading(true);
    listProducts(workspaceId, { page, perPage: PAGE_SIZE, q: debouncedSearch, category: categoryFilter })
      .then((result) => {
        if (!active) return;
        if (!result.items.length && result.total > 0 && page > 1) {
          setPage(page - 1);
          return;
        }
        setProducts(result.items);
        setTotal(result.total);
      })
      .catch((reason) => {
        if (!active) return;
        setProducts([]);
        setTotal(0);
        setError(reason instanceof Error ? reason.message : 'Não foi possível carregar o catálogo.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [workspaceId, page, debouncedSearch, categoryFilter, reloadKey]);

  useEffect(() => {
    if (!historyProduct) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setHistoryProduct(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [historyProduct]);

  useEffect(() => {
    if (!stockProduct) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setStockProduct(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [stockProduct]);

  const grouped = useMemo(() => {
    const groups = new Map<string, { id: string | null; name: string; items: Product[] }>();
    for (const product of products) {
      const key = product.category_id ?? '__none__';
      const group = groups.get(key) ?? { id: product.category_id, name: product.category_name ?? 'Sem categoria', items: [] };
      group.items.push(product);
      groups.set(key, group);
    }
    return [...groups.values()].sort((a, b) => {
      if (!a.id) return 1;
      if (!b.id) return -1;
      return a.name.localeCompare(b.name, 'pt');
    });
  }, [products]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const firstItem = total ? (page - 1) * PAGE_SIZE + 1 : 0;
  const lastItem = Math.min(page * PAGE_SIZE, total);

  const stockCurrent = stockProduct?.stock_quantity ?? 0;
  const stockTyped = normalizeNumber(stockQtyText);
  const stockQty = Number.isFinite(stockTyped) ? Math.floor(stockTyped) : 0;
  const stockPreview = stockMode === 'in' ? stockCurrent + stockQty : stockMode === 'out' ? stockCurrent - stockQty : stockQty;

  const resetForm = () => {
    const fresh = newProduct();
    setEditing(null);
    setForm(fresh);
    setPriceText(toInputAmount(fresh.price_cents));
    setCostText(toInputAmount(fresh.cost_cents));
    setTaxText(toInputAmount(fresh.tax_percentage_bps));
    setMinStockText(toCountText(fresh.min_stock));
    setInitialStockText(toCountText(fresh.initial_stock));
    setSelectedImages([]);
    setExistingImages([]);
  };

  const startCreate = () => {
    resetForm();
    setError('');
    setNotice('');
    setFormOpen(true);
  };

  const closeForm = () => {
    resetForm();
    setFormOpen(false);
    setError('');
  };

  const startEdit = (product: Product) => {
    resetForm();
    setEditing(product);
    setFormOpen(true);
    setForm({
      name: product.name,
      code: product.code || '',
      category_id: product.category_id || undefined,
      price_cents: product.price_cents,
      cost_cents: product.cost_cents ?? 0,
      track_stock: product.track_stock ?? false,
      min_stock: product.min_stock ?? 0,
      initial_stock: 0,
      pinned: product.pinned,
      tax_code: product.tax_code,
      tax_percentage_bps: product.tax_percentage_bps,
      tax_exemption_code: product.tax_exemption_code || '',
    });
    setPriceText(toInputAmount(product.price_cents));
    setCostText(toInputAmount(product.cost_cents));
    setTaxText(toInputAmount(product.tax_percentage_bps));
    setMinStockText(toCountText(product.min_stock));
    setInitialStockText('0');
    setSelectedImages([]);
    void listProductImages(workspaceId, product.id)
      .then(setExistingImages)
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : 'Não foi possível carregar as imagens do produto.'));
    setError('');
    setNotice('');
  };

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void (async () => {
      setBusy(true);
      setError('');
      setNotice('');
      try {
        const payload = {
          ...form,
          name: form.name.trim(),
          code: form.code?.trim() || undefined,
          tax_exemption_code: form.tax_exemption_code?.trim() || undefined,
        };
        const saved = editing
          ? await updateProduct(workspaceId, editing.id, payload)
          : await createProduct(workspaceId, payload);
        if (selectedImages.length) {
          await uploadProductImages(workspaceId, saved.id, selectedImages);
        }
        setNotice(editing ? 'Produto atualizado.' : 'Produto adicionado ao catálogo.');
        closeForm();
        setReloadKey((key) => key + 1);
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : 'Não foi possível guardar o produto.');
      } finally {
        setBusy(false);
      }
    })();
  };

  const addImages = (files: FileList | null) => {
    if (!files) return;
    const additions = Array.from(files);
    if (existingImages.length + selectedImages.length + additions.length > 8) {
      setError('Cada produto pode ter no máximo 8 imagens.');
      return;
    }
    setError('');
    setSelectedImages((current) => [...current, ...additions]);
  };

  const removeProductImage = async (image: ProductImage) => {
    if (!editing) return;
    setError('');
    try {
      await deleteProductImage(workspaceId, editing.id, image.id);
      setExistingImages(await listProductImages(workspaceId, editing.id));
      setNotice('Imagem removida.');
      setReloadKey((key) => key + 1);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível remover a imagem.');
    }
  };

  const makeCover = async (image: ProductImage) => {
    if (!editing) return;
    setError('');
    try {
      await setProductImageCover(workspaceId, editing.id, image.id);
      setExistingImages(await listProductImages(workspaceId, editing.id));
      setNotice('Imagem de capa atualizada.');
      setReloadKey((key) => key + 1);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível atualizar a capa.');
    }
  };

  const archive = async (product: Product) => {
    if (!window.confirm(`Desativar “${product.name}”? O histórico de vendas será preservado.`)) return;
    setError('');
    setNotice('');
    try {
      await deactivateProduct(workspaceId, product.id);
      setNotice('Produto desativado; o histórico de vendas foi mantido.');
      setReloadKey((key) => key + 1);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível desativar o produto.');
    }
  };

  const openStock = (product: Product) => {
    setStockProduct(product);
    setStockMode('in');
    setStockQtyText('0');
    setStockNote('');
    setStockError('');
    setError('');
    setNotice('');
  };

  const closeStock = () => {
    setStockProduct(null);
    setStockQtyText('0');
    setStockNote('');
    setStockError('');
  };

  const submitStock = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!stockProduct) return;
    const current = stockProduct.stock_quantity ?? 0;
    const parsed = normalizeNumber(stockQtyText);
    const qty = Number.isFinite(parsed) ? Math.floor(parsed) : Number.NaN;
    if (!Number.isFinite(qty) || qty < 0) {
      setStockError('Indique uma quantidade válida.');
      return;
    }
    if (stockMode !== 'set' && qty <= 0) {
      setStockError('Indique uma quantidade maior que zero.');
      return;
    }
    const delta = stockMode === 'in' ? qty : stockMode === 'out' ? -qty : qty - current;
    if (delta === 0) {
      setStockError('O stock já corresponde a esse valor.');
      return;
    }
    if (current + delta < 0) {
      setStockError('Não há stock suficiente para esta saída.');
      return;
    }
    void (async () => {
      setStockBusy(true);
      setStockError('');
      setNotice('');
      try {
        const updated = await adjustStock(workspaceId, stockProduct.id, {
          delta,
          reason: stockMode === 'in' ? 'purchase' : 'adjustment',
          note: stockNote.trim() || undefined,
        });
        setProducts((items) => items.map((item) => (item.id === updated.id ? updated : item)));
        setNotice(`Stock de ${updated.name} atualizado para ${updated.stock_quantity ?? 0} un.`);
        closeStock();
      } catch (reason) {
        setStockError(reason instanceof Error ? reason.message : 'Não foi possível ajustar o stock.');
      } finally {
        setStockBusy(false);
      }
    })();
  };

  const setField = <K extends keyof ProductInput>(key: K, value: ProductInput[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const openHistory = async (product: Product) => {
    setHistoryProduct(product);
    setHistory([]);
    setHistoryLoading(true);
    setError('');
    try {
      setHistory(await listProductHistory(workspaceId, product.id));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível carregar o histórico.');
    } finally {
      setHistoryLoading(false);
    }
  };

  const historyDetails = (entry: ProductHistoryEntry) => {
    const details = entry.details;
    const lines: string[] = [];
    if (typeof details.name === 'string') lines.push(`Nome: ${details.name}`);
    if (typeof details.price_cents === 'number') lines.push(`Preço: ${formatMoney(details.price_cents, currency)}`);
    if (typeof details.initial_stock === 'number' && details.initial_stock > 0) lines.push(`Stock inicial: ${details.initial_stock}`);
    if (typeof details.delta === 'number') lines.push(`Variação: ${details.delta > 0 ? '+' : ''}${details.delta} un.`);
    if (typeof details.stock_quantity === 'number') lines.push(`Stock final: ${details.stock_quantity}`);
    return lines;
  };

  return (
    <div className="page-stack">
      <PageHeading
        eyebrow="CATÁLOGO"
        title="Produtos"
        description="Gerencie preços, impostos e níveis de stock usados nas vendas."
        action={canManage ? <button className="button button--primary" type="button" onClick={startCreate}><Plus size={17} /> Novo produto</button> : undefined}
      />
      {error && <Feedback message={error} />}
      {notice && <Feedback kind="success" message={notice} />}

      {canManage && formOpen && <section className="surface-card product-editor">
        <div className="section-heading">
          <div>
            <h2>{editing ? 'Editar produto' : 'Adicionar ao catálogo'}</h2>
            <p>Os valores são guardados no PS-Mobile e utilizados no cálculo das vendas.</p>
          </div>
          <button className="button button--subtle" type="button" onClick={closeForm}>{editing ? 'Cancelar edição' : 'Cancelar'}</button>
        </div>
        <form className="form-grid" onSubmit={save}>
          <div className="form-field form-field--wide product-image-editor">
            <span>Imagens do produto</span>
            <p className="form-hint">Adicione até 8 fotografias. A primeira imagem fica como capa e aparece no catálogo e nas vendas.</p>
            <div className="product-image-actions">
              <label className="button button--subtle"><ImagePlus size={16} /> Escolher do dispositivo<input accept="image/jpeg,image/png,image/webp" className="sr-only" multiple onChange={(event) => { addImages(event.target.files); event.currentTarget.value = ''; }} type="file" /></label>
              <label className="button button--subtle"><Camera size={16} /> Tirar fotografia<input accept="image/*" capture="environment" className="sr-only" onChange={(event) => { addImages(event.target.files); event.currentTarget.value = ''; }} type="file" /></label>
            </div>
            {(existingImages.length > 0 || selectedPreviews.length > 0) && (
              <div className="product-image-grid">
                {existingImages.map((image) => (
                  <div className={`product-image-tile${image.position === 0 ? ' product-image-tile--cover' : ''}`} key={image.id}>
                    <img alt={image.position === 0 ? 'Imagem de capa do produto' : 'Imagem do produto'} src={mediaUrl(image.url) || undefined} />
                    {image.position === 0 && <span className="product-image-cover-label">Capa</span>}
                    <div className="product-image-tile__actions">
                      {image.position !== 0 && <button aria-label="Definir como capa" className="icon-button" onClick={() => void makeCover(image)} title="Definir como capa" type="button"><Star size={14} /></button>}
                      <button aria-label="Remover imagem" className="icon-button icon-button--danger" onClick={() => void removeProductImage(image)} title="Remover imagem" type="button"><Trash2 size={14} /></button>
                    </div>
                  </div>
                ))}
                {selectedPreviews.map(({ file, url }, index) => (
                  <div className="product-image-tile product-image-tile--pending" key={`${file.name}-${file.lastModified}-${index}`}>
                    <img alt={`Pré-visualização: ${file.name}`} src={url} />
                    <button aria-label={`Remover ${file.name}`} className="icon-button icon-button--danger" onClick={() => setSelectedImages((current) => current.filter((_, itemIndex) => itemIndex !== index))} title="Remover imagem" type="button"><Trash2 size={14} /></button>
                    <span className="product-image-pending-label">Por carregar</span>
                  </div>
                ))}
              </div>
            )}
          </div>
          <Field label="Nome do produto" wide>
            <input maxLength={200} onChange={(event) => setField('name', event.target.value)} required value={form.name} />
          </Field>
          <Field label="Código / referência">
            <input maxLength={64} onChange={(event) => setField('code', event.target.value)} value={form.code || ''} />
          </Field>
          <div className="form-field">
            <span>Categoria</span>
            <CategorySelect
              ariaLabel="Categoria do produto"
              leadingOptions={[{ value: '', label: 'Sem categoria' }]}
              onChange={(value) => setField('category_id', value || undefined)}
              value={form.category_id || ''}
              valueLabel={editing?.category_name}
              workspaceId={workspaceId}
            />
          </div>
          <Field label={`Preço (${currency})`}>
            <input inputMode="decimal" onChange={(event) => { setPriceText(event.target.value); setField('price_cents', Math.round(parseAmount(event.target.value) * 100)); }} onBlur={() => setPriceText(toInputAmount(form.price_cents))} required type="text" value={priceText} />
          </Field>
          <Field label={`preço de Compra (${currency})`}>
            <input inputMode="decimal" onChange={(event) => { setCostText(event.target.value); setField('cost_cents', Math.round(parseAmount(event.target.value) * 100)); }} onBlur={() => setCostText(toInputAmount(form.cost_cents))} type="text" value={costText} />
          </Field>
          <Field label="Código fiscal">
            <select onChange={(event) => setField('tax_code', event.target.value)} value={form.tax_code}>
              <option value="NOR">NOR — Tributação normal</option>
              <option value="NS">NS — Não sujeito</option>
              <option value="ISE">ISE — Isento</option>
            </select>
          </Field>
          <Field label="IVA (%)">
            <input inputMode="decimal" onChange={(event) => { setTaxText(event.target.value); setField('tax_percentage_bps', Math.round(parseAmount(event.target.value) * 100)); }} onBlur={() => setTaxText(toInputAmount(form.tax_percentage_bps))} type="text" value={taxText} />
          </Field>
          <Field label="Stock mínimo">
            <input inputMode="numeric" onChange={(event) => { setMinStockText(event.target.value); setField('min_stock', parseCount(event.target.value)); }} onBlur={() => setMinStockText(toCountText(form.min_stock))} type="text" value={minStockText} />
          </Field>
          {!editing && <Field label="Stock inicial">
            <input inputMode="numeric" onChange={(event) => { setInitialStockText(event.target.value); setField('initial_stock', parseCount(event.target.value)); }} onBlur={() => setInitialStockText(toCountText(form.initial_stock))} type="text" value={initialStockText} />
          </Field>}
          <label className="check-field"><input checked={form.track_stock} onChange={(event) => setField('track_stock', event.target.checked)} type="checkbox" /> Controlar stock</label>
          <label className="check-field"><input checked={form.pinned} onChange={(event) => setField('pinned', event.target.checked)} type="checkbox" /> Destacar em venda rápida</label>
          <div className="form-actions">
            <button className="button button--primary" disabled={busy} type="submit">{busy ? 'A guardar…' : editing ? 'Guardar alterações' : 'Adicionar produto'}</button>
          </div>
        </form>
      </section>}

      <section className="surface-card">
        <div className="section-heading section-heading--wrap">
          <div><h2>Catálogo ativo <span className="count-pill">{total}</span></h2><p>Produtos disponíveis para registo de vendas.</p></div>
          <div className="catalog-toolbar">
            <CategorySelect
              ariaLabel="Filtrar por categoria"
              leadingOptions={[{ value: 'all', label: 'Todas as categorias' }, { value: 'none', label: 'Sem categoria' }]}
              onChange={(value) => { setCategoryFilter(value); setPage(1); }}
              placeholder="Todas as categorias"
              value={categoryFilter}
              workspaceId={workspaceId}
            />
            {canManage && <button className="button button--subtle" onClick={() => setCategoriesOpen(true)} type="button"><Tags size={16} /> Categorias</button>}
            <label className="search-field"><Search size={17} /><input aria-label="Pesquisar produtos" onChange={(event) => setSearch(event.target.value)} placeholder="Pesquisar por nome ou código" value={search} /></label>
          </div>
        </div>
        {loading ? <div className="loading-panel">A carregar produtos…</div> : products.length ? (
          <>
          <div className="table-scroll">
            <table className="data-table">
              <thead><tr><th>Produto</th><th>Preço</th><th>IVA</th><th>Stock</th><th>Estado</th>{canManage && <th><span className="sr-only">Ações</span></th>}</tr></thead>
              <tbody>
                {grouped.map((group) => (
                  <Fragment key={group.id ?? '__none__'}>
                    <tr className="category-group-row">
                      <td colSpan={canManage ? 6 : 5}><span><strong>{group.name}</strong><small>{group.items.length} {group.items.length === 1 ? 'item' : 'itens'}{total > PAGE_SIZE ? ' nesta página' : ''}</small></span></td>
                    </tr>
                    {group.items.map((product) => {
                      const low = product.track_stock === true && (product.stock_quantity ?? 0) <= (product.min_stock ?? 0);
                      return (
                        <tr key={product.id}>
                          <td><span className="product-table-identity">{product.cover_url ? <img alt="" src={mediaUrl(product.cover_url) || undefined} /> : <span className="product-table-placeholder"><Boxes size={16} /></span>}<span><span className="table-primary">{product.name}</span><small className="table-secondary">{product.code || 'Sem código'}{product.image_count > 0 ? ` · ${product.image_count} ${product.image_count === 1 ? 'imagem' : 'imagens'}` : ''}</small></span></span></td>
                          <td>{formatMoney(product.price_cents, currency)}</td>
                          <td>{product.tax_percentage_bps / 100}% · {product.tax_code}</td>
                          <td>{product.track_stock ? <span className={`status-pill${low ? ' status-pill--warning' : ' status-pill--success'}`}>{product.stock_quantity ?? 0} un.</span> : <span className="status-pill">Sem controlo</span>}</td>
                          <td>{product.pinned ? <span className="status-pill status-pill--blue">Venda rápida</span> : <span className="table-secondary">Normal</span>}</td>
                          {canManage && <td><div className="table-actions">{product.track_stock && <button aria-label={`Ajustar stock de ${product.name}`} className="icon-button" onClick={() => openStock(product)} title="Ajustar stock" type="button"><PackagePlus size={16} /></button>}<button aria-label={`Histórico de ${product.name}`} className="icon-button" onClick={() => void openHistory(product)} title="Histórico" type="button"><History size={16} /></button><button className="icon-button" onClick={() => startEdit(product)} title={`Editar ${product.name}`} type="button"><Edit3 size={16} /></button><button className="icon-button icon-button--danger" onClick={() => void archive(product)} title={`Desativar ${product.name}`} type="button"><Trash2 size={16} /></button></div></td>}
                        </tr>
                      );
                    })}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
          <div className="catalog-pagination">
            <span>A mostrar {firstItem}–{lastItem} de {total}</span>
            <div className="catalog-pagination__actions">
              <button aria-label="Página anterior" className="button button--subtle" disabled={loading || page <= 1} onClick={() => setPage((current) => Math.max(1, current - 1))} type="button"><ChevronLeft size={15} /></button>
              <span>Página {page} de {totalPages}</span>
              <button aria-label="Página seguinte" className="button button--subtle" disabled={loading || page >= totalPages} onClick={() => setPage((current) => current + 1)} type="button"><ChevronRight size={15} /></button>
            </div>
          </div>
          </>
        ) : <div className="empty-state"><span><Boxes size={20} /></span><strong>{debouncedSearch || categoryFilter !== 'all' ? 'Nenhum resultado' : 'O catálogo está vazio'}</strong><p>{debouncedSearch || categoryFilter !== 'all' ? 'Altere os termos ou filtros.' : 'Adicione o primeiro produto para começar a registar vendas.'}</p></div>}
      </section>

      {categoriesOpen && <CategoriesModal
        workspaceId={workspaceId}
        onClose={() => setCategoriesOpen(false)}
        onChanged={() => { setReloadKey((key) => key + 1); }}
      />}

      {historyProduct && <div aria-label={`Histórico de ${historyProduct.name}`} aria-modal="true" className="modal-backdrop" onClick={() => setHistoryProduct(null)} role="dialog">
        <div className="dialog-card product-history-dialog" onClick={(event) => event.stopPropagation()}>
          <div className="invoice-create-dialog__heading">
            <div><h2>Histórico do produto</h2><p>{historyProduct.name}</p></div>
            <button aria-label="Fechar" className="icon-button" onClick={() => setHistoryProduct(null)} type="button"><X size={17} /></button>
          </div>
          {historyLoading ? <p className="form-hint">A carregar histórico…</p> : history.length ? (
            <div className="product-history-list">
              {history.map((entry) => (
                <div className="product-history-item" key={entry.id}>
                  <span className="product-history-item__dot" />
                  <div>
                    <strong>{historyActionLabels[entry.action] || entry.action}</strong>
                    <span>{entry.actor_name || 'Utilizador'} · {formatDate(entry.created_at)}</span>
                    {historyDetails(entry).map((line) => <small key={line}>{line}</small>)}
                  </div>
                </div>
              ))}
            </div>
          ) : <p className="form-hint">Ainda não há ações registadas para este produto.</p>}
        </div>
      </div>}

      {stockProduct && <div aria-label={`Ajustar stock de ${stockProduct.name}`} aria-modal="true" className="modal-backdrop" onClick={closeStock} role="dialog">
        <div className="dialog-card" onClick={(event) => event.stopPropagation()}>
          <div className="invoice-create-dialog__heading">
            <div><h2>Ajustar stock</h2><p>{stockProduct.name} · {stockCurrent} un. em stock</p></div>
            <button aria-label="Fechar" className="icon-button" onClick={closeStock} type="button"><X size={17} /></button>
          </div>
          {stockError && <Feedback message={stockError} />}
          <form className="form-grid form-grid--compact" onSubmit={submitStock}>
            <Field label="Operação" wide>
              <select onChange={(event) => setStockMode(event.target.value as 'in' | 'out' | 'set')} value={stockMode}>
                <option value="in">Entrada (compra)</option>
                <option value="out">Saída</option>
                <option value="set">Acerto por contagem</option>
              </select>
            </Field>
            <Field label={stockMode === 'set' ? 'Stock final (un.)' : 'Quantidade (un.)'}>
              <input inputMode="numeric" onChange={(event) => setStockQtyText(event.target.value)} type="text" value={stockQtyText} />
            </Field>
            <Field label="Nota (opcional)">
              <input maxLength={200} onChange={(event) => setStockNote(event.target.value)} value={stockNote} />
            </Field>
            <p className="form-hint form-field--wide">Stock final previsto: {stockPreview} un.</p>
            <div className="form-actions">
              <button className="button button--subtle" onClick={closeStock} type="button">Cancelar</button>
              <button className="button button--primary" disabled={stockBusy} type="submit">{stockBusy ? 'A ajustar…' : 'Confirmar ajuste'}</button>
            </div>
          </form>
        </div>
      </div>}
    </div>
  );
}

function Field({ label, wide = false, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return <label className={`form-field${wide ? ' form-field--wide' : ''}`}><span>{label}</span>{children}</label>;
}
