import React, { Suspense } from 'react';
import { Layout, Menu, ConfigProvider, Button, Dropdown, Spin } from 'antd';
import type { MenuProps } from 'antd';
import {
  HomeOutlined,
  CalendarOutlined,
  UnorderedListOutlined,
  FileTextOutlined,
  SettingOutlined,
  EditOutlined,
  CopyOutlined,
  LogoutOutlined,
  ContactsOutlined,
  MoreOutlined,
  BankOutlined,
  ReadOutlined,
  SunOutlined,
  QuestionCircleOutlined,
  FieldTimeOutlined,
} from '@ant-design/icons';
import { BrowserRouter as Router, Routes, Route, Link, useLocation, useNavigate, Navigate } from 'react-router-dom';
import './App.css';

import ErrorBoundary from './components/ErrorBoundary';
import { popupContainer } from './components/popupContainer';
import { AuthProvider } from './contexts/AuthContext';
import { useAuth } from './hooks/useAuth';
import { lazyPage } from './utils/lazyPage';
import {
  allNavigationItems,
  homePath,
  mobileMoreItems,
  mobilePrimaryItems,
  selectedNavigationKey,
  type NavigationKey,
} from './navigation';

const { Content, Sider } = Layout;

const PropertiesPage = lazyPage(() => import('./pages/PropertiesPage'));
const PropertyDetailsPage = lazyPage(() => import('./pages/PropertyDetailsPage'));
const BuildingsPage = lazyPage(() => import('./pages/BuildingsPage'));
const BuildingDetailsPage = lazyPage(() => import('./pages/BuildingDetailsPage'));
const RulesPage = lazyPage(() => import('./pages/RulesPage'));
const MissingInfoPage = lazyPage(() => import('./pages/MissingInfoPage'));
const TodayPage = lazyPage(() => import('./pages/TodayPage'));
const LeaseExpiryPage = lazyPage(() => import('./pages/LeaseExpiryPage'));
const TasksPage = lazyPage(() => import('./pages/TasksPage'));
const InspectPage = lazyPage(() => import('./pages/InspectPage'));
const TemplatesPage = lazyPage(() => import('./pages/TemplatesPage'));
const TenantContactsPage = lazyPage(() => import('./pages/TenantContactsPage'));
const CalendarPage = lazyPage(() => import('./pages/CalendarPage'));
const HistoryPage = lazyPage(() => import('./pages/HistoryPage'));
const ConfigPage = lazyPage(() => import('./pages/ConfigPage'));
const LoginPage = lazyPage(() => import('./pages/LoginPage'));

const PageLoader: React.FC = () => (
  <div style={{ minHeight: 240, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
    <Spin />
  </div>
);

const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#F7F7F5' }}>
        <Spin />
      </div>
    );
  }
  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }
  return <>{children}</>;
};

const AppShell: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { username, logout } = useAuth();

  const selectedKey = selectedNavigationKey(location.pathname);
  const icons: Record<NavigationKey, React.ReactNode> = {
    properties: <HomeOutlined />,
    tasks: <UnorderedListOutlined />,
    inspect: <EditOutlined />,
    templates: <CopyOutlined />,
    contacts: <ContactsOutlined />,
    calendar: <CalendarOutlined />,
    today: <SunOutlined />,
    leases: <FieldTimeOutlined />,
    buildings: <BankOutlined />,
    rules: <ReadOutlined />,
    missing: <QuestionCircleOutlined />,
    history: <FileTextOutlined />,
    config: <SettingOutlined />,
  };
  const navItems = allNavigationItems.map(item => ({
    key: item.key,
    icon: icons[item.key],
    label: <Link to={item.path}>{item.label}</Link>,
  }));
  const moreMenuItems: MenuProps['items'] = [
    ...mobileMoreItems.map(item => ({ key: item.key, icon: icons[item.key], label: item.label })),
    { type: 'divider' },
    { key: 'logout', icon: <LogoutOutlined />, label: 'Sign out' },
  ];
  const handleMoreNavigation: MenuProps['onClick'] = ({ key }) => {
    if (key === 'logout') {
      logout();
      return;
    }
    const destination = mobileMoreItems.find(item => item.key === key);
    if (destination) navigate(destination.path);
  };
  const isMoreSelected = mobileMoreItems.some(item => item.key === selectedKey);

  return (
    <>
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <Layout className="app-shell">
      {/* ── Sidebar ── */}
      <Sider
        breakpoint="md"
        collapsedWidth="0"
        className="app-sider"
        trigger={null}
      >
        <div className="sidebar-logo">Schedora</div>
        <Menu
          mode="inline"
          selectedKeys={[selectedKey]}
          style={{ background: '#F7F7F5', borderRight: 'none', fontSize: '14px' }}
          items={navItems}
        />
        <div className="sidebar-foot">
          {username && <span className="sidebar-user">{username}</span>}
          <Button type="text" size="small" icon={<LogoutOutlined />} onClick={logout}>Sign out</Button>
          <span className="sidebar-credit">Schedora PMS © 2026 — Created by Jabin</span>
        </div>
      </Sider>

      {/* ── Main Area ── */}
      <Layout style={{ background: '#FFFFFF' }}>
        <nav className="mobile-nav" aria-label="Primary navigation">
          {mobilePrimaryItems.map(item => (
            <Link
              key={item.key}
              className={`mobile-nav-item${selectedKey === item.key ? ' active' : ''}`}
              to={item.path}
              aria-current={selectedKey === item.key ? 'page' : undefined}
            >
              {icons[item.key]}
              <span>{item.label}</span>
            </Link>
          ))}
          <Dropdown
            menu={{ items: moreMenuItems, onClick: handleMoreNavigation, selectedKeys: [selectedKey] }}
            trigger={['click']}
            placement="topRight"
          >
            <button
              type="button"
              className={`mobile-nav-item mobile-nav-more${isMoreSelected ? ' active' : ''}`}
              aria-label="More navigation destinations"
            >
              <MoreOutlined />
              <span>More</span>
            </button>
          </Dropdown>
        </nav>

        <Content id="main-content" className="app-content" tabIndex={-1}>
          <div className="page-container">
            {/* Keyed, so that one page's error does not stay on screen after moving to another page. */}
            <ErrorBoundary key={location.pathname}>
              <Suspense fallback={<PageLoader />}>
                <Routes>
                  <Route path="/" element={<Navigate to={homePath} replace />} />
                  <Route path="/properties" element={<PropertiesPage />} />
                  <Route path="/properties/:id" element={<PropertyDetailsPage />} />
                  <Route path="/buildings" element={<BuildingsPage />} />
                  <Route path="/buildings/:id" element={<BuildingDetailsPage />} />
                  <Route path="/rules" element={<RulesPage />} />
                  <Route path="/missing-info" element={<MissingInfoPage />} />
                  <Route path="/today" element={<TodayPage />} />
                  <Route path="/lease-expiry" element={<LeaseExpiryPage />} />
                  <Route path="/tasks" element={<TasksPage />} />
                  <Route path="/inspect" element={<InspectPage />} />
                  <Route path="/templates" element={<TemplatesPage />} />
                  <Route path="/tenant-contacts" element={<TenantContactsPage />} />
                  <Route path="/calendar" element={<CalendarPage />} />
                  <Route path="/history" element={<HistoryPage />} />
                  <Route path="/config" element={<ConfigPage />} />
                  <Route path="*" element={<Navigate to={homePath} replace />} />
                </Routes>
              </Suspense>
            </ErrorBoundary>
          </div>
        </Content>
      </Layout>
      </Layout>
    </>
  );
};

