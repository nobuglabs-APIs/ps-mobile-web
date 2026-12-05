import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Shield, UserRound, UserRoundCheck, UserRoundX } from 'lucide-react';
import {
  acceptInvitation,
  listWorkspaceMembers,
  updateWorkspaceMember,
  type MemberPermission,
  type WorkspaceMember,
} from '../../api/psMobile';
import { Feedback, PageHeading } from '../../components/feedback/Feedback';
import { defaultPermissions, permissionOptions } from './permissions';

export function TeamPage({ workspaceId, canEditMembers, onMembershipAccepted, embedded = false }: { workspaceId: string; canEditMembers: boolean; onMembershipAccepted: () => Promise<void>; embedded?: boolean }) {
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [invitationCode, setInvitationCode] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busyId, setBusyId] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setMembers(await listWorkspaceMembers(workspaceId));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível carregar a equipa.');
    } finally {
      setLoading(false);
    }
  }, [workspaceId]);

  useEffect(() => { void load(); }, [load]);

  const changeMember = async (member: WorkspaceMember, input: { role?: 'manager' | 'seller'; is_active?: boolean; permissions?: MemberPermission[] }) => {
    setBusyId(member.user_id);
    setError('');
    setNotice('');
    try {
      await updateWorkspaceMember(workspaceId, member.user_id, input);
      setNotice(`Acesso de ${member.full_name} atualizado.`);
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível atualizar o membro.');
    } finally {
      setBusyId('');
    }
  };

  const toggleMemberPermission = (member: WorkspaceMember, permission: MemberPermission, checked: boolean) => {
    const permissions = checked
      ? [...member.permissions.filter((item) => item !== permission), permission]
      : member.permissions.filter((item) => item !== permission);
    void changeMember(member, { permissions });
  };

  const accept = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await acceptInvitation(invitationCode.trim());
      setInvitationCode('');
      await onMembershipAccepted();
      setNotice('Convite aceite. O espaço de trabalho já está disponível no seletor.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível aceitar o convite.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={embedded ? 'settings-team' : 'page-stack'}>
      {!embedded && <PageHeading eyebrow="EQUIPA" title="Membros e convites" description="Controle quem pode vender, gerir o catálogo ou administrar o negócio." />}
      {error && <Feedback message={error} />}
      {notice && <Feedback kind="success" message={notice} />}

      <section className="surface-card team-accept-card">
        <div className="section-heading"><div><h2>Aceitar convite</h2><p>Adicione outro espaço de trabalho à sua conta.</p></div></div>
        <form className="team-accept-form" onSubmit={(event) => void accept(event)}><label className="form-field"><span>Código recebido</span><input minLength={10} onChange={(event) => setInvitationCode(event.target.value)} required value={invitationCode} /></label><button className="button button--subtle" disabled={busy} type="submit">{busy ? 'A validar…' : 'Aceitar convite'}</button></form>
      </section>

      <section className="surface-card">
        <div className="section-heading"><div><h2><UserRound size={17} /> Membros</h2><p>{members.length} utilizadores associados ao negócio.</p></div></div>
        {loading ? <div className="loading-panel">A carregar membros…</div> : members.length ? <div className="team-list">{members.map((member) => (
          <article className="team-row" key={member.user_id}>
            <span className="row-icon row-icon--blue">{member.role === 'owner' ? <Shield size={17} /> : <UserRound size={17} />}</span>
            <span className="team-row__identity"><strong>{member.full_name}{member.role === 'owner' ? ' · Proprietário' : ''}</strong><small>{[member.email || 'Sem e-mail', member.phone].filter(Boolean).join(' · ')}</small></span>
            <span className={`status-pill${member.is_active ? ' status-pill--success' : ' status-pill--danger'}`}>{member.is_active ? member.role === 'manager' ? 'Gestor' : member.role === 'owner' ? 'Ativo' : 'Vendedor' : 'Desativado'}</span>
            {canEditMembers && member.role !== 'owner' && <div className="team-row__actions">
              <select aria-label={`Papel de ${member.full_name}`} disabled={busyId === member.user_id} onChange={(event) => { const next = event.target.value as 'manager' | 'seller'; void changeMember(member, { role: next, permissions: defaultPermissions(next) }); }} value={member.role}><option value="seller">Vendedor</option><option value="manager">Gestor</option></select>
              <button aria-label={member.is_active ? `Desativar ${member.full_name}` : `Ativar ${member.full_name}`} className="icon-button" disabled={busyId === member.user_id} onClick={() => void changeMember(member, { is_active: !member.is_active })} title={member.is_active ? 'Desativar acesso' : 'Ativar acesso'} type="button">{member.is_active ? <UserRoundX size={16} /> : <UserRoundCheck size={16} />}</button>
            </div>}
            {canEditMembers && member.role !== 'owner' && (
              <details className="member-permissions">
                <summary>Permissões ({member.permissions.length})</summary>
                <div className="permission-grid">
                  {permissionOptions.map((option) => (
                    <label className="check-field" key={option.id}>
                      <input checked={member.permissions.includes(option.id)} disabled={busyId === member.user_id} onChange={(event) => toggleMemberPermission(member, option.id, event.target.checked)} type="checkbox" />
                      {option.label}
                    </label>
                  ))}
                </div>
              </details>
            )}
          </article>
        ))}</div> : <div className="empty-state"><span><UserRound size={20} /></span><strong>Sem membros</strong><p>A equipa ainda não tem membros adicionais.</p></div>}
      </section>

      {!canEditMembers && <p className="form-hint">O proprietário gere os papéis, permissões e ativação dos membros.</p>}
    </div>
  );
}
