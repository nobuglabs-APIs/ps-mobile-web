import { useEffect, useState, type FormEvent } from 'react';
import { UserPlus, X } from 'lucide-react';
import { createWorkspaceMember, type MemberPermission, type WorkspaceMember } from '../../api/psMobile';
import { Feedback } from '../../components/feedback/Feedback';
import { defaultPermissions, permissionOptions } from '../team/permissions';

export function EmployeeModal({
  workspaceId,
  open,
  onClose,
  onCreated,
}: {
  workspaceId: string;
  open: boolean;
  onClose: () => void;
  onCreated: (member: WorkspaceMember) => void;
}) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'manager' | 'seller'>('seller');
  const [permissions, setPermissions] = useState<MemberPermission[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName('');
    setEmail('');
    setPhone('');
    setPassword('');
    setRole('seller');
    setPermissions([]);
    setError('');
    setBusy(false);
  }, [open]);

  if (!open) return null;

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const member = await createWorkspaceMember(workspaceId, {
        full_name: name.trim(),
        email: email.trim() || undefined,
        phone: phone.trim() || undefined,
        password,
        role,
        permissions,
      });
      onCreated(member);
      onClose();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível criar o funcionário.');
    } finally {
      setBusy(false);
    }
  };

  const togglePermission = (permission: MemberPermission, checked: boolean) => {
    setPermissions((current) => checked
      ? [...current.filter((item) => item !== permission), permission]
      : current.filter((item) => item !== permission));
  };

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
      role="presentation"
    >
      <section aria-labelledby="employee-create-title" aria-modal="true" className="dialog-card employee-dialog" role="dialog">
        <header className="employee-dialog__heading">
          <div className="employee-dialog__title">
            <span className="employee-dialog__icon"><UserPlus size={19} /></span>
            <div>
              <h2 id="employee-create-title">Cadastrar funcionário</h2>
              <p>Crie a conta e defina as permissões de trabalho.</p>
            </div>
          </div>
          <button aria-label="Fechar" className="icon-button" disabled={busy} onClick={onClose} type="button"><X size={17} /></button>
        </header>

        <form className="employee-dialog__form" onSubmit={(event) => void submit(event)}>
          <div className="employee-dialog__body">
            {error && <Feedback message={error} />}

            <section className="employee-dialog__section">
              <div className="employee-dialog__section-heading">
                <h3>Dados do funcionário</h3>
                <p>Identificação e contactos usados para iniciar sessão.</p>
              </div>
              <div className="employee-dialog__grid">
                <label className="form-field employee-dialog__wide"><span>Nome completo</span><input autoComplete="name" maxLength={200} minLength={2} onChange={(event) => setName(event.target.value)} required value={name} /></label>
                <label className="form-field"><span>E-mail <small>(opcional)</small></span><input autoComplete="email" onChange={(event) => setEmail(event.target.value)} type="email" value={email} /></label>
                <label className="form-field"><span>Telemóvel <small>(opcional)</small></span><input autoComplete="tel" inputMode="tel" maxLength={30} onChange={(event) => setPhone(event.target.value)} placeholder="+244 923 456 789" type="tel" value={phone} /></label>
              </div>
              <p className="employee-dialog__hint">Indique pelo menos o e-mail ou o número de telemóvel.</p>
            </section>

            <section className="employee-dialog__section">
              <div className="employee-dialog__section-heading">
                <h3>Acesso</h3>
                <p>Defina a palavra-passe e o perfil inicial do funcionário.</p>
              </div>
              <div className="employee-dialog__grid">
                <label className="form-field">
                  <span>Palavra-passe</span>
                  <input autoComplete="new-password" minLength={10} onChange={(event) => setPassword(event.target.value)} required type="password" value={password} />
                  <small className="employee-dialog__field-hint">Mínimo de 10 caracteres.</small>
                </label>
                <label className="form-field">
                  <span>Perfil</span>
                  <select onChange={(event) => { const next = event.target.value as 'manager' | 'seller'; setRole(next); setPermissions(defaultPermissions(next)); }} value={role}>
                    <option value="seller">Vendedor</option>
                    <option value="manager">Gestor</option>
                  </select>
                  <small className="employee-dialog__field-hint">{role === 'manager' ? 'Acesso operacional completo por defeito.' : 'Apenas vendas, sem permissões extra por defeito.'}</small>
                </label>
              </div>
            </section>

            <section className="employee-dialog__section">
              <div className="employee-dialog__section-heading">
                <div className="employee-dialog__section-title">
                  <h3>Permissões</h3>
                  <span className="count-pill">{permissions.length}</span>
                </div>
                <p>Todos os funcionários podem registar vendas. Estas permissões controlam o resto.</p>
              </div>
              <div className="permission-card-grid">
                {permissionOptions.map((option) => (
                  <label className={`permission-card${permissions.includes(option.id) ? ' permission-card--checked' : ''}`} key={option.id}>
                    <input checked={permissions.includes(option.id)} onChange={(event) => togglePermission(option.id, event.target.checked)} type="checkbox" />
                    <span>{option.label}</span>
                  </label>
                ))}
              </div>
            </section>
          </div>

          <footer className="employee-dialog__footer">
            <p className="employee-dialog__footer-hint">E-mail ou telemóvel é obrigatório.</p>
            <div className="employee-dialog__actions">
              <button className="button button--subtle" disabled={busy} onClick={onClose} type="button">Cancelar</button>
              <button className="button button--primary" disabled={busy} type="submit">{busy ? 'A criar conta…' : 'Criar funcionário'}</button>
            </div>
          </footer>
        </form>
      </section>
    </div>
  );
}
