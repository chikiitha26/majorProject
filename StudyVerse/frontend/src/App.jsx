import { BrowserRouter, Routes, Route } from "react-router-dom";

import Home from "./pages/Home/Home";
import Login from "./pages/Login/Login";
// import MyPDFsCard from "./pages/MyPDFs/MyPDFs";
import Summary from "./pages/Summary/Summary";
import Quiz from "./pages/Quiz/Quiz";
import Flashcards from "./pages/Flashcards/Flashcards";
import Tutor from "./pages/Tutor/Tutor";
import Interview from "./pages/Interview/Interview";
import AuthCallback from "./pages/Login/AuthCallback";
import ProtectedRoute from "./components/auth/ProtectedRoute";

function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Default page */}
        <Route path="/" element={<Login />} />
        <Route path="/auth/callback" element={<AuthCallback />} />

        {/* Home page */}
        <Route path="/home" element={<ProtectedRoute><Home /></ProtectedRoute>} />

        

         {/* AI Features */}
        <Route path="/summary" element={<ProtectedRoute><Summary /></ProtectedRoute>} />
        <Route path="/quiz" element={<ProtectedRoute><Quiz /></ProtectedRoute>} />
        <Route path="/flashcards" element={<ProtectedRoute><Flashcards /></ProtectedRoute>} />
        <Route path="/tutor" element={<ProtectedRoute><Tutor /></ProtectedRoute>} />
        <Route path="/interview" element={<ProtectedRoute><Interview /></ProtectedRoute>} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;