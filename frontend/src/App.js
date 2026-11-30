import "@/App.css";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { Toaster } from "@/components/ui/sonner";
import { AuthProvider } from "@/lib/auth";
import HomePage from "@/pages/HomePage";
import SubjectPage from "@/pages/SubjectPage";
import ViewerPage from "@/pages/ViewerPage";
import LoginPage from "@/pages/LoginPage";
import LabPage from "@/pages/LabPage";
import ImportPage from "@/pages/ImportPage";

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/materia/:id" element={<SubjectPage />} />
          <Route path="/dashboard/:id" element={<ViewerPage />} />
          <Route path="/docente" element={<LoginPage />} />
          <Route path="/docente/laboratorio" element={<LabPage />} />
          <Route path="/docente/importa" element={<ImportPage />} />
        </Routes>
      </BrowserRouter>
      <Toaster position="bottom-right" richColors />
    </AuthProvider>
  );
}

export default App;
