import { Routes, Route, Navigate } from 'react-router-dom';
import Layout from './components/Layout/Layout';
import ProtectedRoute from './components/ProtectedRoute/ProtectedRoute';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import GroupsPage from './pages/GroupsPage';
import SamplesPage from './pages/SamplesPage';
import ProtocolsPage from './pages/ProtocolsPage';
import ProtocolCreatePage from './pages/ProtocolCreatePage';
import UsersPage from './pages/UsersPage';
import MaterialsPage from './pages/MaterialsPage';
import StandardsPage from './pages/StandardsPage';
import SettingsPage from './pages/SettingsPage';

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />

      <Route
        element={
          <ProtectedRoute>
            <Layout />
          </ProtectedRoute>
        }
      >
        <Route path="/" element={<Navigate to="/groups" replace />} />
        <Route path="/groups" element={<GroupsPage />} />
        <Route path="/samples" element={<SamplesPage />} />
        <Route path="/protocols" element={<ProtocolsPage />} />
        <Route path="/protocol-create" element={<ProtocolCreatePage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/users" element={<UsersPage />} />
        <Route path="/materials" element={<MaterialsPage />} />
        <Route path="/standards" element={<StandardsPage />} />
      </Route>

      <Route path="*" element={<Navigate to="/groups" replace />} />
    </Routes>
  );
}