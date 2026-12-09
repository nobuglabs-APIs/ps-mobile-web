import { Fragment, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, Edit3, Plus, Search, Tags, Trash2, Wrench } from 'lucide-react';
import {
  createService,
  deactivateService,
  listServices,
  updateService,
  type Service,
  type ServiceInput,
} from '../../api/psMobile';
import { Feedback, formatDate, formatMoney, PageHeading } from '../../components/feedback/Feedback';
import { CategoriesModal } from '../catalog/CategoriesModal';
import { CategorySelect } from '../catalog/CategorySelect';

const newService = (): ServiceInput => ({
  name: '',
  code: '',
  price_cents: 0,
  tax_code: 'NOR',
  tax_percentage_bps: 1400,
  tax_exemption_code: '',
});

const PAGE_SIZE = 25;
const toInputAmount = (value: number) => (value / 100).toFixed(2);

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

export function ServicesPage({
  workspaceId,
  currency,
  canManage,
}: {
  workspaceId: string;
  currency: string;
  canManage: boolean;
}) {
  const [services, setServices] = useState<Service[]>([]);
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [reloadKey, setReloadKey] = useState(0);
  const [editing, setEditing] = useState<Service | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<ServiceInput>(newService());
  const [priceText, setPriceText] = useState(() => toInputAmount(newService().price_cents));
  const [taxText, setTaxText] = useState(() => toInputAmount(newService().tax_percentage_bps));
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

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
    listServices(workspaceId, { page, perPage: PAGE_SIZE, q: debouncedSearch, category: categoryFilter })
      .then((result) => {
        if (!active) return;
        if (!result.items.length && result.total > 0 && page > 1) {
          setPage(page - 1);
          return;
        }
        setServices(result.items);
        setTotal(result.total);
      })
      .catch((reason) => {
        if (!active) return;
        setServices([]);
        setTotal(0);
        setError(reason instanceof Error ? reason.message : 'Não foi possível carregar os serviços.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [workspaceId, page, debouncedSearch, categoryFilter, reloadKey]);

  const grouped = useMemo(() => {
    const groups = new Map<string, { id: string | null; name: string; items: Service[] }>();
    for (const service of services) {
      const key = service.category_id ?? '__none__';
      const group = groups.get(key) ?? { id: service.category_id, name: service.category_name ?? 'Sem categoria', items: [] };
      group.items.push(service);
      groups.set(key, group);
    }
    return [...groups.values()].sort((a, b) => {
      if (!a.id) return 1;
      if (!b.id) return -1;
      return a.name.localeCompare(b.name, 'pt');
    });
  }, [services]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const firstItem = total ? (page - 1) * PAGE_SIZE + 1 : 0;
  const lastItem = Math.min(page * PAGE_SIZE, total);

  const resetForm = () => {
    const fresh = newService();
    setEditing(null);
    setForm(fresh);
    setPriceText(toInputAmount(fresh.price_cents));
    setTaxText(toInputAmount(fresh.tax_percentage_bps));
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

  const startEdit = (service: Service) => {
    resetForm();
    setEditing(service);
    setFormOpen(true);
    setForm({
      name: service.name,
      code: service.code || '',
      category_id: service.category_id || undefined,
      price_cents: service.price_cents,
      tax_code: service.tax_code,
      tax_percentage_bps: service.tax_percentage_bps,
      tax_exemption_code: service.tax_exemption_code || '',
    });
    setPriceText(toInputAmount(service.price_cents));
    setTaxText(toInputAmount(service.tax_percentage_bps));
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
        if (editing) await updateService(workspaceId, editing.id, payload);
        else await createService(workspaceId, payload);
        setNotice(editing ? 'Serviço atualizado.' : 'Serviço adicionado ao catálogo.');
        closeForm();
        setReloadKey((key) => key + 1);
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : 'Não foi possível guardar o serviço.');
      } finally {
        setBusy(false);
      }
    })();
  };

  const archive = async (service: Service) => {
    if (!window.confirm(`Desativar “${service.name}”? O histórico de vendas será preservado.`)) return;
    setError('');
    setNotice('');
    try {
      await deactivateService(workspaceId, service.id);
      setNotice('Serviço desativado; o histórico de vendas foi mantido.');
      setReloadKey((key) => key + 1);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível desativar o serviço.');
    }
  };

  const setField = <K extends keyof ServiceInput>(key: K, value: ServiceInput[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  return (
    <div className="page-stack">
      <PageHeading
        eyebrow="CATÁLOGO"
        title="Serviços"
        description="Gerencie os preços e impostos dos serviços que podem ser faturados nas vendas."
        action={canManage ? <button className="button button--primary" type="button" onClick={startCreate}><Plus size={17} /> Novo serviço</button> : undefined}
      />
      {error && <Feedback message={error} />}
      {notice && <Feedback kind="success" message={notice} />}

      {canManage && formOpen && <section className="surface-card product-editor">
        <div className="section-heading">
          <div>
            <h2>{editing ? 'Editar serviço' : 'Adicionar serviço'}</h2>
            <p>Os valores são guardados no PS-Mobile e utilizados no cálculo das vendas.</p>
          </div>
          <button className="button button--subtle" type="button" onClick={closeForm}>{editing ? 'Cancelar edição' : 'Cancelar'}</button>
        </div>
        <form className="form-grid" onSubmit={save}>
          <Field label="Nome do serviço" wide>
            <input maxLength={200} onChange={(event) => setField('name', event.target.value)} required value={form.name} />
          </Field>
          <Field label="Código / referência">
            <input maxLength={64} onChange={(event) => setField('code', event.target.value)} value={form.code || ''} />
          </Field>
          <div className="form-field">
            <span>Categoria</span>
            <CategorySelect
              ariaLabel="Categoria do serviço"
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
          <Field label="Código de isenção">
            <input maxLength={10} onChange={(event) => setField('tax_exemption_code', event.target.value)} value={form.tax_exemption_code || ''} />
          </Field>
          <div className="form-actions">
            <button className="button button--primary" disabled={busy} type="submit">{busy ? 'A guardar…' : editing ? 'Guardar alterações' : 'Adicionar serviço'}</button>
          </div>
        </form>
      </section>}

      <section className="surface-card">
        <div className="section-heading section-heading--wrap">
          <div><h2>Catálogo ativo <span className="count-pill">{total}</span></h2><p>Serviços disponíveis para registo de vendas.</p></div>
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
            <label className="search-field"><Search size={17} /><input aria-label="Pesquisar serviços" onChange={(event) => setSearch(event.target.value)} placeholder="Pesquisar por nome ou código" value={search} /></label>
          </div>
        </div>
        {loading ? <div className="loading-panel">A carregar serviços…</div> : services.length ? (
          <>
          <div className="table-scroll">
            <table className="data-table">
              <thead><tr><th>Serviço</th><th>Preço</th><th>IVA</th><th>Criado</th>{canManage && <th><span className="sr-only">Ações</span></th>}</tr></thead>
              <tbody>
                {grouped.map((group) => (
                  <Fragment key={group.id ?? '__none__'}>
                    <tr className="category-group-row">
                      <td colSpan={canManage ? 5 : 4}><span><strong>{group.name}</strong><small>{group.items.length} {group.items.length === 1 ? 'item' : 'itens'}{total > PAGE_SIZE ? ' nesta página' : ''}</small></span></td>
                    </tr>
                    {group.items.map((service) => (
                      <tr key={service.id}>
                        <td><span className="product-table-identity"><span className="product-table-placeholder"><Wrench size={16} /></span><span><span className="table-primary">{service.name}</span><small className="table-secondary">{service.code || 'Sem código'}</small></span></span></td>
                        <td>{formatMoney(service.price_cents, currency)}</td>
                        <td>{service.tax_percentage_bps / 100}% · {service.tax_code}</td>
                        <td>{formatDate(service.created_at)}</td>
                        {canManage && <td><div className="table-actions"><button className="icon-button" onClick={() => startEdit(service)} title={`Editar ${service.name}`} type="button"><Edit3 size={16} /></button><button className="icon-button icon-button--danger" onClick={() => void archive(service)} title={`Desativar ${service.name}`} type="button"><Trash2 size={16} /></button></div></td>}
                      </tr>
                    ))}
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
        ) : <div className="empty-state"><span><Wrench size={20} /></span><strong>{debouncedSearch || categoryFilter !== 'all' ? 'Nenhum resultado' : 'O catálogo está vazio'}</strong><p>{debouncedSearch || categoryFilter !== 'all' ? 'Altere os termos ou filtros.' : 'Adicione o primeiro serviço para o incluir nas vendas.'}</p></div>}
      </section>

      {categoriesOpen && <CategoriesModal
        workspaceId={workspaceId}
        onClose={() => setCategoriesOpen(false)}
        onChanged={() => { setReloadKey((key) => key + 1); }}
      />}
    </div>
  );
}

function Field({ label, wide = false, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return <label className={`form-field${wide ? ' form-field--wide' : ''}`}><span>{label}</span>{children}</label>;
}
