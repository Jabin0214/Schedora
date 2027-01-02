export type NavigationKey =
  | 'properties'
  | 'tasks'
  | 'inspect'
  | 'templates'
  | 'contacts'
  | 'calendar'
  | 'today'
  | 'leases'
  | 'buildings'
  | 'rules'
  | 'missing'
  | 'history'
  | 'config';

export interface NavigationItem {
  key: NavigationKey;
  path: string;
  label: string;
}

/** In order of daily use. The first four are the bottom bar on phones. */
export const allNavigationItems: readonly NavigationItem[] = [
  { key: 'tasks', path: '/tasks', label: 'Tasks' },
  { key: 'inspect', path: '/inspect', label: 'Inspect' },
  { key: 'properties', path: '/properties', label: 'Properties' },
  { key: 'calendar', path: '/calendar', label: 'Calendar' },
  { key: 'today', path: '/today', label: 'Today' },
  { key: 'leases', path: '/lease-expiry', label: 'Lease expiry' },
  { key: 'buildings', path: '/buildings', label: 'Buildings' },
  { key: 'rules', path: '/rules', label: 'Rules' },
  { key: 'missing', path: '/missing-info', label: 'Missing info' },
  { key: 'contacts', path: '/tenant-contacts', label: 'Contacts' },
  { key: 'history', path: '/history', label: 'History' },
  { key: 'templates', path: '/templates', label: 'Templates' },
  { key: 'config', path: '/config', label: 'Config' },
] as const;

export const homePath = allNavigationItems[0].path;

export const mobilePrimaryItems = allNavigationItems.slice(0, 4);
export const mobileMoreItems = allNavigationItems.slice(4);

export const selectedNavigationKey = (pathname: string): NavigationKey => {
  if (pathname.startsWith('/properties/')) return 'properties';
  if (pathname.startsWith('/buildings/')) return 'buildings';

  return allNavigationItems.find(item => item.path === pathname)?.key ?? 'tasks';
};
