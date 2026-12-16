import { Plus } from 'lucide-react';
import { fmt } from '@/lib/utils';
import { Button, GridMetrics, Section } from '@/components/ui';
import { RolePage, RoleTable } from '../role-shared';
import { KitCatalogSection, ReportsSection } from './shared';
import { useRoleWorkspace } from './use-role-workspace';

export function WarehouseHomePage() {
  const ws = useRoleWorkspace();
  const { openModal, inventory, assemblies } = ws;
  if (!inventory) return null;
  return (
    <RolePage title="Склад" actions={<Button variant="dark" onClick={() => openModal('supply')}><Plus className="w-4 h-4" />Принять поставку</Button>} filter={false}>
      <GridMetrics items={[['Готовых наборов', inventory.kits.reduce((n, k) => n + k.available, 0)], ['Товарных позиций', inventory.goods.length], ['Выдач сотрудникам', inventory.issues.length], ['Сборок', assemblies.length]]} />
      <RoleTable headers={['Набор', 'Доступно']} rows={inventory.kits.map((k) => [k.name, k.available])} />
    </RolePage>
  );
}

export function WarehouseSectionPage({ section }: { section: string }) {
  const ws = useRoleWorkspace();
  const { openModal, inventory, receipts, goodsMoves, assemblies, inScope, cancelSupply, filterProps } = ws;
  switch (section) {
    case 'role-home':
      return <WarehouseHomePage />;
    case 'kit-catalog':
      return <KitCatalogSection ws={ws} />;
    case 'reports':
      return <ReportsSection ws={ws} />;
    case 'inventory':
      if (!inventory) return null;
      return (
        <RolePage title="Склад" filter={false} actions={<><Button onClick={() => openModal('good')}>Новый товар</Button><Button variant="dark" onClick={() => openModal('supply')}><Plus className="w-4 h-4" />Принять поставку</Button></>}>
          <GridMetrics items={[['Готовых наборов', inventory.kits.reduce((n, k) => n + k.available, 0)], ['Товаров', inventory.goods.length], ['Выдач', inventory.issues.length], ['Собрано', assemblies.reduce((n, a) => n + a.quantity, 0)]]} />
          <Section title="Готовые наборы"><RoleTable headers={['Набор', 'Остаток']} rows={inventory.kits.map((k) => [k.name, k.available])} /></Section>
          <div className="mt-5"><Section title="Комплектующие"><RoleTable headers={['Товар', 'Остаток', 'Единица']} rows={inventory.goods.map((g) => [g.name, g.available, g.unit])} /></Section></div>
        </RolePage>
      );
    case 'supplies': {
      const kits = receipts.filter((r) => !r.assembly).map((r) => ({ ...r, kind: 'kit' as const, name: inventory?.kits.find((k) => k.id === r.kit)?.name ?? r.kit }));
      const goods = goodsMoves.filter((r) => !r.assembly).map((r) => ({ ...r, kind: 'good' as const, name: inventory?.goods.find((g) => g.id === r.good)?.name ?? r.good }));
      return (
        <RolePage title="Поставки" filter={false} actions={<Button variant="dark" onClick={() => openModal('supply')}><Plus className="w-4 h-4" />Принять поставку</Button>}>
          <RoleTable
            headers={['Дата', 'Позиция', 'Количество', 'Поставщик', '']}
            rows={[...kits, ...goods].sort((a, b) => b.date.localeCompare(a.date)).map((r) => [fmt(r.date), r.name ?? '', r.cancelled ? 'Отменена' : r.quantity, r.supplier, !r.cancelled ? <Button onClick={() => cancelSupply.mutate({ kind: r.kind, id: r.id })}>Отменить</Button> : null])}
          />
        </RolePage>
      );
    }
    case 'assembly':
      if (!inventory) return null;
      return (
        <RolePage title="Комплектация" filter={false} actions={<Button variant="dark" onClick={() => openModal('assemble')}><Plus className="w-4 h-4" />Собрать наборы</Button>}>
          <p className="text-ink-3 mb-4">Сборка списывает комплектующие и увеличивает остаток готовых наборов одной операцией.</p>
          <RoleTable headers={['Набор', 'Рецепт']} rows={inventory.recipes.map((r) => [inventory.kits.find((k) => k.id === r.kit)?.name, r.parts.map((p) => `${inventory.goods.find((g) => g.id === p.good)?.name} × ${p.qty}`).join(', ')])} />
          <div className="mt-5"><RoleTable headers={['Дата', 'Набор', 'Количество']} rows={assemblies.map((r) => [fmt(r.date), inventory.kits.find((k) => k.id === r.kit)?.name, r.quantity])} /></div>
        </RolePage>
      );
    case 'issues':
      if (!inventory) return null;
      return (
        <RolePage title="Выданные наборы" {...filterProps}>
          <RoleTable headers={['Дата', 'Набор', 'Получатель (УИК)', 'Выдал', 'Количество']} rows={inScope(inventory.issues).map((r) => [fmt(r.date), inventory.kits.find((k) => k.id === r.kit)?.name, r.recipient, r.by, r.quantity])} />
        </RolePage>
      );
    default:
      return null;
  }
}
