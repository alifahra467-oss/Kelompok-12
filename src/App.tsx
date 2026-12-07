import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './components/StatusViews';
import { HomePage } from './pages/HomePage';
import { QuizEditorPage } from './pages/QuizEditorPage';
import { QuizPlayPage } from './pages/QuizPlayPage';

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/quiz" element={<QuizPlayPage />} />
          <Route path="/editor" element={<QuizEditorPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
