import { useEffect, useState, type FormEvent } from 'react';
import { Check, ChevronLeft, ChevronRight, Edit3, Plus, Search, Tags, Trash2, X } from 'lucide-react';
import {
  createCategory,
  deleteCategory,
  listCategories,
  updateCategory,
  type Category,
} from '../../api/psMobile';
import { Feedback } from '../../components/feedback/Feedback';

const PAGE_SIZE = 10;

export function CategoriesModal({
  workspaceId,
  onClose,
  onChanged,
}: {
  workspaceId: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [searchText, setSearchText] = useState('');
  const [query, setQuery] = useState('');
  const [name, setName] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    void listCategories(workspaceId, query, page, PAGE_SIZE)
      .then((result) => {
        if (!active) return;
        setCategories(result.items);
        setTotal(result.total);
      })
      .catch((reason: unknown) => {
        if (!active) return;
        setError(reason instanceof Error ? reason.message : 'Não foi possível carregar as categorias.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [workspaceId, query, page, reloadKey]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setPage(1);
      setQuery(searchText.trim());
    }, searchText ? 250 : 0);
    return () => window.clearTimeout(timer);
  }, [searchText]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const reload = () => setReloadKey((current) => current + 1);

  const create = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = name.trim();
    if (!value) return;
    void (async () => {
      setBusy(true);
      setError('');
      try {
        await createCategory(workspaceId, { name: value });
        setName('');
        setSearchText('');
        setQuery('');
        setPage(1);
        reload();
        onChanged();
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : 'Não foi possível criar a categoria.');
      } finally {
        setBusy(false);
      }
    })();
  };

  const startRename = (category: Category) => {
    setRenamingId(category.id);
    setRenameText(category.name);
    setError('');
  };

  const rename = (event: FormEvent<HTMLFormElement>, category: Category) => {
    event.preventDefault();
    const value = renameText.trim();
    if (!value) return;
    void (async () => {
      setBusy(true);
      setError('');
      try {
        await updateCategory(workspaceId, category.id, { name: value });
        setRenamingId(null);
        reload();
        onChanged();
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : 'Não foi possível renomear a categoria.');
      } finally {
        setBusy(false);
      }
    })();
  };

  const remove = (category: Category) => {
    if (!window.confirm(`Eliminar a categoria “${category.name}”? Os itens associados ficam sem categoria.`)) return;
    void (async () => {
      setBusy(true);
      setError('');
      try {
        await deleteCategory(workspaceId, category.id);
        if (categories.length === 1 && page > 1) setPage(page - 1);
        else reload();
        onChanged();
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : 'Não foi possível eliminar a categoria.');
      } finally {
        setBusy(false);
      }
    })();
  };

  return (
    <div aria-label="Gerir categorias" aria-modal="true" className="modal-backdrop" onClick={onClose} role="dialog">
      <div className="dialog-card category-dialog" onClick={(event) => event.stopPropagation()}>
        <div className="invoice-create-dialog__heading">
          <div><h2>Categorias</h2><p>Organize produtos e serviços do catálogo.</p></div>
          <button aria-label="Fechar" className="icon-button" onClick={onClose} type="button"><X size={17} /></button>
        </div>
        {error && <Feedback message={error} />}
        <form className="category-create-form" onSubmit={create}>
          <label className="form-field"><span>Nova categoria</span><input maxLength={80} onChange={(event) => setName(event.target.value)} placeholder="Ex.: Bebidas, Serviços técnicos" value={name} /></label>
          <button className="button button--primary" disabled={busy || !name.trim()} type="submit"><Plus size={16} /> Adicionar</button>
        </form>
        <label className="search-field category-search"><Search size={16} /><input aria-label="Pesquisar categorias" onChange={(event) => setSearchText(event.target.value)} placeholder="Pesquisar categorias" value={searchText} /></label>
        {loading && categories.length === 0 ? <div className="loading-panel">A carregar categorias…</div> : categories.length ? (
          <>
            <ul className="category-manage-list">
              {categories.map((category) => (
                <li className="category-manage-item" key={category.id}>
                  {renamingId === category.id ? (
                    <form className="category-rename-form" onSubmit={(event) => rename(event, category)}>
                      <input autoFocus maxLength={80} onChange={(event) => setRenameText(event.target.value)} value={renameText} />
                      <button aria-label="Guardar nome" className="icon-button" disabled={busy} type="submit"><Check size={16} /></button>
                      <button aria-label="Cancelar" className="icon-button" onClick={() => setRenamingId(null)} type="button"><X size={16} /></button>
                    </form>
                  ) : (
                    <>
                      <div className="category-manage-identity">
                        <span className="category-manage-icon"><Tags size={16} /></span>
                        <span><strong>{category.name}</strong><small>{category.product_count} {category.product_count === 1 ? 'produto' : 'produtos'} · {category.service_count} {category.service_count === 1 ? 'serviço' : 'serviços'}</small></span>
                      </div>
                      <div className="table-actions">
                        <button aria-label={`Renomear ${category.name}`} className="icon-button" onClick={() => startRename(category)} title="Renomear" type="button"><Edit3 size={16} /></button>
                        <button aria-label={`Eliminar ${category.name}`} className="icon-button icon-button--danger" disabled={busy} onClick={() => remove(category)} title="Eliminar" type="button"><Trash2 size={16} /></button>
                      </div>
                    </>
                  )}
                </li>
              ))}
            </ul>
            <div className="category-pagination">
              <span>{total} {total === 1 ? 'categoria' : 'categorias'}</span>
              <div className="category-pagination__actions">
                <button aria-label="Página anterior" className="button button--subtle" disabled={loading || page <= 1} onClick={() => setPage((current) => Math.max(1, current - 1))} type="button"><ChevronLeft size={15} /></button>
                <span>Página {page} de {totalPages}</span>
                <button aria-label="Página seguinte" className="button button--subtle" disabled={loading || page >= totalPages} onClick={() => setPage((current) => current + 1)} type="button"><ChevronRight size={15} /></button>
              </div>
            </div>
          </>
        ) : (
          <div className="empty-state">
            <span><Tags size={20} /></span>
            <strong>{searchText ? 'Nenhuma categoria encontrada' : 'Ainda não há categorias'}</strong>
            <p>{searchText ? 'Tente outro termo de pesquisa.' : 'Crie a primeira categoria para organizar o catálogo.'}</p>
          </div>
        )}
      </div>
    </div>
  );
}
