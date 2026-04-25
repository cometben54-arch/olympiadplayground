import { Link, Route, Routes } from 'react-router-dom';
import { Leaderboard } from './pages/Leaderboard';
import { ProblemDetail } from './pages/ProblemDetail';
import { Upload } from './pages/Upload';

export default function App() {
  return (
    <div className="app">
      <nav className="topnav">
        <Link to="/" className="brand">
          Olympiad Playground
        </Link>
        <div className="spacer" />
        <Link to="/upload" className="cta">
          + upload
        </Link>
      </nav>
      <main>
        <Routes>
          <Route path="/" element={<Leaderboard />} />
          <Route path="/p/:id" element={<ProblemDetail />} />
          <Route path="/upload" element={<Upload />} />
          <Route path="*" element={<div className="page">404</div>} />
        </Routes>
      </main>
    </div>
  );
}
