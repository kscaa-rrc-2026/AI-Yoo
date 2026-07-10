import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './lib/auth';
import { Shell } from './components/Shell';
import Login from './pages/Login';
import EngagementsPlaceholder from './pages/EngagementsPlaceholder';
import ReportsDashboard from './pages/ReportsDashboard';

export default function App() {
  const { token, loading } = useAuth();

  if (loading) return null;

  if (!token) {
    return (
      <Routes>
        <Route path="*" element={<Login />} />
      </Routes>
    );
  }

  return (
    <Shell>
      <Routes>
        <Route path="/" element={<EngagementsPlaceholder />} />
        <Route path="/reports" element={<ReportsDashboard />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Shell>
  );
}