// Left out of every build except the one of scripts/demo.sh.
const DemoBar: React.FC = () => (
  <div style={{ position: 'sticky', top: 0, zIndex: 20, padding: '6px 16px', background: '#FFF1B8', textAlign: 'center', fontWeight: 600 }}>
    Trial site with made-up data. Everything is deleted when it is closed.
  </div>
);

const App: React.FC = () => {
  return (
    <ConfigProvider
      getPopupContainer={popupContainer}
      theme={{
        token: {
          colorPrimary:       '#2383E2',
          colorBgBase:        '#FFFFFF',
          colorBgContainer:   '#FFFFFF',
          colorBgElevated:    '#FFFFFF',
          colorBorder:        '#E9E9E7',
          colorText:          '#37352F',
          colorTextSecondary: '#787774',
          borderRadius:       4,
          borderRadiusLG:     6,
          colorSuccess:       '#0F7B6C',
          colorWarning:       '#CB912F',
          colorError:         '#E03E3E',
          fontFamily:         '-apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif',
          boxShadow:          'none',
          boxShadowSecondary: 'none',
        },
        components: {
          Layout: {
            siderBg:  '#F7F7F5',
            headerBg: '#FFFFFF',
            footerBg: '#F7F7F5',
          },
          Menu: {
            itemBg:            '#F7F7F5',
            itemSelectedBg:    '#E3E2E0',
            itemHoverBg:       '#EBEBEA',
            itemColor:         '#37352F',
            itemSelectedColor: '#37352F',
            itemHoverColor:    '#37352F',
            fontWeightStrong: 600,
          },
          Card: {
            headerBg: '#F7F7F5',
          },
          Table: {
            headerBg:   '#F7F7F5',
            rowHoverBg: '#EBEBEA',
          },
          Button: {
            defaultBg:               '#FFFFFF',
            defaultBorderColor:      '#E9E9E7',
            defaultColor:            '#37352F',
            defaultHoverBg:          '#EBEBEA',
            defaultHoverBorderColor: '#ACABA9',
            defaultHoverColor:       '#37352F',
            boxShadow:               'none',
            primaryShadow:           'none',
            dangerShadow:            'none',
          },
          Modal: {
            contentBg: '#FFFFFF',
            headerBg:  '#FFFFFF',
          },
          Select: {
            optionSelectedBg: '#EBEBEA',
          },
          DatePicker: {
            cellHoverBg: '#EBEBEA',
          },
        },
      }}
    >
      {import.meta.env.VITE_DEMO && <DemoBar />}
      <Router>
        <AuthProvider>
          <Suspense fallback={<PageLoader />}>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route
                path="/*"
                element={
                  <ProtectedRoute>
                    <AppShell />
                  </ProtectedRoute>
                }
              />
            </Routes>
          </Suspense>
        </AuthProvider>
      </Router>
    </ConfigProvider>
  );
};

export default App;
