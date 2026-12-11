import { Routes, Route, Navigate } from 'react-router-dom';
import Layout from './components/Layout/Layout';
import GroupsPage from './pages/GroupsPage';

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<Navigate to="/groups" replace />} />
        <Route path="/groups" element={<GroupsPage />} />
      </Route>
    </Routes>
  );
}