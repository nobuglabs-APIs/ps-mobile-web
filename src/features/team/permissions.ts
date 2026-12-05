import type { MemberPermission } from '../../api/psMobile';

export const permissionOptions: Array<{ id: MemberPermission; label: string }> = [
  { id: 'manage_catalog', label: 'Gerir catálogo e serviços' },
  { id: 'adjust_stock', label: 'Ajustar stock' },
  { id: 'cancel_sale', label: 'Cancelar vendas' },
  { id: 'view_all_sales', label: 'Ver vendas de todos' },
  { id: 'view_reports', label: 'Ver relatórios e caixa' },
  { id: 'invite_sellers', label: 'Convidar vendedores' },
];

export function defaultPermissions(role: 'manager' | 'seller'): MemberPermission[] {
  return role === 'manager' ? permissionOptions.map((option) => option.id) : [];
}
