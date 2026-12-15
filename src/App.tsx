import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppUpdateWatcher } from './components/AppUpdateWatcher';
import { ErrorBoundary } from './components/StatusViews';
import { AdminAuthProvider } from './context/AdminAuthContext';
import { AdminPage } from './pages/AdminPage';
import { HomePage } from './pages/HomePage';
import { QuizEditorPage } from './pages/QuizEditorPage';
import { QuizPlayPage } from './pages/QuizPlayPage';

export default function App() {
  return (
    <ErrorBoundary>
      <AdminAuthProvider>
        <AppUpdateWatcher />
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/quiz" element={<QuizPlayPage />} />
            <Route path="/admin" element={<AdminPage />} />
            <Route path="/editor" element={<QuizEditorPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AdminAuthProvider>
    </ErrorBoundary>
  );
}
